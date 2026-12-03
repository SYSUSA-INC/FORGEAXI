/**
 * BL-AIP-7c — the AI Engine control panel, pure parts.
 *
 *   budget   — a tenant admin's own monthly ceiling on tokens and
 *              requests. It can only lower the tier's cap (a platform
 *              admin raises caps through `customOverrides.quotas`), and
 *              the existing gates enforce whatever is lower.
 *   burn-down — month-to-date use against a cap with the pace so far:
 *              projected month-end total and the day the cap is reached
 *              at that pace.
 *   routing  — every AI feature with its default class, the tenant's
 *              override (a class it chose, or a model a platform admin
 *              pinned) and the model the gateway will actually request.
 *
 * Unit-tested; no DB, no server-only.
 */
import type { TierQuotas } from "@/db/schema";
import { AI_FEATURES, aiFeatureLabel, type AiFeature } from "@/lib/ai-features";
import {
  AI_FEATURE_MODEL_CLASS,
  isModelClass,
  resolveModelForFeature,
  type AiModelClass,
  type ModelRouteSource,
} from "@/lib/ai-routing";
import type { AIProviderName } from "@/lib/ai";

export type AiBudget = { tokensPerMonth?: number; requestsPerMonth?: number };

function positiveInt(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

/**
 * Keep only budget values that lower the tier's cap: a value at or
 * above the cap (or nothing at all) means "the tier cap applies".
 */
export function sanitizeBudget(
  input: { tokensPerMonth?: unknown; requestsPerMonth?: unknown },
  tierQuotas: Pick<TierQuotas, "aiTokensPerMonth" | "aiRequestsPerMonth">,
): AiBudget {
  const out: AiBudget = {};
  const tokens = positiveInt(input.tokensPerMonth);
  if (tokens !== null && (tierQuotas.aiTokensPerMonth === 0 || tokens < tierQuotas.aiTokensPerMonth)) {
    out.tokensPerMonth = tokens;
  }
  const requests = positiveInt(input.requestsPerMonth);
  if (
    requests !== null &&
    (tierQuotas.aiRequestsPerMonth === 0 || requests < tierQuotas.aiRequestsPerMonth)
  ) {
    out.requestsPerMonth = requests;
  }
  return out;
}

function lowerOf(cap: number, budget: number | undefined): number {
  if (!budget || budget <= 0) return cap;
  return cap === 0 || budget < cap ? budget : cap;
}

/** The effective quotas once the tenant's budget is applied (it only lowers). */
export function applyAiBudget(quotas: TierQuotas, budget: AiBudget | null | undefined): TierQuotas {
  if (!budget) return quotas;
  return {
    ...quotas,
    aiTokensPerMonth: lowerOf(quotas.aiTokensPerMonth, budget.tokensPerMonth),
    aiRequestsPerMonth: lowerOf(quotas.aiRequestsPerMonth, budget.requestsPerMonth),
  };
}

export type BurnStatus = "unlimited" | "healthy" | "approaching" | "at_cap";

export type BurnDown = {
  used: number;
  /** 0 = unlimited. */
  cap: number;
  /** Percent of the cap used, one decimal; null when unlimited. */
  percent: number | null;
  dayOfMonth: number;
  daysInMonth: number;
  /** Average use per elapsed day this month. */
  perDay: number;
  /** Month-end total at the current pace. */
  projected: number;
  /** Day of the month the cap is reached at the current pace; null when it is not reached this month. */
  capDay: number | null;
  status: BurnStatus;
};

/** Month-to-date use against a cap, with the pace so far. UTC calendar month. */
export function burnDown(input: { used: number; cap: number; now: Date }): BurnDown {
  const { now } = input;
  const used = Math.max(0, input.used);
  const cap = Math.max(0, input.cap);
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const dayOfMonth = now.getUTCDate();
  const elapsedDays = dayOfMonth - 1 + (now.getUTCHours() * 60 + now.getUTCMinutes()) / (24 * 60);
  const perDay = elapsedDays > 0 ? used / elapsedDays : used;
  const projected = Math.round(perDay * daysInMonth);
  const percent = cap > 0 ? Math.round((used / cap) * 1000) / 10 : null;

  let capDay: number | null = null;
  if (cap > 0 && used < cap && perDay > 0) {
    const day = Math.ceil(cap / perDay);
    capDay = day <= daysInMonth ? day : null;
  }

  let status: BurnStatus = "healthy";
  if (cap === 0) status = "unlimited";
  else if (used >= cap) status = "at_cap";
  else if ((percent ?? 0) >= 80 || capDay !== null) status = "approaching";

  return { used, cap, percent, dayOfMonth, daysInMonth, perDay, projected, capDay, status };
}

export type FeatureOverride =
  | { kind: "class"; cls: AiModelClass }
  | { kind: "model"; model: string }
  | null;

export type FeatureRoutingRow = {
  feature: AiFeature;
  label: string;
  defaultClass: AiModelClass;
  override: FeatureOverride;
  /** The class the request is routed as (the override's class, or the default). */
  effectiveClass: AiModelClass;
  /** What the gateway will request; null = the provider's default model. */
  effectiveModel: string | null;
  source: ModelRouteSource;
};

/** One row per AI feature, in registry order. */
export function featureRoutingRows(
  overrides: Record<string, string> | null | undefined,
  provider: AIProviderName,
): FeatureRoutingRow[] {
  const map = overrides ?? {};
  return (Object.keys(AI_FEATURES) as AiFeature[]).map((feature) => {
    const raw = map[feature];
    const override: FeatureOverride = isModelClass(raw)
      ? { kind: "class", cls: raw }
      : typeof raw === "string" && raw.trim()
        ? { kind: "model", model: raw.trim() }
        : null;
    const route = resolveModelForFeature({ feature, provider, tenantOverrides: map });
    return {
      feature,
      label: aiFeatureLabel(feature),
      defaultClass: AI_FEATURE_MODEL_CLASS[feature],
      override,
      effectiveClass: route.modelClass,
      effectiveModel: route.model,
      source: route.source,
    };
  });
}

/**
 * BL-AI-COST part 2 — a company admin's monthly REQUEST caps below the
 * company limit: one for everyone, one per person (overrides everyone,
 * higher or lower), one per AI feature. Stored in
 * `customOverrides.aiCaps`; absent or blank means no cap.
 */
export type AiCaps = {
  everyone?: number;
  people?: Record<string, number>;
  features?: Record<string, number>;
};

export type AiCapsInput = {
  everyone?: unknown;
  people?: Record<string, unknown>;
  features?: Record<string, unknown>;
};

function capMap(input: Record<string, unknown> | undefined, keep: (key: string) => boolean): Record<string, number> | undefined {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(input ?? {})) {
    const n = positiveInt(value);
    if (n !== null && keep(key)) out[key] = n;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Keep only whole positive caps, for current members and known features. */
export function sanitizeCaps(input: AiCapsInput, allowed: { people: ReadonlySet<string> }): AiCaps {
  const out: AiCaps = {};
  const everyone = positiveInt(input.everyone);
  if (everyone !== null) out.everyone = everyone;
  const people = capMap(input.people, (id) => allowed.people.has(id));
  if (people) out.people = people;
  const features = capMap(input.features, (f) => f in AI_FEATURES);
  if (features) out.features = features;
  return out;
}

/** The person's own cap, else the cap for everyone, else null (no cap). */
export function personCapFor(caps: AiCaps | null | undefined, userId: string | null): number | null {
  if (!caps || !userId) return null;
  return caps.people?.[userId] ?? caps.everyone ?? null;
}

export function featureCapFor(caps: AiCaps | null | undefined, feature: string): number | null {
  return caps?.features?.[feature] ?? null;
}

export type CapChange = { key: string; from: number | null; to: number | null };

/** What changed between two cap sets; `everyone` is reported as the person key "everyone". */
export function diffCaps(before: AiCaps | null | undefined, after: AiCaps): { people: CapChange[]; features: CapChange[] } {
  const changes = (a: Record<string, number> = {}, b: Record<string, number> = {}): CapChange[] =>
    [...new Set([...Object.keys(a), ...Object.keys(b)])]
      .sort()
      .filter((k) => (a[k] ?? null) !== (b[k] ?? null))
      .map((k) => ({ key: k, from: a[k] ?? null, to: b[k] ?? null }));
  const people = changes(before?.people, after.people);
  const was = before?.everyone ?? null;
  const now = after.everyone ?? null;
  if (was !== now) people.unshift({ key: "everyone", from: was, to: now });
  return { people, features: changes(before?.features, after.features) };
}

function monthNames(now: Date): { month: string; next: string } {
  const month = now.toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
  return { month, next };
}

/** The plain message a person sees when a cap refuses their request. */
export function capRefusalMessage(
  input: { kind: "person"; cap: number; now: Date } | { kind: "feature"; cap: number; featureLabel: string; now: Date },
): string {
  const { month, next } = monthNames(input.now);
  const count = `${input.cap.toLocaleString("en-US")} AI request${input.cap === 1 ? "" : "s"}`;
  const tail = `It resets on 1 ${next}; a company admin can change it on Settings → AI Engine.`;
  return input.kind === "person"
    ? `You have used your ${count} for ${month}, the monthly limit your company admin set for you. ${tail}`
    : `${input.featureLabel} has used its ${count} for ${month}, the monthly limit your company admin set for it. ${tail}`;
}

/**
 * BL-AI-COST part 3 — the warnings due for one measure: 80 from 80% of
 * the cap, 100 at the cap; none for an unlimited cap (0).
 */
export type AiUsageThreshold = 80 | 100;
export type AiUsageMetric = "tokens" | "requests";

export function usageThresholdsReached(used: number, cap: number): AiUsageThreshold[] {
  if (cap <= 0) return [];
  if (used >= cap) return [80, 100];
  return used * 100 >= cap * 80 ? [80] : [];
}

/** The inbox and email wording of one warning. */
export function usageAlertText(input: {
  metric: AiUsageMetric;
  threshold: AiUsageThreshold;
  used: number;
  cap: number;
  orgName: string;
  now: Date;
}): { subject: string; body: string } {
  const { month, next } = monthNames(input.now);
  const unit = input.metric === "tokens" ? "AI tokens" : "AI requests";
  const used = input.used.toLocaleString("en-US");
  const cap = input.cap.toLocaleString("en-US");
  if (input.threshold === 100) {
    return {
      subject: `${input.orgName} has reached its monthly limit of ${unit}`,
      body: `${input.orgName} has used ${used} of its ${cap} ${unit} for ${month}. The AI is paused for everyone until 1 ${next}. A company admin can raise the company's budget on Settings → AI Engine, up to what the plan includes; beyond that, change the plan.`,
    };
  }
  return {
    subject: `${input.orgName} has used 80% of its monthly ${unit}`,
    body: `${input.orgName} has used ${used} of its ${cap} ${unit} for ${month}. When the limit is reached, the AI pauses for everyone until 1 ${next}. See who uses what, and set limits, on Settings → AI Engine.`,
  };
}
