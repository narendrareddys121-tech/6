import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { z } from "zod";
import { authenticate, authorize, AuthRequest } from "../middleware/auth.js";
import { AppError } from "../utils/errors.js";
import multer from "multer";
import { calculateFare } from "../services/fare.js";
import { canTransition } from "../services/bookingState.js";
import { aiToolSchemas, executeAiTool } from "../services/aiTools.js";
import Razorpay from "razorpay";
import mongoose, { type PipelineStage } from "mongoose";
import { PersistedChatMessage, PersistedNotification } from "../models/mongo.js";
import { requestAssistantResponse, streamAssistantResponse } from "../services/aiProvider.js";
import { runAssistantEvaluationSet } from "../services/aiEvaluation.js";
import { getAssistantUsageSummary, recordAssistantUsage } from "../services/aiUsage.js";
import { isPromptInjectionAttempt } from "../services/promptSafety.js";
import { isPostgresConfigured, prisma } from "../services/database.js";
import { redisClient } from "../services/redis.js";
import { fareQuoteCacheKey, redisConfiguration } from "../services/redisConfiguration.js";
import { retrieveDeliveryGuidance } from "../services/rag.js";
import { estimateDeliveryRoute } from "../services/maps.js";
import { sanitizeTextInput, textInput } from "../utils/inputSanitization.js";
import { EmbeddedDeliveryExample, ReferencedDeliveryExample } from "../models/mongo.js";

const router = Router();
const users = new Map<string, { id: string; name: string; email: string; passwordHash: string; role: "CUSTOMER" | "PARTNER" | "ADMIN" }>();
const bookings = new Map<string, any>();
const partnerProfiles = new Map<string, { vehicleType: string; verified: boolean; available: boolean }>();
const payments = new Map<string, any>();
const tickets = new Map<string, any>();
const refreshHashes = new Set<string>();
const chatMessages = new Map<string, any>();
const notifications = new Map<string, any>();
const processedWebhooks = new Set<string>();
const oauthStates = new Map<string, number>();
const notificationPreferences = new Map<string, { bookingNotifications: boolean; paymentNotifications: boolean; marketingMessages: boolean }>();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const aiToolNames = ["calculateFare", "checkPartnerAvailability", "getBookingStatus", "cancelBooking", "createBooking", "getDeliveryPolicy"] as const;
const notificationPreferencesSchema = z.object({
  bookingNotifications: z.boolean(),
  paymentNotifications: z.boolean(),
  marketingMessages: z.boolean()
}).strict();
const defaultNotificationPreferences = {
  bookingNotifications: true,
  paymentNotifications: true,
  marketingMessages: false
};
const relationshipPatterns = {
  models: {
    embedded: EmbeddedDeliveryExample.modelName,
    referenced: ReferencedDeliveryExample.modelName
  },
  embedded: {
    orderId: "order-101",
    customer: { id: "customer-7", name: "Asha" },
    items: [{ type: "PACKAGE", weightKg: 2 }]
  },
  referenced: {
    orderId: "order-101",
    customerId: "customer-7",
    itemIds: ["parcel-12"]
  },
  guidance: {
    embed: "Use for small, bounded data read and updated with its parent.",
    reference: "Use for independently managed or shared entities and unbounded relationships."
  }
};
function isAiToolName(name: string): name is keyof typeof aiToolSchemas {
  return aiToolNames.includes(name as typeof aiToolNames[number]);
}

export async function socketCanTrack(bookingId: string, userId: string, role: "CUSTOMER" | "PARTNER" | "ADMIN") {
  if (isPostgresConfigured()) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { partner: true } });
    return Boolean(booking && (role === "ADMIN" || booking.customerId === userId || booking.partner?.userId === userId));
  }
  const booking = bookings.get(bookingId);
  return Boolean(booking && (role === "ADMIN" || booking.customerId === userId || booking.partnerId === userId));
}

export async function socketCanShareLocation(bookingId: string, userId: string, role: "CUSTOMER" | "PARTNER" | "ADMIN") {
  if (isPostgresConfigured()) {
    if (role !== "PARTNER") return false;
    const partner = await prisma.deliveryPartner.findUnique({ where: { userId } });
    const booking = await prisma.booking.findUnique({ where: { id: bookingId, partnerId: partner?.id } });
    return Boolean(partner?.verified && booking);
  }
  const booking = bookings.get(bookingId);
  return Boolean(booking && role === "PARTNER" && booking.partnerId === userId);
}

const authSchema = z.object({
  name: textInput(2, 100).optional(),
  email: z.string().email(),
  password: z.string().min(12)
});

function sign(id: string, role: "CUSTOMER" | "PARTNER" | "ADMIN") {
  return jwt.sign({ id, role }, process.env.JWT_SECRET || "development-secret", { expiresIn: "15m" });
}

function signRefresh(id: string) {
  const token = jwt.sign({ id, type: "refresh" }, process.env.JWT_REFRESH_SECRET || "development-refresh-secret", { expiresIn: "7d" });
  refreshHashes.add(crypto.createHash("sha256").update(token).digest("hex"));
  return token;
}

function issueTokens(id: string, role: "CUSTOMER" | "PARTNER" | "ADMIN") {
  return { accessToken: sign(id, role), refreshToken: signRefresh(id) };
}

async function issueUserTokens(id: string, role: "CUSTOMER" | "PARTNER" | "ADMIN") {
  const tokens = issueTokens(id, role);
  if (isPostgresConfigured()) {
    const tokenHash = crypto.createHash("sha256").update(tokens.refreshToken).digest("hex");
    await prisma.refreshToken.create({
      data: { userId: id, tokenHash, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }
    });
  }
  return tokens;
}

router.post("/auth/register", async (req, res, next) => {
  try {
    const input = authSchema.parse(req.body);
    const email = input.email.trim().toLowerCase();
    if (users.has(email) || (isPostgresConfigured() && await prisma.user.findUnique({ where: { email } }))) {
      throw new AppError(409, "Email already registered", "CONFLICT");
    }
    const id = crypto.randomUUID();
    const role = "CUSTOMER" as const;
    const name = input.name || email.split("@")[0];
    const passwordHash = await bcrypt.hash(input.password, 12);
    if (isPostgresConfigured()) await prisma.user.create({ data: { id, email, name, passwordHash, role } });
    users.set(email, { id, name, email, passwordHash, role });
    res.status(201).json({ ...await issueUserTokens(id, role), user: { id, name, email, role } });
  } catch (error) { next(error); }
});

router.post("/partners/register", async (req, res, next) => {
  try {
    const input = authSchema.extend({
      name: textInput(2, 100),
      vehicleType: z.enum(["BIKE", "SCOOTER", "CAR", "VAN"])
    }).parse(req.body);
    const email = input.email.trim().toLowerCase();
    if (users.has(email) || (isPostgresConfigured() && await prisma.user.findUnique({ where: { email } }))) {
      throw new AppError(409, "Email already registered", "CONFLICT");
    }
    const id = crypto.randomUUID();
    const role = "PARTNER" as const;
    const passwordHash = await bcrypt.hash(input.password, 12);
    if (isPostgresConfigured()) {
      await prisma.$transaction(async (tx) => {
        await tx.user.create({ data: { id, email, name: input.name, passwordHash, role } });
        await tx.deliveryPartner.create({ data: { userId: id, vehicleType: input.vehicleType, verified: false } });
      });
    }
    users.set(email, {
      id,
      name: input.name,
      email,
      passwordHash,
      role
    });
    partnerProfiles.set(id, { vehicleType: input.vehicleType, verified: false, available: false });
    const tokens = await issueUserTokens(id, role);
    res.status(201).json({
      ...tokens,
      user: { id, name: input.name, email, role, verificationStatus: "PENDING" },
      vehicleType: input.vehicleType
    });
  } catch (error) { next(error); }
});

router.post("/auth/bootstrap-admin", async (req, res, next) => {
  try {
    const input = z.object({
      bootstrapToken: z.string().min(32),
      name: textInput(2, 100),
      email: z.string().email(),
      password: z.string().min(12)
    }).parse(req.body);
    const configuredToken = process.env.ADMIN_BOOTSTRAP_TOKEN;
    if (!configuredToken) throw new AppError(503, "Admin bootstrap is not configured", "ADMIN_BOOTSTRAP_DISABLED");
    const received = Buffer.from(input.bootstrapToken);
    const expected = Buffer.from(configuredToken);
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
      throw new AppError(401, "Invalid bootstrap token", "INVALID_BOOTSTRAP_TOKEN");
    }
    const adminExists = isPostgresConfigured()
      ? await prisma.user.count({ where: { role: "ADMIN" } }) > 0
      : [...users.values()].some((user) => user.role === "ADMIN");
    if (adminExists) throw new AppError(409, "An administrator is already configured", "ADMIN_ALREADY_EXISTS");
    const email = input.email.trim().toLowerCase();
    if (users.has(email) || (isPostgresConfigured() && await prisma.user.findUnique({ where: { email } }))) {
      throw new AppError(409, "Email already registered", "CONFLICT");
    }
    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(input.password, 12);
    if (isPostgresConfigured()) await prisma.user.create({ data: { id, email, name: input.name, passwordHash, role: "ADMIN" } });
    const admin = { id, email, name: input.name, passwordHash, role: "ADMIN" as const };
    users.set(email, admin);
    res.status(201).json({ ...await issueUserTokens(id, admin.role), user: { id, email, name: input.name, role: admin.role } });
  } catch (error) { next(error); }
});

