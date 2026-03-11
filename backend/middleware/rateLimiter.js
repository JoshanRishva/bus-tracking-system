const rateLimit = require("express-rate-limit");
const RedisStore = require("rate-limit-redis").default;
const { redis, isRedisAvailable } = require("../config/redis");

const memoryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
});

let redisLimiter = null;

function initRedisLimiter() {
  if (redisLimiter) return redisLimiter;

  try {
    redisLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 100,
      store: new RedisStore({
        sendCommand: (command, ...args) => redis.call(command, ...args),
      }),
    });

    console.log("🟢 Redis rate limiter initialized");
  } catch (err) {
    console.error("⚠ Redis limiter init failed:", err.message);
    redisLimiter = null;
  }

  return redisLimiter;
}

module.exports = (req, res, next) => {
  if (isRedisAvailable()) {
    const limiter = initRedisLimiter();
    if (limiter) return limiter(req, res, next);
  }

  return memoryLimiter(req, res, next);
};
