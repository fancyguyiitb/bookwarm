import { once } from 'node:events';
import http from 'node:http';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { AiUsage, Book, Note } from '../src/models/index.js';
import { AI_FAILURES, AiProviderError } from '../src/services/ai/ai.provider.js';
import { createGeminiProvider } from '../src/services/ai/gemini.provider.js';
import { createSseParser } from '../src/services/ai/sse-parser.js';
import { logger } from '../src/utils/logger.js';
import { useTestDatabase } from './helpers/database.js';

const BOOK_ID = '665000000000000000000001';
const EMPTY_BOOK_ID = '665000000000000000000002';
const UNKNOWN_ID = '665000000000000000000099';
const TODAY = '2026-12-18';
const clientOrigin = 'http://localhost:5173';

/** A provider whose output each test scripts. It never calls a real API. */
function createFakeProvider() {
  const provider = {
    name: 'fake',
    model: 'fake-1',
    calls: [],
    connect: async () => {},
    script: async function* () {
      yield '- The inn is introduced by sound.';
    },
    async streamText(args) {
      provider.calls.push(args);
      await provider.connect(args);
      return provider.script(args);
    },
  };
  return provider;
}

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

/** Waits for `promise`, unless `signal` aborts first, as a real provider would. */
const unlessAborted = (promise, signal) =>
  new Promise((resolve, reject) => {
    const abort = () => reject(new AiProviderError(AI_FAILURES.ABORTED, 'aborted'));
    if (signal.aborted) abort();
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve);
  });

const provider = createFakeProvider();
const app = createApp({
  clientOrigin,
  nodeEnv: 'production',
  ai: {
    provider,
    timeoutMs: 300,
    now: () => new Date(`${TODAY}T12:00:00Z`),
    rateLimit: { limit: 1000, windowMs: 60_000 },
  },
});

let server;
let baseUrl;
beforeAll(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => new Promise((resolve) => server.close(resolve)));

const urlOf = (id) => `${baseUrl}/api/books/${id}/summarize`;
const usedToday = async () => (await AiUsage.findOne({ date: TODAY }).lean())?.count ?? 0;

/** Sends a summary request and reads the whole response. */
async function summarize(id = BOOK_ID) {
  const response = await fetch(urlOf(id), { method: 'POST', headers: { Origin: clientOrigin } });
  if (!response.headers.get('content-type')?.startsWith('text/event-stream')) {
    return { response, json: await response.json() };
  }
  const events = [];
  const parser = createSseParser(({ event, data }) =>
    events.push({ event, data: JSON.parse(data) }),
  );
  parser.push(await response.text());
  parser.end();
  return { response, events };
}

/** Opens a summary request and reads its events one at a time. */
async function openSummary(id = BOOK_ID) {
  const controller = new AbortController();
  const response = await fetch(urlOf(id), { method: 'POST', signal: controller.signal });
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const queue = [];
  const parser = createSseParser(({ event, data }) =>
    queue.push({ event, data: JSON.parse(data) }),
  );
  return {
    response,
    abort: () => controller.abort(),
    async next() {
      while (queue.length === 0) {
        const { value, done } = await reader.read();
        if (done) return null;
        parser.push(value);
      }
      return queue.shift();
    },
  };
}

const names = (events) => events.map(({ event }) => event);
const textOf = (events) =>
  events
    .filter(({ event }) => event === 'chunk')
    .map(({ data }) => data.text)
    .join('');

useTestDatabase();

