import * as bookService from '../services/book.service.js';

export async function listBooks(req, res) {
  res.json({ data: await bookService.listBooks(req.validated.query) });
}

export async function getBook(req, res) {
  res.json({ data: await bookService.getBook(req.validated.params.id) });
}

// The text changes rarely. The ETag lets a browser check cheaply after a day.
const PDF_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Sends a book's reading copy. sendFile answers conditional requests (304) and byte
 * ranges, so a browser that already has the file doesn't download it again.
 */
export async function getBookPdf(req, res) {
  const path = await bookService.getBookPdfPath(req.validated.params.id);
  await new Promise((resolve, reject) => {
    res.sendFile(
      path,
      {
        maxAge: PDF_MAX_AGE_MS,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'inline; filename="sample-book.pdf"',
        },
      },
      // Once the headers are out, a failure such as the reader leaving mid-download can't
      // become an error response, so it is not treated as one.
      (error) => (error && !res.headersSent ? reject(error) : resolve()),
    );
  });
}
