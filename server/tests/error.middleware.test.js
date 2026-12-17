import express from 'express';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/middleware/error.middleware.js';

afterEach(() => {
  vi.restoreAllMocks();
});

it('logs unexpected errors without exposing their details', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const error = new Error('connection string leaked');
  const app = express();
  app.get('/', async () => {
    throw error;
  });
  app.use(errorHandler);

  const response = await request(app).get('/');

  expect(response.status).toBe(500);
  expect(response.body).toEqual({ error: { message: 'Internal server error' } });
  expect(log).toHaveBeenCalledWith(error);
});
