const { v4: uuidv4 } = require('uuid');

function requestId(req, res, next) {
  const incoming = req.headers['x-request-id'];
  const id = incoming && /^[a-zA-Z0-9-_]{8,128}$/.test(incoming) ? incoming : uuidv4();
  req.requestId = id;
  req.headers['x-request-id'] = id;
  res.set('X-Request-Id', id);
  next();
}

module.exports = requestId;
