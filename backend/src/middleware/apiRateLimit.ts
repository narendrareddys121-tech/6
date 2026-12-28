import { rateLimit } from "express-rate-limit";
import type { NextFunction, Request, Response } from "express";
import { redisConfiguration } from "../services/redisConfiguration.js";

export interface ApiRateLimitStore {
  isReady(): boolean;
  increment(clientIdentity: string): Promise<{ count: number; ttlSeconds: number }>;
}

export function createApiRateLimitMiddleware(store: ApiRateLimitStore | null) {
  const localLimiter = rateLimit({
    windowMs: redisConfiguration.rateLimit.windowSeconds * 1000,
    limit: redisConfiguration.rateLimit.maxRequests,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({
      error: { code: "RATE_LIMIT_EXCEEDED", message: "Too many requests; try again later." }
    })
  });

  return async (req: Request, res: Response, next: NextFunction) => {
    if (!store?.isReady()) return localLimiter(req, res, next);

    const clientIdentity = req.ip || req.socket.remoteAddress || "unknown";
    try {
      const { count, ttlSeconds } = await store.increment(clientIdentity);
      if (count > redisConfiguration.rateLimit.maxRequests) {
        res.setHeader("Retry-After", String(Math.max(1, ttlSeconds)));
        return res.status(429).json({
          error: { code: "RATE_LIMIT_EXCEEDED", message: "Too many requests; try again later." }
        });
      }
      return next();
    } catch (error) {
      console.error("Redis rate limiting failed; falling back to process-local limiting.", error);
      return localLimiter(req, res, next);
    }
  };
}
