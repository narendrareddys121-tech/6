import { createHash } from "node:crypto";

export const redisConfiguration = {
  urlEnvironmentVariable: "REDIS_URL",
  keys: {
    fareQuote: "pickup:fare:",
    partnerAvailability: "pickup:partners:available:",
    bookingLock: "pickup:booking-lock:",
    rateLimit: "pickup:rate:"
  },
  ttlSeconds: {
    fareQuote: 300,
    partnerAvailability: 30,
    bookingLock: 10,
    rateLimit: 60
  },
  rateLimit: {
    windowSeconds: 60,
    maxRequests: 100
  }
} as const;

export function fareQuoteCacheKey(input: { distanceKm: number; weightKg: number; parcelType?: string }) {
  return `${redisConfiguration.keys.fareQuote}${input.distanceKm}:${input.weightKg}:${input.parcelType || "PACKAGE"}`;
}

export function rateLimitCacheKey(clientIdentity: string) {
  const identityHash = createHash("sha256").update(clientIdentity).digest("hex");
  return `${redisConfiguration.keys.rateLimit}${identityHash}`;
}
