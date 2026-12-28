import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApiRateLimitMiddleware, type ApiRateLimitStore } from "../middleware/apiRateLimit.js";
import { fareQuoteCacheKey, rateLimitCacheKey } from "../services/redisConfiguration.js";

function testApp(store: ApiRateLimitStore | null) {
  const app = express();
  app.use(createApiRateLimitMiddleware(store));
  app.get("/", (_req, res) => res.json({ ok: true }));
  return app;
}

describe("API rate limiting", () => {
  it("uses the Redis counter and returns retry details when the limit is exceeded", async () => {
    const store: ApiRateLimitStore = {
      isReady: () => true,
      increment: vi.fn().mockResolvedValue({ count: 101, ttlSeconds: 14 })
    };

    const response = await request(testApp(store)).get("/");

    expect(response.status).toBe(429);
    expect(response.headers["retry-after"]).toBe("14");
    expect(response.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
  });

  it("allows requests below the shared Redis limit", async () => {
    const store: ApiRateLimitStore = {
      isReady: () => true,
      increment: vi.fn().mockResolvedValue({ count: 100, ttlSeconds: 12 })
    };

    const response = await request(testApp(store)).get("/");

    expect(response.status).toBe(200);
    expect(store.increment).toHaveBeenCalledOnce();
  });

  it("uses the local limiter when Redis is not ready", async () => {
    const store: ApiRateLimitStore = {
      isReady: () => false,
      increment: vi.fn()
    };

    const response = await request(testApp(store)).get("/");

    expect(response.status).toBe(200);
    expect(store.increment).not.toHaveBeenCalled();
  });

  it("builds stable cache keys without exposing client IPs", () => {
    const fareKey = fareQuoteCacheKey({ distanceKm: 12, weightKg: 2, parcelType: "PACKAGE" });
    const rateLimitKey = rateLimitCacheKey("203.0.113.7");

    expect(fareKey).toBe("pickup:fare:12:2:PACKAGE");
    expect(rateLimitKey).toMatch(/^pickup:rate:[a-f0-9]{64}$/);
    expect(rateLimitKey).not.toContain("203.0.113.7");
  });
});
