const knowledgeBase = [
  { id: "faq-pricing", text: "PICKUP base fare is ₹49 plus distance and parcel weight. The final fare is shown before the customer confirms a booking." },
  { id: "faq-cancellation", text: "Customers can cancel a delivery before pickup begins. A delivery already in transit cannot be cancelled." },
  { id: "faq-tracking", text: "Customers can view delivery status and booking history. Location points in the local demo are simulated, not live GPS." },
  { id: "faq-partners", text: "Delivery partners must be verified before they can accept a delivery request." },
  { id: "faq-payments", text: "Payment is not complete until the server verifies the payment provider signature." }
];

function tokenize(text: string) {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function termCounts(tokens: string[]) {
  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  return counts;
}

function vectorize(tokens: string[], documentFrequency: Map<string, number>) {
  const counts = termCounts(tokens);
  const vector = new Map<string, number>();
  for (const [term, count] of counts) {
    const inverseDocumentFrequency = Math.log((knowledgeBase.length + 1) / ((documentFrequency.get(term) ?? 0) + 1)) + 1;
    vector.set(term, (1 + Math.log(count)) * inverseDocumentFrequency);
  }
  return vector;
}

function cosineSimilarity(left: Map<string, number>, right: Map<string, number>) {
  let dotProduct = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;
  for (const value of left.values()) leftMagnitude += value * value;
  for (const value of right.values()) rightMagnitude += value * value;
  for (const [term, value] of left) dotProduct += value * (right.get(term) ?? 0);
  if (leftMagnitude === 0 || rightMagnitude === 0) return 0;
  return dotProduct / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
}

const documentFrequency = new Map<string, number>();
const documentVectors = knowledgeBase.map((document) => {
  const tokens = new Set(tokenize(document.text));
  for (const token of tokens) documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
  return { document, tokens: [...tokens] };
});

export function retrieveDeliveryGuidance(query: string, limit = 3) {
  const queryTokens = tokenize(query);
  const queryVector = vectorize(queryTokens, documentFrequency);
  const queryEmbedding = Object.fromEntries([...queryVector.entries()].sort(([left], [right]) => left.localeCompare(right)));
  const vectorResults = documentVectors
    .map(({ document, tokens }) => ({
      ...document,
      score: cosineSimilarity(queryVector, vectorize(tokens, documentFrequency))
    }))
    .filter((result) => result.score > 0)
    .sort((left, right) => right.score - left.score || left.id.localeCompare(right.id))
    .slice(0, limit)
    .map((result) => ({ ...result, score: Number(result.score.toFixed(4)) }));
  const answer = vectorResults.length
    ? vectorResults.map((result) => result.text).join(" ")
    : "No matching delivery guidance was found in the local knowledge base.";

  return {
    mode: "LOCAL_TFIDF_RAG" as const,
    generation: "EXTRACTIVE_LOCAL" as const,
    query,
    queryEmbedding,
    vectorResults,
    answer
  };
}
