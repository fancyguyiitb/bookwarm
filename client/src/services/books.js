import { request } from './api-client.js';

export function fetchBooks({ category, signal }) {
  const query = category ? `?${new URLSearchParams({ category })}` : '';
  return request(`/books${query}`, { signal });
}

export function fetchBook(id, { signal }) {
  return request(`/books/${encodeURIComponent(id)}`, { signal });
}
