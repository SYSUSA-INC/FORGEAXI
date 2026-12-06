import { and, asc, eq } from "drizzle-orm";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { db } from "@/db";
import {
  organizations,
  subscriptionTiers,
  tenantSubscriptions,
  tenantUsageCounters,
  type TierQuotas,
} from "@/db/schema";
import { requireSuperadmin } from "@/lib/auth-helpers";
import { recordStaffRead } from "@/lib/staff-audit";
import { getAIProviderStatus } from "@/lib/ai";
import { AI_FEATURES, aiFeatureLabel, type AiFeature } from "@/lib/ai-features";
import {
  AI_FEATURE_MODEL_CLASS,
  AI_MODEL_CLASSES,
  AI_MODEL_CLASS_LABELS,
  modelTableFor,
  routingEnabled,
} from "@/lib/ai-routing";
import { blendedPerMTok, priceTable } from "@/lib/ai-pricing";
import {
  aiCallLogRetentionDays,
  getAiCostBreakdown,
  getAiFeatureBreakdown,
} from "@/lib/ai-telemetry";

export const dynamic = "force-dynamic";

const FEATURE_WINDOW_DAYS = 30;

/**
 * BL-PACKAGES Slice 3 — per-tenant AI usage & cost dashboard.
 *
 * Superadmin sees one row per active tenant with current-month token
 * + request usage against the tier's `aiTokensPerMonth` /
 * `aiRequestsPerMonth` caps. Used to:
 *   - Spot heavy users before they upgrade
 *   - Set realistic caps when configuring new tiers
 *   - Estimate platform-wide AI cost
 *
 * Read-only. No tenant data — only counter aggregates + tier metadata.
 *
 * Cost (BL-AI-COST, 2026-12-02): each call is priced by its model from
 * ai_call_log (src/lib/ai-pricing.ts); a model not in the price table is
 * priced at the flat blended rate (AI_COST_PER_MTOK, else $9/MTok).
 */

function currentMonthStart(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0),
  );
}

type Row = {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  tierName: string;
  tierSlug: string;
  effectiveTokenCap: number;
  effectiveRequestCap: number;
  tokensUsed: number;
  requestsUsed: number;
  // Percent of cap; null when cap = 0 (unlimited).
  tokenPercent: number | null;
  requestPercent: number | null;
};