router.post("/auth/login", async (req, res, next) => {
  try {
    const input = authSchema.omit({ name: true }).parse(req.body);
    const email = input.email.trim().toLowerCase();
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const adminHash = process.env.ADMIN_PASSWORD_HASH;
    if (adminEmail && adminHash && email === adminEmail && await bcrypt.compare(input.password, adminHash)) {
      const admin = { id: "configured-admin", name: "PICKUP Administrator", email, passwordHash: adminHash, role: "ADMIN" as const };
      if (isPostgresConfigured()) {
        await prisma.user.upsert({
          where: { email },
          create: { id: admin.id, email, name: admin.name, passwordHash: adminHash, role: "ADMIN" },
          update: { role: "ADMIN", passwordHash: adminHash }
        });
      }
      users.set(email, admin);
      return res.json({ ...await issueUserTokens(admin.id, admin.role), user: { id: admin.id, name: admin.name, email, role: admin.role } });
    }
    let user = users.get(email);
    if (isPostgresConfigured()) {
      const stored = await prisma.user.findUnique({ where: { email } });
      if (stored) user = { id: stored.id, name: stored.name, email: stored.email, passwordHash: stored.passwordHash || "", role: stored.role };
    }
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
    users.set(user.email, user);
    res.json({ ...await issueUserTokens(user.id, user.role), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) { next(error); }
});

const bookingSchema = z.object({
  pickup: textInput(3, 300),
  destination: textInput(3, 300),
  parcelType: z.enum(["DOCUMENT", "PACKAGE", "FOOD", "FRAGILE", "OTHER"]),
  weightKg: z.number().positive().max(100),
  description: textInput(0, 500).optional()
});

async function createBookingRecord(customerId: string, input: z.infer<typeof bookingSchema>) {
  const id = `PICK-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const route = await estimateDeliveryRoute(input.pickup, input.destination);
  const { distanceKm, duration, provider } = route;
  const price = calculateFare(distanceKm, input.weightKg, input.parcelType);
  const createdAt = new Date();
  let booking: any = {
    id,
    customerId,
    ...input,
    distanceKm,
    estimatedDuration: duration,
    routeProvider: provider,
    price,
    status: "PENDING",
    history: [{ status: "PENDING", at: createdAt.toISOString() }],
    partnerId: null
  };
  if (isPostgresConfigured()) {
    booking = await prisma.$transaction(async (tx) => {
      const created = await tx.booking.create({
        data: {
          id,
          customerId,
          pickup: input.pickup,
          destination: input.destination,
          parcelType: input.parcelType,
          weightKg: input.weightKg,
          description: input.description,
          distanceKm,
          estimatedDuration: duration,
          routeProvider: provider,
          price,
          status: "PENDING"
        }
      });
      await tx.bookingStatusHistory.create({ data: { bookingId: created.id, status: "PENDING" } });
      return { ...created, history: [{ status: "PENDING", at: createdAt.toISOString() }] };
    });
  }
  bookings.set(id, booking);
  return booking;
}

router.post("/bookings", authenticate, authorize("CUSTOMER"), async (req: AuthRequest, res, next) => {
  try {
    const input = bookingSchema.parse(req.body);
    const booking = await createBookingRecord(req.user!.id, input);
    res.status(201).json({ booking, persistence: isPostgresConfigured() ? "POSTGRESQL" : "IN_MEMORY_DEMO" });
  } catch (error) { next(error); }
});

router.post("/fare/calculate", (req, res, next) => {
  try {
    const input = z.object({
      distanceKm: z.number().positive().max(500),
      weightKg: z.number().positive().max(100),
      parcelType: z.enum(["DOCUMENT", "PACKAGE", "FOOD", "FRAGILE", "OTHER"]).optional()
    }).parse(req.body);
    res.json({ fare: calculateFare(input.distanceKm, input.weightKg, input.parcelType), currency: "INR", mode: "CALCULATED" });
  } catch (error) { next(error); }
});

router.get("/partners/available", async (req, res) => {
  const area = typeof req.query.area === "string" ? textInput(2, 100).parse(req.query.area) : "Bengaluru";
  const cacheKey = `${redisConfiguration.keys.partnerAvailability}${area.toLowerCase()}`;
  if (redisClient?.status === "ready") {
    const cachedValue = await redisClient.get(cacheKey);
    if (cachedValue !== null) return res.json({ ...JSON.parse(cachedValue), cache: "HIT" });
  }
  const respondWithPartners = async (partners: unknown[], mode: string) => {
    const payload = { area, partners, mode };
    if (redisClient?.status === "ready") {
      await redisClient.set(cacheKey, JSON.stringify(payload), "EX", redisConfiguration.ttlSeconds.partnerAvailability);
    }
    return res.json({ ...payload, cache: redisClient?.status === "ready" ? "MISS" : "DISABLED" });
  };
  if (isPostgresConfigured()) {
    const partners = await prisma.deliveryPartner.findMany({
      where: { verified: true, available: true },
      include: { user: { select: { name: true, id: true } } },
      take: 20,
      orderBy: { id: "asc" }
    });
    return respondWithPartners(partners.map(({ user, ...partner }) => ({ ...partner, user })), "POSTGRESQL");
  }
  const activeDemoPartners = [...partnerProfiles.entries()]
    .filter(([, profile]) => profile.verified && profile.available)
    .map(([userId, profile]) => {
      const user = [...users.values()].find((candidate) => candidate.id === userId);
      return {
        id: userId,
        user: user ? { id: user.id, name: user.name } : undefined,
        vehicleType: profile.vehicleType,
        verified: profile.verified,
        available: profile.available
      };
    });
  if (activeDemoPartners.length > 0) {
    return respondWithPartners(activeDemoPartners, "IN_MEMORY_DEMO");
  }
  return respondWithPartners([
    { id: "partner-demo-1", name: "Demo partner · East Bengaluru", vehicleType: "SCOOTER", distanceKm: 2.1, verified: true, available: true, rating: 4.9 },
    { id: "partner-demo-2", name: "Demo partner · South Bengaluru", vehicleType: "BIKE", distanceKm: 3.4, verified: true, available: true, rating: 4.8 }
  ], "LOCAL_DEMO");
});

router.get("/partners/me", authenticate, authorize("PARTNER"), async (req: AuthRequest, res, next) => {
  if (isPostgresConfigured()) {
    const profile = await prisma.deliveryPartner.findUnique({
      where: { userId: req.user!.id },
      include: { user: { select: { id: true, name: true, email: true } } }
    });
    if (!profile) return next(new AppError(404, "Partner profile not found", "PARTNER_NOT_FOUND"));
    return res.json({ partner: profile });
  }
  const profile = partnerProfiles.get(req.user!.id);
  if (!profile) return next(new AppError(404, "Partner profile not found", "PARTNER_NOT_FOUND"));
  res.json({ partner: { userId: req.user!.id, ...profile } });
});

router.patch("/partners/me/availability", authenticate, authorize("PARTNER"), async (req: AuthRequest, res, next) => {
  const { available } = z.object({ available: z.boolean() }).parse(req.body);
  if (isPostgresConfigured()) {
    const profile = await prisma.deliveryPartner.findUnique({ where: { userId: req.user!.id } });
    if (!profile) return next(new AppError(404, "Partner profile not found", "PARTNER_NOT_FOUND"));
    if (available && !profile.verified) return next(new AppError(403, "Partner verification is required", "PARTNER_NOT_VERIFIED"));
    const updated = await prisma.deliveryPartner.update({ where: { userId: req.user!.id }, data: { available } });
    return res.json({ partner: updated });
  }
  const profile = partnerProfiles.get(req.user!.id);
  if (!profile) return next(new AppError(404, "Partner profile not found", "PARTNER_NOT_FOUND"));
  if (available && !profile.verified) return next(new AppError(403, "Partner verification is required", "PARTNER_NOT_VERIFIED"));
  profile.available = available;
  res.json({ partner: { userId: req.user!.id, ...profile } });
});

router.get("/partners/me/earnings", authenticate, authorize("PARTNER"), async (req: AuthRequest, res) => {
  const completed = isPostgresConfigured()
    ? await prisma.booking.findMany({
        where: { partner: { userId: req.user!.id }, status: "DELIVERED" },
        select: { id: true, price: true, updatedAt: true },
        orderBy: { updatedAt: "desc" }
      })
    : [...bookings.values()].filter((booking) => booking.partnerId === req.user!.id && booking.status === "DELIVERED");
  const gross = completed.reduce((total, item) => total + item.price, 0);
  const partnerEarnings = Math.round(gross * 0.8);
  res.json({ completedDeliveries: completed.length, grossFare: gross, partnerEarnings, currency: "INR", commissionRate: 0.2 });
});

router.post("/maps/route", async (req, res, next) => {
  try {
    const { pickup, destination } = z.object({
      pickup: textInput(3, 300),
      destination: textInput(3, 300)
    }).parse(req.body);
    const route = await estimateDeliveryRoute(pickup, destination);
    res.json({
      pickup,
      destination,
      ...route,
      estimatedFare: calculateFare(route.distanceKm, 1)
    });
  } catch (error) { next(error); }
});

router.get("/bookings", authenticate, async (req: AuthRequest, res, next) => {
  if (isPostgresConfigured()) {
    try {
      const where = req.user!.role === "ADMIN" ? {} : req.user!.role === "CUSTOMER"
        ? { customerId: req.user!.id }
        : { OR: [{ partner: { userId: req.user!.id } }, { status: "PENDING" }] };
      const records = await prisma.booking.findMany({
        where,
        include: { history: { orderBy: { createdAt: "asc" } }, payment: true },
        orderBy: { createdAt: "desc" }
      });
      return res.json({ bookings: records, persistence: "POSTGRESQL" });
    } catch (error) { return next(error); }
  }
  const own = [...bookings.values()].filter((b) =>
    req.user!.role === "ADMIN" ||
    b.customerId === req.user!.id ||
    (req.user!.role === "PARTNER" && (b.partnerId === req.user!.id || b.status === "PENDING"))
  );
  res.json({ bookings: own });
});

router.get("/bookings/:id", authenticate, async (req: AuthRequest, res, next) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = isPostgresConfigured()
    ? await prisma.booking.findUnique({ where: { id: bookingId }, include: { history: { orderBy: { createdAt: "asc" } }, payment: true, partner: true } })
    : bookings.get(bookingId);
  if (!booking) return next(new AppError(404, "Booking not found", "NOT_FOUND"));
  const assignedUserId = isPostgresConfigured() && booking.partner
    ? (await prisma.deliveryPartner.findUnique({ where: { id: booking.partnerId! } }))?.userId
    : booking.partnerId;
  if (req.user!.role !== "ADMIN" && booking.customerId !== req.user!.id && assignedUserId !== req.user!.id) {
    return next(new AppError(403, "You cannot access this booking", "FORBIDDEN"));
  }
  res.json({ booking });
});

router.post("/bookings/:id/status", authenticate, authorize("PARTNER", "ADMIN"), async (req: AuthRequest, res, next) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = isPostgresConfigured() ? await prisma.booking.findUnique({ where: { id: bookingId } }) : bookings.get(bookingId);
  if (!booking) return next(new AppError(404, "Booking not found", "NOT_FOUND"));
  const statusSchema = z.object({ status: z.enum(["SEARCHING", "ASSIGNED", "ACCEPTED", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "CANCELLED"]) });
  const { status } = statusSchema.parse(req.body);
  if (req.user!.role === "PARTNER") {
    const partner = isPostgresConfigured() ? await prisma.deliveryPartner.findUnique({ where: { userId: req.user!.id } }) : null;
    const assigned = isPostgresConfigured() ? booking.partnerId === partner?.id : booking.partnerId === req.user!.id;
    if (!assigned) return next(new AppError(403, "You are not assigned to this booking", "FORBIDDEN"));
  }
  if (!canTransition(booking.status, status)) return next(new AppError(409, `Cannot transition booking from ${booking.status} to ${status}`, "INVALID_TRANSITION"));
  if (isPostgresConfigured()) {
    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!current || current.status !== booking.status) throw new AppError(409, "Booking status changed; reload and retry", "BOOKING_CONFLICT");
      const changed = await tx.booking.update({ where: { id: bookingId }, data: { status } });
      await tx.bookingStatusHistory.create({ data: { bookingId, status } });
      return changed;
    });
    return res.json({ booking: updated });
  }
  booking.status = status;
  booking.history.push({ status, at: new Date().toISOString() });
  res.json({ booking });
});

router.post("/bookings/:id/assign", authenticate, authorize("PARTNER"), async (req: AuthRequest, res, next) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = isPostgresConfigured() ? await prisma.booking.findUnique({ where: { id: bookingId } }) : bookings.get(bookingId);
  if (!booking) return next(new AppError(404, "Booking not found", "NOT_FOUND"));
  const partner = isPostgresConfigured() ? await prisma.deliveryPartner.findUnique({ where: { userId: req.user!.id } }) : null;
  if (isPostgresConfigured() && (!partner || !partner.verified || !partner.available)) {
    return next(new AppError(403, "Partner must be approved and available before accepting bookings", "PARTNER_NOT_AVAILABLE"));
  }
  if (!isPostgresConfigured()) {
    const profile = partnerProfiles.get(req.user!.id);
    if (!profile?.verified || !profile.available) return next(new AppError(403, "Partner must be approved and available before accepting bookings", "PARTNER_NOT_AVAILABLE"));
  }
  const partnerId = partner?.id || req.user!.id;
  if (booking.partnerId && booking.partnerId !== partnerId) return next(new AppError(409, "Booking already assigned", "BOOKING_CONFLICT"));
  if (!["PENDING", "SEARCHING"].includes(booking.status)) return next(new AppError(409, "Booking is no longer available", "INVALID_TRANSITION"));
  if (isPostgresConfigured()) {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const claimed = await tx.booking.updateMany({
          where: { id: bookingId, partnerId: null, status: { in: ["PENDING", "SEARCHING"] } },
          data: { partnerId, status: "ASSIGNED" }
        });
        if (claimed.count !== 1) throw new AppError(409, "Booking was already assigned or is unavailable", "BOOKING_CONFLICT");
        await tx.bookingStatusHistory.create({ data: { bookingId, status: "ASSIGNED", note: `Accepted by partner ${req.user!.id}` } });
        return tx.booking.findUnique({ where: { id: bookingId }, include: { history: { orderBy: { createdAt: "asc" } } } });
      });
      return res.json({ booking: updated });
    } catch (error) { return next(error); }
  }
  booking.partnerId = req.user!.id;
  booking.status = "ASSIGNED";
  booking.history.push({ status: "ASSIGNED", at: new Date().toISOString(), partnerId: req.user!.id });
  res.json({ booking });
});

router.post("/bookings/:id/cancel", authenticate, async (req: AuthRequest, res, next) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = isPostgresConfigured() ? await prisma.booking.findUnique({ where: { id: bookingId } }) : bookings.get(bookingId);
  if (!booking) return next(new AppError(404, "Booking not found", "NOT_FOUND"));
  if (req.user!.role !== "ADMIN" && booking.customerId !== req.user!.id) return next(new AppError(403, "You cannot cancel this booking", "FORBIDDEN"));
  if (["PICKED_UP", "IN_TRANSIT", "DELIVERED"].includes(booking.status)) return next(new AppError(409, "Booking can no longer be cancelled", "INVALID_TRANSITION"));
  if (isPostgresConfigured()) {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const result = await tx.booking.updateMany({ where: { id: bookingId, status: booking.status }, data: { status: "CANCELLED" } });
        if (result.count !== 1) throw new AppError(409, "Booking changed; reload and retry", "BOOKING_CONFLICT");
        await tx.bookingStatusHistory.create({ data: { bookingId, status: "CANCELLED", note: "Customer cancellation" } });
        return tx.booking.findUnique({ where: { id: bookingId }, include: { history: { orderBy: { createdAt: "asc" } } } });
      });
      return res.json({ booking: updated });
    } catch (error) { return next(error); }
  }
  booking.status = "CANCELLED";
  booking.history.push({ status: "CANCELLED", at: new Date().toISOString(), reason: "Customer cancellation" });
  res.json({ booking });
});

router.post("/bookings/:id/review", authenticate, authorize("CUSTOMER"), async (req: AuthRequest, res, next) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = isPostgresConfigured() ? await prisma.booking.findUnique({ where: { id: bookingId } }) : bookings.get(bookingId);
  if (!booking) return next(new AppError(404, "Booking not found", "NOT_FOUND"));
  if (booking.customerId !== req.user!.id) return next(new AppError(403, "You cannot review this booking", "FORBIDDEN"));
  if (booking.status !== "DELIVERED") return next(new AppError(409, "Only delivered bookings can be reviewed", "INVALID_TRANSITION"));
  const input = z.object({ rating: z.number().int().min(1).max(5), comment: textInput(0, 500).optional() }).parse(req.body);
  if (isPostgresConfigured()) {
    const review = await prisma.review.create({ data: { bookingId, customerId: req.user!.id, ...input } });
    return res.status(201).json({ review });
  }
  booking.review = input;
  res.status(201).json({ review: input });
});

router.post("/bookings/:id/location", authenticate, authorize("PARTNER"), async (req: AuthRequest, res, next) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = isPostgresConfigured()
    ? await prisma.booking.findUnique({ where: { id: bookingId }, include: { partner: true } })
    : bookings.get(bookingId);
  if (!booking) return next(new AppError(404, "Booking not found", "NOT_FOUND"));
  const assigned = isPostgresConfigured()
    ? booking.partner?.userId === req.user!.id && booking.partner.verified
    : booking.partnerId === req.user!.id;
  if (!assigned) return next(new AppError(403, "You are not assigned to this booking", "FORBIDDEN"));
  const location = z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    source: z.enum(["browser-geolocation", "simulated"]).optional()
  }).strict().parse(req.body);
  if (process.env.NODE_ENV === "production" && location.source !== "browser-geolocation") {
    return next(new AppError(400, "Production location updates must come from device geolocation", "INVALID_LOCATION_SOURCE"));
  }
  const { source, ...coordinates } = location;
  if (isPostgresConfigured()) {
    await prisma.deliveryPartner.update({ where: { userId: req.user!.id }, data: coordinates });
    return res.json({ tracking: { ...coordinates, simulated: false, timestamp: new Date().toISOString() } });
  }
  booking.location = { ...coordinates, simulated: source !== "browser-geolocation", timestamp: new Date().toISOString() };
  res.json({ tracking: booking.location });
});

router.post("/payments/order", authenticate, authorize("CUSTOMER"), async (req: AuthRequest, res, next) => {
  try {
    const { bookingId } = z.object({ bookingId: z.string() }).parse(req.body);
    const booking = bookings.get(bookingId);
    const savedBooking = isPostgresConfigured() ? await prisma.booking.findUnique({ where: { id: bookingId } }) : booking;
    if (!savedBooking) throw new AppError(404, "Booking not found", "NOT_FOUND");
    if (savedBooking.customerId !== req.user!.id) throw new AppError(403, "You cannot pay for this booking", "FORBIDDEN");
    const existing = isPostgresConfigured()
      ? await prisma.payment.findUnique({ where: { bookingId } })
      : payments.get(bookingId);
    if (existing?.status === "PAID") throw new AppError(409, "Booking is already paid", "PAYMENT_ALREADY_CAPTURED");
    if (existing?.razorpayOrderId) {
      return res.json({ mode: "RAZORPAY", orderId: existing.razorpayOrderId, amount: existing.amount, currency: "INR", bookingId });
    }
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      payments.set(bookingId, { bookingId, status: "SANDBOX_CREATED", amount: savedBooking.price * 100, currency: "INR" });
      return res.status(503).json({ error: { code: "PAYMENTS_NOT_CONFIGURED", message: "Configure Razorpay test credentials to create a payment order." }, mode: "SANDBOX" });
    }
    const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
    const order = await razorpay.orders.create({
      amount: savedBooking.price * 100,
      currency: "INR",
      receipt: bookingId,
      notes: { bookingId, customerId: req.user!.id }
    });
    const paymentData = { bookingId, status: "CREATED", razorpayOrderId: order.id, amount: Number(order.amount), currency: order.currency };
    if (isPostgresConfigured()) {
      await prisma.payment.upsert({
        where: { bookingId },
        create: { id: crypto.randomUUID(), ...paymentData },
        update: { status: "CREATED", razorpayOrderId: order.id, amount: Number(order.amount), currency: order.currency }
      });
    }
    payments.set(bookingId, paymentData);
    res.status(201).json({ mode: "RAZORPAY", keyId: process.env.RAZORPAY_KEY_ID, orderId: order.id, amount: order.amount, currency: order.currency, bookingId });
  } catch (error) { next(error); }
});

router.post("/payments/verify", authenticate, authorize("CUSTOMER"), async (req: AuthRequest, res, next) => {
  const input = z.object({
    bookingId: z.string(),
    razorpayOrderId: z.string().optional(),
    razorpayPaymentId: z.string().optional(),
    razorpaySignature: z.string().optional()
  }).parse(req.body);
  const booking = isPostgresConfigured()
    ? await prisma.booking.findUnique({ where: { id: input.bookingId } })
    : bookings.get(input.bookingId);
  if (!booking) return next(new AppError(404, "Booking not found", "NOT_FOUND"));
  if (booking.customerId !== req.user!.id) return next(new AppError(403, "You cannot verify payment for this booking", "FORBIDDEN"));
  const payment = isPostgresConfigured()
    ? await prisma.payment.findUnique({ where: { bookingId: input.bookingId } })
    : payments.get(input.bookingId);
  if (payment?.status === "PAID") return res.json({ mode: "RAZORPAY", verified: true, status: "PAID", bookingId: input.bookingId });
  if (!process.env.RAZORPAY_KEY_SECRET || !input.razorpayOrderId || !input.razorpayPaymentId || !input.razorpaySignature) {
    return res.status(202).json({ mode: "SANDBOX", verified: false, status: "PENDING_CREDENTIALS", message: "No live payment was claimed. Configure Razorpay and provide all verification fields." });
  }
  if (!payment || payment.razorpayOrderId !== input.razorpayOrderId) return next(new AppError(409, "Payment order does not match this booking", "PAYMENT_ORDER_MISMATCH"));
  const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(`${input.razorpayOrderId}|${input.razorpayPaymentId}`).digest("hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  const signatureBuffer = Buffer.from(input.razorpaySignature, "hex");
  if (expectedBuffer.length !== signatureBuffer.length || !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)) return next(new AppError(400, "Invalid payment signature", "PAYMENT_SIGNATURE_INVALID"));
  if (isPostgresConfigured()) {
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({ where: { bookingId: input.bookingId }, data: { status: "PAID", razorpayPaymentId: input.razorpayPaymentId } });
      await tx.booking.update({ where: { id: input.bookingId }, data: { status: "SEARCHING" } });
      await tx.bookingStatusHistory.create({ data: { bookingId: input.bookingId, status: "SEARCHING", note: "Payment verified" } });
    });
  }
  payments.set(input.bookingId, { ...payment, status: "PAID", razorpayPaymentId: input.razorpayPaymentId });
  if (booking) {
    booking.status = "SEARCHING";
    if (booking.history) booking.history.push({ status: "SEARCHING", at: new Date().toISOString(), paymentStatus: "PAID" });
  }
  res.json({ mode: "RAZORPAY", verified: true, status: "PAID", bookingId: input.bookingId });
});

router.post("/payments/webhook", async (req, res, next) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return res.status(202).json({ received: true, processed: false, mode: "SANDBOX", note: "Webhook secret not configured." });
  }
  const signature = req.headers["x-razorpay-signature"];
  if (typeof signature !== "string") return next(new AppError(400, "Webhook signature required", "WEBHOOK_SIGNATURE_REQUIRED"));
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!rawBody) return next(new AppError(400, "Raw webhook body is unavailable", "WEBHOOK_BODY_UNAVAILABLE"));
  const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  const actualBytes = Buffer.from(signature, "hex");
  const expectedBytes = Buffer.from(expected, "hex");
  if (actualBytes.length !== expectedBytes.length || !crypto.timingSafeEqual(actualBytes, expectedBytes)) {
    return next(new AppError(400, "Invalid webhook signature", "WEBHOOK_SIGNATURE_INVALID"));
  }
  const eventId = req.headers["x-razorpay-event-id"];
  if (typeof eventId === "string" && processedWebhooks.has(eventId)) return res.json({ received: true, processed: true, duplicate: true });
  const event = z.object({
    event: z.string(),
    payload: z.object({
      payment: z.object({
        entity: z.object({
          id: z.string(),
          order_id: z.string().nullable().optional(),
          amount: z.number(),
          notes: z.record(z.string(), z.unknown()).optional()
        })
      }).optional()
    }).optional()
  }).safeParse(req.body);
  if (!event.success) return next(new AppError(400, "Invalid Razorpay webhook payload", "WEBHOOK_PAYLOAD_INVALID"));
  if (event.data.event === "payment.captured" && event.data.payload?.payment?.entity) {
    const paid = event.data.payload.payment.entity;
    const bookingId = typeof paid.notes?.bookingId === "string" ? paid.notes.bookingId : undefined;
    const booking = bookingId
      ? (isPostgresConfigured() ? await prisma.booking.findUnique({ where: { id: bookingId } }) : bookings.get(bookingId))
      : undefined;
    const payment = bookingId
      ? (isPostgresConfigured() ? await prisma.payment.findUnique({ where: { bookingId } }) : payments.get(bookingId))
      : undefined;
    if (!booking || !payment || payment.razorpayOrderId !== paid.order_id || payment.amount !== paid.amount) {
      return next(new AppError(409, "Webhook payment does not match an existing order", "WEBHOOK_ORDER_MISMATCH"));
    }
    if (isPostgresConfigured()) {
      await prisma.$transaction(async (tx) => {
        await tx.payment.update({ where: { bookingId: bookingId! }, data: { status: "PAID", razorpayPaymentId: paid.id } });
        await tx.booking.update({ where: { id: bookingId! }, data: { status: "SEARCHING" } });
        await tx.bookingStatusHistory.create({ data: { bookingId: bookingId!, status: "SEARCHING", note: "Payment webhook verified" } });
      });
    }
    payments.set(bookingId!, { ...payment, status: "PAID", razorpayPaymentId: paid.id });
    if (booking) {
      booking.status = "SEARCHING";
      if (booking.history) booking.history.push({ status: "SEARCHING", at: new Date().toISOString(), paymentStatus: "PAID" });
    }
  }
  if (typeof eventId === "string") processedWebhooks.add(eventId);
  res.json({ received: true, processed: true, mode: "RAZORPAY", event: event.data.event });
});

router.get("/bookings/:id/invoice", authenticate, async (req: AuthRequest, res, next) => {
  const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const booking = isPostgresConfigured() ? await prisma.booking.findUnique({ where: { id: bookingId } }) : bookings.get(bookingId);
  if (!booking) return next(new AppError(404, "Booking not found", "NOT_FOUND"));
  if (req.user!.role !== "ADMIN" && booking.customerId !== req.user!.id) return next(new AppError(403, "You cannot view this invoice", "FORBIDDEN"));
  const payment = isPostgresConfigured() ? await prisma.payment.findUnique({ where: { bookingId } }) : payments.get(bookingId);
  res.json({
    invoiceId: `INV-${bookingId}`,
    booking,
    lineItems: [{ description: "Local pickup and delivery", amount: booking.price }],
    currency: "INR",
    paymentStatus: payment?.status || "NOT_CREATED",
    generatedAt: new Date().toISOString()
  });
});

router.post("/auth/refresh", (req, res, next) => {
  const refresh = async () => {
    const { refreshToken } = z.object({ refreshToken: z.string() }).parse(req.body);
    const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    const storedToken = isPostgresConfigured() ? await prisma.refreshToken.findUnique({ where: { tokenHash: hash } }) : null;
    if (isPostgresConfigured() ? !storedToken || storedToken.revoked || storedToken.expiresAt < new Date() : !refreshHashes.has(hash)) {
      throw new AppError(401, "Refresh token revoked or invalid", "INVALID_REFRESH_TOKEN");
    }
    const secret = process.env.JWT_REFRESH_SECRET || (process.env.NODE_ENV === "production" ? "" : "development-refresh-secret");
    if (!secret) throw new AppError(500, "Refresh token service is not configured", "AUTH_CONFIGURATION_ERROR");
    const payload = jwt.verify(refreshToken, secret) as { id: string; type?: string };
    if (payload.type !== "refresh") throw new AppError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN");
    const user = isPostgresConfigured()
      ? await prisma.user.findUnique({ where: { id: payload.id } })
      : [...users.values()].find((candidate) => candidate.id === payload.id);
    if (!user) throw new AppError(401, "Refresh token user not found", "INVALID_REFRESH_TOKEN");
    refreshHashes.delete(hash);
    if (storedToken) await prisma.refreshToken.update({ where: { tokenHash: hash }, data: { revoked: true } });
    res.json(await issueUserTokens(user.id, user.role));
  };
  refresh().catch((error) => {
    if (error instanceof jwt.JsonWebTokenError) return next(new AppError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN"));
    next(error);
  });
});

router.post("/auth/logout", authenticate, async (req: AuthRequest, res, next) => {
  try {
    const { refreshToken } = z.object({ refreshToken: z.string() }).parse(req.body);
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    refreshHashes.delete(tokenHash);
    if (isPostgresConfigured()) {
      const saved = await prisma.refreshToken.findUnique({ where: { tokenHash } });
      if (saved?.userId === req.user!.id) await prisma.refreshToken.update({ where: { tokenHash }, data: { revoked: true } });
    }
    res.json({ loggedOut: true, userId: req.user!.id });
  } catch (error) {
    next(error);
  }
});

router.get("/users/me", authenticate, async (req: AuthRequest, res, next) => {
  if (isPostgresConfigured()) {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, name: true, email: true, role: true, createdAt: true }
    });
    if (!user) return next(new AppError(404, "User not found", "NOT_FOUND"));
    return res.json({ user });
  }
  const user = [...users.values()].find((candidate) => candidate.id === req.user!.id);
  if (!user) return next(new AppError(404, "User not found", "NOT_FOUND"));
  const { passwordHash: _passwordHash, ...safeUser } = user;
  res.json({ user: safeUser });
});

router.patch("/users/me", authenticate, async (req: AuthRequest, res, next) => {
  const { name } = z.object({ name: textInput(2, 100) }).parse(req.body);
  if (isPostgresConfigured()) {
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: { name },
      select: { id: true, name: true, email: true, role: true }
    });
    return res.json({ user });
  }
  const user = [...users.values()].find((candidate) => candidate.id === req.user!.id);
  if (!user) return next(new AppError(404, "User not found", "NOT_FOUND"));
  user.name = name;
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

router.get("/users/me/preferences", authenticate, async (req: AuthRequest, res, next) => {
  try {
    if (isPostgresConfigured()) {
      const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { notificationPreferences: true } });
      if (!user) return next(new AppError(404, "User not found", "NOT_FOUND"));
      const parsed = notificationPreferencesSchema.safeParse(user.notificationPreferences);
      if (!parsed.success) throw new AppError(500, "Stored notification preferences are invalid", "INVALID_STORED_PREFERENCES");
      return res.json({ preferences: { ...defaultNotificationPreferences, ...parsed.data }, mode: "POSTGRESQL" });
    }
    return res.json({
      preferences: { ...defaultNotificationPreferences, ...notificationPreferences.get(req.user!.id) },
      mode: "IN_MEMORY_DEMO"
    });
  } catch (error) {
    next(error);
  }
});

router.put("/users/me/preferences", authenticate, async (req: AuthRequest, res, next) => {
  try {
    const preferences = notificationPreferencesSchema.parse(req.body);
    if (isPostgresConfigured()) {
      const user = await prisma.user.update({
        where: { id: req.user!.id },
        data: { notificationPreferences: preferences },
        select: { notificationPreferences: true }
      });
      const parsed = notificationPreferencesSchema.safeParse(user.notificationPreferences);
      if (!parsed.success) throw new AppError(500, "Stored notification preferences are invalid", "INVALID_STORED_PREFERENCES");
      return res.json({ preferences: parsed.data, mode: "POSTGRESQL" });
    }
    notificationPreferences.set(req.user!.id, preferences);
    res.json({ preferences, mode: "IN_MEMORY_DEMO" });
  } catch (error) {
    next(error);
  }
});

router.get("/auth/google", (_req, res) => {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    return res.status(503).json({ error: { code: "OAUTH_NOT_CONFIGURED", message: "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google OAuth." } });
  }
  const state = crypto.randomBytes(32).toString("base64url");
  oauthStates.set(state, Date.now() + 10 * 60_000);
  res.cookie("pickup_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 10 * 60_000,
    path: "/api/v1/auth/google/callback"
  });
  const callback = process.env.GOOGLE_CALLBACK_URL || "http://localhost:4000/api/v1/auth/google/callback";
  const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorizationUrl.search = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: callback,
    response_type: "code",
    scope: "openid email profile",
    state
  }).toString();
  res.redirect(302, authorizationUrl.toString());
});

router.get("/auth/google/callback", async (req, res, next) => {
  try {
    const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) throw new AppError(503, "Google OAuth is not configured", "OAUTH_NOT_CONFIGURED");
    const code = z.string().min(1).parse(req.query.code);
    const state = z.string().min(1).parse(req.query.state);
    const cookieHeader = req.headers.cookie || "";
    const stateCookie = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith("pickup_oauth_state="))?.slice("pickup_oauth_state=".length);
    const expiry = oauthStates.get(state);
    oauthStates.delete(state);
    res.clearCookie("pickup_oauth_state", { path: "/api/v1/auth/google/callback" });
    if (!expiry || expiry < Date.now() || stateCookie !== state) throw new AppError(400, "OAuth state validation failed", "OAUTH_STATE_INVALID");

    const callback = process.env.GOOGLE_CALLBACK_URL || "http://localhost:4000/api/v1/auth/google/callback";
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: callback,
        grant_type: "authorization_code"
      })
    });
    const tokens = await tokenResponse.json() as { access_token?: string; error?: string };
    if (!tokenResponse.ok || !tokens.access_token) throw new AppError(502, "Google token exchange failed", "OAUTH_PROVIDER_ERROR");
    const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` }
    });
    const profile = await profileResponse.json() as { email?: string; name?: string; verified_email?: boolean };
    if (!profileResponse.ok || !profile.email || profile.verified_email !== true) throw new AppError(502, "Google account email is not verified", "OAUTH_PROFILE_INVALID");
    const email = profile.email.toLowerCase();
    let user = users.get(email);
    if (isPostgresConfigured()) {
      const saved = await prisma.user.findUnique({ where: { email } });
      if (saved) user = { id: saved.id, name: saved.name, email: saved.email, passwordHash: saved.passwordHash || "", role: saved.role };
    }
    if (!user) {
      user = {
        id: crypto.randomUUID(),
        email,
        name: profile.name || profile.email.split("@")[0],
        passwordHash: "",
        role: "CUSTOMER"
      };
      if (isPostgresConfigured()) await prisma.user.create({ data: { id: user.id, email, name: user.name, role: "CUSTOMER" } });
    }
    users.set(user.email, user);
    res.json({ ...await issueUserTokens(user.id, user.role), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) { next(error); }
});

