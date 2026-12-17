import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createErrorHandler } from '../src/middleware/error.middleware.js';
import { Note } from '../src/models/index.js';
import { AppError } from '../src/utils/app-error.js';
import { logger } from '../src/utils/logger.js';

afterEach(() => {
  vi.restoreAllMocks();
});

function respondTo(error, options) {
  const app = express();
  app.get('/', async () => {
    throw error;
  });
  app.use(createErrorHandler(options));
  return request(app).get('/');
}

describe('unexpected errors', () => {
  it('are logged but not described to the client', async () => {
    const log = vi.spyOn(logger, 'error');
    const error = new Error('internal detail');

    const response = await respondTo(error);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ err: error }), 'Request failed');
  });

  it('include the stack trace only when asked to', async () => {
    const error = new Error('internal detail');

    expect((await respondTo(error, { exposeStack: true })).body.error.stack).toBe(error.stack);
  });
});

describe('expected errors', () => {
  it('keep their status, code and details', async () => {
    const details = [{ field: 'id', message: 'Unknown' }];

    const response = await respondTo(new AppError(404, 'NOT_FOUND', 'No such thing', { details }));

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'No such thing', details },
    });
  });

  it('map Mongoose validation failures to 400 without echoing the value', async () => {
    const note = new Note({ bookId: 'private-value', content: 'x', timestamp: -1 });
    const error = await note.validate().catch((reason) => reason);

    const response = await respondTo(error);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.map(({ field }) => field).sort()).toEqual([
      'bookId',
      'timestamp',
    ]);
    expect(response.text).not.toContain('private-value');
  });

  it('map malformed IDs in queries to 400', async () => {
    const response = await respondTo(new mongoose.Error.CastError('ObjectId', 'nope', '_id'));

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { field: '_id', message: 'Must be a valid ObjectId' },
    ]);
  });

  it('map duplicate keys to 409', async () => {
    const error = new mongoose.mongo.MongoServerError({
      message: 'E11000 duplicate key error collection: internal.name',
      code: 11000,
      keyPattern: { bookId: 1 },
    });

    const response = await respondTo(error);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'DUPLICATE_RESOURCE',
        message: 'The resource already exists',
        details: [{ field: 'bookId', message: 'Already in use' }],
      },
    });
  });
});
