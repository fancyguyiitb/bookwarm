import { AiUsage } from './ai-usage.model.js';
import { Book } from './book.model.js';
import { Note } from './note.model.js';
import { PlaybackProgress } from './playback-progress.model.js';

export { AiUsage, Book, Note, PlaybackProgress };

/**
 * Creates missing collections and indexes. It never drops an index, and rejects if
 * existing data breaks a unique index.
 */
export async function ensureIndexes() {
  await Promise.all([AiUsage, Book, Note, PlaybackProgress].map((model) => model.createIndexes()));
}
