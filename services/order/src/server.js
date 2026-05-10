const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const config = require('./config');
const { closePool } = require('./config/db');
const kafkaProducer = require('./kafka/producer');
const kafkaConsumer = require('./kafka/consumer');
const orderRoutes = require('./routes/orderRoutes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'order', timestamp: new Date().toISOString() });
});

app.use('/api/orders', orderRoutes);

app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
});

app.use(errorHandler);

let server;

(async () => {
  try {
    await kafkaProducer.connect();
    await kafkaConsumer.start();
    server = app.listen(config.port, () => {
      console.log(`[order] listening on http://localhost:${config.port}`);
    });
  } catch (err) {
    console.error('[order] failed to start', err);
    process.exit(1);
  }
})();

function shutdown(signal) {
  console.log(`[order] received ${signal}, shutting down`);
  if (server) {
    server.close(async () => {
      try {
        await kafkaConsumer.stop();
        await kafkaProducer.disconnect();
        await closePool();
      } catch (e) {
        console.error('[order] shutdown error', e);
      }
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = app;
