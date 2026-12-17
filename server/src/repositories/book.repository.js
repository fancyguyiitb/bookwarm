import { Book } from '../models/index.js';

const DUPLICATE_KEY = 11000;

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

/**
 * Inserts a book unless one with the same ID, or the same title and author, is
 * already stored. Existing books are never modified. Returns whether it inserted.
 */
export async function insertBookIfMissing(data) {
  const book = new Book(data);
  // Update validators do not cover $setOnInsert, so validate the document first.
  await book.validate();
  const { _id, ...fields } = book.toObject();

  try {
    const result = await Book.updateOne({ _id }, { $setOnInsert: fields }, { upsert: true });
    return result.upsertedCount === 1;
  } catch (error) {
    // The title and author are taken, or another seed run inserted it first.
    if (error.code === DUPLICATE_KEY) return false;
    throw error;
  }
}
