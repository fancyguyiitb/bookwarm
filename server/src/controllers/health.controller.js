import { getDatabaseStatus } from '../config/database.js';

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
