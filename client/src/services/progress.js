import { request } from './api-client.js';

export function fetchProgress(bookId, { signal }) {
  return request(`/books/${bookId}/progress`, { signal });
}

/** `keepalive` lets the request finish after the page has been closed. */
export function saveProgress(bookId, { position, duration, version }, { keepalive } = {}) {
  return request(`/books/${bookId}/progress`, {
    method: 'PUT',
    body: { position, duration, version },
    keepalive,
  });
}
