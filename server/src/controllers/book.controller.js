import * as bookService from '../services/book.service.js';

export async function listBooks(req, res) {
  res.json({ data: await bookService.listBooks(req.validated.query) });
}

export async function getBook(req, res) {
  res.json({ data: await bookService.getBook(req.validated.params.id) });
}