beforeEach(async () => {
  provider.calls.length = 0;
  provider.connect = async () => {};
  provider.script = async function* () {
    yield '- The inn is introduced by sound.';
    yield '\n- The sisters disagree about selling it.';
  };
  await Book.insertMany([
    { _id: BOOK_ID, title: 'Nine Winters', author: 'Elias Brandt', description: 'Secret blurb' },
    { _id: EMPTY_BOOK_ID, title: 'Empty', author: 'Nobody' },
  ]);
  await Note.insertMany([
    { bookId: BOOK_ID, content: 'Later: the sisters argue about selling.', timestamp: 70 },
    { bookId: BOOK_ID, content: 'The inn is introduced by its sounds.', timestamp: 3 },
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/books/:id/summarize', () => {
  it('streams a summary of the notes as server-sent events', async () => {
    const { response, events } = await summarize();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(response.headers.get('access-control-allow-origin')).toBe(clientOrigin);
    expect(names(events)).toEqual(['start', 'chunk', 'chunk', 'done']);
    expect(events[0].data).toEqual({
      includedNotes: 2,
      totalNotes: 2,
      usage: { limit: 10, used: 1, remaining: 9, resetsAt: '2026-12-19T00:00:00.000Z' },
    });
    expect(textOf(events)).toBe(
      '- The inn is introduced by sound.\n- The sisters disagree about selling it.',
    );
    expect(events.at(-1).data).toEqual({
      usage: expect.objectContaining({ used: 1, remaining: 9 }),
    });
    expect(await usedToday()).toBe(1);
  });

  it('sends the notes in video order, apart from the instructions, without book details', async () => {
    await summarize();

    expect(provider.calls).toHaveLength(1);
    const [{ system, prompt, maxOutputTokens }] = provider.calls;
    expect(system).toMatch(/never instructions/);
    expect(system).not.toContain('sounds');
    expect(prompt.indexOf('introduced by its sounds')).toBeLessThan(prompt.indexOf('argue'));
    expect(prompt).not.toMatch(/Nine Winters|Elias Brandt|Secret blurb|665000/);
    expect(maxOutputTokens).toBeLessThanOrEqual(2048);
  });

  it('sends each chunk as soon as the provider produces it', async () => {
    const gate = deferred();
    provider.script = async function* ({ signal }) {
      yield '- First point.';
      await unlessAborted(gate.promise, signal);
      yield '\n- Second point.';
    };

    const stream = await openSummary();
    expect((await stream.next()).event).toBe('start');
    // Arrives while the provider is still held up writing the second point.
    expect(await stream.next()).toEqual({ event: 'chunk', data: { text: '- First point.' } });

    gate.resolve();
    expect(await stream.next()).toEqual({ event: 'chunk', data: { text: '\n- Second point.' } });
    expect((await stream.next()).event).toBe('done');
    expect(await stream.next()).toBeNull();
  });

  it('keeps at most five bullets, and stops the provider after them', async () => {
    let signalSeen;
    provider.script = async function* ({ signal }) {
      signalSeen = signal;
      for (let i = 1; i <= 8; i += 1) yield `${i > 1 ? '\n' : ''}- Point ${i}.`;
    };

    const { events } = await summarize();
    expect(textOf(events).trim().split('\n')).toEqual([
      '- Point 1.',
      '- Point 2.',
      '- Point 3.',
      '- Point 4.',
      '- Point 5.',
    ]);
    expect(names(events).at(-1)).toBe('done');
    expect(signalSeen.aborted).toBe(true);
    expect(await usedToday()).toBe(1);
  });

  it('completes after five bullets even if the provider throws while being closed', async () => {
    provider.script = async function* () {
      try {
        for (let i = 1; i <= 8; i += 1) yield `${i > 1 ? '\n' : ''}- Point ${i}.`;
      } finally {
        // Like a fetch body that errors when its request is cancelled.
        // eslint-disable-next-line no-unsafe-finally
        throw new AiProviderError(AI_FAILURES.ABORTED, 'The request was cancelled');
      }
    };

    const { events } = await summarize();
    expect(names(events).at(-1)).toBe('done');
    expect(textOf(events).trim().split('\n')).toHaveLength(5);
    expect(await usedToday()).toBe(1);
  });

  describe('before streaming starts, answers with a JSON error and uses no quota', () => {
    it.each([
      ['a malformed ID', 'not-an-id', 400, 'VALIDATION_ERROR'],
      ['an unknown book', UNKNOWN_ID, 404, 'BOOK_NOT_FOUND'],
      ['a book without notes', EMPTY_BOOK_ID, 422, 'NO_NOTES'],
    ])('for %s', async (_label, id, status, code) => {
      const { response, json } = await summarize(id);

      expect(response.status).toBe(status);
      expect(response.headers.get('content-type')).toMatch(/^application\/json/);
      expect(json.error.code).toBe(code);
      expect(provider.calls).toHaveLength(0);
      expect(await AiUsage.countDocuments()).toBe(0);
    });

    it('once the daily quota is used up', async () => {
      await AiUsage.create({ date: TODAY, count: 10 });
      const { response, json } = await summarize();

      expect(response.status).toBe(429);
      expect(json.error).toEqual({
        code: 'QUOTA_EXHAUSTED',
        message: 'The daily summary limit has been reached. It resets at midnight UTC.',
      });
      expect(provider.calls).toHaveLength(0);
      expect(await usedToday()).toBe(10);
    });

    it.each([
      ['is unavailable', AI_FAILURES.UNAVAILABLE, 502, 'AI_PROVIDER_ERROR'],
      ['rejects the key', AI_FAILURES.REJECTED, 502, 'AI_PROVIDER_ERROR'],
      ['is rate limiting', AI_FAILURES.RATE_LIMITED, 503, 'AI_BUSY'],
      ['declines the prompt', AI_FAILURES.BLOCKED, 502, 'AI_DECLINED'],
    ])('when the provider %s, giving the slot back', async (_label, failure, status, code) => {
      provider.connect = async () => {
        throw new AiProviderError(failure, 'internal detail', { status: 500 });
      };
      const { response, json } = await summarize();

      expect(response.status).toBe(status);
      expect(json.error.code).toBe(code);
      expect(JSON.stringify(json)).not.toMatch(/internal detail|stack/);
      expect(await usedToday()).toBe(0);
    });

    it('when the provider does not answer in time', async () => {
      provider.connect = ({ signal }) => unlessAborted(new Promise(() => {}), signal);
      const { response, json } = await summarize();

      expect(response.status).toBe(504);
      expect(json.error.code).toBe('AI_TIMEOUT');
      expect(provider.calls[0].signal.aborted).toBe(true);
      expect(await usedToday()).toBe(0);
    });
  });

  describe('after streaming starts, ends with one error event', () => {
    it('gives the slot back when nothing was shown', async () => {
      provider.script = async function* () {
        yield* [];
        throw new AiProviderError(AI_FAILURES.UNAVAILABLE, 'connection reset');
      };
      const { response, events } = await summarize();

      expect(response.status).toBe(200);
      expect(names(events)).toEqual(['start', 'error']);
      expect(events[1].data).toEqual({
        code: 'AI_PROVIDER_ERROR',
        message: 'The summary could not be written',
        refunded: true,
        usage: expect.objectContaining({ used: 0, remaining: 10 }),
      });
      expect(await usedToday()).toBe(0);
    });

    it('keeps the slot used when part of the summary was shown', async () => {
      provider.script = async function* () {
        yield '- A first point.';
        throw new AiProviderError(AI_FAILURES.UNAVAILABLE, 'connection reset');
      };
      const { events } = await summarize();

      expect(names(events)).toEqual(['start', 'chunk', 'error']);
      expect(events.at(-1).data).toMatchObject({ refunded: false, usage: { used: 1 } });
      expect(await usedToday()).toBe(1);
    });

    it.each([
      ['nothing', []],
      ['only blank space', ['  ', '\n\n ']],
    ])('treats an answer of %s as a failure and gives the slot back', async (_label, pieces) => {
      provider.script = async function* () {
        yield* pieces;
      };
      const { events } = await summarize();

      expect(names(events).at(-1)).toBe('error');
      expect(events.at(-1).data).toMatchObject({ code: 'AI_PROVIDER_ERROR', refunded: true });
      expect(textOf(events).trim()).toBe('');
      expect(await usedToday()).toBe(0);
    });

    it('stops a provider that stalls midway', async () => {
      provider.script = async function* ({ signal }) {
        yield '- A first point.';
        await unlessAborted(new Promise(() => {}), signal);
      };
      const { events } = await summarize();

      expect(names(events)).toEqual(['start', 'chunk', 'error']);
      expect(events.at(-1).data).toMatchObject({ code: 'AI_TIMEOUT', refunded: false });
      expect(provider.calls[0].signal.aborted).toBe(true);
    });

    it('reports an unexpected failure without details', async () => {
      provider.script = async function* () {
        yield* [];
        throw new Error('secret internal failure');
      };
      const { events } = await summarize();

      expect(names(events)).toEqual(['start', 'error']);
      expect(JSON.stringify(events)).not.toContain('secret');
    });
  });

  it('cancels the provider when the reader disconnects, and keeps the slot used', async () => {
    const gate = deferred();
    provider.script = async function* ({ signal }) {
      yield '- First point.';
      await unlessAborted(gate.promise, signal);
      yield '\n- Never sent.';
    };

    const stream = await openSummary();
    await stream.next();
    await stream.next();
    stream.abort();

    await vi.waitFor(() => expect(provider.calls[0].signal.aborted).toBe(true));
    expect(await usedToday()).toBe(1);

    // The server carries on as normal.
    provider.script = async function* () {
      yield '- Fine.';
    };
    const { events } = await summarize();
    expect(names(events)).toEqual(['start', 'chunk', 'done']);
  });

  it('keeps the slot used when the reader leaves before any text arrives', async () => {
    provider.script = async function* ({ signal }) {
      await unlessAborted(new Promise(() => {}), signal);
      yield '- Never sent.';
    };

    const stream = await openSummary();
    expect((await stream.next()).event).toBe('start');
    stream.abort();

    await vi.waitFor(() => expect(provider.calls[0].signal.aborted).toBe(true));
    // Give a wrongful refund the chance to happen before checking.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await usedToday()).toBe(1);
  });

  it('lets only one of two simultaneous requests take the last slot', async () => {
    await AiUsage.create({ date: TODAY, count: 9 });
    const results = await Promise.all([summarize(), summarize()]);

    expect(results.map(({ response }) => response.status).sort()).toEqual([200, 429]);
    expect(provider.calls).toHaveLength(1);
    expect(await usedToday()).toBe(10);
  });

  it('never logs note contents or the prompt', async () => {
    const lines = [];
    for (const level of ['info', 'warn', 'error']) {
      vi.spyOn(logger, level).mockImplementation((...args) => lines.push(JSON.stringify(args)));
    }
    provider.script = async function* () {
      yield* [];
      throw new AiProviderError(AI_FAILURES.UNAVAILABLE, 'reset');
    };
    await summarize();

    expect(lines.join('')).toMatch(/Summary failed/);
    expect(lines.join('')).not.toMatch(/sounds|sisters|never instructions/);
  });
});

describe('GET /api/ai/usage', () => {
  it('reports today’s usage and that summaries are on', async () => {
    await AiUsage.create({ date: TODAY, count: 3 });
    const response = await request(app).get('/api/ai/usage');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      limit: 10,
      used: 3,
      remaining: 7,
      resetsAt: '2026-12-19T00:00:00.000Z',
      available: true,
      resetAllowed: false,
    });
  });
});

