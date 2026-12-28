import { afterEach, describe, expect, it } from "vitest";
import { estimateDeliveryRoute } from "../services/maps.js";

const originalApiKey = process.env.GOOGLE_MAPS_API_KEY;

afterEach(() => {
  if (originalApiKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
  else process.env.GOOGLE_MAPS_API_KEY = originalApiKey;
});

describe("Route estimate adapter", () => {
  it("labels the fixed-distance fallback as local demo data", async () => {
    delete process.env.GOOGLE_MAPS_API_KEY;

    await expect(estimateDeliveryRoute("Koramangala", "Whitefield")).resolves.toEqual({
      distanceKm: 12,
      duration: null,
      provider: "LOCAL_DEMO"
    });
  });
});
