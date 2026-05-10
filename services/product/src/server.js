const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const config = require('./config');
const { connect, disconnect } = require('./config/db');
const cache = require('./config/cache');
const productRoutes = require('./routes/productRoutes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'product', timestamp: new Date().toISOString() });
});

app.use('/api/products', productRoutes);

app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
});

app.use(errorHandler);

let server;

(async () => {
  try {
    await connect();
    server = app.listen(config.port, () => {
      console.log(`[product] listening on http://localhost:${config.port}`);
    });
  } catch (err) {
    console.error('[product] failed to start', err);
    process.exit(1);
  }
})();

function shutdown(signal) {
  console.log(`[product] received ${signal}, shutting down`);
  if (server) {
    server.close(async () => {
      try {
        await disconnect();
        await cache.disconnect();
      } catch (e) { console.error(e); }
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = app;
