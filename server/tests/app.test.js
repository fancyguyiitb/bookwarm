import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const clientOrigin = 'http://localhost:5173';
const app = createApp({ clientOrigin, nodeEnv: 'test' });

describe('security defaults', () => {
  it('sets security headers and hides the framework', async () => {
    const { headers } = await request(app).get('/api/health');

    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers).not.toHaveProperty('x-powered-by');
  });

  it('only ever allows the configured origin', async () => {
    const { headers } = await request(app)
      .get('/api/health')
      .set('Origin', 'https://other.example.com');

    expect(headers['access-control-allow-origin']).toBe(clientOrigin);
  });
});

describe('error responses', () => {
  const post = (body) =>
    request(app).post('/api/health').set('Content-Type', 'application/json').send(body);

  it('returns a JSON 404 for unknown routes', async () => {
    const response = await request(app).get('/api/unknown?token=secret');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Cannot GET /api/unknown' },
    });
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('returns a JSON 400 for malformed JSON', async () => {
    const response = await post('{"broken":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'MALFORMED_JSON', message: 'Request body contains malformed JSON' },
    });
  });

  it('returns a JSON 413 for an oversized body', async () => {
    const response = await post(JSON.stringify({ text: 'a'.repeat(200_000) }));

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
