import {
  findProgressByBook,
  replaceProgress,
  saveNewerProgress,
} from '../repositories/progress.repository.js';
import { assertBookExists } from './book.service.js';

const notStarted = (bookId) => ({ bookId, position: 0, version: 0, updatedAt: null });

export async function getProgress(bookId) {
  const [progress] = await Promise.all([findProgressByBook(bookId), assertBookExists(bookId)]);
  return progress ?? notStarted(bookId);
}

/**
 * Returns the stored progress, with `applied` telling whether this request changed it.
 * A versioned save that arrives after a newer one is ignored rather than treated as an
 * error. Without a version, the last request to arrive wins.
 */
export async function saveProgress(bookId, { position, version }) {
  // Upserts skip the model's own book check.
  await assertBookExists(bookId);

  const saved =
    version === undefined
      ? await replaceProgress(bookId, position)
      : await saveNewerProgress(bookId, position, version);
  if (saved) return { ...saved, applied: true };
  return { ...(await findProgressByBook(bookId)), applied: false };
}
