const Redis = require('ioredis');
const config = require('./index');

const redis = new Redis(config.redis.url, {
  maxRetriesPerRequest: 3,
  lazyConnect: false,
});

redis.on('error', (err) => console.error('[redis] error', err.message));
redis.on('ready', () => console.log('[redis] connected'));

const KEY_PREFIX = 'product:';

function keyFor(idOrSlug) {
  return `${KEY_PREFIX}${idOrSlug}`;
}

async function get(idOrSlug) {
  try {
    const raw = await redis.get(keyFor(idOrSlug));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.error('[cache] get failed, falling back to DB', err.message);
    return null;
  }
}

async function set(idOrSlug, value) {
  try {
    await redis.set(keyFor(idOrSlug), JSON.stringify(value), 'EX', config.cacheTtlSec);
  } catch (err) {
    console.error('[cache] set failed', err.message);
  }
}

async function invalidate(idOrSlug) {
  try {
    await redis.del(keyFor(idOrSlug));
  } catch (err) {
    console.error('[cache] invalidate failed', err.message);
  }
}

async function invalidateMany(keys) {
  try {
    if (keys.length) await redis.del(...keys.map(keyFor));
  } catch (err) {
    console.error('[cache] invalidateMany failed', err.message);
  }
}

async function disconnect() {
  await redis.quit();
}

module.exports = { get, set, invalidate, invalidateMany, disconnect };