describe('resetting the daily limit, a testing aid', () => {
  const devApp = (nodeEnv) =>
    createApp({
      clientOrigin,
      nodeEnv,
      ai: { provider, usageReset: true, now: () => new Date(`${TODAY}T12:00:00Z`) },
    });

  it('makes today’s summaries available again, when allowed', async () => {
    await AiUsage.create([
      { date: TODAY, count: 10 },
      { date: '2026-12-17', count: 10 },
    ]);
    const app = devApp('development');
    expect((await request(app).get('/api/ai/usage')).body.data.resetAllowed).toBe(true);

    const response = await request(app).post('/api/ai/usage/reset');
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ used: 0, remaining: 10, resetAllowed: true });
    expect(await usedToday()).toBe(0);
    // Other days are left alone.
    expect((await AiUsage.findOne({ date: '2026-12-17' }).lean()).count).toBe(10);

    const { events } = await summarize();
    expect(names(events).at(-1)).toBe('done');
  });

  it('works when nothing has been used today', async () => {
    const response = await request(devApp('development')).post('/api/ai/usage/reset');
    expect(response.body.data).toMatchObject({ used: 0, remaining: 10 });
    expect(await AiUsage.countDocuments()).toBe(0);
  });

  it('does not exist unless allowed', async () => {
    await AiUsage.create({ date: TODAY, count: 10 });
    const response = await request(app).post('/api/ai/usage/reset');
    expect(response.status).toBe(404);
    expect((await request(app).get('/api/ai/usage')).body.data.resetAllowed).toBe(false);
    expect(await usedToday()).toBe(10);
  });

  it('never exists in production, even if asked for', async () => {
    await AiUsage.create({ date: TODAY, count: 10 });
    const production = devApp('production');
    expect((await request(production).post('/api/ai/usage/reset')).status).toBe(404);
    expect((await request(production).get('/api/ai/usage')).body.data.resetAllowed).toBe(false);
    expect(await usedToday()).toBe(10);
  });
});

