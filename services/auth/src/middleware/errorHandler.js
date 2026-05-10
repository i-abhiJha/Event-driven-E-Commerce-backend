function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message = status === 500 ? 'Something went wrong' : err.message;

  if (status === 500) {
    console.error('[ERROR]', err);
  }

  res.status(status).json({ error: { code, message } });
}

module.exports = errorHandler;
