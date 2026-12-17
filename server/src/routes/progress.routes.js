import { Router } from 'express';
import { getProgress, saveProgress } from '../controllers/progress.controller.js';
import { requireDatabase } from '../middleware/database.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { bookParams } from '../validators/book.validators.js';
import { saveProgressBody } from '../validators/progress.validators.js';

// Mounted at /api, like the notes of a book.
const router = Router();

router
  .route('/books/:id/progress')
  .get(validate({ params: bookParams }), requireDatabase, getProgress)
  .put(validate({ params: bookParams, body: saveProgressBody }), requireDatabase, saveProgress);

export default router;
