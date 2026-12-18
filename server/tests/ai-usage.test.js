import { describe, expect, it } from 'vitest';
import { AiUsage } from '../src/models/index.js';
import { returnSlot, takeSlot } from '../src/repositories/ai-usage.repository.js';
import {
  DAILY_SUMMARY_LIMIT,
  getUsage,
  reserveSummary,
  utcDay,
} from '../src/services/ai-usage.service.js';
import { useTestDatabase } from './helpers/database.js';

const DAY = '2026-12-18';
const at = (time) => new Date(`${DAY}T${time}Z`);
const countOn = async (date = DAY) => (await AiUsage.findOne({ date }).lean())?.count;
const times = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));

useTestDatabase();

describe('the daily limit', () => {
  it('is 10 summaries', () => {
    expect(DAILY_SUMMARY_LIMIT).toBe(10);
  });

  it('starts a day with a full quota and no record', async () => {
    expect(await getUsage(at('09:00:00'))).toEqual({
      limit: 10,
      used: 0,
      remaining: 10,
      resetsAt: '2026-12-19T00:00:00.000Z',
    });
    expect(await AiUsage.countDocuments()).toBe(0);
  });

  it('creates the record with the first summary of the day', async () => {
    const reservation = await reserveSummary(at('00:00:00'));
    expect(reservation.usage).toMatchObject({ used: 1, remaining: 9 });
    expect(await AiUsage.find().select('-_id').lean()).toEqual([{ date: DAY, count: 1 }]);
  });

  it('allows the 10th summary and refuses the 11th with a 429', async () => {
    for (let i = 1; i <= 10; i += 1) {
      expect((await reserveSummary(at('12:00:00'))).usage.used).toBe(i);
    }
    const refused = reserveSummary(at('12:00:00'));
    await expect(refused).rejects.toMatchObject({ status: 429, code: 'QUOTA_EXHAUSTED' });
    expect(await countOn()).toBe(10);
    expect(await getUsage(at('23:59:59'))).toMatchObject({ used: 10, remaining: 0 });
  });

  it('gives a fresh quota at midnight UTC, whatever the local time zone', async () => {
    await AiUsage.create({ date: DAY, count: 10 });
    await expect(reserveSummary(at('23:59:59.999'))).rejects.toMatchObject({ status: 429 });

    const tomorrow = await reserveSummary(new Date('2026-12-19T00:00:00.000Z'));
    expect(tomorrow.usage).toMatchObject({ used: 1, remaining: 9 });
    expect(await countOn('2026-12-18')).toBe(10);
    expect(await countOn('2026-12-19')).toBe(1);
  });

  it('uses UTC dates', () => {
    // 11pm on the 18th in New York is already the 19th in UTC.
    expect(utcDay(new Date('2026-12-18T23:00:00-05:00'))).toBe('2026-12-19');
  });
});

describe('under concurrency', () => {
  it('never hands out more than 10 slots, when 50 requests race on an existing day', async () => {
    await AiUsage.create({ date: DAY, count: 3 });
    const results = await times(50, () => takeSlot(DAY, 10));

    expect(results.filter((count) => count !== null).sort((a, b) => a - b)).toEqual([
      4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(await countOn()).toBe(10);
  });

  it('handles the race to create the first record of a day', async () => {
    const results = await times(30, () => takeSlot(DAY, 10));

    expect(results.filter((count) => count !== null).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(await AiUsage.countDocuments({ date: DAY })).toBe(1);
    expect(await countOn()).toBe(10);
  });

  it('lets exactly one of two requests take the last slot', async () => {
    await AiUsage.create({ date: DAY, count: 9 });
    const outcomes = await Promise.allSettled([
      reserveSummary(at('10:00:00')),
      reserveSummary(at('10:00:00')),
    ]);

    expect(outcomes.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(outcomes.find(({ status }) => status === 'rejected').reason.code).toBe(
      'QUOTA_EXHAUSTED',
    );
    expect(await countOn()).toBe(10);
  });

  it('stays correct when reservations and refunds interleave', async () => {
    const reservations = (await times(10, () => reserveSummary(at('10:00:00')))).filter(Boolean);
    const [refunds, extra] = await Promise.all([
      Promise.all(reservations.slice(0, 4).map((r) => r.release())),
      Promise.allSettled(Array.from({ length: 8 }, () => reserveSummary(at('10:00:00')))),
    ]);

    expect(refunds).toEqual([true, true, true, true]);
    const granted = extra.filter(({ status }) => status === 'fulfilled').length;
    expect(granted).toBeLessThanOrEqual(4);
    expect(await countOn()).toBe(6 + granted);
  });
});

describe('giving a slot back', () => {
  it('returns the slot once, however often it is called', async () => {
    await AiUsage.create({ date: DAY, count: 4 });
    const reservation = await reserveSummary(at('08:00:00'));
    expect(await countOn()).toBe(5);

    const results = await Promise.all([
      reservation.release(),
      reservation.release(),
      reservation.release(),
    ]);
    expect(results).toEqual([true, false, false]);
    expect(await countOn()).toBe(4);
    expect(reservation.usage).toMatchObject({ used: 4, remaining: 6 });
  });

  it('leaves a successful summary counted', async () => {
    const reservation = await reserveSummary(at('08:00:00'));
    expect(reservation.usage.used).toBe(1);
    // Nothing calls release() for a summary that was delivered.
    expect(await countOn()).toBe(1);
  });

  it('never takes the count below zero', async () => {
    await AiUsage.create({ date: DAY, count: 0 });
    expect(await returnSlot(DAY)).toBeNull();
    expect(await returnSlot('2026-01-01')).toBeNull();
    expect(await countOn()).toBe(0);
    expect(await AiUsage.countDocuments()).toBe(1);
  });

  it('gives the slot back to the day it was taken from', async () => {
    const reservation = await reserveSummary(at('23:59:59'));
    await AiUsage.create({ date: '2026-12-19', count: 2 });

    await reservation.release();
    expect(await countOn('2026-12-18')).toBe(0);
    expect(await countOn('2026-12-19')).toBe(2);
  });
});
