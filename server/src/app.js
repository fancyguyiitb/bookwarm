import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createErrorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { requestLogger } from './middleware/request-logger.middleware.js';
import bookRoutes from './routes/book.routes.js';
import healthRoutes from './routes/health.routes.js';
import noteRoutes from './routes/note.routes.js';
import progressRoutes from './routes/progress.routes.js';
import { createSummaryRoutes } from './routes/summary.routes.js';
import { createSummaryService } from './services/summary.service.js';

// Without this, browsers send a preflight with almost every periodic progress save.
const PREFLIGHT_CACHE_SECONDS = 600;

/**
 * Builds the Express app without opening a port or a database connection. `ai.provider`
 * writes summaries; without one, summaries answer 503 and everything else works.
 */
export function createApp({ clientOrigin, nodeEnv, trustProxy = 0, ai = {} }) {
  const app = express();
  // Behind a reverse proxy, such as Nginx in Docker, req.ip must come from X-Forwarded-For,
  // or every reader would share the proxy's address and its summary rate limit.
  app.set('trust proxy', trustProxy);
  const summaries = createSummaryService({
    provider: ai.provider ?? null,
    timeoutMs: ai.timeoutMs,
    now: ai.now,
    // Checked here as well as in the configuration: production never gets the reset.
    allowUsageReset: Boolean(ai.usageReset) && nodeEnv !== 'production',
  });

  app.use(requestLogger);
  app.use(helmet());
  app.use(cors({ origin: clientOrigin, maxAge: PREFLIGHT_CACHE_SECONDS }));
  app.use(express.json());

  app.use('/api/health', healthRoutes);
  app.use('/api/books', bookRoutes);
  app.use('/api', noteRoutes);
  app.use('/api', progressRoutes);
  app.use('/api', createSummaryRoutes(summaries, { rateLimit: ai.rateLimit }));

  app.use(notFoundHandler);
  app.use(createErrorHandler({ exposeStack: nodeEnv === 'development' }));

  return app;
}
