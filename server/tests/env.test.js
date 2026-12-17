import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadEnv, parseEnv } from '../src/config/env.js';

const production = {
  NODE_ENV: 'production',
  CLIENT_ORIGIN: 'https://books.example.com',
  MONGODB_URI: 'mongodb+srv://cluster.example.com/book-club',
};

describe('parseEnv', () => {
  it('applies local defaults in development', () => {
    expect(parseEnv({ NODE_ENV: 'development' })).toEqual({
      nodeEnv: 'development',
      port: 4000,
      clientOrigin: 'http://localhost:5173',
      mongoUri: undefined,
    });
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

  it.each([
    ['NODE_ENV', 'staging'],
    ['PORT', 'abc'],
    ['PORT', '70000'],
    ['CLIENT_ORIGIN', 'https://books.example.com/'],
    ['CLIENT_ORIGIN', '*'],
    ['MONGODB_URI', 'https://cluster.example.com'],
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
    directory = mkdtempSync(join(tmpdir(), 'book-club-env-'));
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

    expect(loadEnv({ directory, processEnv: { PORT: '4003' } })).toMatchObject({
      port: 4003,
      clientOrigin: 'http://localhost:2',
    });
  });

  it('lets a NODE_ENV set by the host override .env', () => {
    write('.env', 'NODE_ENV=production');

    const env = loadEnv({ directory, processEnv: { NODE_ENV: 'development' } });

    expect(env.nodeEnv).toBe('development');
  });
});
