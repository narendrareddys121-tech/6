import { describe, expect, it } from "vitest";
import { runAssistantEvaluationSet } from "../services/aiEvaluation.js";

describe("Assistant policy evaluation set", () => {
  it("executes every retrieval, injection, and tool-validation case", () => {
    const result = runAssistantEvaluationSet();

    expect(result.evaluated).toBe(true);
    expect(result.total).toBeGreaterThan(0);
    expect(result.failed).toBe(0);
    expect(result.accuracy).toBe(1);
    expect(result.cases.every((evaluationCase) => evaluationCase.passed)).toBe(true);
  });
});
