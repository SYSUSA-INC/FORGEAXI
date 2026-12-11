/**
 * BL-STAB-14b item 9b (owner, 2026-12-10: "the Knowledge base form gains
 * Settings' fields") — the five fields a past-performance knowledge entry
 * keeps in its metadata, as Settings' list had them. Pure: shared by the
 * form, the server actions and the readers' tests.
 */
export const PAST_PERFORMANCE_FIELDS = ["customer", "contract", "value", "periodStart", "periodEnd"] as const;
export type PastPerformanceField = (typeof PAST_PERFORMANCE_FIELDS)[number];
export type PastPerformanceDetails = Record<PastPerformanceField, string>;

export const PAST_PERFORMANCE_FIELD_LABELS: Record<PastPerformanceField, string> = {
  customer: "Customer",
  contract: "Contract / task order",
  value: "Value",
  periodStart: "Period start",
  periodEnd: "Period end",
};

const FIELD_MAX = 200;

export function emptyPastPerformanceDetails(): PastPerformanceDetails {
  return { customer: "", contract: "", value: "", periodStart: "", periodEnd: "" };
}

/** Each field trimmed and capped; anything else dropped. */
export function sanitizePastPerformanceDetails(input: unknown): PastPerformanceDetails {
  const src = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const out = emptyPastPerformanceDetails();
  for (const k of PAST_PERFORMANCE_FIELDS) {
    const v = src[k];
    out[k] = typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, FIELD_MAX) : "";
  }
  return out;
}

/** Where each field is read from: its own key, then a USAspending import's. */
const FALLBACK_KEYS: Record<PastPerformanceField, string[]> = {
  customer: ["customer", "awardingAgency", "agency"],
  contract: ["contract", "awardId"],
  value: ["value", "amount", "awardValue"],
  periodStart: ["periodStart", "startDate"],
  periodEnd: ["periodEnd", "endDate"],
};

/** The fields as an entry holds them: Settings' keys, else a USAspending import's. */
export function pastPerformanceDetailsFromMetadata(metadata: Record<string, unknown> | null | undefined): PastPerformanceDetails {
  const m = metadata ?? {};
  const out = emptyPastPerformanceDetails();
  for (const k of PAST_PERFORMANCE_FIELDS) {
    for (const key of FALLBACK_KEYS[k]) {
      const v = m[key];
      const t = typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
      if (t) {
        out[k] = t.slice(0, FIELD_MAX);
        break;
      }
    }
  }
  return out;
}
