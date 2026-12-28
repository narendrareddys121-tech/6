import { z } from "zod";
import { AppError } from "../utils/errors.js";

const routeResponseSchema = z.object({
  routes: z.array(z.object({
    distanceMeters: z.number().positive(),
    duration: z.string().optional()
  })).optional()
});

export async function estimateDeliveryRoute(pickup: string, destination: string) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return { distanceKm: 12, duration: null, provider: "LOCAL_DEMO" as const };
  }

  let response: Response;
  try {
    response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration"
      },
      body: JSON.stringify({
        origin: { address: pickup },
        destination: { address: destination },
        travelMode: "DRIVE",
        languageCode: "en-IN",
        units: "METRIC"
      }),
      signal: AbortSignal.timeout(10_000)
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AppError(504, "Route provider timed out", "MAPS_PROVIDER_TIMEOUT");
    }
    throw new AppError(502, "Route provider could not be reached", "MAPS_PROVIDER_UNAVAILABLE");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AppError(502, "Route provider returned an invalid response", "MAPS_PROVIDER_INVALID_RESPONSE");
  }
  const result = routeResponseSchema.safeParse(payload);
  const route = result.success ? result.data.routes?.[0] : undefined;
  if (!response.ok || !route) {
    throw new AppError(502, "Google Maps could not calculate this route", "MAPS_PROVIDER_ERROR");
  }

  return {
    distanceKm: route.distanceMeters / 1000,
    duration: route.duration ?? null,
    provider: "GOOGLE_ROUTES" as const
  };
}
