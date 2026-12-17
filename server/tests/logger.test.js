import { expect, it } from 'vitest';
import { serializeError } from '../src/utils/logger.js';

it('hides connection string credentials in messages, stacks and causes', () => {
  const uri = 'mongodb+srv://reader:p@ss/word@cluster.example.com/books';
  const error = new Error(`Cannot reach ${uri}`, { cause: new Error(uri) });

  const serialized = JSON.stringify(serializeError(error));

  expect(serialized).not.toMatch(/reader|p@ss|word/);
  expect(serialized).toContain('mongodb+srv://***@cluster.example.com/books');
});

it('does not copy unknown properties', () => {
  const error = Object.assign(new TypeError('Invalid URL'), { input: 'mongodb://a:secret@host' });

  expect(JSON.stringify(serializeError(error))).not.toContain('secret');
});
