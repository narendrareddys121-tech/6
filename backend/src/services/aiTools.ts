import { z } from "zod";
import { calculateFare } from "./fare.js";
import { AppError } from "../utils/errors.js";

export const aiToolSchemas = {
  calculateFare: z.object({ distanceKm: z.number().positive().max(500), weightKg: z.number().positive().max(100), parcelType: z.enum(["DOCUMENT", "PACKAGE", "FOOD", "FRAGILE", "OTHER"]).optional() }),
  checkPartnerAvailability: z.object({ area: z.string().min(2).max(100) }),
  getBookingStatus: z.object({ bookingId: z.string().min(1) }),
  cancelBooking: z.object({ bookingId: z.string().min(1) }),
  createBooking: z.object({
    pickup: z.string().min(3).max(300),
    destination: z.string().min(3).max(300),
    parcelType: z.enum(["DOCUMENT", "PACKAGE", "FOOD", "FRAGILE", "OTHER"]),
    weightKg: z.number().positive().max(100)
  }),
  getDeliveryPolicy: z.object({ topic: z.enum(["pricing", "cancellation", "tracking", "delivery"]) })
};

export function executeAiTool(name: keyof typeof aiToolSchemas, args: unknown) {
  switch (name) {
    case "calculateFare": {
      const parsed = aiToolSchemas.calculateFare.parse(args);
      return { fare: calculateFare(parsed.distanceKm, parsed.weightKg, parsed.parcelType) };
    }
    case "checkPartnerAvailability": {
      aiToolSchemas.checkPartnerAvailability.parse(args);
      throw new AppError(501, "Partner availability requires the authenticated route handler", "AI_TOOL_CONTEXT_REQUIRED");
    }
    case "getBookingStatus": {
      aiToolSchemas.getBookingStatus.parse(args);
      throw new AppError(501, "Booking status requires authenticated booking access", "AI_TOOL_CONTEXT_REQUIRED");
    }
    case "cancelBooking": {
      aiToolSchemas.cancelBooking.parse(args);
      throw new AppError(501, "Cancellation requires authenticated booking access and explicit confirmation", "AI_TOOL_CONTEXT_REQUIRED");
    }
    case "createBooking": {
      aiToolSchemas.createBooking.parse(args);
      throw new AppError(501, "Booking creation requires authenticated confirmation context", "AI_TOOL_CONTEXT_REQUIRED");
    }
    case "getDeliveryPolicy": {
      const parsed = aiToolSchemas.getDeliveryPolicy.parse(args);
      return {
        topic: parsed.topic,
        policy: parsed.topic === "cancellation" ? "Customers may cancel before pickup begins." : "PICKUP base fare is 49 INR plus distance and weight."
      };
    }
  }
}
