const express = require('express');
const config = require('./config');
const { closePool } = require('./config/db');
const producer = require('./kafka/producer');
const consumer = require('./kafka/consumer');

const app = express();

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'payment', timestamp: new Date().toISOString() });
});

let server;

(async () => {
  try {
    await producer.connect();
    await consumer.start();
    server = app.listen(config.port, () => {
      console.log(`[payment] listening on http://localhost:${config.port}`);
    });
  } catch (err) {
    console.error('[payment] failed to start', err);
    process.exit(1);
  }
})();

function shutdown(signal) {
  console.log(`[payment] received ${signal}, shutting down`);
  if (server) {
    server.close(async () => {
      try {
        await consumer.stop();
        await producer.disconnect();
        await closePool();
      } catch (e) {
        console.error('[payment] shutdown error', e);
      }
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
