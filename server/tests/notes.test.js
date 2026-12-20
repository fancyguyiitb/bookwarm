import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { Book, Note } from '../src/models/index.js';
import { useTestDatabase } from './helpers/database.js';

const app = createApp({ clientOrigin: 'http://localhost:5173', nodeEnv: 'production' });

const BOOK_ID = '665000000000000000000001';
const OTHER_BOOK_ID = '665000000000000000000002';
const UNKNOWN_ID = '665000000000000000000099';
const notesUrl = `/api/books/${BOOK_ID}/notes`;
const body = { content: 'A fine opening.', timestamp: 125.5 };

const createNote = (data = {}) => Note.create({ bookId: BOOK_ID, ...body, ...data });
/** Every stored note, read without Mongoose so that nothing is hidden or converted. */
const storedNotes = () => Note.collection.find().sort({ _id: 1 }).toArray();

/** Expects a 400 that names exactly the given fields. */
function expectInvalid(response, ...fields) {
  expect(response.status).toBe(400);
  expect(response.body).toEqual({
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: fields.map((field) => ({ field, message: expect.any(String) })),
    },
  });
}

function expectNotFound(response, code, message) {
  expect(response.status).toBe(404);
  expect(response.body).toEqual({ error: { code, message } });
}

const invalidContent = [
  ['missing', undefined],
  ['null', null],
  ['empty', ''],
  ['whitespace-only', ' \n\t '],
  ['2,001 characters long', 'a'.repeat(2001)],
  ['a number', 42],
  ['an operator object', { $ne: '' }],
];
const protectedFields = {
  _id: UNKNOWN_ID,
  bookId: OTHER_BOOK_ID,
  createdAt: '2000-01-01T00:00:00.000Z',
  updatedAt: '2000-01-01T00:00:00.000Z',
  unexpected: true,
};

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

  describe('GET /api/books/:id/notes', () => {
    it('returns an empty array when the book has no notes', async () => {
      const response = await request(app).get(notesUrl);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ data: [] });
    });

    it('returns only the notes of that book, in full', async () => {
      const note = await createNote();
      await createNote({ bookId: OTHER_BOOK_ID, content: 'About another book' });
      await Note.collection.updateMany({}, { $set: { internalNote: 'private' } });

      const response = await request(app).get(notesUrl);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        data: [
          {
            _id: note.id,
            bookId: BOOK_ID,
            ...body,
            createdAt: note.createdAt.toISOString(),
            updatedAt: note.updatedAt.toISOString(),
          },
        ],
      });
    });

    it('sorts by timestamp, then by creation date, with notes without a time last', async () => {
      const at = (seconds) => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds));
      await createNote({ content: 'fifth', timestamp: null, createdAt: at(3) });
      await createNote({ content: 'third', timestamp: 30, createdAt: at(4) });
      await createNote({ content: 'fourth', timestamp: null, createdAt: at(0) });
      await createNote({ content: 'second', timestamp: 4, createdAt: at(2) });
      await createNote({ content: 'first', timestamp: 0, createdAt: at(5) });
      await createNote({ content: 'between', timestamp: 4, createdAt: at(2.5) });

      const response = await request(app).get(notesUrl);

      expect(response.body.data.map(({ content }) => content)).toEqual([
        'first',
        'second',
        'between',
        'third',
        'fourth',
        'fifth',
      ]);
    });

    it('rejects a malformed book ID', async () => {
      expectInvalid(await request(app).get('/api/books/nope/notes'), 'params.id');
    });

    it('returns 404 for an unknown book', async () => {
      const response = await request(app).get(`/api/books/${UNKNOWN_ID}/notes`);

      expectNotFound(response, 'BOOK_NOT_FOUND', 'Book not found');
    });
  });

  describe('POST /api/books/:id/notes', () => {
    it('creates a note with server-generated fields for the book in the URL', async () => {
      const startedAt = Date.now();

      const response = await request(app)
        .post(notesUrl)
        .send({ ...body, content: '  A fine opening.  ' });

      expect(response.status).toBe(201);
      const { data } = response.body;
      expect(data).toEqual({
        _id: expect.stringMatching(/^[0-9a-f]{24}$/),
        bookId: BOOK_ID,
        ...body,
        createdAt: expect.any(String),
        updatedAt: data.createdAt,
      });
      expect(Date.parse(data.createdAt)).toBeGreaterThanOrEqual(startedAt);
      expect((await request(app).get(notesUrl)).body.data).toEqual([data]);
    });

    it.each([
      ['exactly 2,000 characters', { content: 'a'.repeat(2000) }],
      ['2,000 characters once trimmed', { content: ` ${'a'.repeat(2000)} ` }],
      ['timestamp 0', { timestamp: 0 }],
      ['a null timestamp, for a note without a time', { timestamp: null }],
      ['text that looks like code', { content: '<b>$ne</b> — 日本語 🎉' }],
    ])('accepts %s', async (_label, data) => {
      const response = await request(app)
        .post(notesUrl)
        .send({ ...body, ...data });

      expect(response.status).toBe(201);
      const expected = { ...body, ...data };
      expect(response.body.data).toMatchObject({ ...expected, content: expected.content.trim() });
    });

    it.each(invalidContent)('rejects content that is %s', async (_label, content) => {
      const response = await request(app)
        .post(notesUrl)
        .send({ ...body, content });

      expectInvalid(response, 'body.content');
      expect(await storedNotes()).toEqual([]);
    });

    it('creates a note without a time when the timestamp is left out', async () => {
      const response = await request(app).post(notesUrl).send({ content: 'About the whole book' });

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        content: 'About the whole book',
        timestamp: null,
      });
      expect((await storedNotes())[0].timestamp).toBeNull();
    });

    it.each([
      ['negative', -0.1],
      ['a numeric string', '125.5'],
      ['a boolean', true],
      ['an array', [1]],
      ['an object', {}],
    ])('rejects a timestamp that is %s', async (_label, timestamp) => {
      const response = await request(app)
        .post(notesUrl)
        .send({ ...body, timestamp });

      expectInvalid(response, 'body.timestamp');
      expect(await storedNotes()).toEqual([]);
    });

    it('rejects a number too large to be finite', async () => {
      const response = await request(app)
        .post(notesUrl)
        .type('json')
        .send('{"content":"x","timestamp":1e999}');

      expectInvalid(response, 'body.timestamp');
    });

    it.each(Object.entries(protectedFields))('rejects a supplied %s', async (field, value) => {
      const response = await request(app)
        .post(notesUrl)
        .send({ ...body, [field]: value });

      expectInvalid(response, 'body');
      expect(response.body.error.details[0].message).toContain(`"${field}"`);
      expect(await storedNotes()).toEqual([]);
    });

    it.each(['{"content":', '{"content":"x","timestamp":NaN}'])(
      'rejects the malformed JSON %s',
      async (text) => {
        const response = await request(app).post(notesUrl).type('json').send(text);

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('MALFORMED_JSON');
      },
    );

    it('rejects a missing body', async () => {
      expectInvalid(await request(app).post(notesUrl), 'body');
    });

    it('rejects a malformed book ID', async () => {
      expectInvalid(await request(app).post('/api/books/nope/notes').send(body), 'params.id');
    });

    it('returns 404 for an unknown book and stores nothing', async () => {
      const response = await request(app).post(`/api/books/${UNKNOWN_ID}/notes`).send(body);

      expectNotFound(response, 'BOOK_NOT_FOUND', 'Book not found');
      expect(await storedNotes()).toEqual([]);
    });
  });

  describe('PUT /api/notes/:noteId', () => {
    it('changes only the content and updatedAt of that note', async () => {
      const past = new Date('2026-01-01T00:00:00.000Z');
      const note = await Note.create(
        [{ bookId: BOOK_ID, ...body, createdAt: past, updatedAt: past }],
        { timestamps: false },
      ).then(([created]) => created);
      const other = await createNote({ content: 'Untouched' });

      const response = await request(app)
        .put(`/api/notes/${note.id}`)
        .send({ content: '  Second thoughts.  ' });

      expect(response.status).toBe(200);
      const { updatedAt, ...rest } = response.body.data;
      expect(rest).toEqual({
        _id: note.id,
        bookId: BOOK_ID,
        content: 'Second thoughts.',
        timestamp: body.timestamp,
        createdAt: past.toISOString(),
      });
      expect(Date.parse(updatedAt)).toBeGreaterThan(past.getTime());
      expect(await storedNotes()).toEqual([
        { ...note.toObject(), content: 'Second thoughts.', updatedAt: new Date(updatedAt) },
        other.toObject(),
      ]);
    });

    it('accepts exactly 2,000 characters', async () => {
      const note = await createNote();

      const response = await request(app)
        .put(`/api/notes/${note.id}`)
        .send({ content: 'a'.repeat(2000) });

      expect(response.status).toBe(200);
    });

    it.each(invalidContent)('rejects content that is %s', async (_label, content) => {
      const note = await createNote();

      const response = await request(app).put(`/api/notes/${note.id}`).send({ content });

      expectInvalid(response, 'body.content');
      expect(await storedNotes()).toEqual([note.toObject()]);
    });

    it.each(Object.entries({ ...protectedFields, timestamp: 1, $set: { timestamp: 1 } }))(
      'rejects a change to %s',
      async (field, value) => {
        const note = await createNote();

        const response = await request(app)
          .put(`/api/notes/${note.id}`)
          .send({ content: 'Changed', [field]: value });

        expectInvalid(response, 'body');
        expect(await storedNotes()).toEqual([note.toObject()]);
      },
    );

    it('rejects malformed JSON', async () => {
      const response = await request(app).put(`/api/notes/${UNKNOWN_ID}`).type('json').send('{');

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('MALFORMED_JSON');
    });

    it('rejects a malformed note ID', async () => {
      expectInvalid(
        await request(app).put('/api/notes/nope').send({ content: 'x' }),
        'params.noteId',
      );
    });

    it('returns 404 for an unknown note and does not create it', async () => {
      const response = await request(app)
        .put(`/api/notes/${UNKNOWN_ID}`)
        .send({ content: 'Changed' });

      expectNotFound(response, 'NOTE_NOT_FOUND', 'Note not found');
      expect(await storedNotes()).toEqual([]);
    });
  });

  describe('DELETE /api/notes/:noteId', () => {
    it('deletes that note and no other', async () => {
      const note = await createNote();
      const others = [await createNote(), await createNote({ bookId: OTHER_BOOK_ID })];

      const response = await request(app).delete(`/api/notes/${note.id}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ data: { _id: note.id, deleted: true } });
      expect(await storedNotes()).toEqual(others.map((other) => other.toObject()));
    });

    it('rejects a malformed note ID and deletes nothing', async () => {
      await createNote();

      expectInvalid(await request(app).delete('/api/notes/nope'), 'params.noteId');
      expect(await storedNotes()).toHaveLength(1);
    });

    it('returns 404 for an unknown note', async () => {
      const response = await request(app).delete(`/api/notes/${UNKNOWN_ID}`);

      expectNotFound(response, 'NOTE_NOT_FOUND', 'Note not found');
    });
  });

  describe('concurrent requests', () => {
    const statuses = (responses) => responses.map(({ status }) => status).sort();

    it('store every note created at once, each under its own book', async () => {
      const responses = await Promise.all(
        Array.from({ length: 20 }, (_item, index) =>
          request(app)
            .post(`/api/books/${index % 2 ? OTHER_BOOK_ID : BOOK_ID}/notes`)
            .send({ content: `Note ${index}`, timestamp: index }),
        ),
      );

      expect(new Set(statuses(responses))).toEqual(new Set([201]));
      const { data } = (await request(app).get(notesUrl)).body;
      expect(data.map(({ timestamp }) => timestamp)).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18]);
      expect(await Note.countDocuments()).toBe(20);
    });

    it('leave one complete version after competing updates', async () => {
      const note = await createNote();
      const versions = Array.from({ length: 10 }, (_item, index) => `Version ${index}`);

      const responses = await Promise.all(
        versions.map((content) => request(app).put(`/api/notes/${note.id}`).send({ content })),
      );

      expect(responses.map(({ body: { data } }) => data.content)).toEqual(versions);
      const [stored] = await storedNotes();
      expect(versions).toContain(stored.content);
      expect(stored).toMatchObject({ timestamp: body.timestamp, createdAt: note.createdAt });
    });

    it('delete a note once and never bring it back', async () => {
      const note = await createNote();
      const url = `/api/notes/${note.id}`;

      const [first, second, update] = await Promise.all([
        request(app).delete(url),
        request(app).delete(url),
        request(app).put(url).send({ content: 'Changed' }),
      ]);

      expect(statuses([first, second])).toEqual([200, 404]);
      expect([200, 404]).toContain(update.status);
      expect(await storedNotes()).toEqual([]);
    });
  });

  describe.each([
    ['GET', notesUrl, undefined, 'find'],
    ['POST', notesUrl, body, 'create'],
    ['PUT', `/api/notes/${UNKNOWN_ID}`, { content: 'x' }, 'findByIdAndUpdate'],
    ['DELETE', `/api/notes/${UNKNOWN_ID}`, undefined, 'deleteOne'],
  ])('when the database call behind %s %s fails', (method, url, payload, modelMethod) => {
    it.each([
      [503, 'DATABASE_UNAVAILABLE', new mongoose.mongo.MongoNetworkError('10.0.0.1 closed')],
      [500, 'INTERNAL_ERROR', new Error('internal detail')],
    ])('returns %i without details', async (status, code, error) => {
      vi.spyOn(Note, modelMethod).mockImplementationOnce(() => {
        throw error;
      });

      const response = await request(app)[method.toLowerCase()](url).send(payload);

      expect(response.status).toBe(status);
      expect(response.body).toEqual({ error: { code, message: expect.any(String) } });
      expect(response.text).not.toMatch(/10\.0\.0\.1|internal detail/);
    });
  });
});

describe('without a database connection', () => {
  it.each([
    ['GET', notesUrl, undefined, 'find'],
    ['POST', notesUrl, body, 'create'],
    ['PUT', `/api/notes/${UNKNOWN_ID}`, { content: 'x' }, 'findByIdAndUpdate'],
    ['DELETE', `/api/notes/${UNKNOWN_ID}`, undefined, 'deleteOne'],
  ])('%s %s returns 503 at once', async (method, url, payload, modelMethod) => {
    const query = vi.spyOn(Note, modelMethod);

    const response = await request(app)[method.toLowerCase()](url).send(payload);

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('DATABASE_UNAVAILABLE');
    expect(query).not.toHaveBeenCalled();
  });
});
