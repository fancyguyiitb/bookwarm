export const BASE_URL =
  import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:4000/api' : '/api');
const TIMEOUT_MS = 15_000;

/** A failed request. `status` is 0 if no usable response arrived. */
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Sends a request and resolves to the `data` of the response. Rejects with an ApiError,
 * or with the abort reason if the caller cancelled through `signal`.
 */
export async function request(path, { method = 'GET', body, signal, keepalive } = {}) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      method,
      keepalive,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const payload = await response.json();
    if (!response.ok) {
      const { code = 'UNKNOWN', message = 'Request failed' } = payload.error ?? {};
      throw new ApiError(response.status, code, message);
    }
    return payload.data;
  } catch (error) {
    if (error instanceof ApiError || signal?.aborted) throw error;
    // Offline, refused, timed out, or a response that is not JSON.
    throw new ApiError(0, 'NETWORK_ERROR', 'No usable response from the server');
  }
}
