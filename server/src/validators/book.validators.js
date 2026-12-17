import { z } from 'zod';
import { BOOK_CATEGORIES } from '../models/book.model.js';
import { objectIdSchema } from './common.validators.js';

export const listBooksQuery = z.object({
  category: z.enum(BOOK_CATEGORIES, `Must be one of: ${BOOK_CATEGORIES.join(', ')}`).optional(),
});

export const bookParams = z.object({ id: objectIdSchema });
