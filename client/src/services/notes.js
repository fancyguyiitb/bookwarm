import { request } from './api-client.js';

export function fetchNotes(bookId, { signal }) {
  return request(`/books/${bookId}/notes`, { signal });
}

export function createNote(bookId, { content, timestamp }) {
  return request(`/books/${bookId}/notes`, { method: 'POST', body: { content, timestamp } });
}

export function updateNote(id, { content }) {
  return request(`/notes/${id}`, { method: 'PUT', body: { content } });
}

export function deleteNote(id) {
  return request(`/notes/${id}`, { method: 'DELETE' });
}
