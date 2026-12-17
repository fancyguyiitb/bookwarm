import { randomUUID } from 'node:crypto';
import { logger } from '../utils/logger.js';

/**
 * Gives each request an ID, returned as X-Request-Id, and logs the outcome. Bodies,
 * headers and query strings are left out because they can hold private data.
 */
export function requestLogger(req, res, next) {
  const startedAt = performance.now();
  // Captured now because routers rewrite these while handling the request.
  const { method, path } = req;
  req.id = randomUUID();
  res.set('X-Request-Id', req.id);

  res.on('finish', () => {
    // Hosts poll health checks constantly, so only failures are worth a line.
    if (path.startsWith('/api/health') && res.statusCode < 400) return;

    const level = res.statusCode >= 500 ? 'error' : 'info';
    const durationMs = Math.round(performance.now() - startedAt);
    logger[level](
      { requestId: req.id, method, path, status: res.statusCode, durationMs },
      'Request completed',
    );
  });
  next();
}
