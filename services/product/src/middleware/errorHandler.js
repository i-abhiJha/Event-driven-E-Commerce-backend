function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = status === 500 ? 'Something went wrong' : err.message;

  if (err.name === 'ValidationError') {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = Object.values(err.errors).map((e) => `${e.path}: ${e.message}`).join(', ');
  } else if (err.name === 'CastError') {
    status = 400;
    code = 'INVALID_ID';
    message = 'Invalid id format';
  } else if (err.code === 11000) {
    status = 409;
    code = 'DUPLICATE_KEY';
    message = `Duplicate value for: ${Object.keys(err.keyValue || {}).join(', ')}`;
  }

  if (status === 500) {
    console.error('[ERROR]', err);
  }

  res.status(status).json({ error: { code, message } });
}

module.exports = errorHandler;
