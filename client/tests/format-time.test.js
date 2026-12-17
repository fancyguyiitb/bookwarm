import { expect, it } from 'vitest';
import { formatTime } from '../src/utils/format-time.js';

it.each([
  [0, '00:00'],
  [9.99, '00:09'],
  [125.5, '02:05'],
  [3599, '59:59'],
  [3600, '01:00:00'],
  [36_061, '10:01:01'],
  [NaN, '--:--'],
  [Infinity, '--:--'],
  [undefined, '--:--'],
])('formats %s as %s', (seconds, text) => {
  expect(formatTime(seconds)).toBe(text);
});
