import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { Book } from '../src/models/index.js';
import { SAMPLE_BOOK_PDF } from '../src/services/book.service.js';
import { useTestDatabase } from './helpers/database.js';

const app = createApp({ clientOrigin: 'http://localhost:5173', nodeEnv: 'production' });

// Stored out of title order, to show that the API does the sorting.
const books = [
  ['The Salt Cartographer', 'Fiction'],
  ['How Rivers Remember', 'Nonfiction'],
  ['Nine Winters in Halvorsen', 'Fiction'],
  ['The Attention Garden', 'Nonfiction'],
  ['The Clockmaker of Lantern Street', 'Fiction'],
].map(([title, category], index) => ({
  _id: `66500000000000000000000${index + 1}`,
  title,
  author: `Author ${index + 1}`,
  description: `About ${title}`,
  category,
  coverImage: `https://example.com/${index + 1}.png`,
  videoUrl: `https://example.com/${index + 1}.mp4`,
}));
const UNKNOWN_ID = '665000000000000000000099';

const titlesOf = (response) => response.body.data.map(({ title }) => title);

const unavailable = {
  error: {
    code: 'DATABASE_UNAVAILABLE',
    message: 'The service is temporarily unavailable',
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('with a database', () => {
  useTestDatabase();

  describe('GET /api/books', () => {
    it('returns an empty array when there are no books', async () => {
      for (const path of ['/api/books', '/api/books?category=Fiction']) {
        const response = await request(app).get(path);

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ data: [] });
      }
    });

    describe('with five books stored', () => {
      beforeEach(() => Book.insertMany(books));

      it('returns every book in full, sorted by title', async () => {
        const response = await request(app).get('/api/books');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toMatch(/application\/json/);
        expect(response.body).toEqual({
          data: books.toSorted((a, b) => a.title.localeCompare(b.title)),
        });
      });

      it.each([
        [
          'Fiction',
          [
            'Nine Winters in Halvorsen',
            'The Clockmaker of Lantern Street',
            'The Salt Cartographer',
          ],
        ],
        ['Nonfiction', ['How Rivers Remember', 'The Attention Garden']],
      ])('filters by %s', async (category, titles) => {
        const response = await request(app).get('/api/books').query({ category });

        expect(response.status).toBe(200);
        expect(titlesOf(response)).toEqual(titles);
      });

      it.each([
        'category=Poetry',
        'category=fiction',
        'category=',
        'category=Fiction&category=Nonfiction',
      ])('rejects ?%s without querying', async (query) => {
        const find = vi.spyOn(Book, 'find');

        const response = await request(app).get(`/api/books?${query}`);

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: [{ field: 'query.category', message: 'Must be one of: Fiction, Nonfiction' }],
          },
        });
        expect(find).not.toHaveBeenCalled();
      });

      it('never treats the query string as MongoDB operators', async () => {
        const response = await request(app).get('/api/books?category[$ne]=Fiction');

        // The parameter is unknown rather than a filter, so it has no effect.
        expect(titlesOf(response)).toHaveLength(5);
      });

      it('leaves out stored fields that are not part of the API', async () => {
        await Book.collection.updateMany({}, { $set: { __v: 0, internalNote: 'private' } });

        const list = await request(app).get('/api/books');
        const single = await request(app).get(`/api/books/${books[0]._id}`);

        expect(list.text + single.text).not.toMatch(/__v|internalNote/);
      });
    });
  });

  describe('GET /api/books/:id', () => {
    beforeEach(() => Book.insertMany(books));

    it('returns the requested book in full', async () => {
      const response = await request(app).get(`/api/books/${books[2]._id}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ data: books[2] });
    });

    it.each(['not-an-id', '123', `${UNKNOWN_ID}0`, 'twelve-bytes', '%7B%22$ne%22:1%7D'])(
      'rejects the malformed ID %s without querying',
      async (id) => {
        const findById = vi.spyOn(Book, 'findById');

        const response = await request(app).get(`/api/books/${id}`);

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: [{ field: 'params.id', message: 'Must be a valid ID' }],
          },
        });
        expect(findById).not.toHaveBeenCalled();
      },
    );

    it('returns 404 for a valid ID that matches no book', async () => {
      const response = await request(app).get(`/api/books/${UNKNOWN_ID}`);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: { code: 'BOOK_NOT_FOUND', message: 'Book not found' },
      });
    });
  });

  describe.each([
    ['/api/books', 'find'],
    [`/api/books/${UNKNOWN_ID}`, 'findById'],
  ])('when the query behind %s fails', (path, method) => {
    const failWith = (error) =>
      vi.spyOn(Book, method).mockImplementation(() => {
        throw error;
      });

    it('returns 503 if the connection dropped', async () => {
      failWith(new mongoose.mongo.MongoNetworkError('connection to 10.0.0.1 closed'));

      const response = await request(app).get(path);

      expect(response.status).toBe(503);
      expect(response.body).toEqual(unavailable);
    });

    it('returns 500 without details for anything unexpected', async () => {
      failWith(new Error('internal detail'));

      const response = await request(app).get(path);

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
      });
    });
  });

  describe('GET /api/books/:id/pdf', () => {
    const pdfUrl = (id) => `/api/books/${id}/pdf`;
    /** Collects the raw bytes: supertest only parses text and JSON bodies by itself. */
    const getPdf = (id) =>
      request(app)
        .get(pdfUrl(id))
        .buffer(true)
        .parse((res, done) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        });

    beforeEach(() => Book.insertMany(books));

    it('sends the sample PDF, the same file for every book', async () => {
      const onDisk = await readFile(SAMPLE_BOOK_PDF);

      for (const { _id } of books.slice(0, 2)) {
        const response = await getPdf(_id);

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toBe('application/pdf');
        expect(response.headers['content-disposition']).toBe('inline; filename="sample-book.pdf"');
        expect(response.headers['cache-control']).toBe('public, max-age=86400');
        expect(response.body.subarray(0, 5).toString()).toBe('%PDF-');
        expect(response.body.equals(onDisk)).toBe(true);
      }
    });

    it('answers 304 when the browser already has the file', async () => {
      const first = await getPdf(books[0]._id);
      expect(first.headers.etag).toBeTruthy();

      const again = await request(app)
        .get(pdfUrl(books[0]._id))
        .set('If-None-Match', first.headers.etag);

      expect(again.status).toBe(304);
    });

    it('can be read cross-origin by the frontend', async () => {
      const response = await getPdf(books[0]._id).set('Origin', 'http://localhost:5173');

      expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    });

    it('returns 404 for an unknown book, as JSON', async () => {
      const response = await request(app).get(pdfUrl(UNKNOWN_ID));

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: { code: 'BOOK_NOT_FOUND', message: 'Book not found' },
      });
    });

    it('rejects a malformed book ID', async () => {
      const response = await request(app).get(pdfUrl('nope'));

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});

describe('without a database connection', () => {
  it.each([
    ['/api/books', 'find'],
    [`/api/books/${UNKNOWN_ID}`, 'findById'],
    [`/api/books/${UNKNOWN_ID}/pdf`, 'exists'],
  ])('%s returns 503 at once, without trying a query', async (path, method) => {
    const query = vi.spyOn(Book, method);

    const response = await request(app).get(path);

    expect(response.status).toBe(503);
    expect(response.body).toEqual(unavailable);
    expect(query).not.toHaveBeenCalled();
  });
});
