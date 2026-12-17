import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createErrorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { requestLogger } from './middleware/request-logger.middleware.js';
import bookRoutes from './routes/book.routes.js';
import healthRoutes from './routes/health.routes.js';
import noteRoutes from './routes/note.routes.js';
import progressRoutes from './routes/progress.routes.js';

// Without this, browsers send a preflight with almost every periodic progress save.
const PREFLIGHT_CACHE_SECONDS = 600;

/** Builds the Express app without opening a port or a database connection. */
export function createApp({ clientOrigin, nodeEnv }) {
  const app = express();

  app.use(requestLogger);
  app.use(helmet());
  app.use(cors({ origin: clientOrigin, maxAge: PREFLIGHT_CACHE_SECONDS }));
  app.use(express.json());

  app.use('/api/health', healthRoutes);
  app.use('/api/books', bookRoutes);
  app.use('/api', noteRoutes);
  app.use('/api', progressRoutes);

  app.use(notFoundHandler);
  app.use(createErrorHandler({ exposeStack: nodeEnv === 'development' }));

  return app;
}