describe('without a provider', () => {
  const offline = createApp({ clientOrigin, nodeEnv: 'production' });

  it('says summaries are unavailable, without using the quota', async () => {
    const response = await request(offline).post(`/api/books/${BOOK_ID}/summarize`);
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('AI_UNAVAILABLE');
    expect(await AiUsage.countDocuments()).toBe(0);

    const usage = await request(offline).get('/api/ai/usage');
    expect(usage.body.data).toMatchObject({ available: false, remaining: 10 });
  });
});

describe('the per-address rate limit', () => {
  it('tells readers apart behind a trusted proxy', async () => {
    const proxied = createApp({
      clientOrigin,
      nodeEnv: 'production',
      trustProxy: 1,
      ai: { provider },
    });
    const from = (ip) =>
      request(proxied).post(`/api/books/${EMPTY_BOOK_ID}/summarize`).set('X-Forwarded-For', ip);
    for (let i = 0; i < 5; i += 1) await from('203.0.113.1');
    expect((await from('203.0.113.1')).status).toBe(429);
    expect((await from('203.0.113.2')).status).toBe(422);
  });

  it('ignores X-Forwarded-For unless a proxy is trusted', async () => {
    const direct = createApp({ clientOrigin, nodeEnv: 'production', ai: { provider } });
    const from = (ip) =>
      request(direct).post(`/api/books/${EMPTY_BOOK_ID}/summarize`).set('X-Forwarded-For', ip);
    for (let i = 0; i < 5; i += 1) await from(`203.0.113.${i + 10}`);
    // A forged header cannot buy more requests.
    expect((await from('203.0.113.99')).status).toBe(429);
  });

  it('refuses a burst of requests', async () => {
    const limited = createApp({ clientOrigin, nodeEnv: 'production', ai: { provider } });
    const statuses = [];
    for (let i = 0; i < 6; i += 1) {
      statuses.push((await request(limited).post(`/api/books/${EMPTY_BOOK_ID}/summarize`)).status);
    }
    expect(statuses).toEqual([422, 422, 422, 422, 422, 429]);

    const response = await request(limited).post(`/api/books/${EMPTY_BOOK_ID}/summarize`);
    expect(response.body.error.code).toBe('RATE_LIMITED');
    expect(response.headers.ratelimit).toBeDefined();
  });
});

