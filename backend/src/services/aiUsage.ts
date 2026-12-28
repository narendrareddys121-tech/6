export type ProviderUsage = {
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

type UsageAggregate = ProviderUsage & {
  requests: number;
  estimatedCostUsd: number | null;
};

const usageByDayAndModel = new Map<string, UsageAggregate>();

function configuredRate(environmentVariable: string) {
  const value = process.env[environmentVariable];
  if (value === undefined || value.trim() === "") return null;
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error(`${environmentVariable} must be a non-negative USD rate per one million tokens.`);
  }
  return rate;
}

export function recordAssistantUsage(usage: ProviderUsage, at = new Date()) {
  const inputRate = configuredRate("AI_INPUT_COST_USD_PER_MILLION");
  const outputRate = configuredRate("AI_OUTPUT_COST_USD_PER_MILLION");
  const estimatedCostUsd = inputRate === null || outputRate === null
    ? null
    : (usage.promptTokens * inputRate + usage.completionTokens * outputRate) / 1_000_000;
  const day = at.toISOString().slice(0, 10);
  const key = `${day}:${usage.model}`;
  const existing = usageByDayAndModel.get(key);
  const aggregate: UsageAggregate = existing
    ? {
        ...existing,
        promptTokens: existing.promptTokens + usage.promptTokens,
        completionTokens: existing.completionTokens + usage.completionTokens,
        totalTokens: existing.totalTokens + usage.totalTokens,
        requests: existing.requests + 1,
        estimatedCostUsd: existing.estimatedCostUsd === null || estimatedCostUsd === null
          ? null
          : existing.estimatedCostUsd + estimatedCostUsd
      }
    : { ...usage, requests: 1, estimatedCostUsd };
  usageByDayAndModel.set(key, aggregate);
  return { ...usage, estimatedCostUsd };
}

export function getAssistantUsageSummary() {
  const models = [...usageByDayAndModel.entries()]
    .map(([key, usage]) => ({ day: key.slice(0, 10), ...usage }))
    .sort((left, right) => left.day.localeCompare(right.day) || left.model.localeCompare(right.model));
  return {
    retention: "process lifetime; resets when the API restarts",
    requests: models.reduce((total, model) => total + model.requests, 0),
    promptTokens: models.reduce((total, model) => total + model.promptTokens, 0),
    completionTokens: models.reduce((total, model) => total + model.completionTokens, 0),
    totalTokens: models.reduce((total, model) => total + model.totalTokens, 0),
    estimatedCostUsd: models.some((model) => model.estimatedCostUsd === null)
      ? null
      : models.reduce((total, model) => total + (model.estimatedCostUsd ?? 0), 0),
    models
  };
}
