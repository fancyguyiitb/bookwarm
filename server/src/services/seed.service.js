import { getSeedBooks } from '../data/books.js';
import { insertBookIfMissing } from '../repositories/book.repository.js';

/** Adds the missing demo books. Safe to run repeatedly: it only ever inserts. */
export async function seedBooks({ videoUrl }) {
  const results = await Promise.all(getSeedBooks(videoUrl).map(insertBookIfMissing));
  const inserted = results.filter(Boolean).length;
  return { inserted, existing: results.length - inserted };
}
