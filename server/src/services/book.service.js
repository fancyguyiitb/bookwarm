import { bookExists, findBookById, findBooks } from '../repositories/book.repository.js';
import { AppError } from '../utils/app-error.js';

export const bookNotFound = () => new AppError(404, 'BOOK_NOT_FOUND', 'Book not found');

/** Lists every book, or only those in `category` when one is given. */
export function listBooks({ category } = {}) {
  return findBooks(category ? { category } : {});
}

export async function getBook(id) {
  const book = await findBookById(id);
  if (!book) throw bookNotFound();
  return book;
}

export async function assertBookExists(id) {
  if (!(await bookExists(id))) throw bookNotFound();
}
