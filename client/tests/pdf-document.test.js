import { describe, expect, it, vi } from 'vitest';

// The real wrapper, run against a stand-in with pdf.js 6's shape: the loading task can be
// destroyed, the document it resolves to cannot. The other tests replace the wrapper itself,
// so they can't catch a call to a pdf.js method that doesn't exist.
vi.unmock('../src/utils/pdf-document.js');

const pdfjs = vi.hoisted(() => {
  const page = {
    getViewport: ({ scale }) => ({ width: 396 * scale, height: 612 * scale }),
    render: vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() })),
    getTextContent: async () => ({
      items: [
        { str: 'Chapter One', hasEOL: true },
        { str: 'Every   evening', hasEOL: false },
      ],
    }),
  };
  const documentProxy = { numPages: 12, getPage: vi.fn(async () => page) };
  const loadingTask = { promise: Promise.resolve(documentProxy), destroy: vi.fn(async () => {}) };
  return { page, documentProxy, loadingTask };
});

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: vi.fn(() => pdfjs.loadingTask),
}));
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '/worker.mjs' }));

const { openPdf } = await import('../src/utils/pdf-document.js');

describe('the pdf.js wrapper', () => {
  it('reads the page count, shape and text', async () => {
    const pdf = await openPdf(new ArrayBuffer(8));

    expect(pdf.pageCount).toBe(12);
    expect(pdf.aspectRatio).toBeCloseTo(396 / 612);
    expect(await pdf.getPageText(1)).toBe('Chapter One\nEvery evening');
  });

  it('closes the document through its loading task, which pdf.js 6 requires', async () => {
    const pdf = await openPdf(new ArrayBuffer(8));
    expect('destroy' in pdfjs.documentProxy).toBe(false);

    expect(() => pdf.destroy()).not.toThrow();
    expect(pdfjs.loadingTask.destroy).toHaveBeenCalled();
  });

  it('never throws while closing, even if pdf.js fails to', async () => {
    const pdf = await openPdf(new ArrayBuffer(8));
    pdfjs.loadingTask.destroy.mockImplementationOnce(() => {
      throw new Error('worker gone');
    });
    expect(() => pdf.destroy()).not.toThrow();

    pdfjs.loadingTask.destroy.mockImplementationOnce(() => Promise.reject(new Error('late')));
    expect(() => pdf.destroy()).not.toThrow();
  });

  it('treats a cancelled render as finished, not failed', async () => {
    const pdf = await openPdf(new ArrayBuffer(8));
    const cancelled = Object.assign(new Error('cancelled'), {
      name: 'RenderingCancelledException',
    });
    pdfjs.page.render.mockReturnValueOnce({ promise: Promise.reject(cancelled), cancel: vi.fn() });

    await expect(pdf.renderPage(1, document.createElement('canvas'), 300).promise).resolves.toBe(
      undefined,
    );
  });
});
