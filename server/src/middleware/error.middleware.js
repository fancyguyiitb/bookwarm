export function notFoundHandler(req, res) {
  res.status(404).json({ error: { message: `Cannot ${req.method} ${req.path}` } });
}

/**
 * Baseline error handler. Mapping of domain, validation and Mongoose errors
 * belongs here once those exist.
 */
export function errorHandler(error, _req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  const claimedStatus = error?.status;
  const status = claimedStatus >= 400 && claimedStatus < 600 ? claimedStatus : 500;

  // 5xx details are logged but never sent: they can reveal internals.
  if (status >= 500) {
    console.error(error);
  }
  const message = status >= 500 ? 'Internal server error' : error.message;
  res.status(status).json({ error: { message } });
}
