import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { Book, PlaybackProgress } from '../src/models/index.js';
import { useTestDatabase } from './helpers/database.js';

const app = createApp({ clientOrigin: 'http://localhost:5173', nodeEnv: 'production' });

const BOOK_ID = '665000000000000000000001';
const OTHER_BOOK_ID = '665000000000000000000002';
const UNKNOWN_ID = '665000000000000000000099';
const urlOf = (id) => `/api/books/${id}/progress`;

const load = (id = BOOK_ID) => request(app).get(urlOf(id));
const save = (body, id = BOOK_ID) => request(app).put(urlOf(id)).send(body);
const shuffle = (items) =>
  items
    .map((item) => [Math.random(), item])
    .sort(([a], [b]) => a - b)
    .map(([, item]) => item);

function expectInvalid(response, ...fields) {
  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe('VALIDATION_ERROR');
  expect(response.body.error.details.map(({ field }) => field)).toEqual(fields);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('with a database', () => {
  useTestDatabase();

  beforeEach(() =>
    Book.insertMany([
      { _id: BOOK_ID, title: 'The Salt Cartographer', author: 'Maren Okafor' },
      { _id: OTHER_BOOK_ID, title: 'How Rivers Remember', author: 'Tomás Arriaga' },
    ]),
  );

  it('returns position 0 before anything is saved, and stores nothing', async () => {
    const response = await load();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: { bookId: BOOK_ID, position: 0, version: 0, updatedAt: null },
    });
    expect(await PlaybackProgress.countDocuments()).toBe(0);
  });

  it('saves a position and returns it afterwards', async () => {
    const response = await save({ position: 125.5 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: {
        bookId: BOOK_ID,
        position: 125.5,
        version: 1,
        updatedAt: expect.any(String),
        applied: true,
      },
    });
    const { applied, ...stored } = response.body.data;
    expect(applied).toBe(true);
    expect((await load()).body.data).toEqual(stored);
  });

  it('updates the same record, also when moving backwards', async () => {
    const first = await save({ position: 50 });
    await new Promise((resolve) => setTimeout(resolve, 5));

    const second = await save({ position: 10 });

    expect(second.body.data.position).toBe(10);
    expect(Date.parse(second.body.data.updatedAt)).toBeGreaterThan(
      Date.parse(first.body.data.updatedAt),
    );
    expect(await PlaybackProgress.countDocuments()).toBe(1);
  });

  it('keeps the books apart', async () => {
    await save({ position: 5 });
    await save({ position: 7 }, OTHER_BOOK_ID);

    expect((await load()).body.data.position).toBe(5);
    expect((await load(OTHER_BOOK_ID)).body.data.position).toBe(7);
  });

  it.each([
    ['missing', undefined],
    ['negative', -0.1],
    ['a numeric string', '12'],
    ['a boolean', true],
    ['NaN', NaN],
    ['Infinity', Infinity],
  ])('rejects a position that is %s', async (_label, position) => {
    expectInvalid(await save({ position }), 'body.position');
    expect(await PlaybackProgress.countDocuments()).toBe(0);
  });

  it('rejects a number too large to be finite', async () => {
    const response = await request(app).put(urlOf(BOOK_ID)).type('json').send('{"position":1e999}');

    expectInvalid(response, 'body.position');
  });

  it('rejects a position past the reported duration, but accepts the very end', async () => {
    expectInvalid(await save({ position: 10.1, duration: 10 }), 'body.position');
    expect((await save({ position: 10, duration: 10 })).status).toBe(200);
  });

  it.each([
    [{ position: 0, duration: 0 }, 'body.duration'],
    [{ version: 0 }, 'body.version'],
    [{ version: 1.5 }, 'body.version'],
    [{ bookId: OTHER_BOOK_ID }, 'body'],
  ])('rejects %j', async (extra, field) => {
    expectInvalid(await save({ position: 1, ...extra }), field);
  });

  it('rejects malformed book IDs', async () => {
    expectInvalid(await load('nope'), 'params.id');
    expectInvalid(await save({ position: 1 }, 'nope'), 'params.id');
  });

  it('returns 404 for unknown books and stores nothing', async () => {
    for (const response of [await load(UNKNOWN_ID), await save({ position: 1 }, UNKNOWN_ID)]) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('BOOK_NOT_FOUND');
    }
    expect(await PlaybackProgress.countDocuments()).toBe(0);
  });

  describe('versions', () => {
    it.each([1, 2])('ignore a save with version %i after version 2', async (version) => {
      await save({ position: 20, version: 2 });

      const late = await save({ position: 10, version });

      expect(late.status).toBe(200);
      expect(late.body.data).toMatchObject({ position: 20, version: 2, applied: false });
      expect((await load()).body.data.position).toBe(20);
    });

    it('keep the newest of many saves that arrive together in any order', async () => {
      const versions = shuffle(Array.from({ length: 20 }, (_item, index) => index + 1));

      const responses = await Promise.all(
        versions.map((version) => save({ position: version * 10, version })),
      );

      expect(responses.every(({ status }) => status === 200)).toBe(true);
      expect((await load()).body.data).toMatchObject({ position: 200, version: 20 });
      expect(await PlaybackProgress.countDocuments()).toBe(1);
    });
  });

  it('creates one record when saves without a version arrive together', async () => {
    const positions = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

    const responses = await Promise.all(positions.map((position) => save({ position })));

    expect(responses.every(({ status }) => status === 200)).toBe(true);
    expect(positions).toContain((await load()).body.data.position);
    expect(await PlaybackProgress.countDocuments()).toBe(1);
  });

  it.each([
    [503, 'DATABASE_UNAVAILABLE', new mongoose.mongo.MongoNetworkError('10.0.0.1 closed')],
    [500, 'INTERNAL_ERROR', new Error('internal detail')],
  ])('answers a failed save with %i and no details', async (status, code, error) => {
    vi.spyOn(PlaybackProgress, 'findOneAndUpdate').mockImplementationOnce(() => {
      throw error;
    });

    const response = await save({ position: 1 });

    expect(response.status).toBe(status);
    expect(response.body).toEqual({ error: { code, message: expect.any(String) } });
  });
});

it('returns 503 without a database connection', async () => {
  expect((await load()).status).toBe(503);
  expect((await save({ position: 1 })).status).toBe(503);
});