router.post("/uploads/parcel", authenticate, authorize("CUSTOMER"), upload.single("photo"), async (req: AuthRequest, res, next) => {
  try {
    if (!req.file) throw new AppError(400, "Photo file is required", "FILE_REQUIRED");
    if (!["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) throw new AppError(400, "Only JPEG, PNG or WebP images are allowed", "INVALID_FILE_TYPE");
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      throw new AppError(503, "Parcel photo upload is not configured", "UPLOAD_NOT_CONFIGURED");
    }
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = "pickup/parcels";
    const signature = crypto.createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`).digest("hex");
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(req.file.buffer)], { type: req.file.mimetype }), req.file.originalname);
    form.append("api_key", apiKey);
    form.append("timestamp", timestamp);
    form.append("folder", folder);
    form.append("signature", signature);
    const uploadResponse = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, { method: "POST", body: form });
    const uploadResult = await uploadResponse.json() as { secure_url?: string; public_id?: string; error?: { message?: string } };
    if (!uploadResponse.ok || !uploadResult.secure_url) {
      throw new AppError(502, uploadResult.error?.message || "Cloudinary upload failed", "UPLOAD_PROVIDER_ERROR");
    }
    res.status(201).json({ url: uploadResult.secure_url, publicId: uploadResult.public_id, mimeType: req.file.mimetype, size: req.file.size });
  } catch (error) { next(error); }
});

router.post("/partners/documents", authenticate, authorize("PARTNER"), upload.single("document"), async (req: AuthRequest, res, next) => {
  try {
    if (!req.file) throw new AppError(400, "Verification document is required", "FILE_REQUIRED");
    const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!allowed.includes(req.file.mimetype)) throw new AppError(400, "Upload a JPEG, PNG, WebP or PDF document", "INVALID_FILE_TYPE");
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) throw new AppError(503, "Document storage is not configured", "UPLOAD_NOT_CONFIGURED");
    if (!isPostgresConfigured()) throw new AppError(503, "Document verification requires PostgreSQL", "DATABASE_REQUIRED");
    const partner = await prisma.deliveryPartner.findUnique({ where: { userId: req.user!.id } });
    if (!partner) throw new AppError(404, "Partner profile not found", "PARTNER_NOT_FOUND");
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = "pickup/partner-documents";
    const signature = crypto.createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`).digest("hex");
    const resourceType = req.file.mimetype === "application/pdf" ? "raw" : "image";
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(req.file.buffer)], { type: req.file.mimetype }), req.file.originalname);
    form.append("api_key", apiKey);
    form.append("timestamp", timestamp);
    form.append("folder", folder);
    form.append("signature", signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`, { method: "POST", body: form });
    const uploaded = await response.json() as { secure_url?: string; error?: { message?: string } };
    if (!response.ok || !uploaded.secure_url) throw new AppError(502, uploaded.error?.message || "Document upload failed", "UPLOAD_PROVIDER_ERROR");
    const doc = await prisma.partnerDocument.create({
      data: { partnerId: partner.id, type: req.body.type || req.file.mimetype, url: uploaded.secure_url }
    });
    res.status(201).json({ document: doc, verificationStatus: "PENDING" });
  } catch (error) { next(error); }
});

router.post("/support/tickets", authenticate, async (req: AuthRequest, res) => {
  const input = z.object({ subject: textInput(3, 150), message: textInput(10, 3000), priority: z.enum(["LOW", "NORMAL", "HIGH"]).optional() }).parse(req.body);
  if (isPostgresConfigured()) {
    const ticket = await prisma.supportTicket.create({
      data: { userId: req.user!.id, ...input, priority: input.priority || "NORMAL" }
    });
    return res.status(201).json({ ticket, storage: "POSTGRESQL" });
  }
  const id = crypto.randomUUID();
  const ticket = { id, userId: req.user!.id, ...input, priority: input.priority || "NORMAL", status: "OPEN", createdAt: new Date().toISOString() };
  tickets.set(id, ticket);
  res.status(201).json({ ticket });
});

router.get("/support/tickets/mine", authenticate, async (req: AuthRequest, res) => {
  if (isPostgresConfigured()) {
    const records = await prisma.supportTicket.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: "desc" },
      take: 100
    });
    return res.json({ tickets: records, storage: "POSTGRESQL" });
  }
  const records = [...tickets.values()].filter((ticket) => ticket.userId === req.user!.id);
  res.json({ tickets: records, storage: "IN_MEMORY_DEMO" });
});

router.post("/mongo/chat-messages", authenticate, async (req: AuthRequest, res) => {
  const input = z.object({ conversationId: textInput(1, 100), role: z.enum(["USER", "ASSISTANT", "SYSTEM"]), content: textInput(1, 5000) }).parse(req.body);
  if (mongoose.connection.readyState === 1) {
    const message = await PersistedChatMessage.create({ ...input, userId: req.user!.id });
    return res.status(201).json({ message, storage: "MONGODB" });
  }
  const id = crypto.randomUUID();
  const message = { id, ...input, userId: req.user!.id, createdAt: new Date().toISOString() };
  chatMessages.set(id, message);
  res.status(201).json({ message, storage: "IN_MEMORY_DEMO" });
});

router.get("/mongo/chat-messages", authenticate, async (req: AuthRequest, res) => {
  const conversationId = typeof req.query.conversationId === "string" ? req.query.conversationId : undefined;
  if (mongoose.connection.readyState === 1) {
    const filter: Record<string, string> = req.user!.role === "ADMIN" ? {} : { userId: req.user!.id };
    if (conversationId) filter.conversationId = conversationId;
    const messages = await PersistedChatMessage.find(filter).sort({ createdAt: 1 }).limit(200).lean();
    return res.json({ messages, storage: "MONGODB" });
  }
  const messages = [...chatMessages.values()].filter((message) =>
    (req.user!.role === "ADMIN" || message.userId === req.user!.id) &&
    (!conversationId || message.conversationId === conversationId)
  );
  res.json({ messages, storage: "IN_MEMORY_DEMO" });
});

router.patch("/mongo/chat-messages/:id", authenticate, async (req: AuthRequest, res, next) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const input = z.object({ content: textInput(1, 5000) }).parse(req.body);
  if (mongoose.connection.readyState === 1) {
    const filter = req.user!.role === "ADMIN" ? { _id: id } : { _id: id, userId: req.user!.id };
    const message = await PersistedChatMessage.findOneAndUpdate(filter, { $set: input }, { new: true, runValidators: true });
    if (!message) return next(new AppError(404, "Chat message not found", "NOT_FOUND"));
    return res.json({ message, storage: "MONGODB" });
  }
  const message = chatMessages.get(id);
  if (!message) return next(new AppError(404, "Chat message not found", "NOT_FOUND"));
  if (req.user!.role !== "ADMIN" && message.userId !== req.user!.id) return next(new AppError(403, "You cannot edit this message", "FORBIDDEN"));
  Object.assign(message, input, { updatedAt: new Date().toISOString() });
  res.json({ message });
});

router.delete("/mongo/chat-messages/:id", authenticate, async (req: AuthRequest, res, next) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (mongoose.connection.readyState === 1) {
    const filter = req.user!.role === "ADMIN" ? { _id: id } : { _id: id, userId: req.user!.id };
    const result = await PersistedChatMessage.deleteOne(filter);
    if (result.deletedCount !== 1) return next(new AppError(404, "Chat message not found", "NOT_FOUND"));
    return res.status(204).send();
  }
  const message = chatMessages.get(id);
  if (message && req.user!.role !== "ADMIN" && message.userId !== req.user!.id) return next(new AppError(403, "You cannot delete this message", "FORBIDDEN"));
  if (!chatMessages.delete(id)) return next(new AppError(404, "Chat message not found", "NOT_FOUND"));
  res.status(204).send();
});

router.post("/notifications", authenticate, authorize("ADMIN"), async (req, res) => {
  const input = z.object({
    userId: z.string().min(1),
    type: z.string().min(1).max(60),
    title: textInput(1, 160),
    body: textInput(1, 1000)
  }).parse(req.body);
  if (mongoose.connection.readyState === 1) {
    const notification = await PersistedNotification.create(input);
    return res.status(201).json({ notification });
  }
  const notification = { id: crypto.randomUUID(), ...input, read: false, createdAt: new Date().toISOString() };
  notifications.set(notification.id, notification);
  res.status(201).json({ notification, storage: "IN_MEMORY_DEMO" });
});

router.get("/notifications", authenticate, async (req: AuthRequest, res) => {
  if (mongoose.connection.readyState === 1) {
    const records = await PersistedNotification.find({ userId: req.user!.id }).sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ notifications: records, storage: "MONGODB" });
  }
  const records = [...notifications.values()].filter((item) => item.userId === req.user!.id);
  res.json({ notifications: records, storage: "IN_MEMORY_DEMO" });
});

router.patch("/notifications/:id/read", authenticate, async (req: AuthRequest, res, next) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (mongoose.connection.readyState === 1) {
    const record = await PersistedNotification.findOneAndUpdate(
      { _id: id, userId: req.user!.id },
      { $set: { read: true } },
      { new: true, runValidators: true }
    );
    if (!record) return next(new AppError(404, "Notification not found", "NOT_FOUND"));
    return res.json({ notification: record });
  }
  const record = notifications.get(id);
  if (!record || record.userId !== req.user!.id) return next(new AppError(404, "Notification not found", "NOT_FOUND"));
  record.read = true;
  res.json({ notification: record, storage: "IN_MEMORY_DEMO" });
});

router.post("/notifications/email", authenticate, authorize("ADMIN"), async (req, res, next) => {
  try {
    const input = z.object({
      to: z.string().email(),
      subject: textInput(3, 180),
      text: textInput(1, 5000)
    }).parse(req.body);
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;
    if (!apiKey || !from) throw new AppError(503, "Email provider is not configured", "EMAIL_NOT_CONFIGURED");
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [input.to], subject: input.subject, text: input.text }),
      signal: AbortSignal.timeout(10_000)
    });
    const result = await response.json() as { id?: string; message?: string };
    if (!response.ok || !result.id) throw new AppError(502, result.message || "Email provider request failed", "EMAIL_PROVIDER_ERROR");
    res.status(202).json({ accepted: true, providerMessageId: result.id });
  } catch (error) { next(error); }
});

router.get("/support/tickets", authenticate, authorize("ADMIN"), async (_req, res) => {
  if (isPostgresConfigured()) {
    const records = await prisma.supportTicket.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    return res.json({ tickets: records, storage: "POSTGRESQL" });
  }
  res.json({ tickets: [...tickets.values()] });
});

router.patch("/support/tickets/:id/status", authenticate, authorize("ADMIN"), async (req, res, next) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { status } = z.object({ status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]) }).parse(req.body);
    if (isPostgresConfigured()) {
      const ticket = await prisma.supportTicket.update({ where: { id }, data: { status } });
      return res.json({ ticket });
    }
    const ticket = tickets.get(id);
    if (!ticket) return next(new AppError(404, "Support request not found", "NOT_FOUND"));
    ticket.status = status;
    res.json({ ticket });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2025") {
      return next(new AppError(404, "Support request not found", "NOT_FOUND"));
    }
    next(error);
  }
});

router.get("/admin/dashboard", authenticate, authorize("ADMIN"), async (_req, res) => {
  if (isPostgresConfigured()) {
    const [customers, partners, totalBookings, delivered, revenue, openTickets] = await Promise.all([
      prisma.user.count({ where: { role: "CUSTOMER" } }),
      prisma.deliveryPartner.count(),
      prisma.booking.count(),
      prisma.booking.count({ where: { status: "DELIVERED" } }),
      prisma.payment.aggregate({ where: { status: "PAID" }, _sum: { amount: true } }),
      prisma.supportTicket.count({ where: { status: "OPEN" } })
    ]);
    return res.json({ customers, partners, bookings: totalBookings, delivered, revenue: revenue._sum.amount || 0, openTickets });
  }
  const allBookings = [...bookings.values()];
  res.json({
    customers: [...users.values()].filter((user) => user.role === "CUSTOMER").length,
    partners: [...users.values()].filter((user) => user.role === "PARTNER").length,
    bookings: allBookings.length,
    delivered: allBookings.filter((booking) => booking.status === "DELIVERED").length,
    revenue: [...payments.values()].reduce((sum, payment) => sum + (payment.status === "PAID" ? payment.amount : 0), 0),
    openTickets: [...tickets.values()].filter((ticket) => ticket.status === "OPEN").length
  });
});

router.post("/admin/partners/:userId/approve", authenticate, authorize("ADMIN"), async (req, res, next) => {
    try {
      const userId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
      if (isPostgresConfigured()) {
        const partner = await prisma.deliveryPartner.update({ where: { userId }, data: { verified: true } });
        return res.json({ partner, verificationStatus: "APPROVED" });
      }
      const profile = partnerProfiles.get(userId);
      if (!profile) return next(new AppError(404, "Partner not found", "NOT_FOUND"));
      profile.verified = true;
      return res.json({ partner: { userId, ...profile }, verificationStatus: "APPROVED" });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2025") {
        return next(new AppError(404, "Partner not found", "NOT_FOUND"));
      }
      next(error);
    }
  });

router.get("/admin/partners/:userId", authenticate, authorize("ADMIN"), async (req, res, next) => {
    const userId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
    if (isPostgresConfigured()) {
      const partner = await prisma.deliveryPartner.findUnique({ where: { userId } });
      if (!partner) return next(new AppError(404, "Partner not found", "NOT_FOUND"));
      return res.json({ partner });
    }
    const profile = partnerProfiles.get(userId);
    if (!profile) return next(new AppError(404, "Partner not found", "NOT_FOUND"));
    res.json({ partner: { userId, ...profile } });
  });

router.get("/admin/users", authenticate, authorize("ADMIN"), async (req, res) => {
    const role = z.enum(["CUSTOMER", "PARTNER", "ADMIN"]).optional().parse(req.query.role);
    if (isPostgresConfigured()) {
      const records = await prisma.user.findMany({
        where: role ? { role } : {},
        select: { id: true, name: true, email: true, role: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 200
      });
      return res.json({ users: records });
    }
    const records = [...users.values()]
      .filter((user) => !role || user.role === role)
      .map(({ passwordHash: _passwordHash, ...user }) => user);
    res.json({ users: records });
  });

router.get("/admin/bookings", authenticate, authorize("ADMIN"), async (_req, res) => {
    if (isPostgresConfigured()) {
      const records = await prisma.booking.findMany({
        include: {
          customer: { select: { id: true, name: true, email: true } },
          partner: { include: { user: { select: { id: true, name: true } } } },
          payment: true
        },
        orderBy: { createdAt: "desc" },
        take: 200
      });
      return res.json({ bookings: records });
    }
    res.json({ bookings: [...bookings.values()] });
  });

router.get("/admin/payments", authenticate, authorize("ADMIN"), async (_req, res) => {
    if (isPostgresConfigured()) {
      const records = await prisma.payment.findMany({
        include: { booking: { select: { id: true, customerId: true, price: true } } },
        orderBy: { id: "desc" },
        take: 200
      });
      return res.json({ payments: records });
    }
    res.json({ payments: [...payments.values()] });
});

router.post("/ai/chat", authenticate, async (req: AuthRequest, res) => {
  const { message, confirmed = false, conversationId, confirmedBooking, confirmedCancellationBookingId } = z.object({
    message: textInput(1, 2000),
    confirmed: z.boolean().optional(),
    conversationId: z.string().optional(),
    confirmedBooking: aiToolSchemas.createBooking.optional(),
    confirmedCancellationBookingId: z.string().min(1).optional()
  }).parse(req.body);
  if (isPromptInjectionAttempt(message)) {
    return res.status(400).json({
      error: { code: "PROMPT_INJECTION_BLOCKED", message: "Request appears to override instructions and was blocked." },
      toolExecuted: false
    });
  }
  if (process.env.AI_API_KEY) {
    let toolCallsExecuted = 0;
    let createdBooking: any = null;
    const result = await requestAssistantResponse({
      message,
      conversationId: conversationId || crypto.randomUUID(),
      confirmed,
      executeTool: async (name, args) => {
        if (!isAiToolName(name)) {
          throw new AppError(400, "AI tool is not allowlisted", "AI_TOOL_NOT_ALLOWED");
        }
        toolCallsExecuted += 1;
        if (name === "checkPartnerAvailability") {
          const parsed = aiToolSchemas.checkPartnerAvailability.parse(args);
          const availablePartners = isPostgresConfigured()
            ? await prisma.deliveryPartner.count({ where: { verified: true, available: true } })
            : [...partnerProfiles.values()].filter((partner) => partner.verified && partner.available).length;
          return { requestedArea: parsed.area, scope: "all areas; location-specific availability is not configured", availablePartners };
        }
        if (name === "calculateFare") {
          return executeAiTool("calculateFare", aiToolSchemas.calculateFare.parse(args));
        }
        if (name === "getDeliveryPolicy") {
          return executeAiTool("getDeliveryPolicy", aiToolSchemas.getDeliveryPolicy.parse(args));
        }
        if (name === "createBooking") {
          const parsed = aiToolSchemas.createBooking.parse(args);
          if (!confirmed || !confirmedBooking) return { created: false, requiresConfirmation: true, message: "Explicit confirmation of the displayed booking details is required." };
          if (JSON.stringify(parsed) !== JSON.stringify(confirmedBooking)) {
            throw new AppError(409, "AI booking details differ from the details the customer confirmed", "AI_CONFIRMATION_MISMATCH");
          }
          if (createdBooking) return { created: true, bookingId: createdBooking.id, status: createdBooking.status, price: createdBooking.price };
          createdBooking = await createBookingRecord(req.user!.id, bookingSchema.parse(confirmedBooking));
          return { created: true, bookingId: createdBooking.id, status: createdBooking.status, price: createdBooking.price };
        }
        const parsed = aiToolSchemas[name].parse(args);
        const bookingId = parsed.bookingId;
        const booking = isPostgresConfigured()
          ? await prisma.booking.findUnique({ where: { id: bookingId } })
          : bookings.get(bookingId);
        if (!booking) throw new AppError(404, "Booking not found", "NOT_FOUND");
        if (req.user!.role !== "ADMIN" && booking.customerId !== req.user!.id) {
          throw new AppError(403, "You cannot access this booking", "FORBIDDEN");
        }
        if (name === "getBookingStatus") return { bookingId, status: booking.status };
        if (!confirmed || confirmedCancellationBookingId !== bookingId) return { cancelled: false, requiresConfirmation: true };
        if (booking.status === "CANCELLED") return { cancelled: true, bookingId, status: "CANCELLED" };
        if (["PICKED_UP", "IN_TRANSIT", "DELIVERED"].includes(booking.status)) {
          throw new AppError(409, "Booking can no longer be cancelled", "INVALID_TRANSITION");
        }
        if (isPostgresConfigured()) {
          await prisma.$transaction(async (tx) => {
            const result = await tx.booking.updateMany({ where: { id: bookingId, status: booking.status }, data: { status: "CANCELLED" } });
            if (result.count !== 1) throw new AppError(409, "Booking changed; reload and retry", "BOOKING_CONFLICT");
            await tx.bookingStatusHistory.create({ data: { bookingId, status: "CANCELLED" } });
          });
        } else {
          booking.status = "CANCELLED";
          booking.history.push({ status: "CANCELLED", at: new Date().toISOString(), reason: "Customer cancellation" });
        }
        return { cancelled: true, bookingId, status: "CANCELLED" };
      }
    });
    const { output, usage } = result;
    const meteredUsage = recordAssistantUsage(usage);
    let booking = createdBooking;
    const outputMatchesConfirmation = confirmedBooking &&
      output.pickupLocation === confirmedBooking.pickup &&
      output.destination === confirmedBooking.destination &&
      output.parcelType === confirmedBooking.parcelType &&
      output.weightKg === confirmedBooking.weightKg;
    if (!booking && confirmed && outputMatchesConfirmation) {
      booking = await createBookingRecord(req.user!.id, bookingSchema.parse(confirmedBooking));
    }
    return res.json({
      mode: "LIVE_LLM",
      reply: booking ? `${output.reply} Booking ${booking.id} was created after your confirmation.` : output.reply,
      structured: output,
      conversationId: conversationId || crypto.randomUUID(),
      toolExecuted: Boolean(booking) || toolCallsExecuted > 0,
      toolCallsExecuted,
      booking,
      usage: meteredUsage
    });
  }
  if (!process.env.AI_API_KEY) {
    const pickup = /from ([^,]+) to /i.exec(message)?.[1] || (/Koramangala/i.test(message) ? "Koramangala" : null);
    const destination = /to ([^.]+)$/i.exec(message)?.[1]?.trim() || (/Whitefield/i.test(message) ? "Whitefield" : null);
    const complete = Boolean(pickup && destination && /parcel|package|document/i.test(message));
    const matchesConfirmation = confirmedBooking &&
      confirmedBooking.pickup === pickup &&
      confirmedBooking.destination === destination &&
      confirmedBooking.parcelType === "PACKAGE" &&
      confirmedBooking.weightKg === 2;
    const canCreate = confirmed === true && complete && Boolean(matchesConfirmation);
    let bookingCreated = null;
    let createdId: string | null = null;
    if (canCreate) {
      bookingCreated = await createBookingRecord(req.user!.id, bookingSchema.parse(confirmedBooking));
      createdId = bookingCreated.id;
    }
    res.json({
      mode: "DEMO",
      reply: complete
        ? (canCreate ? `Confirmed and created booking ${createdId}.` : "I found the route and parcel. Confirm explicitly to create the booking.")
        : "I need a pickup, destination, and parcel type. No booking has been created.",
      structured: { pickup, destination, parcelType: complete ? "PACKAGE" : null, weightKg: complete ? 2 : null, estimatedPrice: complete ? calculateFare(12, 2, "PACKAGE") : null, confirmed: confirmed === true },
      conversationId: conversationId || crypto.randomUUID(),
      toolExecuted: canCreate,
      booking: bookingCreated,
      usage: { mode: "DEMO", providerTokens: null, costUSD: null }
    });
  }
});

router.get("/ai/stream", authenticate, async (req, res, next) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  if (!process.env.AI_API_KEY) {
    const chunks = ["Demo stream: ", "configure an AI provider ", "for live generated text."];
    for (const delta of chunks) res.write(`data: ${JSON.stringify({ delta, mode: "DEMO" })}\n\n`);
    res.write("data: [DONE]\n\n");
    return res.end();
  }
  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });
  try {
    for await (const delta of streamAssistantResponse({ message: String(req.query.message || "Help me understand PICKUP delivery."), signal: controller.signal })) {
      res.write(`data: ${JSON.stringify({ delta, mode: "LIVE_LLM" })}\n\n`);
    }
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ error: error instanceof Error ? error.message : "AI stream failed" })}\n\n`);
      res.end();
      return;
    }
    next(error);
  }
});

