import { Book } from '../models/index.js';

const DUPLICATE_KEY = 11000;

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
