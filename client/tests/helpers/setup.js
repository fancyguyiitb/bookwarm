import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { clearBooksCache } from '../../src/services/books.js';
import { installMedia } from './media.js';

window.scrollTo = () => {};

beforeEach(() => {
  installMedia();
});

afterEach(() => {
  clearBooksCache();
  localStorage.clear();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
