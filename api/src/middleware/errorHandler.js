class AppError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

// Central error handler: every route funnels errors here via asyncHandler,
// so the API returns a consistent JSON error shape instead of leaking
// stack traces or inconsistent formats per route.
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  const statusCode = err.statusCode || 500;
  const body = {
    error: {
      message: statusCode === 500 ? "Internal server error" : err.message,
      code: err.code || undefined,
      details: err.details || undefined,
    },
  };

  if (statusCode === 500) {
    // eslint-disable-next-line no-console
    console.error(err);
  }

  res.status(statusCode).json(body);
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: { message: `Route not found: ${req.method} ${req.originalUrl}` } });
}

module.exports = { AppError, errorHandler, notFoundHandler };
