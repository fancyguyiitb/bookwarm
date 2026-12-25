import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { clearBooksCache } from '../../src/services/books.js';
import { installMedia } from './media.js';
import { resetFakePdf } from './pdf.js';

// jsdom has no canvas, so pdf.js is replaced with a fake that records what it was asked.
vi.mock('../../src/utils/pdf-document.js', async () => (await import('./pdf.js')).fakePdfModule);

window.scrollTo = () => {};

beforeEach(() => {
  installMedia();
  resetFakePdf();
});

afterEach(() => {
  clearBooksCache();
  localStorage.clear();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
