import { ApiError, BASE_URL } from './api-client.js';

// The file is far larger than a JSON response, so it gets longer than a JSON request.
const TIMEOUT_MS = 30_000;

/**
 * Downloads a book's reading copy and resolves to its bytes. Rejects with an ApiError,
 * or with the abort reason if the caller cancelled through `signal`.
 */
export async function fetchBookPdf(bookId, { signal }) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response;
  try {
    response = await fetch(`${BASE_URL}/books/${encodeURIComponent(bookId)}/pdf`, {
      method: 'GET',
      signal: AbortSignal.any([signal, timeout]),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'No usable response from the server');
  }

  if (!response.ok) {
    // Failures come back as the API's usual JSON error, when there is one.
    const payload = await response.json().catch(() => ({}));
    const { code = 'UNKNOWN', message = 'Request failed' } = payload.error ?? {};
    throw new ApiError(response.status, code, message);
  }
  try {
    return await response.arrayBuffer();
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'The book stopped downloading');
  }
}