export default async function AdminUsagePage() {
  const actor = await requireSuperadmin();
  // C-15 (BL-TENANT-AUDIT part 2c-2): every company's usage and cost, read by staff.
  await recordStaffRead({ organizationId: null, actor: { userId: actor.id, email: actor.email }, action: "platform.usage.view", resourceType: "platform" });

  const periodStart = currentMonthStart();
  const costPerMTok = blendedPerMTok();

  // Pull every tenant + their tier defaults + overrides in one query.
  const tenantRows = await db
    .select({
      organizationId: organizations.id,
      organizationName: organizations.name,
      organizationSlug: organizations.slug,
      tierName: subscriptionTiers.name,
      tierSlug: subscriptionTiers.slug,
      tierActive: subscriptionTiers.active,
      tierQuotas: subscriptionTiers.quotas,
      overrides: tenantSubscriptions.customOverrides,
      tenantStatus: tenantSubscriptions.status,
    })
    .from(organizations)
    .leftJoin(
      tenantSubscriptions,
      eq(tenantSubscriptions.organizationId, organizations.id),
    )
    .leftJoin(
      subscriptionTiers,
      eq(subscriptionTiers.id, tenantSubscriptions.tierId),
    )
    .orderBy(asc(organizations.name));

  // Pull current-month token + request counters for every tenant in
  // one batch (one query per key — the table's PK is composite so
  // each lookup uses the index).
  const tokenCounters = await db
    .select({
      organizationId: tenantUsageCounters.organizationId,
      value: tenantUsageCounters.value,
    })
    .from(tenantUsageCounters)
    .where(
      and(
        eq(tenantUsageCounters.key, "aiTokensPerMonth"),
        eq(tenantUsageCounters.periodStart, periodStart),
      ),
    );
  const requestCounters = await db
    .select({
      organizationId: tenantUsageCounters.organizationId,
      value: tenantUsageCounters.value,
    })
    .from(tenantUsageCounters)
    .where(
      and(
        eq(tenantUsageCounters.key, "aiRequestsPerMonth"),
        eq(tenantUsageCounters.periodStart, periodStart),
      ),
    );

  const tokensByOrg = new Map(
    tokenCounters.map((r) => [r.organizationId, Number(r.value)]),
  );
  const requestsByOrg = new Map(
    requestCounters.map((r) => [r.organizationId, Number(r.value)]),
  );

  const rows: Row[] = tenantRows.map((t) => {
    const tier = (t.tierQuotas as TierQuotas | null) ?? {
      aiRequestsPerMonth: 0,
      aiTokensPerMonth: 0,
      seatsIncluded: 0,
      storageGb: 0,
      proposalsPerMonth: 0,
    };
    const overrides =
      (t.overrides as { quotas?: Partial<TierQuotas> } | null)?.quotas ?? {};
    const effectiveTokenCap =
      overrides.aiTokensPerMonth ?? tier.aiTokensPerMonth;
    const effectiveRequestCap =
      overrides.aiRequestsPerMonth ?? tier.aiRequestsPerMonth;
    const tokensUsed = tokensByOrg.get(t.organizationId) ?? 0;
    const requestsUsed = requestsByOrg.get(t.organizationId) ?? 0;
    return {
      organizationId: t.organizationId,
      organizationName: t.organizationName,
      organizationSlug: t.organizationSlug,
      tierName: t.tierName ?? "(no tier)",
      tierSlug: t.tierSlug ?? "",
      effectiveTokenCap,
      effectiveRequestCap,
      tokensUsed,
      requestsUsed,
      tokenPercent:
        effectiveTokenCap > 0 ? (tokensUsed / effectiveTokenCap) * 100 : null,
      requestPercent:
        effectiveRequestCap > 0
          ? (requestsUsed / effectiveRequestCap) * 100
          : null,
    };
  });

  // Sort by tokens used (descending) so heaviest tenants surface first.
  rows.sort((a, b) => b.tokensUsed - a.tokensUsed);

  // BL-AI-TELEMETRY — per-feature breakdown across all tenants for the
  // trailing window. Best-effort: an empty table renders the empty state
  // and a query failure must not take the tenant table down with it.
  const featureSince = new Date(
    Date.now() - FEATURE_WINDOW_DAYS * 24 * 60 * 60_000,
  );
  let featureRows: Awaited<ReturnType<typeof getAiFeatureBreakdown>> = [];
  try {
    // Every tenant, on purpose: this is the superadmin's platform view (requireSuperadmin above).
    featureRows = await getAiFeatureBreakdown(featureSince, null);
  } catch {
    featureRows = [];
  }
  // BL-AI-COST — provider cost priced per model: this month per company, the window per feature.
  let orgCost = new Map<string, { usd: number; unpricedTokens: number }>();
  let featureCost = new Map<string, { usd: number; unpricedTokens: number }>();
  try {
    [orgCost, featureCost] = await Promise.all([getAiCostBreakdown(periodStart, "organization"), getAiCostBreakdown(featureSince, "feature")]);
  } catch {
    // Best-effort, like the feature table: costs read as $0.
  }
  const unpricedTokens = [...orgCost.values()].reduce((s, c) => s + c.unpricedTokens, 0);
  const featureErrors = featureRows.reduce((s, r) => s + r.errors, 0);
  const featureRefused = featureRows.reduce((s, r) => s + r.quotaRefused, 0);
  const featureCalls = featureRows.reduce((s, r) => s + r.calls, 0);
  const retentionDays = aiCallLogRetentionDays();

  // BL-AI-ROUTING — what the gateway will request per class for the
  // active provider, and which features sit in each class.
  const activeProvider = getAIProviderStatus().active;
  const routingOn = routingEnabled();
  const routingTable = modelTableFor(activeProvider.name);
  const featuresByClass = AI_MODEL_CLASSES.map((cls) => ({
    cls,
    model: routingTable[cls],
    features: (Object.keys(AI_FEATURES) as AiFeature[]).filter(
      (f) => AI_FEATURE_MODEL_CLASS[f] === cls,
    ),
  }));

  const totalTokens = rows.reduce((sum, r) => sum + r.tokensUsed, 0);
  const totalRequests = rows.reduce((sum, r) => sum + r.requestsUsed, 0);
  const totalCostUsd = [...orgCost.values()].reduce((s, c) => s + c.usd, 0);
  const overCapCount = rows.filter(
    (r) => r.tokenPercent !== null && r.tokenPercent >= 100,
  ).length;
  const nearCapCount = rows.filter(
    (r) =>
      r.tokenPercent !== null && r.tokenPercent >= 80 && r.tokenPercent < 100,
  ).length;

  const monthLabel = periodStart.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <>
      <PageHeader
        eyebrow="Platform admin · AI usage"
        title="AI usage & costs"
        subtitle={`Per-tenant token + request consumption for ${monthLabel}. Resets first of next month.`}
        actions={
          <Link href="/admin" className="aur-link">
            ← SuperAdmin portal
          </Link>
        }
        meta={[
          {
            label: "Total tokens",
            value: totalTokens.toLocaleString(),
          },
          {
            label: "Est. cost",
            value: `$${totalCostUsd.toFixed(2)}`,
            accent: totalCostUsd > 100 ? "hazard" : "emerald",
          },
          {
            label: "Total requests",
            value: totalRequests.toLocaleString(),
          },
          {
            label: "Tenants at-cap",
            value: String(overCapCount),
            accent: overCapCount > 0 ? "rose" : "emerald",
          },
          {
            label: "Tenants ≥80% cap",
            value: String(nearCapCount),
            accent: nearCapCount > 0 ? "hazard" : "emerald",
          },
          {
            label: `AI call errors (${FEATURE_WINDOW_DAYS}d)`,
            value: featureCalls === 0 ? "—" : String(featureErrors),
            accent: featureErrors > 0 ? "rose" : "emerald",
          },
        ]}
      />

      <div className="mt-4">
        <Panel
          title="Per-tenant AI consumption"
          eyebrow={`${rows.length} tenants · sorted by tokens used`}
        >
          {rows.length === 0 ? (
            <p className="font-body text-[13px] leading-relaxed text-muted">
              No tenants yet. Once organizations are created and AI calls
              run, per-tenant usage will appear here.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="aur-table">
                <thead>
                  <tr>
                    <th>
                      Tenant
                    </th>
                    <th>
                      Tier
                    </th>
                    <th className="text-right">
                      Tokens used
                    </th>
                    <th className="text-right">
                      Token cap
                    </th>
                    <th className="text-right">
                      Used
                    </th>
                    <th className="text-right">
                      Requests
                    </th>
                    <th className="text-right">
                      Est. cost
                    </th>
                    <th>
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const rowCost = orgCost.get(r.organizationId)?.usd ?? 0;
                    const verdict = verdictFor(r.tokenPercent);
                    return (
                      <tr
                        key={r.organizationId}
                        className="hover:bg-layer/[0.03]"
                      >
                        <td>
                          <Link
                            href={`/admin/orgs/${r.organizationId}`}
                            className="hover:underline"
                          >
                            {r.organizationName}
                          </Link>
                          <div className="font-mono text-[10px] text-muted">
                            {r.organizationSlug}
                          </div>
                        </td>
                        <td>{r.tierName}</td>
                        <td className="text-right font-mono text-[12px] tabular-nums">
                          {r.tokensUsed.toLocaleString()}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums text-muted">
                          {r.effectiveTokenCap === 0
                            ? "∞"
                            : r.effectiveTokenCap.toLocaleString()}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums">
                          {r.tokenPercent === null
                            ? "—"
                            : `${r.tokenPercent.toFixed(0)}%`}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums text-muted">
                          {r.requestsUsed.toLocaleString()}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums">
                          ${rowCost.toFixed(2)}
                        </td>
                        <td>
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest ${verdict.toneClass}`}
                          >
                            {verdict.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="mt-3 font-body text-[13px] leading-[1.5] text-muted">
            Cost: each AI call this month priced by its model ({priceTable().map((p) => `${p.label} $${p.input} in / $${p.output} out`).join("; ")} per million tokens; cache reads at a tenth of the input price, cache writes at 1.25 times, batched calls at half).{" "}
            {unpricedTokens > 0 ? `${unpricedTokens.toLocaleString()} tokens from models not in the table are priced at $${costPerMTok}/M (AI_COST_PER_MTOK).` : `A model not in the table is priced at $${costPerMTok}/M (AI_COST_PER_MTOK).`}
          </p>
        </Panel>
      </div>

      <div className="mt-4">
        <Panel
          title="AI calls by feature"
          eyebrow={`Last ${FEATURE_WINDOW_DAYS} days · all tenants · ${featureRows.length} feature${featureRows.length === 1 ? "" : "s"} · ${featureCalls.toLocaleString()} calls`}
        >
          {featureRows.length === 0 ? (
            <p className="font-body text-[13px] leading-relaxed text-muted">
              No AI calls recorded in the last {FEATURE_WINDOW_DAYS} days.
              Every tenant AI call through the gateway writes one row here
              with its feature, model, tokens, latency and outcome.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="aur-table">
                <thead>
                  <tr>
                    <th>
                      Feature
                    </th>
                    <th className="text-right">
                      Calls
                    </th>
                    <th className="text-right">
                      Errors
                    </th>
                    <th className="text-right">
                      Refused
                    </th>
                    <th className="text-right">
                      Parse fail
                    </th>
                    <th className="text-right">
                      Via tool
                    </th>
                    <th className="text-right">
                      Stub
                    </th>
                    <th className="text-right">
                      Tokens in
                    </th>
                    <th
                      className="text-right"
                      title="Share of input tokens read from the prompt cache (BL-AIX Phase 1g)"
                    >
                      Cached
                    </th>
                    <th className="text-right">
                      Tokens out
                    </th>
                    <th className="text-right">
                      Avg latency
                    </th>
                    <th className="text-right">
                      Max
                    </th>
                    <th className="text-right">
                      Tenants
                    </th>
                    <th className="text-right">
                      Est. cost
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {featureRows.map((f) => {
                    // BL-AI-COST — priced per model (cache, batch included).
                    const cost = featureCost.get(f.feature)?.usd ?? 0;
                    const cachedShare =
                      f.inputTokens > 0
                        ? (f.cacheReadTokens / f.inputTokens) * 100
                        : 0;
                    const errorRate =
                      f.calls > 0 ? (f.errors / f.calls) * 100 : 0;
                    const errorTone =
                      f.errors === 0
                        ? "text-muted"
                        : errorRate >= 10
                          ? "text-rose"
                          : "text-amber-200";
                    return (
                      <tr
                        key={f.feature}
                        className="hover:bg-layer/[0.03]"
                      >
                        <td>
                          {aiFeatureLabel(f.feature)}
                          <div className="font-mono text-[10px] text-muted">
                            {f.feature}
                          </div>
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums">
                          {f.calls.toLocaleString()}
                        </td>
                        <td className={`text-right font-mono text-[12px] tabular-nums ${errorTone}`}>
                          {f.errors === 0
                            ? "0"
                            : `${f.errors} (${errorRate.toFixed(0)}%)`}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums text-muted">
                          {f.quotaRefused}
                        </td>
                        <td
                          className={`text-right font-mono text-[12px] tabular-nums ${f.parseFailures > 0 ? "text-amber-200" : "text-muted"}`}
                        >
                          {f.parseFailures}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums text-muted">
                          {f.viaTool}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums text-muted">
                          {f.stubbed}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums">
                          {f.inputTokens.toLocaleString()}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums text-muted">
                          {f.cacheReadTokens > 0
                            ? `${cachedShare.toFixed(0)}%`
                            : "—"}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums">
                          {f.outputTokens.toLocaleString()}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums">
                          {formatLatency(f.avgLatencyMs)}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums text-muted">
                          {formatLatency(f.maxLatencyMs)}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums text-muted">
                          {f.tenants}
                        </td>
                        <td className="text-right font-mono text-[12px] tabular-nums">
                          ${cost.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="mt-3 font-body text-[13px] leading-[1.5] text-muted">
            Source: ai_call_log, one row per gateway call. Refused = blocked
            at the token-cap pre-check. Parse fail = the model&apos;s answer did
            not match the feature&apos;s schema. Via tool = answered through a
            forced tool call rather than prose. Cached = share of input
            tokens read from the prompt cache; the cost is priced per model,
            with cache reads at a tenth, cache writes at 1.25x and batched
            calls at half. Latency is provider round-trip on successful live calls
            (batched calls carry none). Rows are pruned after{" "}
            {retentionDays} days (AI_CALL_LOG_RETENTION_DAYS).
            {featureRefused > 0
              ? ` ${featureRefused.toLocaleString()} refusals in window — tenants are hitting caps.`
              : ""}
          </p>
        </Panel>
      </div>

      <div className="mt-4">
        <Panel
          title="Model routing"
          eyebrow={`Provider: ${activeProvider.name} · routing ${routingOn ? "on" : "off (AI_MODEL_ROUTING=off)"}`}
        >
          <p className="mb-3 font-body text-[12px] leading-relaxed text-muted">
            Each AI feature belongs to a model class. Unless a call pins a
            model, the gateway requests the class model below. Tenants can
            override per feature or per class via{" "}
            <span className="font-mono">customOverrides.aiModels</span> on
            their subscription. Env: ANTHROPIC_MODEL_FAST, ANTHROPIC_MODEL,
            ANTHROPIC_MODEL_STRONG (and VLLM_MODEL_* for vLLM). Azure is
            deployment-pinned and is not routed.
          </p>
          <div className="overflow-x-auto">
            <table className="aur-table">
              <thead>
                <tr>
                  <th>
                    Class
                  </th>
                  <th>
                    Model requested
                  </th>
                  <th>
                    Features
                  </th>
                </tr>
              </thead>
              <tbody>
                {featuresByClass.map((row) => (
                  <tr
                    key={row.cls}
                  >
                    <td className="align-top">
                      {row.cls}
                      <div className="font-mono text-[10px] text-muted">
                        {AI_MODEL_CLASS_LABELS[row.cls]}
                      </div>
                    </td>
                    <td className="align-top">
                      {!routingOn
                        ? "provider default (routing off)"
                        : row.model ?? "provider default"}
                    </td>
                    <td className="align-top text-muted">
                      {row.features.map((f) => aiFeatureLabel(f)).join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}

function formatLatency(ms: number): string {
  if (ms <= 0) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function verdictFor(percent: number | null): {
  label: string;
  toneClass: string;
} {
  if (percent === null) {
    return {
      label: "Unlimited",
      toneClass: "border-cobalt-400/40 bg-cobalt-400/10 text-cobalt",
    };
  }
  if (percent >= 100) {
    return {
      label: "At cap",
      toneClass: "border-rose/40 bg-rose/10 text-rose",
    };
  }
  if (percent >= 80) {
    return {
      label: "Approaching",
      toneClass: "border-amber-400/40 bg-amber-400/10 text-amber-200",
    };
  }
  return {
    label: "Healthy",
    toneClass: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
  };
}
