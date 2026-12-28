import { describe, expect, it } from "vitest";
import { retrieveDeliveryGuidance } from "../services/rag.js";

describe("Local retrieval augmented guidance", () => {
  it("ranks matching documents by TF-IDF cosine similarity", () => {
    const result = retrieveDeliveryGuidance("How is my delivery fare calculated?");

    expect(result.mode).toBe("LOCAL_TFIDF_RAG");
    expect(result.vectorResults[0].id).toBe("faq-pricing");
    expect(result.vectorResults[0].score).toBeGreaterThan(0);
    expect(result.answer).toContain(result.vectorResults[0].text);
  });

  it("returns no documents for a query with no corpus matches", () => {
    const result = retrieveDeliveryGuidance("astronaut nebula telescope");

    expect(result.vectorResults).toEqual([]);
    expect(result.answer).toContain("No matching");
  });
});
