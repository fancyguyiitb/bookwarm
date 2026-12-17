import { Book } from '../models/index.js';
import { insertIfMissing } from './insert-if-missing.js';

// Listed explicitly so that a field added to the schema later is not exposed by accident.
const PUBLIC_FIELDS = 'title author description category coverImage videoUrl';

/** Matches the unique title and author index, so the order is always the same. */
export function findBooks(filter) {
  return Book.find(filter).select(PUBLIC_FIELDS).sort({ title: 1, author: 1 }).lean();
}

/** Resolves to null if no book has this ID. */
export function findBookById(id) {
  return Book.findById(id).select(PUBLIC_FIELDS).lean();
}

export async function bookExists(id) {
  return (await Book.exists({ _id: id })) !== null;
}

export const insertBookIfMissing = (data) => insertIfMissing(Book, data);
