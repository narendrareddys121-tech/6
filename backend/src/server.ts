import "./config/loadEnv.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import multer from "multer";
import { createServer } from "node:http";
import { Server } from "socket.io";
import api, { socketCanShareLocation, socketCanTrack } from "./routes/api.js";
import { z, ZodError } from "zod";
import { AppError } from "./utils/errors.js";
import { connectRedis, redisRateLimitStore } from "./services/redis.js";
import { createApiRateLimitMiddleware } from "./middleware/apiRateLimit.js";
import { probePostgres } from "./services/database.js";
import { startScheduledJobs } from "./services/scheduler.js";

if (process.env.NODE_ENV === "production" && (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET)) {
  throw new Error("JWT_SECRET and JWT_REFRESH_SECRET must be configured in production.");
}

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:3000", credentials: true }));
app.use(express.json({
  limit: "1mb",
  verify: (req, _res, buffer) => {
    (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buffer);
  }
}));
app.use("/api/v1", createApiRateLimitMiddleware(redisRateLimitStore));
app.use("/api/v1", api);

if (process.env.NODE_ENV !== "test") {
  connectRedis().catch(() => console.warn("Redis unavailable; Redis-backed features will return explicit fallback status."));
}

if (process.env.MONGODB_URI && process.env.NODE_ENV !== "test") {
  mongoose.connect(process.env.MONGODB_URI).then(() => console.log("MongoDB connected")).catch(() => console.warn("MongoDB unavailable; Mongo models remain demo/configuration artifacts."));
}

if (process.env.NODE_ENV !== "test") {
  probePostgres().then((connected) => {
    if (!connected) console.warn("PostgreSQL unavailable; using the explicit in-memory demo fallback.");
  });
  startScheduledJobs();
}

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof multer.MulterError) {
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
      error: { code: error.code, message: error.code === "LIMIT_FILE_SIZE" ? "Uploaded file exceeds the 5 MB limit" : "Invalid file upload" }
    });
  }
  if (error instanceof ZodError) {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Request validation failed", details: error.flatten() } });
  }
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({ error: { code: error.code, message: error.message } });
  }
  if (error instanceof SyntaxError && "body" in error) {
    return res.status(400).json({ error: { code: "INVALID_JSON", message: "Request body must contain valid JSON" } });
  }
  console.error(error);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" } });
});

const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: process.env.FRONTEND_URL || "http://localhost:3000" } });
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error("Socket authentication required"));
  try {
    const secret = process.env.JWT_SECRET || (process.env.NODE_ENV === "production" ? "" : "development-secret");
    if (!secret) return next(new Error("Socket authentication is not configured"));
    const payload = jwt.verify(token, secret);
    if (typeof payload === "string" || typeof payload.id !== "string" || !["CUSTOMER", "PARTNER", "ADMIN"].includes(String(payload.role))) {
      return next(new Error("Invalid socket token"));
    }
    socket.data.user = { id: payload.id, role: payload.role };
    return next();
  } catch {
    return next(new Error("Invalid socket token"));
  }
});
io.on("connection", (socket) => {
  socket.on("join-tracking", async (bookingId: unknown) => {
    if (typeof bookingId !== "string" || bookingId.length > 100) return;
    const user = socket.data.user as { id: string; role: "CUSTOMER" | "PARTNER" | "ADMIN" };
    if (await socketCanTrack(bookingId, user.id, user.role)) socket.join(`booking:${bookingId}`);
  });
  socket.on("partner-location", async (payload: unknown) => {
    const parsedLocation = z.object({
      bookingId: z.string().min(1).max(100),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      source: z.enum(["browser-geolocation", "simulated"]).optional()
    }).strict().safeParse(payload);
    if (!parsedLocation.success) return;
    const { bookingId, latitude, longitude, source } = parsedLocation.data;
    if (process.env.NODE_ENV === "production" && source !== "browser-geolocation") return;
    const user = socket.data.user as { id: string; role: "CUSTOMER" | "PARTNER" | "ADMIN" };
    if (!await socketCanShareLocation(bookingId, user.id, user.role)) return;
    io.to(`booking:${bookingId}`).emit("tracking-update", {
      bookingId,
      latitude,
      longitude,
      simulated: source !== "browser-geolocation",
      source: source === "browser-geolocation" ? "browser-geolocation" : "demo",
      timestamp: new Date().toISOString()
    });
  });
});

const systemHeartbeat = setInterval(() => {
  io.emit("system-event", { type: "SYSTEM_HEARTBEAT", timestamp: new Date().toISOString() });
}, 60_000);
systemHeartbeat.unref();

const port = Number(process.env.PORT || 4000);
if (process.env.NODE_ENV !== "test") httpServer.listen(port, () => console.log(`PICKUP API listening on http://localhost:${port}`));

export { app, httpServer, io };
