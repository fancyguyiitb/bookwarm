import { Router } from 'express';
import { getBook, getBookPdf, listBooks } from '../controllers/book.controller.js';
import { requireDatabase } from '../middleware/database.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { bookParams, listBooksQuery } from '../validators/book.validators.js';

const router = Router();

router.get('/', validate({ query: listBooksQuery }), requireDatabase, listBooks);
router.get('/:id', validate({ params: bookParams }), requireDatabase, getBook);
router.get('/:id/pdf', validate({ params: bookParams }), requireDatabase, getBookPdf);

export default router;
