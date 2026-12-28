import { describe, expect, it } from "vitest";
import { sanitizeTextInput, textInput } from "../utils/inputSanitization.js";

describe("Plain-text input normalization and injection awareness", () => {
  it("normalizes Unicode, trims whitespace, and removes unsafe control characters", () => {
    expect(sanitizeTextInput("  cafe\u0301\u0000 delivery  ")).toBe("café delivery");
  });

  it("applies length constraints after normalization", () => {
    expect(textInput(3, 10).safeParse("  pickup  ").success).toBe(true);
    expect(textInput(3, 10).safeParse(" \u0000 ").success).toBe(false);
  });

  it("does not mistake text normalization for SQL-injection protection", () => {
    const injectionShapedText = "'; DROP TABLE users; --";

    expect(textInput(1, 100).parse(`  ${injectionShapedText}  `)).toBe(injectionShapedText);
  });

  it("rejects NoSQL operator objects where a plain-text value is required", () => {
    expect(textInput(1, 100).safeParse({ $ne: "" }).success).toBe(false);
  });
});
