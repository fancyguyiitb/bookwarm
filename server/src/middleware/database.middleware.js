import { getDatabaseStatus } from '../config/database.js';
import { AppError } from '../utils/app-error.js';

/**
 * Guard for routes that use the database. During an outage it answers at once,
 * instead of holding each request until the driver's server selection times out.
 */
export function requireDatabase(_req, _res, next) {
  if (getDatabaseStatus() === 'connected') {
    next();
    return;
  }
  next(new AppError(503, 'DATABASE_UNAVAILABLE', 'The service is temporarily unavailable'));
}