router.get("/ai/rag", authenticate, (req, res, next) => {
  try {
    const query = z.string().trim().min(2).max(500).parse(req.query.q ?? "delivery");
    res.json(retrieveDeliveryGuidance(query));
  } catch (error) {
    next(error);
  }
});

router.get("/ai/evaluations", authenticate, authorize("ADMIN"), (_req, res) => {
  res.json(runAssistantEvaluationSet());
});

router.post("/ai/tools/:name", authenticate, async (req: AuthRequest, res, next) => {
  try {
    const name = req.params.name as keyof typeof aiToolSchemas;
    if (!["calculateFare", "checkPartnerAvailability", "getDeliveryPolicy"].includes(name)) {
      throw new AppError(400, "AI tool is not allowlisted", "AI_TOOL_NOT_ALLOWED");
    }
    let toolResult: unknown;
    if (name === "checkPartnerAvailability") {
      const input = aiToolSchemas.checkPartnerAvailability.parse(req.body);
      const availablePartners = isPostgresConfigured()
        ? await prisma.deliveryPartner.count({ where: { verified: true, available: true } })
        : [...partnerProfiles.values()].filter((partner) => partner.verified && partner.available).length;
      toolResult = { requestedArea: input.area, scope: "all areas; location-specific availability is not configured", availablePartners };
    } else {
      toolResult = executeAiTool(name, req.body);
    }
    res.json({ tool: name, result: toolResult, executedBy: req.user!.id });
  } catch (error) { next(error); }
});

