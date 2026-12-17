import express from 'express';
import request from 'supertest';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { createErrorHandler } from '../src/middleware/error.middleware.js';
import { validate } from '../src/middleware/validate.middleware.js';
import { objectIdSchema } from '../src/validators/common.validators.js';

const app = express();
app.use(express.json());
app.post(
  '/:id',
  validate({
    params: z.object({ id: objectIdSchema }),
    query: z.object({ page: z.coerce.number().int().default(1) }),
    body: z.object({ name: z.string().trim().min(1) }),
  }),
  (req, res) => res.json(req.validated),
);
app.use(createErrorHandler());

const id = '665000000000000000000001';

it('passes on parsed values only', async () => {
  const response = await request(app).post(`/${id}?page=2`).send({ name: ' Ada ', admin: true });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ params: { id }, query: { page: 2 }, body: { name: 'Ada' } });
});

it('reports the problems from every part of the request', async () => {
  const response = await request(app).post('/nope').send({ name: ' ' });

  expect(response.status).toBe(400);
  expect(response.body.error).toEqual({
    code: 'VALIDATION_ERROR',
    message: 'Request validation failed',
    details: [
      { field: 'params.id', message: 'Must be a valid ID' },
      { field: 'body.name', message: expect.any(String) },
    ],
  });
});

it('reports a missing body', async () => {
  const response = await request(app).post(`/${id}`);

  expect(response.status).toBe(400);
  expect(response.body.error.details[0].field).toBe('body');
});
