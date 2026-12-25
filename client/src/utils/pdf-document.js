/**
 * The only module that touches pdf.js. It is imported on demand by the book page, so
 * pdf.js and its worker are never downloaded for the library, and tests replace this
 * module with a fake, since jsdom has no canvas.
 */
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Parsing runs in a worker, so a large book never blocks scrolling or typing a note.
GlobalWorkerOptions.workerSrc = workerUrl;

/**
 * Opens a PDF from its bytes. The result renders pages onto canvases and reads their
 * text, and must be destroyed when it is no longer shown.
 */
export async function openPdf(bytes) {
  // pdf.js closes a document through the task that loaded it: the document itself has no
  // destroy() in pdf.js 6.
  const loadingTask = getDocument({ data: new Uint8Array(bytes) });
  const pdf = await loadingTask.promise;
  const first = await pdf.getPage(1);
  const { width, height } = first.getViewport({ scale: 1 });

  return {
    pageCount: pdf.numPages,
    /** Width over height of the first page. Every page of a book has the same shape. */
    aspectRatio: width / height,

    /**
     * Draws a page to fit `cssWidth` pixels, sharp on high-density screens. Returns a
     * promise and a cancel function, for when the reader turns the page mid-render. A
     * cancelled render resolves rather than rejecting: it isn't a failure.
     */
    renderPage(pageNumber, canvas, cssWidth) {
      let task;
      let cancelled = false;
      const promise = pdf.getPage(pageNumber).then((page) => {
        if (cancelled) return;
        const scale = cssWidth / page.getViewport({ scale: 1 }).width;
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
        const viewport = page.getViewport({ scale: scale * pixelRatio });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        task = page.render({ canvas, viewport });
        return task.promise.catch((error) => {
          if (error?.name !== 'RenderingCancelledException') throw error;
        });
      });
      return {
        promise,
        cancel() {
          cancelled = true;
          task?.cancel();
        },
      };
    },

    /** The page's words, for screen readers: the canvas itself is only a picture. */
    async getPageText(pageNumber) {
      const page = await pdf.getPage(pageNumber);
      const { items } = await page.getTextContent();
      return items
        .map((item) => (item.hasEOL ? `${item.str}\n` : item.str))
        .join('')
        .replace(/[ \t]+/g, ' ')
        .trim();
    },

    /**
     * Frees the worker's copy. It runs while the reader leaves the page, so it must never
     * throw: a failed cleanup is not worth breaking the navigation for.
     */
    destroy() {
      try {
        loadingTask.destroy().catch(() => {});
      } catch {
        // Already closed, or never fully opened.
      }
    },
  };
}
