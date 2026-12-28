import Redis from "ioredis";
import { redisConfiguration, rateLimitCacheKey } from "./redisConfiguration.js";

const redisUrl = process.env[redisConfiguration.urlEnvironmentVariable];

export const redisClient = redisUrl
  ? new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: (attempt) => attempt <= 5 ? Math.min(attempt * 250, 3000) : null
    })
  : null;

if (redisClient) {
  redisClient.on("error", () => undefined);
}

export async function connectRedis() {
  if (!redisClient || redisClient.status === "ready" || redisClient.status === "connecting") return;
  await redisClient.connect();
}

export const redisRateLimitStore = redisClient ? {
  isReady: () => redisClient.status === "ready",
  async increment(clientIdentity: string) {
    const key = rateLimitCacheKey(clientIdentity);
    const result = await redisClient.eval(
      "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return {count, redis.call('TTL', KEYS[1])}",
      1,
      key,
      String(redisConfiguration.rateLimit.windowSeconds)
    );
    if (!Array.isArray(result) || result.length !== 2) {
      throw new Error("Redis returned an invalid rate-limit counter response.");
    }
    const count = Number(result[0]);
    const ttlSeconds = Number(result[1]);
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(ttlSeconds) || ttlSeconds < 0) {
      throw new Error("Redis returned invalid rate-limit counter values.");
    }
    return { count, ttlSeconds };
  }
} : null;
