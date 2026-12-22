export class AppError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, _req, res, _next) {
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    return res.status(400).json({ error: 'Invalid product ID format.' });
  }

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: 'Validation failed.', details: messages });
  }

  if (err.code === 11000) {
    return res.status(409).json({ error: 'A record with that unique value already exists.' });
  }

  const statusCode = err.statusCode || 500;
  const payload = {
    error: statusCode >= 500 ? 'Internal server error.' : err.message,
  };
  if (err.details) {
    payload.details = err.details;
  }
  if (statusCode >= 500) {
    console.error('[server error]', err);
  }
  return res.status(statusCode).json(payload);
}
