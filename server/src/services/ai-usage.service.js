import {
  findUsageCount,
  resetCount,
  returnSlot,
  takeSlot,
} from '../repositories/ai-usage.repository.js';
import { AppError } from '../utils/app-error.js';
import { logger } from '../utils/logger.js';

/** The assignment's limit: summaries per UTC day, for the whole application. */
export const DAILY_SUMMARY_LIMIT = 10;

/** The UTC calendar day of `date`, as YYYY-MM-DD. */
export const utcDay = (date) => date.toISOString().slice(0, 10);

function nextUtcMidnight(date) {
  const next = new Date(date);
  next.setUTCHours(24, 0, 0, 0);
  return next;
}

export function describeUsage(count, date, limit = DAILY_SUMMARY_LIMIT) {
  const used = Math.min(count, limit);
  return {
    limit,
    used,
    remaining: limit - used,
    resetsAt: nextUtcMidnight(`${date}T00:00:00.000Z`).toISOString(),
  };
}

export async function getUsage(now = new Date(), limit = DAILY_SUMMARY_LIMIT) {
  const date = utcDay(now);
  return describeUsage(await findUsageCount(date), date, limit);
}

/** Makes all of today's summaries available again. Summaries still running may give back a slot later; the count never goes below 0. */
export async function resetUsage(now = new Date(), limit = DAILY_SUMMARY_LIMIT) {
  const date = utcDay(now);
  await resetCount(date);
  return describeUsage(0, date, limit);
}

export function quotaExhausted() {
  return new AppError(
    429,
    'QUOTA_EXHAUSTED',
    'The daily summary limit has been reached. It resets at midnight UTC.',
  );
}

/**
 * Takes one slot for today, or throws a 429. The returned reservation can be given back
 * once with `release()`; later calls do nothing. A slot is always given back to the day it
 * was taken from, even if midnight passes meanwhile.
 */
export async function reserveSummary(now = new Date(), limit = DAILY_SUMMARY_LIMIT) {
  const date = utcDay(now);
  const count = await takeSlot(date, limit);
  if (count === null) throw quotaExhausted();

  let usage = describeUsage(count, date, limit);
  let released = false;
  return {
    date,
    get usage() {
      return usage;
    },
    /** Returns whether this call gave the slot back. Never throws. */
    async release() {
      if (released) return false;
      released = true;
      try {
        const after = await returnSlot(date);
        if (after !== null) usage = describeUsage(after, date, limit);
        return after !== null;
      } catch (err) {
        // The slot stays used: the count can only end up too high, never above the limit.
        logger.error({ err, date }, 'Could not give back a summary slot');
        return false;
      }
    },
  };
}
