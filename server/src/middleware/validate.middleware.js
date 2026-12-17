import { AppError } from '../utils/app-error.js';

/**
 * Validates parts of a request against Zod schemas, for example
 * `validate({ params: schema, body: schema })`. Parsed values go to `req.validated`,
 * since Express 5 makes `req.query` read-only.
 */
export function validate(schemas) {
  return (req, _res, next) => {
    const validated = {};
    const details = [];

    for (const [location, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(req[location]);
      if (result.success) {
        validated[location] = result.data;
      } else {
        for (const { path, message } of result.error.issues) {
          details.push({ field: [location, ...path].join('.'), message });
        }
      }
    }

    if (details.length > 0) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', { details }));
      return;
    }
    req.validated = validated;
    next();
  };
}
