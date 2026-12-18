import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadEnv, parseEnv } from '../src/config/env.js';

const mongoUri = 'mongodb://localhost/x';
const production = {
  NODE_ENV: 'production',
  CLIENT_ORIGIN: 'https://books.example.com',
  MONGODB_URI: 'mongodb+srv://cluster.example.com/book-club',
};

describe('parseEnv', () => {
  it('applies local defaults in development', () => {
    expect(parseEnv({ NODE_ENV: 'development', MONGODB_URI: mongoUri })).toEqual({
      nodeEnv: 'development',
      port: 4000,
      clientOrigin: 'http://localhost:5173',
      mongoUri,
      sampleVideoUrl: expect.stringMatching(/^https:.*\.mp4$/),
      ai: {
        provider: 'gemini',
        apiKey: null,
        model: 'gemini-3.5-flash-lite',
        timeoutMs: 30_000,
        usageReset: true,
      },
      trustProxy: 0,
    });
  });

  it('reads the AI settings, trimming the key', () => {
    const { ai } = parseEnv({
      ...production,
      AI_PROVIDER: 'gemini',
      AI_API_KEY: '  secret-key \n',
      AI_MODEL: 'gemini-3.6-flash',
      AI_TIMEOUT_MS: '15000',
    });
    expect(ai).toEqual({
      provider: 'gemini',
      apiKey: 'secret-key',
      model: 'gemini-3.6-flash',
      timeoutMs: 15_000,
      usageReset: false,
    });
  });

  it('allows resetting the daily limit by default in development only', () => {
    expect(parseEnv({ NODE_ENV: 'development', MONGODB_URI: mongoUri }).ai.usageReset).toBe(true);
    expect(parseEnv({ NODE_ENV: 'test', MONGODB_URI: mongoUri }).ai.usageReset).toBe(false);
    expect(parseEnv(production).ai.usageReset).toBe(false);
    const off = { NODE_ENV: 'development', MONGODB_URI: mongoUri, AI_USAGE_RESET: 'false' };
    expect(parseEnv(off).ai.usageReset).toBe(false);
  });

  it('refuses to start production with the daily limit reset enabled', () => {
    expect(() => parseEnv({ ...production, AI_USAGE_RESET: 'true' })).toThrow(
      'AI_USAGE_RESET cannot be enabled in production',
    );
    // An unset NODE_ENV means production, so the same applies.
    expect(() => parseEnv({ ...production, NODE_ENV: '', AI_USAGE_RESET: 'true' })).toThrow(
      'AI_USAGE_RESET',
    );
  });

  it('reads how many proxies to trust', () => {
    expect(parseEnv({ ...production, TRUST_PROXY: '1' }).trustProxy).toBe(1);
    expect(() => parseEnv({ ...production, TRUST_PROXY: 'true' })).toThrow('TRUST_PROXY');
    expect(() => parseEnv({ ...production, TRUST_PROXY: '-1' })).toThrow('TRUST_PROXY');
  });

  it('rejects an AI_USAGE_RESET that is not true or false', () => {
    expect(() => parseEnv({ ...production, AI_USAGE_RESET: 'yes' })).toThrow(
      'AI_USAGE_RESET must be true or false',
    );
  });

  it.each([
    ['AI_PROVIDER', 'openai'],
    ['AI_MODEL', 'models/../x?key=1'],
    ['AI_TIMEOUT_MS', '500'],
    // Past the browser's own 60-second limit for a summary.
    ['AI_TIMEOUT_MS', '60000'],
    ['AI_TIMEOUT_MS', 'soon'],
  ])('rejects an invalid %s', (name, value) => {
    expect(() => parseEnv({ ...production, [name]: value })).toThrow(name);
  });

  it('never repeats the AI key in an error', () => {
    const parse = () => parseEnv({ ...production, AI_API_KEY: 'hunter2-key', AI_TIMEOUT_MS: 'x' });
    expect(parse).toThrow();
    expect(() => parse()).not.toThrow(/hunter2/);
  });

  it('accepts a complete production configuration', () => {
    expect(parseEnv({ ...production, PORT: '8080' })).toMatchObject({
      nodeEnv: 'production',
      port: 8080,
      clientOrigin: 'https://books.example.com',
    });
  });

  it('applies production rules when NODE_ENV is unset and reports every problem', () => {
    expect(() => parseEnv({})).toThrow(/CLIENT_ORIGIN is required[\s\S]*MONGODB_URI is required/);
  });

  it('requires a database in development too', () => {
    expect(() => parseEnv({ NODE_ENV: 'development' })).toThrow('MONGODB_URI is required');
  });

  it.each([
    ['NODE_ENV', 'staging'],
    ['PORT', 'abc'],
    ['PORT', '70000'],
    ['CLIENT_ORIGIN', 'https://books.example.com/'],
    ['CLIENT_ORIGIN', '*'],
    ['MONGODB_URI', 'https://cluster.example.com'],
    ['SAMPLE_VIDEO_URL', 'file:///video.mp4'],
  ])('rejects %s=%s', (name, value) => {
    expect(() => parseEnv({ ...production, [name]: value })).toThrow(name);
  });

  it('does not echo a malformed connection string', () => {
    const parse = () => parseEnv({ ...production, MONGODB_URI: 'user:hunter2@host' });

    expect(parse).toThrow('MONGODB_URI');
    expect(parse).not.toThrow('hunter2');
  });
});

describe('loadEnv', () => {
  let directory;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'bookwarm-env-'));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true });
  });

  const write = (name, content) => writeFileSync(join(directory, name), content);

  it.each(['development', 'production'])('uses NODE_ENV=%s from .env', (nodeEnv) => {
    write(
      '.env',
      `NODE_ENV=${nodeEnv}\nCLIENT_ORIGIN=https://books.example.com\nMONGODB_URI=mongodb://localhost/x`,
    );
    const processEnv = {};

    expect(loadEnv({ directory, processEnv }).nodeEnv).toBe(nodeEnv);
    expect(processEnv.NODE_ENV).toBe(nodeEnv);
  });

  it('prefers process variables, then .env.<NODE_ENV>, then .env', () => {
    write('.env', 'NODE_ENV=development\nPORT=4001\nCLIENT_ORIGIN=http://localhost:1');
    write('.env.development', 'PORT=4002\nCLIENT_ORIGIN=http://localhost:2');

    expect(
      loadEnv({ directory, processEnv: { PORT: '4003', MONGODB_URI: mongoUri } }),
    ).toMatchObject({
      port: 4003,
      clientOrigin: 'http://localhost:2',
    });
  });

  it('lets a NODE_ENV set by the host override .env', () => {
    write('.env', 'NODE_ENV=production');

    const processEnv = { NODE_ENV: 'development', MONGODB_URI: mongoUri };
    const env = loadEnv({ directory, processEnv });

    expect(env.nodeEnv).toBe('development');
  });
});
