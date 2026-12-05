/**
 * BL-AIP-7c — the AI Engine control panel, server side.
 *
 * A tenant admin can now see and steer what the AI gateway does for
 * their organization:
 *
 *   state    — the tier's caps, the platform's overrides, the tenant's
 *              own budget, and month-to-date use of tokens and requests.
 *   usage    — month-to-date calls / tokens / errors per feature and
 *              tokens per day, from ai_call_log.
 *   routing  — `setAiFeatureRouting` stores a model *class* per feature
 *              in `customOverrides.aiModels`; the gateway resolves the
 *              class through the provider table (BL-AI-ROUTING). A
 *              literal model there was pinned by a platform admin and
 *              stays read-only for the tenant.
 *   budget   — `setAiBudget` stores the tenant's monthly ceiling in
 *              `customOverrides.aiBudget`; `getCurrentTier` applies it,
 *              so the existing gates refuse calls past it. It can only
 *              lower the tier's cap.
 *
 * Every read and write carries organizationId. Server-only; callers
 * own auth (org admin for the writes).
 */
import "server-only";

import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiCallLogs, memberships, tenantSubscriptions, users } from "@/db/schema";
import { getAIProviderStatus, type AIProviderName } from "@/lib/ai";
import { diffCaps, sanitizeBudget, sanitizeCaps, type AiBudget, type AiCaps, type AiCapsInput } from "@/lib/ai-control";
import { AI_FEATURES, type AiFeature } from "@/lib/ai-features";
import { isModelClass, routingEnabled, type AiModelClass } from "@/lib/ai-routing";
import { getAiFeatureBreakdown, type AiFeatureBreakdownRow } from "@/lib/ai-telemetry";
import { recordAudit } from "@/lib/audit-log";
import { getCurrentTier, getCurrentUsage } from "@/lib/subscription-gates";
import { teamMemberWhere } from "@/lib/team-members";

type Actor = { userId: string | null; email?: string | null };

export type AiControlState = {
  hasSubscription: boolean;
  tierName: string | null;
  /** Tier × platform overrides, before the tenant's budget. 0 = unlimited. */
  platformTokenCap: number;
  platformRequestCap: number;
  /** After the tenant's budget. 0 = unlimited. */
  effectiveTokenCap: number;
  effectiveRequestCap: number;
  budget: AiBudget;
  /** BL-AI-COST part 2 — monthly request caps per person and per feature. */
  caps: AiCaps;
  aiModels: Record<string, string>;
  tokensUsed: number;
  requestsUsed: number;
  provider: AIProviderName;
  routingOn: boolean;
  /** BL-NEXT-ACTION 5c — the nightly prepare-ahead step; on unless an admin switched it off. */
  prepareAhead: boolean;
};

export async function getAiControlState(input: { organizationId: string }): Promise<AiControlState> {
  const { organizationId } = input;
  const tier = await getCurrentTier(organizationId);
  const [tokensUsed, requestsUsed] = await Promise.all([
    getCurrentUsage(organizationId, "aiTokensPerMonth"),
    getCurrentUsage(organizationId, "aiRequestsPerMonth"),
  ]);
  return {
    hasSubscription: tier !== null,
    tierName: tier?.tierName ?? null,
    platformTokenCap: tier?.platformQuotas.aiTokensPerMonth ?? 0,
    platformRequestCap: tier?.platformQuotas.aiRequestsPerMonth ?? 0,
    effectiveTokenCap: tier?.effectiveQuotas.aiTokensPerMonth ?? 0,
    effectiveRequestCap: tier?.effectiveQuotas.aiRequestsPerMonth ?? 0,
    budget: tier?.overrides.aiBudget ?? {},
    caps: tier?.overrides.aiCaps ?? {},
    aiModels: tier?.overrides.aiModels ?? {},
    tokensUsed,
    requestsUsed,
    provider: getAIProviderStatus().active.name,
    routingOn: routingEnabled(),
    prepareAhead: tier?.overrides.prepareAhead !== false,
  };
}

/** BL-NEXT-ACTION 5c — whether the nightly step may prepare work for this organisation. */
export async function prepareAheadEnabled(organizationId: string): Promise<boolean> {
  const tier = await getCurrentTier(organizationId);
  return !!tier && tier.overrides.prepareAhead !== false;
}

