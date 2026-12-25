import { vi } from 'vitest';

/**
 * A stand-in for src/utils/pdf-document.js. `fakePdf.pageCount` sets the book's length,
 * `fakePdf.rendered` lists every page drawn, and `fakePdf.destroyed` counts closed books.
 */
export const fakePdf = { pageCount: 12, rendered: [], destroyed: 0, opened: 0 };

export function resetFakePdf() {
  Object.assign(fakePdf, { pageCount: 12, rendered: [], destroyed: 0, opened: 0 });
}

export const fakePdfModule = {
  openPdf: vi.fn(async () => {
    fakePdf.opened += 1;
    return {
      pageCount: fakePdf.pageCount,
      aspectRatio: 396 / 612,
      renderPage(pageNumber) {
        fakePdf.rendered.push(pageNumber);
        return { promise: Promise.resolve(), cancel() {} };
      },
      getPageText: async (pageNumber) => `Text of page ${pageNumber}`,
      destroy() {
        fakePdf.destroyed += 1;
      },
    };
  }),
};