router.get("/ai/evaluations/full", authenticate, authorize("ADMIN"), (_req, res) => {
  res.json(runAssistantEvaluationSet());
});

router.get("/ai/usage", authenticate, authorize("ADMIN"), (_req, res) => {
  res.json(getAssistantUsageSummary());
});

router.get("/system/redis", authenticate, (_req, res) => {
  res.json({
    mode: redisClient?.status === "ready" ? "CONNECTED" : process.env[redisConfiguration.urlEnvironmentVariable] ? "UNAVAILABLE" : "NOT_CONFIGURED",
    cacheKeys: Object.values(redisConfiguration.keys),
    ttlSeconds: redisConfiguration.ttlSeconds,
    rateLimit: redisConfiguration.rateLimit,
    status: redisClient?.status === "ready" ? "Redis connection is healthy" : "Redis cache is unavailable"
  });
});

router.post("/system/cache/fare", async (req, res, next) => {
  try {
    const input = z.object({ distanceKm: z.number().positive(), weightKg: z.number().positive(), parcelType: z.enum(["DOCUMENT", "PACKAGE", "FOOD", "FRAGILE", "OTHER"]).optional() }).parse(req.body);
    const key = fareQuoteCacheKey(input);
    if (redisClient?.status === "ready") {
      const cachedValue = await redisClient.get(key);
      if (cachedValue !== null) return res.json({ cached: true, key, ttlSeconds: redisConfiguration.ttlSeconds.fareQuote, value: Number(cachedValue), mode: "REDIS" });
      const fare = calculateFare(input.distanceKm, input.weightKg, input.parcelType);
      await redisClient.set(key, String(fare), "EX", redisConfiguration.ttlSeconds.fareQuote);
      return res.json({ cached: false, key, ttlSeconds: redisConfiguration.ttlSeconds.fareQuote, value: fare, mode: "REDIS" });
    }
    const fare = calculateFare(input.distanceKm, input.weightKg, input.parcelType);
    res.json({ cached: false, key, ttlSeconds: 0, value: fare, mode: "NO_REDIS_FALLBACK" });
  } catch (error) { next(error); }
});

