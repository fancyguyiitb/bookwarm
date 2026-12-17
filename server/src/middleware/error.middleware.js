import { STATUS_CODES } from 'node:http';
import mongoose from 'mongoose';
import { AppError } from '../utils/app-error.js';
import { logger } from '../utils/logger.js';

const DUPLICATE_KEY = 11000;

const { MongoNetworkError, MongoNotConnectedError, MongoServerSelectionError } = mongoose.mongo;
const UNAVAILABLE_ERRORS = [
  MongoNetworkError,
  MongoNotConnectedError,
  MongoServerSelectionError,
  mongoose.Error.MongooseServerSelectionError,
];

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', `Cannot ${req.method} ${req.path}`));
}

/** Translates any thrown value into an AppError. Anything unrecognised becomes a 500. */
function toAppError(error) {
  if (error instanceof AppError) return error;

  // Raised by express.json().
  if (error?.type === 'entity.parse.failed') {
    return new AppError(400, 'MALFORMED_JSON', 'Request body contains malformed JSON');
  }
  if (error?.type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }

  if (error instanceof mongoose.Error.ValidationError) {
    const details = Object.values(error.errors).map(({ name, path, kind, message }) => ({
      field: path,
      // The original cast message repeats the submitted value and internal types.
      message: name === 'CastError' ? `Must be a valid ${kind}` : message,
    }));
    return new AppError(400, 'VALIDATION_ERROR', 'Validation failed', { details });
  }
  if (error instanceof mongoose.Error.CastError) {
    const details = [{ field: error.path, message: `Must be a valid ${error.kind}` }];
    return new AppError(400, 'VALIDATION_ERROR', 'Validation failed', { details });
  }
  if (error?.code === DUPLICATE_KEY) {
    const details = Object.keys(error.keyPattern ?? {}).map((field) => ({
      field,
      message: 'Already in use',
    }));
    return new AppError(409, 'DUPLICATE_RESOURCE', 'The resource already exists', { details });
  }
  if (UNAVAILABLE_ERRORS.some((type) => error instanceof type)) {
    return new AppError(503, 'DATABASE_UNAVAILABLE', 'The service is temporarily unavailable', {
      cause: error,
    });
  }

  // Other client errors raised by Express and its middleware, such as a bad URL encoding.
  if (error?.status >= 400 && error.status < 500) {
    return new AppError(error.status, 'BAD_REQUEST', STATUS_CODES[error.status] ?? 'Bad request');
  }
  return new AppError(500, 'INTERNAL_ERROR', 'Internal server error', { cause: error });
}

/**
 * Sends every failure as `{ error: { code, message, details? } }`. `exposeStack` adds
 * the stack trace of server errors and must be off outside development.
 */
export function createErrorHandler({ exposeStack = false } = {}) {
  return (error, req, res, next) => {
    const appError = toAppError(error);
    const isServerError = appError.status >= 500;

    if (isServerError) {
      logger.error({ requestId: req.id, err: error }, 'Request failed');
    }
    if (res.headersSent) {
      next(error);
      return;
    }

    const { status, code, message, details } = appError;
    const stack = exposeStack && isServerError ? error?.stack : undefined;
    // Undefined properties are dropped from the JSON.
    res.status(status).json({ error: { code, message, details, stack } });
  };
}