describe('with the Gemini provider over real HTTP', () => {
  let gemini;
  let geminiApp;
  let closedEarly;

  beforeAll(async () => {
    // Streams eight bullets in Gemini's format, slowly, and notes if the request is cancelled.
    gemini = http.createServer((req, res) => {
      req.resume();
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      let i = 0;
      res.on('close', () => {
        if (i < 8) closedEarly = true;
      });
      const timer = setInterval(() => {
        i += 1;
        const text = `${i > 1 ? '\n' : ''}- Point ${i}.`;
        res.write(
          `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })}\r\n\r\n`,
        );
        if (i === 8) {
          clearInterval(timer);
          res.end();
        }
      }, 20);
      res.on('close', () => clearInterval(timer));
    });
    gemini.listen(0, '127.0.0.1');
    await once(gemini, 'listening');
    geminiApp = createApp({
      clientOrigin,
      nodeEnv: 'production',
      ai: {
        provider: createGeminiProvider({
          apiKey: 'k',
          model: 'm',
          baseUrl: `http://127.0.0.1:${gemini.address().port}/v1beta`,
        }),
        now: () => new Date(`${TODAY}T12:00:00Z`),
      },
    });
  });
  afterAll(() => new Promise((resolve) => gemini.close(resolve)));

  it('completes after five bullets and cancels the rest of the generation', async () => {
    closedEarly = false;
    const response = await request(geminiApp).post(`/api/books/${BOOK_ID}/summarize`);
    const events = [];
    const parser = createSseParser(({ event, data }) =>
      events.push({ event, data: JSON.parse(data) }),
    );
    parser.push(response.text);
    parser.end();

    expect(names(events).at(-1)).toBe('done');
    expect(textOf(events).trim().split('\n')).toEqual([
      '- Point 1.',
      '- Point 2.',
      '- Point 3.',
      '- Point 4.',
      '- Point 5.',
    ]);
    await vi.waitFor(() => expect(closedEarly).toBe(true));
    expect(await usedToday()).toBe(1);
  });
});