router.get("/system/sql-lab", authenticate, authorize("ADMIN"), async (_req, res, next) => {
  try {
    if (isPostgresConfigured()) {
      const [innerJoin, leftJoin, filtering, grouping, indexPlan] = await Promise.all([
        prisma.$queryRaw<Array<{ bookingId: string; customerName: string }>>`
          SELECT b."id" AS "bookingId", u."name" AS "customerName"
          FROM "Booking" b INNER JOIN "User" u ON u."id" = b."customerId"
          ORDER BY b."createdAt" DESC LIMIT 20
        `,
        prisma.$queryRaw<Array<{ bookingId: string; paymentStatus: string | null }>>`
          SELECT b."id" AS "bookingId", p."status" AS "paymentStatus"
          FROM "Booking" b LEFT JOIN "Payment" p ON p."bookingId" = b."id"
          ORDER BY b."createdAt" DESC LIMIT 20
        `,
        prisma.$queryRaw<Array<{ id: string; status: string; createdAt: Date }>>`
          SELECT "id", "status", "createdAt" FROM "Booking"
          WHERE "status" = ${"DELIVERED"} ORDER BY "createdAt" DESC LIMIT ${20}
        `,
        prisma.$queryRaw<Array<{ status: string; count: number }>>`
          SELECT "status", COUNT(*)::int AS "count" FROM "Booking"
          GROUP BY "status" ORDER BY "status"
        `,
        prisma.$queryRaw<Array<{ "QUERY PLAN": unknown }>>`
          EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT "id" FROM "Booking"
          WHERE "status" = 'DELIVERED' ORDER BY "createdAt" DESC LIMIT 20
        `
      ]);
      return res.json({ mode: "POSTGRESQL", innerJoin, leftJoin, filtering, grouping, indexPlan });
    }

    const records = [...bookings.values()];
    const grouping = [...records.reduce((counts, booking) => {
      counts.set(booking.status, (counts.get(booking.status) ?? 0) + 1);
      return counts;
    }, new Map<string, number>())].map(([status, count]) => ({ status, count }));
    return res.json({
      mode: "IN_MEMORY_DEMO",
      innerJoin: records.flatMap((booking) => {
        const customer = [...users.values()].find((user) => user.id === booking.customerId);
        return customer ? [{ bookingId: booking.id, customerName: customer.name }] : [];
      }).slice(0, 20),
      leftJoin: records.slice(0, 20).map((booking) => ({
        bookingId: booking.id,
        paymentStatus: payments.get(booking.id)?.status ?? null
      })),
      filtering: records.filter((booking) => booking.status === "DELIVERED").slice(0, 20),
      grouping,
      indexPlan: null
    });
  } catch (error) {
    next(error);
  }
});

