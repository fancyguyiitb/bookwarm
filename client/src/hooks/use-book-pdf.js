import { useCallback, useEffect } from 'react';
import { fetchBookPdf } from '../services/book-pdf.js';
import { useResource } from './use-resource.js';

/**
 * Downloads and opens a book's reading copy, on the book page only. pdf.js is loaded in
 * the same step, so neither the file nor the library is fetched before a book is opened.
 * Returns `useResource`'s `{ status, data: pdf, error, retry }`.
 */
export function useBookPdf(bookId) {
  const load = useCallback(
    async (signal) => {
      const [bytes, { openPdf }] = await Promise.all([
        fetchBookPdf(bookId, { signal }),
        import('../utils/pdf-document.js'),
      ]);
      const pdf = await openPdf(bytes);
      // The reader left while the file was being opened: nobody will destroy it later.
      if (signal.aborted) {
        pdf.destroy();
        throw signal.reason;
      }
      return pdf;
    },
    [bookId],
  );
  const resource = useResource(load);
  const pdf = resource.data;

  // Frees the worker's copy of the document when the book closes or loads again.
  useEffect(() => () => pdf?.destroy(), [pdf]);

  return resource;
}
