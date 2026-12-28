import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { AppError } from "../utils/errors.js";

export type AuthUser = { id: string; role: "CUSTOMER" | "PARTNER" | "ADMIN" };
export type AuthRequest = Request & { user?: AuthUser };

export function authenticate(req: AuthRequest, _res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  if (!token) return next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret && process.env.NODE_ENV === "production") {
      return next(new AppError(500, "Authentication is not configured", "AUTH_CONFIGURATION_ERROR"));
    }
    const payload = jwt.verify(token, secret || "development-secret");
    const parsed = jwtPayloadSchema.safeParse(payload);
    if (!parsed.success) return next(new AppError(401, "Invalid access token", "INVALID_TOKEN"));
    req.user = parsed.data;
    next();
  } catch {
    next(new AppError(401, "Invalid or expired token", "INVALID_TOKEN"));
  }
}

const jwtPayloadSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["CUSTOMER", "PARTNER", "ADMIN"])
});

export function authorize(...roles: AuthUser["role"][]) {
  return (req: AuthRequest, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
    if (!roles.includes(req.user.role)) return next(new AppError(403, "Insufficient permissions", "FORBIDDEN"));
    next();
  };
}