router.get("/system/mongo-lab", authenticate, authorize("ADMIN"), async (_req, res, next) => {
  const pipeline: PipelineStage[] = [
    { $group: { _id: "$role", count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } }
  ];
  try {
    if (mongoose.connection.readyState === 1) {
      const [aggregation, indexExplain] = await Promise.all([
        PersistedChatMessage.aggregate(pipeline),
        PersistedChatMessage.find({ conversationId: "demo" }).sort({ createdAt: 1 }).limit(20).explain("executionStats")
      ]);
      return res.json({
        mode: "MONGODB",
        crud: "/mongo/chat-messages",
        relationshipPatterns,
        pipeline,
        aggregation,
        indexes: PersistedChatMessage.schema.indexes().map(([keys]) => keys),
        indexExplain
      });
    }

    const counts = new Map<string, number>();
    for (const message of chatMessages.values()) counts.set(message.role, (counts.get(message.role) ?? 0) + 1);
    res.json({
      mode: "IN_MEMORY_DEMO",
      crud: "/mongo/chat-messages",
      relationshipPatterns,
      pipeline,
      aggregation: [...counts].map(([_id, count]) => ({ _id, count })).sort((left, right) => right.count - left.count),
      indexes: PersistedChatMessage.schema.indexes().map(([keys]) => keys),
      indexExplain: null
    });
  } catch (error) {
    next(error);
  }
});

