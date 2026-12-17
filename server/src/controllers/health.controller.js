import { getDatabaseStatus, pingDatabase } from '../config/database.js';
import { logger } from '../utils/logger.js';

/**
 * Liveness check: 200 means the process is serving requests. Database state is
 * informational, so a database outage does not make the host restart the API.
 */
export function getHealth(_req, res) {
  res.json({
    status: 'ok',
    database: getDatabaseStatus(),
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}

/** Readiness check: 200 only if MongoDB answers, so hosts can hold back traffic. */
export async function getReadiness(_req, res) {
  let ready = true;
  try {
    await pingDatabase();
  } catch (err) {
    ready = false;
    logger.warn({ err }, 'Readiness check failed');
  }

  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    checks: { database: ready ? 'up' : 'down' },
    timestamp: new Date().toISOString(),
  });
}
