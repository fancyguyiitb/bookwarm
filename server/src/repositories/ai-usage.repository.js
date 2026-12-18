import { AiUsage } from '../models/index.js';

const DUPLICATE_KEY = 11000;

/** Returns how many summaries were used on `date`, 0 if none. */
export async function findUsageCount(date) {
  const usage = await AiUsage.findOne({ date }).select('count').lean();
  return usage?.count ?? 0;
}

/**
 * Takes one of `limit` slots for `date` in a single atomic operation, so concurrent
 * requests, from any number of API instances, can never take more than `limit`.
 * Returns the new count, or null when every slot is taken.
 *
 * The first request of a day creates the record through the upsert. If the record exists
 * but is full, the filter matches nothing, the upsert tries to insert a second record for
 * the same date, and the unique index rejects it. That rejection is also what a request
 * sees when it loses the race to create the record, so the increment is tried once more
 * without the upsert: it succeeds in the race, and finds nothing when the day is full.
 */
export async function takeSlot(date, limit) {
  const filter = { date, count: { $lt: limit } };
  const update = { $inc: { count: 1 } };
  // Without this, Mongoose adds `count: 0` on insert, which conflicts with the $inc.
  const options = { returnDocument: 'after', setDefaultsOnInsert: false, lean: true };
  try {
    const usage = await AiUsage.findOneAndUpdate(filter, update, { ...options, upsert: true });
    return usage.count;
  } catch (error) {
    if (error?.code !== DUPLICATE_KEY) throw error;
  }
  const usage = await AiUsage.findOneAndUpdate(filter, update, options);
  return usage?.count ?? null;
}

/** Sets the count for `date` back to 0. A testing aid; see the summary routes. */
export async function resetCount(date) {
  await AiUsage.updateOne({ date }, { $set: { count: 0 } });
}

/** Gives a slot back. Never takes the count below 0. Returns the new count, or null. */
export async function returnSlot(date) {
  const usage = await AiUsage.findOneAndUpdate(
    { date, count: { $gt: 0 } },
    { $inc: { count: -1 } },
    { returnDocument: 'after', lean: true },
  );
  return usage?.count ?? null;
}
