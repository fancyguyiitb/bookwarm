import { describe, expect, it, vi } from 'vitest';
import { AI_FAILURES, createAiProvider } from '../src/services/ai/ai.provider.js';
import { createGeminiProvider } from '../src/services/ai/gemini.provider.js';

const KEY = 'test-key-123';

function sseBody(...events) {
  const text = events
    .map((event) => `data: ${typeof event === 'string' ? event : JSON.stringify(event)}\r\n\r\n`)
    .join('');
  return new Response(text, { headers: { 'Content-Type': 'text/event-stream' } }).body;
}
const chunk = (text, finishReason) => ({
  candidates: [
    { content: { role: 'model', parts: [{ text }] }, ...(finishReason && { finishReason }) },
  ],
});

function providerWith(fetch) {
  return createGeminiProvider({ apiKey: KEY, model: 'gemini-test', fetch });
}
const call = (provider, signal) =>
  provider.streamText({ system: 'SYSTEM', prompt: 'NOTES', maxOutputTokens: 100, signal });

async function collect(iterable) {
  const out = [];
  for await (const piece of iterable) out.push(piece);
  return out;
}

describe('the Gemini provider', () => {
  it('sends the key in a header, and the instructions apart from the notes', async () => {
    const fetch = vi.fn(async () => new Response(sseBody(chunk('ok', 'STOP')), { status: 200 }));
    await collect(await call(providerWith(fetch)));

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:streamGenerateContent?alt=sse',
    );
    expect(url).not.toContain(KEY);
    expect(init.headers['x-goog-api-key']).toBe(KEY);
    expect(JSON.parse(init.body)).toEqual({
      systemInstruction: { parts: [{ text: 'SYSTEM' }] },
      contents: [{ role: 'user', parts: [{ text: 'NOTES' }] }],
      generationConfig: { maxOutputTokens: 100, temperature: 0.2, candidateCount: 1 },
    });
  });

  it('yields text as it streams, leaving out thoughts', async () => {
    const thought = { candidates: [{ content: { parts: [{ text: 'hmm', thought: true }] } }] };
    const fetch = async () =>
      new Response(sseBody(thought, chunk('- One'), chunk('\n- Two', 'STOP')), { status: 200 });
    expect(await collect(await call(providerWith(fetch)))).toEqual(['- One', '\n- Two']);
  });

  it('accepts an answer cut short by the token limit', async () => {
    const fetch = async () => new Response(sseBody(chunk('- One', 'MAX_TOKENS')), { status: 200 });
    expect(await collect(await call(providerWith(fetch)))).toEqual(['- One']);
  });

  it.each([
    [429, AI_FAILURES.RATE_LIMITED, 'RESOURCE_EXHAUSTED'],
    [503, AI_FAILURES.UNAVAILABLE, 'UNAVAILABLE'],
    [500, AI_FAILURES.UNAVAILABLE, 'INTERNAL'],
    [400, AI_FAILURES.REJECTED, 'INVALID_ARGUMENT'],
    [403, AI_FAILURES.REJECTED, 'PERMISSION_DENIED'],
    [404, AI_FAILURES.REJECTED, 'NOT_FOUND'],
  ])('turns HTTP %i into "%s", keeping only the status name', async (status, failure, name) => {
    const body = {
      error: { code: status, message: `secret detail about NOTES and ${KEY}`, status: name },
    };
    const fetch = async () => Response.json(body, { status });
    const error = await call(providerWith(fetch)).catch((caught) => caught);

    expect(error).toMatchObject({ name: 'AiProviderError', failure, status, providerStatus: name });
    expect(JSON.stringify({ ...error, message: error.message })).not.toMatch(
      /secret|NOTES|test-key/,
    );
  });

  it('reports a provider that cannot be reached', async () => {
    const fetch = async () => {
      throw new TypeError('fetch failed');
    };
    await expect(call(providerWith(fetch))).rejects.toMatchObject({
      failure: AI_FAILURES.UNAVAILABLE,
    });
  });

  it('reports a blocked prompt and an answer stopped for safety', async () => {
    const blocked = async () =>
      new Response(sseBody({ promptFeedback: { blockReason: 'SAFETY' } }), { status: 200 });
    await expect(collect(await call(providerWith(blocked)))).rejects.toMatchObject({
      failure: AI_FAILURES.BLOCKED,
      providerStatus: 'SAFETY',
    });

    const stopped = async () => new Response(sseBody(chunk('- Part', 'SAFETY')), { status: 200 });
    const pieces = [];
    const error = await (async () => {
      for await (const piece of await call(providerWith(stopped))) pieces.push(piece);
    })().catch((caught) => caught);
    expect(pieces).toEqual(['- Part']);
    expect(error.failure).toBe(AI_FAILURES.BLOCKED);
  });

  it('reports malformed data', async () => {
    const fetch = async () => new Response(sseBody('{not json'), { status: 200 });
    await expect(collect(await call(providerWith(fetch)))).rejects.toMatchObject({
      failure: AI_FAILURES.BAD_RESPONSE,
    });
  });

  it('reports a connection that drops midway', async () => {
    let reads = 0;
    const body = new ReadableStream({
      pull(controller) {
        reads += 1;
        if (reads === 1) {
          controller.enqueue(
            new TextEncoder().encode(`data: ${JSON.stringify(chunk('- One'))}\n\n`),
          );
        } else controller.error(new TypeError('terminated'));
      },
    });
    const fetch = async () => new Response(body, { status: 200 });
    const pieces = [];
    const error = await (async () => {
      for await (const piece of await call(providerWith(fetch))) pieces.push(piece);
    })().catch((caught) => caught);
    expect(pieces).toEqual(['- One']);
    expect(error.failure).toBe(AI_FAILURES.UNAVAILABLE);
  });

  it('cancels the request through its signal', async () => {
    const controller = new AbortController();
    const fetch = (_url, { signal }) =>
      new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason)),
      );
    const pending = call(providerWith(fetch), controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ failure: AI_FAILURES.ABORTED });
  });
});

describe('choosing a provider', () => {
  it('is off without a key', () => {
    expect(createAiProvider({ provider: 'gemini', apiKey: null, model: 'm' })).toBeNull();
  });

  it('builds Gemini with the configured model', () => {
    expect(createAiProvider({ provider: 'gemini', apiKey: 'k', model: 'm' })).toMatchObject({
      name: 'gemini',
      model: 'm',
    });
  });
});