/** BL-NEXT-ACTION 5c — switch the nightly prepare-ahead step on or off. */
export async function setPrepareAhead(input: { organizationId: string; enabled: boolean; actor: Actor }): Promise<AiControlResult> {
  const { organizationId } = input;
  const overrides = await readOverrides(organizationId);
  if (!overrides) return { ok: false, error: "This organization has no subscription yet." };
  const { prepareAhead: previous, ...rest } = overrides;
  const next = input.enabled ? rest : { ...rest, prepareAhead: false };
  await db
    .update(tenantSubscriptions)
    .set({ customOverrides: next, updatedAt: new Date() })
    .where(eq(tenantSubscriptions.organizationId, organizationId));
  await recordAudit({
    organizationId,
    actor: input.actor,
    action: "ai_engine.prepare_ahead.update",
    resourceType: "tenant_subscription",
    resourceId: organizationId,
    metadata: { from: previous !== false, to: input.enabled },
  });
  return { ok: true };
}

export type AiDailyUsage = { day: string; tokens: number; calls: number };

/** BL-AI-COST — one person's AI use; userId null = scheduled work, or calls made before people were recorded. */
export type AiPersonUsage = { userId: string | null; name: string; email: string; calls: number; refused: number; tokens: number };

export type TenantAiUsage = {
  byFeature: AiFeatureBreakdownRow[];
  daily: AiDailyUsage[];
  byPerson?: AiPersonUsage[];
};

