import { describe, it, expect } from "vitest";
import { calculateFare } from "../services/fare.js";
import { canTransition } from "../services/bookingState.js";
import { executeAiTool } from "../services/aiTools.js";

describe("Critical business utilities", () => {
  it("calculates a fare deterministically", () => {
    expect(calculateFare(12, 2, "PACKAGE")).toBe(199);
  });

  it("rejects invalid fare inputs", () => {
    expect(() => calculateFare(-1, 2)).toThrow();
  });

  it("allows valid status transitions and rejects invalid ones", () => {
    expect(canTransition("PENDING", "ASSIGNED")).toBe(true);
    expect(canTransition("DELIVERED", "CANCELLED")).toBe(false);
  });

  it("executes allowlisted AI tools", () => {
    expect(executeAiTool("calculateFare", { distanceKm: 12, weightKg: 2, parcelType: "PACKAGE" })).toEqual({ fare: 199 });
  });

  it("validates AI tool inputs", () => {
    expect(() => executeAiTool("calculateFare", { distanceKm: -1, weightKg: 2 })).toThrow();
  });
});
