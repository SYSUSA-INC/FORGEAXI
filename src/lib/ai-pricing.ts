/**
 * BL-AI-COST — what an AI call cost ForgeAXI at the provider, priced by
 * its model (owner, 2026-12-02: the platform owner sees the real provider
 * cost; companies see requests, not dollars).
 *
 * Pure. Prices are US dollars per million tokens, Anthropic's first-party
 * list prices. `inputTokens` as logged includes the tokens read from and
 * written to the prompt cache, so those are taken out and priced on their
 * own: a cache read at a tenth of the input price, a cache write at 1.25
 * times. A call served through a Message Batch costs half. A model not in
 * the table is priced at the flat blended rate (AI_COST_PER_MTOK, else 9)
 * and counted as "unpriced" so the page can say so.
 */

export type ModelPrice = { label: string; input: number; output: number };

const PRICES: readonly { match: RegExp; price: ModelPrice }[] = [
  { match: /claude-sonnet-4-6/, price: { label: "Claude Sonnet 4.6", input: 3, output: 15 } },
  { match: /claude-haiku-4-5/, price: { label: "Claude Haiku 4.5", input: 1, output: 5 } },
  { match: /claude-opus-4-6/, price: { label: "Claude Opus 4.6", input: 5, output: 25 } },
  { match: /claude-sonnet-4-5/, price: { label: "Claude Sonnet 4.5", input: 3, output: 15 } },
];

export const CACHE_READ_FACTOR = 0.1;
export const CACHE_WRITE_FACTOR = 1.25;
export const BATCH_FACTOR = 0.5;
export const DEFAULT_BLENDED_PER_MTOK = 9;

export function modelPrice(model: string): ModelPrice | null {
  return PRICES.find((p) => p.match.test(model))?.price ?? null;
}

export function blendedPerMTok(env: string | undefined = process.env.AI_COST_PER_MTOK): number {
  const n = Number(env || "");
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_BLENDED_PER_MTOK;
}

export type PricedTokens = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  batched: boolean;
};

/** Dollars for a call (or a sum of calls of one model and one batch mode); `priced` false when the model was not in the table. */
export function callCostUsd(t: PricedTokens, blended = blendedPerMTok()): { usd: number; priced: boolean } {
  const p = modelPrice(t.model);
  const factor = t.batched ? BATCH_FACTOR : 1;
  if (!p) return { usd: ((t.inputTokens + t.outputTokens) / 1_000_000) * blended * factor, priced: false };
  const uncached = Math.max(0, t.inputTokens - t.cacheReadTokens - t.cacheWriteTokens);
  const usd =
    (uncached * p.input + t.cacheReadTokens * p.input * CACHE_READ_FACTOR + t.cacheWriteTokens * p.input * CACHE_WRITE_FACTOR + t.outputTokens * p.output) / 1_000_000;
  return { usd: usd * factor, priced: true };
}

/** The models in the table, for the page's footnote. */
export function priceTable(): ModelPrice[] {
  return PRICES.map((p) => p.price);
}