router.get("/system/integrations", (_req, res) => {
  res.json({
    googleMaps: process.env.GOOGLE_MAPS_API_KEY ? "CREDENTIALS_PRESENT" : "NOT_CONFIGURED",
    googleOAuth: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? "CREDENTIALS_PRESENT" : "NOT_CONFIGURED",
    razorpay: process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET ? "CREDENTIALS_PRESENT" : "SANDBOX",
    cloudinary: process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET ? "CREDENTIALS_PRESENT" : "NOT_CONFIGURED",
    aiProvider: process.env.AI_API_KEY ? "CREDENTIALS_PRESENT" : "DEMO",
    redis: redisClient?.status === "ready" ? "CONNECTED" : process.env.REDIS_URL ? "UNAVAILABLE" : "NOT_CONFIGURED",
    mongodb: mongoose.connection.readyState === 1 ? "CONNECTED" : process.env.MONGODB_URI ? "UNAVAILABLE" : "IN_MEMORY_DEMO",
    postgres: isPostgresConfigured() ? "CONNECTED" : process.env.DATABASE_URL ? "UNAVAILABLE" : "NOT_CONFIGURED"
  });
});

router.get("/system/input-safety-demo", (_req, res) => {
  const sample = "  cafe\u0301 delivery\u0000  ";
  res.json({
    inputPreview: JSON.stringify(sample),
    normalized: sanitizeTextInput(sample),
    sqlProtection: "Prisma values are parameterized; never concatenate input into SQL.",
    htmlProtection: "React escapes text by default; do not render untrusted HTML."
  });
});

router.get("/health", (_req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));
router.get("/technical-lab", (_req, res) => res.json({
  concepts: [
    "closures", "event-loop", "hoisting", "promises-vs-callbacks",
    "embedding-vs-referencing", "input-sanitization", "responsive-layout",
    "server-side-rendering", "git-workflow", "REST", "JWT", "MongoDB",
    "Prisma", "Redis", "WebSocket", "AI"
  ],
  relationshipPatterns,
  mode: "INTERACTIVE_DEMONSTRATIONS"
}));
router.use((_req, _res, next) => next(new AppError(404, "Route not found", "NOT_FOUND")));

export default router;
