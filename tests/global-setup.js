const Redis = require('ioredis');

module.exports = async function globalSetup() {
  const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });
  try {
    await redis.connect();
    const keys = await redis.keys('ratelimit:*');
    if (keys.length) {
      await redis.del(...keys);
      console.log(`[test setup] cleared ${keys.length} rate-limit keys`);
    }
  } catch (err) {
    console.warn(`[test setup] could not clear rate-limit keys: ${err.message}`);
  } finally {
    await redis.quit();
  }
};
