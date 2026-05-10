const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const config = require('./config');
const requestId = require('./middleware/requestId');
const { authProxy, productProxy, orderProxy } = require('./routes/proxy');

const app = express();

app.set('trust proxy', 1);
app.use(requestId);
app.use(helmet());
app.use(cors());

morgan.token('reqid', (req) => req.requestId || '-');
app.use(
  morgan(
    config.nodeEnv === 'production'
      ? ':remote-addr - :reqid ":method :url" :status :res[content-length] - :response-time ms'
      : ':method :url :status :response-time ms reqid=:reqid',
  ),
);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'gateway', timestamp: new Date().toISOString() });
});

app.get('/', (req, res) => {
  res.json({
    service: 'gateway',
    routes: {
      'POST /api/auth/signup': '-> auth',
      'POST /api/auth/login': '-> auth',
      'POST /api/auth/refresh': '-> auth',
      'POST /api/auth/logout': '-> auth',
      'GET  /api/auth/me': '-> auth',
      'GET  /api/products': '-> product',
      'GET  /api/products/:idOrSlug': '-> product',
      'POST /api/products': '-> product',
      'POST /api/orders': '-> order',
      'GET  /api/orders': '-> order',
      'GET  /api/orders/:id': '-> order',
    },
  });
});

app.use('/api/auth', authProxy);
app.use('/api/products', productProxy);
app.use('/api/orders', orderProxy);

app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
});

const server = app.listen(config.port, () => {
  console.log(`[gateway] listening on http://localhost:${config.port}`);
  console.log(`[gateway] auth=${config.upstream.auth}`);
  console.log(`[gateway] product=${config.upstream.product}`);
  console.log(`[gateway] order=${config.upstream.order}`);
});

function shutdown(signal) {
  console.log(`[gateway] received ${signal}, shutting down`);
  server.close(() => process.exit(0));
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
