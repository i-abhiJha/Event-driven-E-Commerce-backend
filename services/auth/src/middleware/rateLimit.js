const { redis } = require('../config/redis');
const config = require('../config');

function ipFromRequest(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff) return xff.split(',')[0].trim();
  return req.ip || req.connection?.remoteAddress || 'unknown';
}

function loginRateLimit() {
  const max = config.rateLimit.loginMax;
  const windowSec = config.rateLimit.loginWindowSec;

  return async function (req, res, next) {
    try {
      const ip = ipFromRequest(req);
      const key = `ratelimit:login:${ip}`;

      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, windowSec);
      }

      const remaining = Math.max(0, max - count);
      res.set('X-RateLimit-Limit', String(max));
      res.set('X-RateLimit-Remaining', String(remaining));

      if (count > max) {
        const ttl = await redis.ttl(key);
        res.set('Retry-After', String(Math.max(ttl, 1)));
        return res.status(429).json({
          error: {
            code: 'RATE_LIMITED',
            message: `Too many login attempts. Try again in ${ttl}s.`,
          },
        });
      }

      next();
    } catch (err) {
      console.error('[rate-limit] redis error, allowing request', err.message);
      next();
    }
  };
}

module.exports = { loginRateLimit };
