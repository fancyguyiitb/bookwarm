import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createSummaryController } from '../controllers/summary.controller.js';
import { requireDatabase } from '../middleware/database.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { AppError } from '../utils/app-error.js';
import { bookParams } from '../validators/book.validators.js';

/** Short-term protection on top of the daily quota: a burst from one address is refused. */
export const DEFAULT_SUMMARY_RATE_LIMIT = { limit: 5, windowMs: 60_000 };

// Mounted at /api.
export function createSummaryRoutes(
  summaries,
  { rateLimit: limits = DEFAULT_SUMMARY_RATE_LIMIT } = {},
) {
  const controller = createSummaryController(summaries);
  const router = Router();

  const limiter = rateLimit({
    ...limits,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new AppError(429, 'RATE_LIMITED', 'Too many summary requests. Wait a minute.')),
  });

  router.get('/ai/usage', requireDatabase, controller.getUsage);
  // Testing aid. Not registered at all unless allowed, so elsewhere it is a plain 404.
  if (summaries.allowsUsageReset()) {
    router.post('/ai/usage/reset', requireDatabase, controller.resetUsage);
  }
  router.post(
    '/books/:id/summarize',
    limiter,
    validate({ params: bookParams }),
    requireDatabase,
    controller.summarize,
  );
  return router;
}
