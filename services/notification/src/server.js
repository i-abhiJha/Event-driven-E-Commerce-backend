const express = require('express');
const config = require('./config');
const consumer = require('./kafka/consumer');

const app = express();

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'notification', timestamp: new Date().toISOString() });
});

let server;

(async () => {
  try {
    await consumer.start();
    server = app.listen(config.port, () => {
      console.log(`[notification] listening on http://localhost:${config.port}`);
    });
  } catch (err) {
    console.error('[notification] failed to start', err);
    process.exit(1);
  }
})();

function shutdown(signal) {
  console.log(`[notification] received ${signal}, shutting down`);
  if (server) {
    server.close(async () => {
      try { await consumer.stop(); } catch (e) { console.error(e); }
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
