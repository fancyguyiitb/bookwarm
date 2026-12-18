import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bookPath, fail, makeNote, mockApi, renderApp, usageOf } from './helpers/app.jsx';
import ToastProvider from '../src/components/ui/ToastProvider.jsx';
import { useSummary } from '../src/hooks/use-summary.js';
import { createSseParser } from '../src/utils/sse.js';

const saved = [makeNote('a', 12, 'An early thought')];

/** A streamed response that the test feeds by hand, like a server writing events. */
function eventStream() {
  let controller;
  let cancelled = false;
  const body = new ReadableStream({
    start(c) {
      controller = c;
    },
    cancel() {
      cancelled = true;
    },
  });
  const encoder = new TextEncoder();
  return {
    response: {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/event-stream' }),
      body,
    },
    raw(text) {
      controller.enqueue(encoder.encode(text));
    },
    send(event, data) {
      this.raw(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    close() {
      controller.close();
    },
    get cancelled() {
      return cancelled;
    },
  };
}

const panel = () => screen.getByRole('region', { name: 'Summary' });
const inPanel = () => within(panel());
const button = (name) => inPanel().getByRole('button', { name });
const bullets = () =>
  inPanel()
    .queryAllByRole('listitem')
    .map((item) => item.textContent);
const summaryRequests = (api) => api.requests.filter(({ path }) => path.endsWith('/summarize'));

async function openBook({ notes = saved, usage } = {}) {
  const api = mockApi({ notes, usage });
  renderApp(bookPath);
  await screen.findByRole('heading', { name: 'Summary' });
  await waitFor(() =>
    expect(screen.queryByRole('status', { name: 'Loading notes' })).not.toBeInTheDocument(),
  );
  return api;
}

// Streams waiting to answer summary requests, in order, for each mocked API.
const queues = new WeakMap();

/** Starts a summary whose stream the test controls. */
async function startSummary(api, stream = eventStream()) {
  if (!queues.has(api)) {
    const queue = [];
    queues.set(api, queue);
    api.intercept('POST', '/summarize', () => queue.shift().response);
  }
  queues.get(api).push(stream);
  await userEvent.click(button(/^Summarise/));
  return stream;
}

describe('summarising notes', () => {
  it('shows how many summaries are left today', async () => {
    await openBook({ usage: usageOf(7) });
    expect(await inPanel().findByText('7 of 10 summaries left today')).toBeInTheDocument();
    expect(button('Summarise')).toBeEnabled();
  });

  it('shows the bullet points as they stream in, then the finished summary', async () => {
    const api = await openBook({ usage: usageOf(7) });
    const stream = await startSummary(api);

    // Waiting for the first words: a loading state, and a way to stop.
    expect(inPanel().getByText('Reading your notes…')).toBeInTheDocument();
    expect(button('Stop')).toBeInTheDocument();
    expect(inPanel().queryByRole('button', { name: /^Summarise/ })).not.toBeInTheDocument();

    stream.send('start', { includedNotes: 1, totalNotes: 1, usage: usageOf(6) });
    stream.send('chunk', { text: '- The inn is introduced' });
    await waitFor(() => expect(bullets()).toEqual(['The inn is introduced']));
    expect(inPanel().getByText('6 of 10 summaries left today')).toBeInTheDocument();

    stream.send('chunk', { text: ' by sound.\n- The sisters disagree.' });
    await waitFor(() =>
      expect(bullets()).toEqual(['The inn is introduced by sound.', 'The sisters disagree.']),
    );

    stream.send('done', { usage: usageOf(6) });
    stream.close();
    expect(await inPanel().findByRole('button', { name: 'Summarise again' })).toBeInTheDocument();
    expect(bullets()).toEqual(['The inn is introduced by sound.', 'The sisters disagree.']);
    expect(inPanel().getByText('Summary ready.')).toBeInTheDocument();
    expect(inPanel().getByText(/Written by AI/)).toBeInTheDocument();
    expect(summaryRequests(api)).toHaveLength(1);
  });

  it('puts events back together when the network splits them', async () => {
    const api = await openBook();
    const stream = await startSummary(api);
    const text =
      'event: start\r\ndata: {"includedNotes":1,"totalNotes":1}\r\n\r\n' +
      'event: chunk\r\ndata: {"text":"- Café ✓ noted"}\r\n\r\n' +
      'event: done\r\ndata: {}\r\n\r\n';
    for (const character of text) stream.raw(character);
    stream.close();

    await waitFor(() => expect(bullets()).toEqual(['Café ✓ noted']));
    expect(await inPanel().findByRole('button', { name: 'Summarise again' })).toBeInTheDocument();
  });

  it('skips malformed events', async () => {
    const api = await openBook();
    const stream = await startSummary(api);
    stream.send('start', { includedNotes: 1, totalNotes: 1 });
    stream.raw('event: chunk\ndata: {not json\n\n');
    stream.send('chunk', { notText: 1 });
    stream.send('mystery', { text: 'ignored' });
    stream.send('chunk', { text: '- Kept' });
    stream.send('done', {});
    stream.close();

    await waitFor(() => expect(bullets()).toEqual(['Kept']));
  });

  it('shows at most five bullet points, without markdown', async () => {
    const api = await openBook();
    const stream = await startSummary(api);
    stream.send('chunk', { text: '- **One**\n- Two\n- Three\n- Four\n- Five\n- Six' });
    stream.send('done', {});
    stream.close();

    await waitFor(() => expect(bullets()).toEqual(['One', 'Two', 'Three', 'Four', 'Five']));
  });

  it('shows a reply that the notes are too thin as a sentence', async () => {
    const api = await openBook();
    const stream = await startSummary(api);
    stream.send('chunk', { text: 'The notes don’t say enough to summarise yet.' });
    stream.send('done', {});
    stream.close();

    expect(
      await inPanel().findByText('The notes don’t say enough to summarise yet.'),
    ).toBeVisible();
    expect(bullets()).toEqual([]);
  });
});

describe('when summarising is not possible', () => {
  it('asks for a note first when there are none', async () => {
    await openBook({ notes: [] });
    expect(inPanel().getByText('Add a note to summarise your notes.')).toBeInTheDocument();
    expect(button('Summarise')).toBeDisabled();
  });

  it('explains a book without notes on the server', async () => {
    const api = await openBook();
    api.intercept('POST', '/summarize', () => ({
      ok: false,
      status: 422,
      json: async () => ({ error: { code: 'NO_NOTES', message: 'internal detail' } }),
    }));
    await userEvent.click(button('Summarise'));

    const message = 'Add a note first. Summaries are made from your notes.';
    expect(await inPanel().findByText(message)).toBeInTheDocument();
    expect(screen.getAllByText(message)).toHaveLength(2); // In the panel and in a toast.
    expect(inPanel().queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('internal detail');
  });

  it('disables the button once today’s summaries are used up', async () => {
    await openBook({ usage: usageOf(0) });
    expect(await inPanel().findByText(/^No summaries left today\. More at /)).toBeInTheDocument();
    expect(button('Summarise')).toBeDisabled();
  });

  it('explains a quota that ran out meanwhile, without offering a retry', async () => {
    const api = await openBook({ usage: usageOf(1) });
    api.intercept('POST', '/summarize', () => ({
      ok: false,
      status: 429,
      json: async () => ({ error: { code: 'QUOTA_EXHAUSTED', message: 'x' } }),
    }));
    api.intercept('GET', '/ai/usage', () => ({
      ok: true,
      status: 200,
      json: async () => ({ data: usageOf(0) }),
    }));
    await userEvent.click(button('Summarise'));

    expect(await inPanel().findByText(/^Today’s summaries are used up\. More at /)).toBeVisible();
    expect(await inPanel().findByText(/^No summaries left today/)).toBeVisible();
    expect(button('Summarise')).toBeDisabled();
    expect(inPanel().queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('says when summaries are switched off', async () => {
    await openBook({ usage: usageOf(10, { available: false }) });
    expect(await inPanel().findByText('Summaries aren’t available right now.')).toBeVisible();
    expect(button('Summarise')).toBeDisabled();
  });
});

describe('resetting the daily limit, a testing aid', () => {
  it('is hidden unless the server allows it', async () => {
    await openBook({ usage: usageOf(0) });
    await inPanel().findByText(/^No summaries left today/);
    expect(
      inPanel().queryByRole('button', { name: 'Reset today’s limit' }),
    ).not.toBeInTheDocument();
  });

  it('makes today’s summaries available again', async () => {
    const api = await openBook({ usage: usageOf(0, { resetAllowed: true }) });
    await inPanel().findByText(/^No summaries left today/);
    expect(button('Summarise')).toBeDisabled();

    await userEvent.click(button('Reset today’s limit'));

    expect(await inPanel().findByText('10 of 10 summaries left today')).toBeInTheDocument();
    expect(button('Summarise')).toBeEnabled();
    expect(screen.getByText('Today’s summary limit was reset.')).toBeInTheDocument();
    expect(
      api.requests.some(
        ({ method, path }) => method === 'POST' && path.endsWith('/ai/usage/reset'),
      ),
    ).toBe(true);
  });

  it('clears a "used up" message', async () => {
    const api = await openBook({ usage: usageOf(1, { resetAllowed: true }) });
    const quotaError = api.intercept('POST', '/summarize', () => ({
      ok: false,
      status: 429,
      json: async () => ({ error: { code: 'QUOTA_EXHAUSTED', message: 'x' } }),
    }));
    await userEvent.click(button('Summarise'));
    await inPanel().findByText(/^Today’s summaries are used up/);
    quotaError();

    await userEvent.click(button('Reset today’s limit'));
    await inPanel().findByText('10 of 10 summaries left today');
    expect(inPanel().queryByText(/^Today’s summaries are used up/)).not.toBeInTheDocument();
  });

  it('explains a reset that failed', async () => {
    const api = await openBook({ usage: usageOf(0, { resetAllowed: true }) });
    api.intercept('POST', '/ai/usage/reset', () => fail(404));
    await userEvent.click(await inPanel().findByRole('button', { name: 'Reset today’s limit' }));
    expect(await screen.findByText(/^The limit wasn’t reset\./)).toBeInTheDocument();
    expect(button('Summarise')).toBeDisabled();
  });
});

describe('failures', () => {
  it('explains a provider failure, and can try again', async () => {
    const api = await openBook();
    const first = await startSummary(api);
    first.send('start', { includedNotes: 1, totalNotes: 1 });
    first.send('error', {
      code: 'AI_PROVIDER_ERROR',
      message: 'x',
      refunded: true,
      usage: usageOf(10),
    });
    first.close();

    expect(await inPanel().findByText('The summary couldn’t be written. Try again.')).toBeVisible();
    expect(screen.getAllByText('The summary couldn’t be written. Try again.')).toHaveLength(2);

    const second = eventStream();
    queues.get(api).push(second);
    await userEvent.click(button('Try again'));
    second.send('chunk', { text: '- Worked this time' });
    second.send('done', {});
    second.close();

    await waitFor(() => expect(bullets()).toEqual(['Worked this time']));
    expect(inPanel().queryByText(/couldn’t be written/)).not.toBeInTheDocument();
    expect(summaryRequests(api)).toHaveLength(2);
  });

  it('keeps the last summary when a new attempt fails', async () => {
    const api = await openBook();
    const first = await startSummary(api);
    first.send('chunk', { text: '- The good summary' });
    first.send('done', {});
    first.close();
    await waitFor(() => expect(bullets()).toEqual(['The good summary']));

    const second = await startSummary(api);
    second.send('chunk', { text: '- Half of a new' });
    await waitFor(() => expect(bullets()).toEqual(['Half of a new']));
    second.send('error', { code: 'AI_TIMEOUT', message: 'x', refunded: false });
    second.close();

    expect(await inPanel().findByText('The summary took too long. Try again.')).toBeVisible();
    expect(bullets()).toEqual(['The good summary']);
    expect(inPanel().queryByText('Incomplete summary')).not.toBeInTheDocument();
  });

  it('shows what arrived, marked incomplete, when there was no earlier summary', async () => {
    const api = await openBook();
    const stream = await startSummary(api);
    stream.send('chunk', { text: '- Only part' });
    await waitFor(() => expect(bullets()).toEqual(['Only part']));
    stream.close();

    expect(await inPanel().findByText('The connection dropped. Try again.')).toBeVisible();
    expect(inPanel().getByText('Incomplete summary')).toBeVisible();
    expect(bullets()).toEqual(['Only part']);
  });

  it('explains a server that can’t be reached', async () => {
    const api = await openBook();
    api.intercept('POST', '/summarize', () => Promise.reject(new TypeError('Failed to fetch')));
    await userEvent.click(button('Summarise'));
    expect(
      await inPanel().findByText('The server can’t be reached. Check your connection.'),
    ).toBeVisible();
    expect(button('Try again')).toBeEnabled();
  });

  it('explains a server error without its details', async () => {
    const api = await openBook();
    api.intercept('POST', '/summarize', () => fail(503));
    await userEvent.click(button('Summarise'));
    expect(await inPanel().findByText('The summary couldn’t be written. Try again.')).toBeVisible();
    expect(document.body).not.toHaveTextContent('internal detail');
  });
});

describe('cancelling', () => {
  it('stops a summary, closes the stream and keeps the earlier summary', async () => {
    const api = await openBook({ usage: usageOf(8) });
    const first = await startSummary(api);
    first.send('chunk', { text: '- Earlier' });
    first.send('done', {});
    first.close();
    await waitFor(() => expect(bullets()).toEqual(['Earlier']));

    const second = await startSummary(api);
    second.send('chunk', { text: '- Abandoned' });
    await waitFor(() => expect(bullets()).toEqual(['Abandoned']));
    const usageRequests = api.requests.filter(({ path }) => path.endsWith('/ai/usage')).length;
    await userEvent.click(button('Stop'));

    await waitFor(() => expect(second.cancelled).toBe(true));
    expect(bullets()).toEqual(['Earlier']);
    expect(button('Summarise again')).toBeEnabled();
    expect(screen.queryByText(/couldn’t|dropped/)).not.toBeInTheDocument();
    // A stopped summary may still count, so the count is checked again.
    await waitFor(() =>
      expect(api.requests.filter(({ path }) => path.endsWith('/ai/usage')).length).toBe(
        usageRequests + 1,
      ),
    );
  });

  it('cancels a running summary when leaving the book', async () => {
    const api = await openBook();
    const stream = await startSummary(api);
    stream.send('chunk', { text: '- Going' });
    await waitFor(() => expect(bullets()).toEqual(['Going']));

    await userEvent.click(screen.getByRole('link', { name: /Back to the library/ }));
    await waitFor(() => expect(stream.cancelled).toBe(true));
  });

  it('allows only one summary at a time', async () => {
    const api = await openBook();
    const stream = await startSummary(api);
    // The only way to start another is gone until this one ends.
    expect(
      inPanel().queryByRole('button', { name: /^Summarise|Try again/ }),
    ).not.toBeInTheDocument();
    stream.send('done', {});
    stream.close();
    expect(summaryRequests(api)).toHaveLength(1);
  });
});

describe('the summary hook', () => {
  it('ignores a second request while one is running', async () => {
    const api = mockApi();
    const stream = eventStream();
    api.intercept('POST', '/summarize', () => stream.response);
    const { result } = renderHook(() => useSummary('665000000000000000000001'), {
      wrapper: ToastProvider,
    });

    let first;
    act(() => {
      first = result.current.summarize();
      result.current.summarize();
      result.current.summarize();
    });
    stream.send('chunk', { text: '- One' });
    stream.send('done', {});
    stream.close();
    await act(() => first);

    expect(summaryRequests(api)).toHaveLength(1);
    expect(result.current.summary.text).toBe('- One');
  });
});

describe('the SSE parser', () => {
  function parse(...chunks) {
    const events = [];
    const parser = createSseParser((event) => events.push(event));
    chunks.forEach((chunk) => parser.push(chunk));
    parser.end();
    return events;
  }

  it('handles every split, line ending and multi-line data', () => {
    const text = 'event: a\r\ndata: 1\r\ndata: 2\r\n\r\n: comment\rdata: 3\r\r';
    const expected = [
      { event: 'a', data: '1\n2' },
      { event: 'message', data: '3' },
    ];
    for (let size = 1; size <= text.length; size += 1) {
      expect(parse(...text.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g')))).toEqual(expected);
    }
  });

  it('drops an event cut off at the end of the stream', () => {
    expect(parse('data: whole\n\ndata: cut')).toEqual([{ event: 'message', data: 'whole' }]);
  });
});
