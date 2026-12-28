import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as typeof globalThis & { pickupPrisma?: PrismaClient };

export const prisma = globalForPrisma.pickupPrisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.pickupPrisma = prisma;

let postgresAvailable = false;

export async function probePostgres() {
  if (!process.env.DATABASE_URL || process.env.NODE_ENV === "test") {
    postgresAvailable = false;
    return false;
  }
  try {
    await prisma.$connect();
    postgresAvailable = true;
    return true;
  } catch {
    postgresAvailable = false;
    await prisma.$disconnect().catch(() => undefined);
    return false;
  }
}

export function isPostgresConfigured() {
  return postgresAvailable && process.env.NODE_ENV !== "test";
}
