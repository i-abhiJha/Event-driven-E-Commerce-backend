const Redis = require('ioredis');
const config = require('./index');

const redis = new Redis(config.redis.url, { maxRetriesPerRequest: 3 });

redis.on('error', (err) => console.error('[redis] error', err.message));
redis.on('ready', () => console.log('[redis] connected'));

async function disconnect() {
  await redis.quit();
}

module.exports = { redis, disconnect };
