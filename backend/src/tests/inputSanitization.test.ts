import { describe, expect, it } from "vitest";
import { sanitizeTextInput, textInput } from "../utils/inputSanitization.js";

describe("Plain-text input normalization", () => {
  it("normalizes Unicode, trims whitespace, and removes unsafe control characters", () => {
    expect(sanitizeTextInput("  cafe\u0301\u0000 delivery  ")).toBe("café delivery");
  });

  it("applies length constraints after normalization", () => {
    expect(textInput(3, 10).safeParse("  pickup  ").success).toBe(true);
    expect(textInput(3, 10).safeParse(" \u0000 ").success).toBe(false);
  });
});
