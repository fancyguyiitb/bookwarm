import { ApiError, BASE_URL, request } from './api-client.js';
import { createSseParser } from '../utils/sse.js';

// Longer than the server's own limit, so the server normally reports a timeout first.
const STREAM_TIMEOUT_MS = 60_000;

/** A summary that stopped after streaming began. */
export class SummaryError extends ApiError {
  constructor(code, { refunded = false, usage } = {}) {
    super(200, code, 'The summary stopped early');
    this.name = 'SummaryError';
    this.refunded = refunded;
    this.usage = usage;
  }
}

export function getSummaryUsage({ signal } = {}) {
  return request('/ai/usage', { signal });
}

/** A testing aid that the server offers only outside production. */
export function resetSummaryUsage() {
  return request('/ai/usage/reset', { method: 'POST' });
}

function parseData(data) {
  try {
    return JSON.parse(data);
  } catch {
    return undefined;
  }
}

/**
 * Asks for a summary of a book's notes and reads the server-sent events as they arrive.
 * `onEvent(event, data)` gets `start`, then `chunk`s. Resolves with the `done` data, or
 * rejects with an ApiError (before streaming), a SummaryError (after), or the abort reason.
 */
export async function streamSummary(bookId, { signal, onEvent }) {
  const timeout = AbortSignal.timeout(STREAM_TIMEOUT_MS);
  const combined = AbortSignal.any([signal, timeout]);
  let response;
  try {
    response = await fetch(`${BASE_URL}/books/${bookId}/summarize`, {
      method: 'POST',
      signal: combined,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'No usable response from the server');
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const { code = 'UNKNOWN', message = 'Request failed' } = payload.error ?? {};
    throw new ApiError(response.status, code, message);
  }

  let result;
  const parser = createSseParser(({ event, data }) => {
    if (result) return;
    const payload = parseData(data);
    // A malformed or unknown event is skipped rather than trusted.
    if (payload === undefined) return;
    if (event === 'done') result = { done: payload };
    else if (event === 'error') result = { error: payload };
    else if (event === 'start' || (event === 'chunk' && typeof payload.text === 'string')) {
      onEvent(event, payload);
    }
  });

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  // Ends a pending read at once when cancelled or timed out.
  const stopReading = () => reader.cancel().catch(() => {});
  combined.addEventListener('abort', stopReading, { once: true });
  try {
    while (!result) {
      const { value, done } = await reader.read();
      if (done) break;
      parser.push(value);
    }
  } catch (error) {
    if (signal.aborted) throw error;
    if (timeout.aborted) throw new ApiError(0, 'AI_TIMEOUT', 'The summary took too long');
    throw new ApiError(0, 'STREAM_INTERRUPTED', 'The connection dropped');
  } finally {
    combined.removeEventListener('abort', stopReading);
    parser.end();
    // Releases the connection, whatever happened.
    reader.cancel().catch(() => {});
  }

  if (result?.error) {
    const { code = 'UNKNOWN', refunded, usage } = result.error;
    throw new SummaryError(code, { refunded, usage });
  }
  if (!result) {
    if (signal.aborted) throw signal.reason;
    if (timeout.aborted) throw new ApiError(0, 'AI_TIMEOUT', 'The summary took too long');
    throw new ApiError(0, 'STREAM_INTERRUPTED', 'The connection dropped');
  }
  return result.done;
}
