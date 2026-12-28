import { afterEach, describe, expect, it, vi } from "vitest";
import { getAssistantUsageSummary, recordAssistantUsage } from "../services/aiUsage.js";

describe("Assistant token and cost monitoring", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("aggregates provider tokens and computes cost from configured rates", () => {
    vi.stubEnv("AI_INPUT_COST_USD_PER_MILLION", "0.15");
    vi.stubEnv("AI_OUTPUT_COST_USD_PER_MILLION", "0.6");

    const usage = recordAssistantUsage({
      model: "test-model",
      promptTokens: 1000,
      completionTokens: 500,
      totalTokens: 1500
    }, new Date("2026-12-28T00:00:00.000Z"));

    expect(usage.estimatedCostUsd).toBeCloseTo(0.00045);
    expect(getAssistantUsageSummary()).toMatchObject({
      requests: 1,
      promptTokens: 1000,
      completionTokens: 500,
      totalTokens: 1500,
      estimatedCostUsd: 0.00045
    });
  });
});
