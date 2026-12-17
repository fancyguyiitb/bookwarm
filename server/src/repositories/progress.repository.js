import { PlaybackProgress } from '../models/index.js';
import { DUPLICATE_KEY } from './insert-if-missing.js';

const PUBLIC_FIELDS = '-_id bookId position version updatedAt';

/** Resolves to null if nothing has been saved for this book. */
export function findProgressByBook(bookId) {
  return PlaybackProgress.findOne({ bookId }).select(PUBLIC_FIELDS).lean();
}

function update(filter, changes, { upsert }) {
  return PlaybackProgress.findOneAndUpdate(filter, changes, { upsert, returnDocument: 'after' })
    .select(PUBLIC_FIELDS)
    .lean();
}

/** Saves the position whatever is stored, and moves the stored version on by one. */
export async function replaceProgress(bookId, position) {
  const changes = { $set: { position }, $inc: { version: 1 } };
  try {
    return await update({ bookId }, changes, { upsert: true });
  } catch (error) {
    // A concurrent request created the record first, so there is one to update now.
    if (error.code !== DUPLICATE_KEY) throw error;
    return update({ bookId }, changes, { upsert: false });
  }
}

/**
 * Saves the position only if `version` is higher than the stored one, in a single
 * atomic operation. Returns null if an equal or newer version is already stored.
 */
export async function saveNewerProgress(bookId, position, version) {
  const filter = { bookId, version: { $not: { $gte: version } } };
  const changes = { $set: { position, version } };
  try {
    return await update(filter, changes, { upsert: true });
  } catch (error) {
    // The filter matched nothing and the unique bookId index refused a second record.
    // Either the stored version is newer, or a concurrent request created the record a
    // moment ago with an older one. Trying again without inserting settles which.
    if (error.code !== DUPLICATE_KEY) throw error;
    return update(filter, changes, { upsert: false });
  }
}
