const Redis = require("ioredis");

let redisReady = false;

const redis = new Redis({
  host: "127.0.0.1",
  port: 6379,
  enableOfflineQueue: true,
  maxRetriesPerRequest: null,
  retryStrategy: (times) => Math.min(times * 200, 2000),
});

redis.on("connect", () => console.log("✅ Redis connected"));

redis.on("ready", () => {
  redisReady = true;
  console.log("🟢 Redis ready");

  global.__REDIS_READY__=true;
});

redis.on("error", (err) => {
  redisReady = false;
  console.log("❌ Redis error:", err.message);
});

redis.on("end", () => {
  redisReady = false;
  console.log("⚠ Redis connection closed");
});

// ✅ IMPORTANT: export FUNCTION, not value
function isRedisAvailable() {
  return redisReady;
}

module.exports = {
  redis,
  isRedisAvailable,
};
