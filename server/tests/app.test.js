import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const clientOrigin = 'http://localhost:5173';
const app = createApp({ clientOrigin });

describe('GET /api/health', () => {
  it('returns JSON and reports the missing database connection', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({
      status: 'ok',
      database: 'disconnected',
      uptimeSeconds: expect.any(Number),
      timestamp: expect.any(String),
    });
  });
});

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
  it('returns a JSON 404 for unknown routes', async () => {
    const response = await request(app).get('/api/unknown');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { message: 'Cannot GET /api/unknown' } });
  });

  it('returns a JSON 400 for a malformed body', async () => {
    const response = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(response.status).toBe(400);
    expect(response.body.error.message).toEqual(expect.any(String));
  });
});
