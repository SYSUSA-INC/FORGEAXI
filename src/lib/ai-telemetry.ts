/**
 * BL-AI-TELEMETRY — per-call AI ledger writer + readers.
 *
 * `recordAiCall` is invoked from inside `completeForTenant` for every
 * outcome (ok / error / quota_refused). It is strictly best-effort: a
 * telemetry failure must never fail, slow, or change the AI call, so it
 * swallows and logs.
 *
 * Readers are platform-wide (superadmin usage page) with an optional
 * organization filter so a tenant-facing view can reuse them later.
 *
 * Cross-org reads/deletes here are intentional — this file is a
 * server-only lib, not a "use server" action. The isolation checker
 * exempts it for the same reason it exempts the audit-log pruner.
 */
import "server-only";

import { and, eq, gte, lt, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { aiCallLogs, type AiCallStatus } from "@/db/schema";
import { log } from "@/lib/log";
import { UNCOUNTED_AI_FEATURES } from "@/lib/ai-features";

export type AiCallRecord = {
  organizationId: string;
  feature: string;
  variant?: string;
  promptVersion?: string;
  provider?: string;
  model?: string;
  requestedModel?: string;
  status: AiCallStatus;
  error?: string | null;
  inputTokens?: number;
  outputTokens?: number;
  /** BL-AIX Phase 1g — the part of inputTokens read from / written to the prompt cache. */
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  outputChars?: number;
  maxTokens?: number | null;
  latencyMs: number;
  stubbed?: boolean;
  cacheSystem?: boolean;
  hasDocuments?: boolean;
  /** BL-AI-TOOLS — provider answered via the forced tool call. */
  viaTool?: boolean;
  /** BL-AIX Phase 1g-2 — served through a Message Batch (half price, no latency figure). */
  batched?: boolean;
  /** BL-AI-TOOLS — schema validation outcome; null when not applicable. */
  parseOk?: boolean | null;
  parseError?: string | null;
  /** BL-STAB-9 — the provider's stop reason ("end_turn", "tool_use", "max_tokens", "length"…). */
  stopReason?: string | null;
  /** BL-AI-COST — who made the call; null for scheduled work. */
  userId?: string | null;
};

const ERROR_CAP = 500;

/** Best-effort insert. Never throws. */
export async function recordAiCall(rec: AiCallRecord): Promise<void> {
  try {
    await db.insert(aiCallLogs).values({
      organizationId: rec.organizationId,
      feature: rec.feature,
      variant: rec.variant ?? "",
      promptVersion: rec.promptVersion ?? "",
      provider: rec.provider ?? "",
      model: rec.model ?? "",
      requestedModel: rec.requestedModel ?? "",
      status: rec.status,
      error: rec.error ? rec.error.slice(0, ERROR_CAP) : null,
      inputTokens: rec.inputTokens ?? 0,
      outputTokens: rec.outputTokens ?? 0,
      cacheReadTokens: rec.cacheReadTokens ?? 0,
      cacheWriteTokens: rec.cacheWriteTokens ?? 0,
      outputChars: rec.outputChars ?? 0,
      maxTokens: rec.maxTokens ?? null,
      latencyMs: Math.max(0, Math.round(rec.latencyMs)),
      stubbed: rec.stubbed ?? false,
      cacheSystem: rec.cacheSystem ?? false,
      hasDocuments: rec.hasDocuments ?? false,
      viaTool: rec.viaTool ?? false,
      userId: rec.userId ?? null,
      batched: rec.batched ?? false,
      parseOk: rec.parseOk ?? null,
      parseError: rec.parseError ? rec.parseError.slice(0, ERROR_CAP) : null,
      stopReason: rec.stopReason ? rec.stopReason.slice(0, 64) : null,
    });
  } catch (err) {
    log.warn("[ai-telemetry]", "record failed", {
      feature: rec.feature,
      status: rec.status,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export type AiFeatureBreakdownRow = {
  feature: string;
  calls: number;
  ok: number;
  errors: number;
  quotaRefused: number;
  stubbed: number;
  inputTokens: number;
  outputTokens: number;
  /** BL-AIX Phase 1g — the part of inputTokens read from / written to the prompt cache. */
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** BL-AIX Phase 1g-2 — tokens (in + out) of calls served through a batch, billed at half. */
  batchedTokens: number;
  /** Mean provider latency over ok live calls, ms. */
  avgLatencyMs: number;
  maxLatencyMs: number;
  tenants: number;
  /** BL-AI-TOOLS — calls answered through the forced tool path. */
  viaTool: number;
  /** BL-AI-TOOLS — calls whose payload failed schema validation. */
  parseFailures: number;
};

/**
 * Aggregate calls by feature since `since`. Ordered by total tokens
 * descending so the most expensive surfaces surface first.
 *
 * BL-TENANT-AUDIT 2026-12 part 2b (L-2): the tenant is a required argument.
 * `null` means every tenant and is for the superadmin usage page only; a
 * caller can no longer get the platform-wide figures by leaving it out.
 */
export async function getAiFeatureBreakdown(
  since: Date,
  organizationId: string | null,
): Promise<AiFeatureBreakdownRow[]> {
  const where = organizationId
    ? and(gte(aiCallLogs.createdAt, since), eq(aiCallLogs.organizationId, organizationId))
    : gte(aiCallLogs.createdAt, since);

  const rows = await db
    .select({
      feature: aiCallLogs.feature,
      calls: sql<string>`count(*)`,
      ok: sql<string>`count(*) filter (where ${aiCallLogs.status} = 'ok')`,
      errors: sql<string>`count(*) filter (where ${aiCallLogs.status} = 'error')`,
      quotaRefused: sql<string>`count(*) filter (where ${aiCallLogs.status} = 'quota_refused')`,
      stubbed: sql<string>`count(*) filter (where ${aiCallLogs.stubbed})`,
      inputTokens: sql<string>`coalesce(sum(${aiCallLogs.inputTokens}), 0)`,
      outputTokens: sql<string>`coalesce(sum(${aiCallLogs.outputTokens}), 0)`,
      cacheReadTokens: sql<string>`coalesce(sum(${aiCallLogs.cacheReadTokens}), 0)`,
      cacheWriteTokens: sql<string>`coalesce(sum(${aiCallLogs.cacheWriteTokens}), 0)`,
      batchedTokens: sql<string>`coalesce(sum(${aiCallLogs.inputTokens} + ${aiCallLogs.outputTokens}) filter (where ${aiCallLogs.batched}), 0)`,
      avgLatencyMs: sql<string>`coalesce(avg(${aiCallLogs.latencyMs}) filter (where ${aiCallLogs.status} = 'ok' and not ${aiCallLogs.batched}), 0)`,
      maxLatencyMs: sql<string>`coalesce(max(${aiCallLogs.latencyMs}), 0)`,
      tenants: sql<string>`count(distinct ${aiCallLogs.organizationId})`,
      viaTool: sql<string>`count(*) filter (where ${aiCallLogs.viaTool})`,
      parseFailures: sql<string>`count(*) filter (where ${aiCallLogs.parseOk} = false)`,
    })
    .from(aiCallLogs)
    .where(where)
    .groupBy(aiCallLogs.feature)
    .orderBy(
      sql`sum(${aiCallLogs.inputTokens} + ${aiCallLogs.outputTokens}) desc`,
    );

  // Postgres returns bigint / numeric aggregates as strings over the
  // wire; normalize to numbers once here.
  return rows.map((r) => ({
    feature: r.feature,
    calls: Number(r.calls),
    ok: Number(r.ok),
    errors: Number(r.errors),
    quotaRefused: Number(r.quotaRefused),
    stubbed: Number(r.stubbed),
    inputTokens: Number(r.inputTokens),
    outputTokens: Number(r.outputTokens),
    cacheReadTokens: Number(r.cacheReadTokens),
    cacheWriteTokens: Number(r.cacheWriteTokens),
    batchedTokens: Number(r.batchedTokens),
    avgLatencyMs: Math.round(Number(r.avgLatencyMs)),
    maxLatencyMs: Number(r.maxLatencyMs),
    tenants: Number(r.tenants),
    viaTool: Number(r.viaTool),
    parseFailures: Number(r.parseFailures),
  }));
}

const DEFAULT_RETENTION_DAYS = 90;

/** Effective retention window: env override, else 90 days. */
export function aiCallLogRetentionDays(): number {
  const env = Number(process.env.AI_CALL_LOG_RETENTION_DAYS || "");
  return Number.isFinite(env) && env > 0 ? Math.floor(env) : DEFAULT_RETENTION_DAYS;
}

/**
 * Delete rows older than the retention window. Cross-tenant by design
 * (cron context). Returns the count so the cron can log it.
 */
export async function pruneAiCallLogs(
  retentionDays: number = aiCallLogRetentionDays(),
): Promise<{ rowsDeleted: number; retentionDays: number }> {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60_000);
  const deleted = await db
    .delete(aiCallLogs)
    .where(lt(aiCallLogs.createdAt, cutoff))
    .returning({ id: aiCallLogs.id });
  return { rowsDeleted: deleted.length, retentionDays };
}

/**
 * BL-AI-COST — provider cost since `since`, priced per model
 * (`src/lib/ai-pricing.ts`), keyed by feature or by organization.
 * `unpricedTokens` counts tokens of models not in the price table, which
 * are priced at the flat blended rate. Cross-tenant: for the platform
 * owner's usage page.
 */
export async function getAiCostBreakdown(
  since: Date,
  by: "feature" | "organization",
): Promise<Map<string, { usd: number; unpricedTokens: number }>> {
  const { callCostUsd } = await import("@/lib/ai-pricing");
  const key = by === "feature" ? aiCallLogs.feature : aiCallLogs.organizationId;
  const rows = await db
    .select({
      key,
      model: aiCallLogs.model,
      batched: aiCallLogs.batched,
      inputTokens: sql<string>`coalesce(sum(${aiCallLogs.inputTokens}), 0)`,
      outputTokens: sql<string>`coalesce(sum(${aiCallLogs.outputTokens}), 0)`,
      cacheReadTokens: sql<string>`coalesce(sum(${aiCallLogs.cacheReadTokens}), 0)`,
      cacheWriteTokens: sql<string>`coalesce(sum(${aiCallLogs.cacheWriteTokens}), 0)`,
    })
    // isolation: superadmin usage page only (every tenant on purpose); grouped by organization or feature
    .from(aiCallLogs)
    .where(gte(aiCallLogs.createdAt, since))
    .groupBy(key, aiCallLogs.model, aiCallLogs.batched);
  const out = new Map<string, { usd: number; unpricedTokens: number }>();
  for (const r of rows) {
    const t = { model: r.model, batched: r.batched, inputTokens: Number(r.inputTokens), outputTokens: Number(r.outputTokens), cacheReadTokens: Number(r.cacheReadTokens), cacheWriteTokens: Number(r.cacheWriteTokens) };
    const c = callCostUsd(t);
    const cur = out.get(String(r.key)) ?? { usd: 0, unpricedTokens: 0 };
    cur.usd += c.usd;
    if (!c.priced) cur.unpricedTokens += t.inputTokens + t.outputTokens;
    out.set(String(r.key), cur);
  }
  return out;
}

/**
 * BL-AI-COST part 2 — this calendar month's (UTC) AI requests, not
 * refused, by one person and/or one feature of a tenant: what the
 * person and feature caps count. Pass null for a side not wanted (its
 * count is then 0). One query, served by the org/user and org indexes.
 */
export async function countMonthRequests(input: {
  organizationId: string;
  userId: string | null;
  feature: string | null;
  now?: Date;
}): Promise<{ person: number; feature: number }> {
  const sides: SQL[] = [];
  if (input.userId) sides.push(eq(aiCallLogs.userId, input.userId));
  if (input.feature) sides.push(eq(aiCallLogs.feature, input.feature));
  if (sides.length === 0) return { person: 0, feature: 0 };
  const now = input.now ?? new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [row] = await db
    .select({
      // BL-STAB-3c — free features do not count toward a person's cap.
      person: input.userId
        ? sql<string>`count(*) filter (where ${aiCallLogs.userId} = ${input.userId} and ${notInArray(aiCallLogs.feature, [...UNCOUNTED_AI_FEATURES])})`
        : sql<string>`0`,
      feature: input.feature
        ? sql<string>`count(*) filter (where ${aiCallLogs.feature} = ${input.feature})`
        : sql<string>`0`,
    })
    .from(aiCallLogs)
    .where(
      and(
        eq(aiCallLogs.organizationId, input.organizationId),
        gte(aiCallLogs.createdAt, monthStart),
        ne(aiCallLogs.status, "quota_refused"),
        sides.length === 1 ? sides[0] : or(...sides),
      ),
    );
  return { person: Number(row?.person ?? 0), feature: Number(row?.feature ?? 0) };
}
