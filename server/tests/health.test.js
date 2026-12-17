import express from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { requireDatabase } from '../src/middleware/database.middleware.js';
import { createErrorHandler } from '../src/middleware/error.middleware.js';
import { Book } from '../src/models/index.js';

const app = createApp({ clientOrigin: 'http://localhost:5173', nodeEnv: 'test' });

async function expectNotReady() {
  const response = await request(app).get('/api/health/ready');
  expect(response.status).toBe(503);
  expect(response.body).toEqual({
    status: 'not_ready',
    checks: { database: 'down' },
    timestamp: expect.any(String),
  });
}

describe('before a database connection exists', () => {
  it('is alive but not ready', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      database: 'disconnected',
      uptimeSeconds: expect.any(Number),
      timestamp: expect.any(String),
    });
    await expectNotReady();
  });
});

// This file uses its own MongoDB server because it has to stop it.
describe('with a database', () => {
  let server;
  const data = express();
  data.get('/guarded', requireDatabase, (_req, res) => res.json({ ok: true }));
  data.get('/unguarded', async (_req, res) => res.json(await Book.find()));
  data.use(createErrorHandler());

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    await connectDatabase(server.getUri(), { serverSelectionTimeoutMS: 500 });
  });

  afterAll(async () => {
    await disconnectDatabase();
    await server.stop();
  });

  it('is ready', async () => {
    const response = await request(app).get('/api/health/ready');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({
      status: 'ready',
      checks: { database: 'up' },
      timestamp: expect.any(String),
    });
    expect((await request(app).get('/api/health')).body.database).toBe('connected');
    expect((await request(data).get('/guarded')).status).toBe(200);
  });

  it('reports an outage, stays alive and recovers', async () => {
    const { port } = server.instanceInfo;
    await server.stop({ doCleanup: false });

    await expectNotReady();
    expect((await request(app).get('/api/health')).status).toBe(200);
    for (const path of ['/unguarded', '/guarded']) {
      const response = await request(data).get(path);
      expect(response.status).toBe(503);
      expect(response.body.error).toEqual({
        code: 'DATABASE_UNAVAILABLE',
        message: 'The service is temporarily unavailable',
      });
    }

    await server.start(true);
    expect(server.instanceInfo.port).toBe(port);
    await expect
      .poll(async () => (await request(app).get('/api/health/ready')).status, { timeout: 20_000 })
      .toBe(200);
  }, 30_000);
});
