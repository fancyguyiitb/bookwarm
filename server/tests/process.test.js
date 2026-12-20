import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { expect, it } from 'vitest';
import { createTestDatabaseUri } from './helpers/database.js';

const serverRoot = fileURLToPath(new URL('..', import.meta.url));
const UNREACHABLE_URI = 'mongodb://reader:hunter2@127.0.0.1:1/books?serverSelectionTimeoutMS=300';

// Windows cannot deliver SIGTERM to a process, so the child raises the event on itself.
const signalHook = `data:text/javascript,${encodeURIComponent(
  "process.on('message', (signal) => process.emit(signal)); process.channel.unref();",
)}`;

/** Runs a real entry point. Every variable is set so that no local .env value is used. */
function run(script, env) {
  const child = spawn(process.execPath, ['--import', signalHook, script], {
    cwd: serverRoot,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      CLIENT_ORIGIN: 'https://books.example.com',
      SAMPLE_VIDEO_URL: 'https://example.com/video.mp4',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  const result = { child, output: '' };
  child.stdout.on('data', (chunk) => (result.output += chunk));
  child.stderr.on('data', (chunk) => (result.output += chunk));
  result.exitCode = once(child, 'close').then(([code]) => code);
  return result;
}

async function getFreePort() {
  const server = createServer().listen(0);
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

it.each(['SIGTERM', 'SIGINT'])(
  'starts, becomes ready and shuts down cleanly on %s',
  async (signal) => {
    const port = await getFreePort();
    const api = run('src/server.js', { PORT: String(port), MONGODB_URI: createTestDatabaseUri() });
    try {
      await expect.poll(() => api.output, { timeout: 15_000 }).toContain('API listening');
      const response = await fetch(`http://localhost:${port}/api/health/ready`);
      expect(response.status).toBe(200);

      api.child.send(signal);

      expect(await api.exitCode).toBe(0);
      expect(api.output).toContain('Shutdown complete');
    } finally {
      api.child.kill();
    }
  },
  30_000,
);

it.each(['src/server.js', 'src/scripts/seed.js'])(
  '%s exits with an error, and no credentials in the log, if MongoDB is unreachable',
  async (script) => {
    const result = run(script, { PORT: '4999', MONGODB_URI: UNREACHABLE_URI });

    expect(await result.exitCode).toBe(1);
    expect(result.output).toContain('"level":"fatal"');
    expect(result.output).not.toContain('API listening');
    expect(result.output).not.toContain('connection lost');
    expect(result.output).not.toContain('hunter2');
  },
  30_000,
);

it('seeds through the script without duplicates', async () => {
  const MONGODB_URI = createTestDatabaseUri();
  for (const expected of [
    '"books":{"inserted":5,"existing":0},"notes":{"inserted":25,"existing":0}',
    '"books":{"inserted":0,"existing":5},"notes":{"inserted":0,"existing":25}',
  ]) {
    const seed = run('src/scripts/seed.js', { MONGODB_URI });
    expect(await seed.exitCode).toBe(0);
    expect(seed.output).toContain(expected);
  }

  const connection = await mongoose.createConnection(MONGODB_URI).asPromise();
  expect(await connection.collection('books').countDocuments()).toBe(5);
  await connection.dropDatabase();
  await connection.close();
}, 30_000);
