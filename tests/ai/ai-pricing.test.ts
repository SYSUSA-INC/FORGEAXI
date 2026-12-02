/**
 * BL-AI-COST — a call's provider cost, priced by its model.
 */
import { describe, expect, it } from "vitest";
import { blendedPerMTok, callCostUsd, modelPrice } from "@/lib/ai-pricing";

const t = (p: Partial<Parameters<typeof callCostUsd>[0]>) => ({ model: "claude-sonnet-4-6", inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, batched: false, ...p });

describe("callCostUsd", () => {
  it("prices input and output by the model", () => {
    expect(callCostUsd(t({ inputTokens: 1_000_000, outputTokens: 1_000_000 }))).toEqual({ usd: 18, priced: true });
    expect(callCostUsd(t({ model: "claude-haiku-4-5-20251001", inputTokens: 1_000_000, outputTokens: 1_000_000 })).usd).toBeCloseTo(6, 9);
  });

  it("prices cache reads at a tenth and cache writes at 1.25 times, out of the logged input", () => {
    // 1M logged input = 0.5M uncached + 0.4M read + 0.1M written: 1.5 + 0.12 + 0.375
    expect(callCostUsd(t({ inputTokens: 1_000_000, cacheReadTokens: 400_000, cacheWriteTokens: 100_000 })).usd).toBeCloseTo(1.995, 9);
  });

  it("halves a batched call", () => {
    expect(callCostUsd(t({ inputTokens: 1_000_000, batched: true })).usd).toBeCloseTo(1.5, 9);
  });

  it("prices an unknown model at the blended rate and says so", () => {
    expect(callCostUsd(t({ model: "gpt-x", inputTokens: 500_000, outputTokens: 500_000 }), 9)).toEqual({ usd: 9, priced: false });
    expect(modelPrice("")).toBeNull();
    expect(blendedPerMTok("12")).toBe(12);
    expect(blendedPerMTok("")).toBe(9);
  });
});
