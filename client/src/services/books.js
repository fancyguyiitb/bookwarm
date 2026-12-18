import { request } from './api-client.js';

let allBooks; // The list once it has loaded.
let pending; // The request in progress, shared by every caller.

/**
 * Every book, loaded once per visit and then served from memory. The catalogue is a
 * handful of books, so filtering in the browser is faster than asking the server each
 * time. A failed load is not kept, so the next call tries again.
 */
export function getAllBooks() {
  if (allBooks) return Promise.resolve(allBooks);
  pending ??= request('/books').then(
    (books) => {
      allBooks = books;
      pending = undefined;
      return books;
    },
    (error) => {
      pending = undefined;
      throw error;
    },
  );
  return pending;
}

/** The list if it has already loaded, so it can be shown without a loading state. */
export const peekAllBooks = () => allBooks;

/** Forgets the list, so the next call loads it again. */
export function clearBooksCache() {
  allBooks = undefined;
  pending = undefined;
}

export function fetchBook(id, { signal }) {
  return request(`/books/${encodeURIComponent(id)}`, { signal });
}