/** Month-to-date (or any window) usage of one tenant from ai_call_log. */
export async function getTenantAiUsage(input: {
  organizationId: string;
  since: Date;
}): Promise<TenantAiUsage> {
  const { organizationId } = input;
  const byFeature = await getAiFeatureBreakdown(input.since, organizationId);
  const rows = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${aiCallLogs.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`,
      tokens: sql<string>`coalesce(sum(${aiCallLogs.inputTokens} + ${aiCallLogs.outputTokens}), 0)`,
      calls: sql<string>`count(*)`,
    })
    .from(aiCallLogs)
    .where(and(eq(aiCallLogs.organizationId, organizationId), gte(aiCallLogs.createdAt, input.since)))
    .groupBy(sql`1`)
    .orderBy(sql`1`);
  // BL-AI-COST — who used it: requests (refusals counted apart) and tokens per person.
  const people = await db
    .select({
      userId: aiCallLogs.userId,
      name: users.name,
      email: users.email,
      calls: sql<string>`count(*) filter (where ${aiCallLogs.status} <> 'quota_refused')`,
      refused: sql<string>`count(*) filter (where ${aiCallLogs.status} = 'quota_refused')`,
      tokens: sql<string>`coalesce(sum(${aiCallLogs.inputTokens} + ${aiCallLogs.outputTokens}), 0)`,
    })
    .from(aiCallLogs)
    .leftJoin(users, eq(users.id, aiCallLogs.userId))
    .where(and(eq(aiCallLogs.organizationId, organizationId), gte(aiCallLogs.createdAt, input.since)))
    .groupBy(aiCallLogs.userId, users.name, users.email)
    .orderBy(desc(sql`count(*)`));
  return {
    byFeature,
    daily: rows.map((r) => ({ day: r.day, tokens: Number(r.tokens), calls: Number(r.calls) })),
    byPerson: people.map((r) => ({ userId: r.userId, name: r.name ?? "", email: r.email ?? "", calls: Number(r.calls), refused: Number(r.refused), tokens: Number(r.tokens) })),
  };
}

export type AiControlResult = { ok: true } | { ok: false; error: string };

async function readOverrides(organizationId: string) {
  const [row] = await db
    .select({ overrides: tenantSubscriptions.customOverrides })
    .from(tenantSubscriptions)
    .where(eq(tenantSubscriptions.organizationId, organizationId))
    .limit(1);
  // BL-NEXT-ACTION 5c — `prepareAhead` lives in the same jsonb; typed here
  // rather than on the column so the type-only change needs no migration.
  return row ? ((row.overrides ?? {}) as typeof row.overrides & { prepareAhead?: boolean; aiCaps?: AiCaps }) : null;
}

/**
 * Route one feature to a model class of the tenant's choosing, or back to
 * the tier default. A literal model pinned by a platform admin is never
 * changed from here.
 */
export async function setAiFeatureRouting(input: {
  organizationId: string;
  feature: string;
  value: "default" | AiModelClass;
  actor: Actor;
}): Promise<AiControlResult> {
  const { organizationId } = input;
  if (!(input.feature in AI_FEATURES)) return { ok: false, error: "Unknown AI feature." };
  if (input.value !== "default" && !isModelClass(input.value)) {
    return { ok: false, error: "Unknown model class." };
  }
  const feature = input.feature as AiFeature;

  const overrides = await readOverrides(organizationId);
  if (!overrides) return { ok: false, error: "This organization has no subscription yet." };
  const aiModels = { ...(overrides.aiModels ?? {}) };
  const current = aiModels[feature];
  if (typeof current === "string" && current.trim() && !isModelClass(current)) {
    return { ok: false, error: "This feature's model was pinned by a platform admin; ask them to change it." };
  }
  if (input.value === "default") delete aiModels[feature];
  else aiModels[feature] = input.value;

  await db
    .update(tenantSubscriptions)
    .set({ customOverrides: { ...overrides, aiModels }, updatedAt: new Date() })
    .where(eq(tenantSubscriptions.organizationId, organizationId));

  await recordAudit({
    organizationId,
    actor: input.actor,
    action: "ai_engine.routing.update",
    resourceType: "tenant_subscription",
    resourceId: organizationId,
    metadata: { feature, from: current ?? null, to: input.value === "default" ? null : input.value },
  });
  return { ok: true };
}

/** Set the tenant's monthly ceiling; values at or above the tier cap clear it. */
export async function setAiBudget(input: {
  organizationId: string;
  budget: { tokensPerMonth?: unknown; requestsPerMonth?: unknown };
  actor: Actor;
}): Promise<AiControlResult & { budget?: AiBudget }> {
  const { organizationId } = input;
  const tier = await getCurrentTier(organizationId);
  if (!tier) return { ok: false, error: "This organization has no subscription yet." };
  const budget = sanitizeBudget(input.budget, tier.platformQuotas);

  const overrides = await readOverrides(organizationId);
  if (!overrides) return { ok: false, error: "This organization has no subscription yet." };
  const { aiBudget: previous, ...rest } = overrides;
  const next = Object.keys(budget).length === 0 ? rest : { ...rest, aiBudget: budget };

  await db
    .update(tenantSubscriptions)
    .set({ customOverrides: next, updatedAt: new Date() })
    .where(eq(tenantSubscriptions.organizationId, organizationId));

  await recordAudit({
    organizationId,
    actor: input.actor,
    action: "ai_engine.budget.update",
    resourceType: "tenant_subscription",
    resourceId: organizationId,
    metadata: { from: previous ?? null, to: budget },
  });
  return { ok: true, budget };
}

export type AiCapMember = { userId: string; name: string; email: string };

/** BL-AI-COST part 2 — the organization's active members, for a cap each. */
export async function listAiCapMembers(input: { organizationId: string }): Promise<AiCapMember[]> {
  const rows = await db
    .select({ userId: users.id, name: users.name, email: users.email })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(teamMemberWhere(input.organizationId))
    .orderBy(users.name, users.email);
  return rows.map((r) => ({ userId: r.userId, name: r.name ?? "", email: r.email ?? "" }));
}

/**
 * BL-AI-COST part 2 — replace the organization's monthly request caps
 * (everyone, per person, per feature). Blank clears a cap; a person who
 * is not an active member is dropped. One audit entry per changed cap,
 * with before and after.
 */
export async function setAiCaps(input: {
  organizationId: string;
  caps: AiCapsInput;
  actor: Actor;
}): Promise<AiControlResult & { caps?: AiCaps }> {
  const { organizationId } = input;
  const overrides = await readOverrides(organizationId);
  if (!overrides) return { ok: false, error: "This organization has no subscription yet." };
  const members = await listAiCapMembers({ organizationId });
  const caps = sanitizeCaps(input.caps, { people: new Set(members.map((m) => m.userId)) });
  const { aiCaps: previous, ...rest } = overrides;
  const changes = diffCaps(previous, caps);
  if (changes.people.length === 0 && changes.features.length === 0) return { ok: true, caps };
  const next = Object.keys(caps).length === 0 ? rest : { ...rest, aiCaps: caps };

  await db
    .update(tenantSubscriptions)
    .set({ customOverrides: next, updatedAt: new Date() })
    .where(eq(tenantSubscriptions.organizationId, organizationId));

  for (const c of changes.people) {
    await recordAudit({
      organizationId,
      actor: input.actor,
      action: "ai_engine.person_cap.update",
      resourceType: c.key === "everyone" ? "tenant_subscription" : "user",
      resourceId: c.key === "everyone" ? organizationId : c.key,
      metadata: { person: c.key, from: c.from, to: c.to },
    });
  }
  for (const c of changes.features) {
    await recordAudit({
      organizationId,
      actor: input.actor,
      action: "ai_engine.feature_cap.update",
      resourceType: "tenant_subscription",
      resourceId: organizationId,
      metadata: { feature: c.key, from: c.from, to: c.to },
    });
  }
  return { ok: true, caps };
}
