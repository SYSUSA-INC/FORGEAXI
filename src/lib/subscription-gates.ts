import "server-only";

import { and, count, eq, inArray, ne, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import {
  fileUploads,
  knowledgeArtifacts,
  memberships,
  inboundEmails,
  proposalTemplates,
  solicitationDocuments,
  solicitations,
  subscriptionTiers,
  tenantSubscriptions,
  tenantUsageCounters,
  type TierFeatureFlags,
  type TierQuotas,
} from "@/db/schema";
import { activeAddonEffects } from "@/lib/addons";
import { applyAddonEffects } from "@/lib/addons-logic";
import { applyAiBudget, type AiBudget, type AiCaps } from "@/lib/ai-control";
import { log } from "@/lib/log";
import { UPLOAD_POLICIES, UPLOAD_PURPOSES } from "@/lib/upload-policy";
import { TRIAL_PAUSED_FLAGS, pauseAiFlags, trialExpiredMessage, trialState, type TrialState } from "@/lib/trial-logic";

/**
 * BL-16 Phase B-1 — runtime feature gates.
 *
 * `ensureFeature(orgId, key)` throws `FeatureGateError` when the
 * tenant's effective feature flag is `false`. Wire into the actions
 * that the tier model is supposed to gate (AI auto-draft, winner
 * analysis, bulk export, custom templates, API access). Server-only.
 *
 * "Effective" = the tier's `feature_flags.<key>` value, then
 * overridden by `tenant_subscription.custom_overrides.featureFlags.<key>`
 * if set. The override layer lets a sales rep flip a single feature
 * on for one tenant without bumping them to a higher tier.
 *
 * Safety contract:
 *   - If the tenant has no subscription row at all → deny everything.
 *     Phase A's backfill puts every existing org on Platinum so this
 *     path only hits if a future org somehow lands without going
 *     through onboarding's tier assignment.
 *   - If the tenant's tier id resolves to a row marked `active=false`
 *     → deny everything (the tier was retired; the org needs to be
 *     migrated before they can use features).
 *
 * Bypass for superadmins: callers can choose to skip the gate when a
 * superadmin is acting in support mode. Not implemented here yet —
 * BL-15 Phase B-2 "assume identity" is the right place to thread
 * that through.
 */

export class FeatureGateError extends Error {
  readonly featureKey: keyof TierFeatureFlags;
  readonly tierName: string | null;

  constructor(featureKey: keyof TierFeatureFlags, tierName: string | null, customMessage?: string) {
    super(
      customMessage ??
        (tierName
          ? `Feature "${featureKey}" isn't included in the ${tierName} tier. Upgrade or contact support.`
          : `Feature "${featureKey}" isn't enabled for this organization.`),
    );
    this.name = "FeatureGateError";
    this.featureKey = featureKey;
    this.tierName = tierName;
  }
}

export type CurrentTier = {
  tierId: string;
  tierName: string;
  tierSlug: string;
  status: string;
  featureFlags: TierFeatureFlags;
  quotas: TierQuotas;
  /**
   * Per-tenant override layer. Undefined keys mean "fall back to tier
   * defaults"; defined keys override.
   */
  overrides: {
    featureFlags?: Partial<TierFeatureFlags>;
    quotas?: Partial<TierQuotas>;
    /**
     * BL-AI-ROUTING — per-tenant model overrides keyed by AI feature
     * (e.g. "section_draft") or model class ("fast" | "standard" |
     * "strong"). Read by the AI gateway; see src/lib/ai-routing.ts.
     */
    aiModels?: Record<string, string>;
    /** BL-NEXT-ACTION 5c — false switches the nightly prepare-ahead step off; absent means on. */
    prepareAhead?: boolean;
    /**
     * BL-AIP-7c — the tenant admin's own monthly ceiling, set on the AI
     * Engine control panel. Only ever lowers the effective quota.
     */
    aiBudget?: AiBudget;
    /** BL-AI-COST part 2 — the tenant admin's monthly request caps per person and per feature (read by the AI gateway). */
    aiCaps?: AiCaps;
    /** BL-NAV-LIFECYCLE 5b — the tenant's web research switch, domain lists and own monthly search cap. */
    research?: { enabled?: boolean; allowedDomains?: string[]; blockedDomains?: string[]; monthlyCap?: number };
  };
  /** Effective flags = tier × overrides × live add-ons. */
  effectiveFlags: TierFeatureFlags;
  /** Quotas = tier × platform overrides × live add-ons, before the tenant's own budget. */
  platformQuotas: TierQuotas;
  /** Effective quotas = platform quotas × the tenant's budget (which only lowers). */
  effectiveQuotas: TierQuotas;
  /**
   * BL-PACKAGES add-ons — what the tenant's live grants contributed:
   * tokens added to the monthly cap (0 when the tier is unlimited) and
   * the flags they turned on that the tier and overrides had off.
   */
  addons: { count: number; extraTokens: number; extraSeats: number; extraStorageGb: number; extraPortals: number; unlockedFlags: (keyof TierFeatureFlags)[] };
  /**
   * BL-AUTH-ABUSE Slice 2a — where the workspace stands on a trial. When a
   * trial has ended, AI pauses (the AI feature flags are off and the AI
   * quotas and gateway refuse with `trialExpiredMessage`); editing,
   * creating, inviting, uploading and exporting carry on as before.
   */
  trial: TrialState;
};

/**
 * Returns the resolved tier + effective flags/quotas for an
 * organization, or `null` when the org has no subscription row.
 * Read-only — no audit row written (sensitive-read auditing on tier
 * data is deferred; it's superadmin-visible already).
 */
export async function getCurrentTier(
  organizationId: string,
): Promise<CurrentTier | null> {
  const [row] = await db
    .select({
      tierId: subscriptionTiers.id,
      tierName: subscriptionTiers.name,
      tierSlug: subscriptionTiers.slug,
      tierActive: subscriptionTiers.active,
      tierFeatureFlags: subscriptionTiers.featureFlags,
      tierQuotas: subscriptionTiers.quotas,
      status: tenantSubscriptions.status,
      trialUntil: tenantSubscriptions.trialUntil,
      overrides: tenantSubscriptions.customOverrides,
    })
    .from(tenantSubscriptions)
    .innerJoin(
      subscriptionTiers,
      eq(subscriptionTiers.id, tenantSubscriptions.tierId),
    )
    .where(eq(tenantSubscriptions.organizationId, organizationId))
    .limit(1);

  if (!row) return null;

  // BL-PACKAGES add-ons — the tenant's live grants (manual or Stripe)
  // add on top of tier × overrides. A retired tier still denies all.
  const addonEffects = await activeAddonEffects({ organizationId });

  // Retired tier — return the row but the caller's ensureFeature path
  // will deny every feature. Surface the tier name in the error so the
  // operator knows what to upgrade.
  const overrides = (row.overrides ?? {}) as {
    featureFlags?: Partial<TierFeatureFlags>;
    quotas?: Partial<TierQuotas>;
    aiModels?: Record<string, string>;
    aiBudget?: AiBudget;
    aiCaps?: AiCaps;
    research?: { enabled?: boolean; allowedDomains?: string[]; blockedDomains?: string[]; monthlyCap?: number };
  };

  const trial = trialState(row.status, row.trialUntil);
  const baseFlags: TierFeatureFlags = row.tierActive
    ? // A flag added after a tier was saved reads as off until set.
      mergeFlags({ ...DENY_ALL_FLAGS, ...row.tierFeatureFlags }, overrides.featureFlags)
    : DENY_ALL_FLAGS;
  const baseQuotas: TierQuotas = mergeQuotas(
    row.tierQuotas,
    overrides.quotas,
  );
  const applied = row.tierActive
    ? applyAddonEffects({ quotas: baseQuotas, flags: baseFlags, effects: addonEffects })
    : { quotas: baseQuotas, flags: baseFlags, extraTokens: 0, extraSeats: 0, extraStorageGb: 0, extraPortals: 0, unlockedFlags: [] as (keyof TierFeatureFlags)[] };
  // BL-AUTH-ABUSE Slice 2a — an ended trial pauses the AI features only.
  const effectiveFlags = trial.kind === "expired" ? pauseAiFlags(applied.flags) : applied.flags;
  const platformQuotas = applied.quotas;
  // BL-AIP-7c — the tenant's own budget can only lower the cap.
  const effectiveQuotas: TierQuotas = applyAiBudget(platformQuotas, overrides.aiBudget);

  return {
    tierId: row.tierId,
    tierName: row.tierName,
    tierSlug: row.tierSlug,
    status: row.status,
    featureFlags: row.tierFeatureFlags,
    quotas: row.tierQuotas,
    overrides,
    effectiveFlags,
    platformQuotas,
    effectiveQuotas,
    addons: {
      count: addonEffects.length,
      extraTokens: applied.extraTokens,
      extraSeats: applied.extraSeats,
      extraStorageGb: applied.extraStorageGb,
      extraPortals: applied.extraPortals,
      unlockedFlags: applied.unlockedFlags,
    },
    trial,
  };
}

/** The refusal an AI call gets in a workspace whose trial ended, or null. */
export function trialRefusal(tier: Pick<CurrentTier, "trial"> | null): string | null {
  return tier?.trial.kind === "expired" ? trialExpiredMessage(tier.trial.endedAt) : null;
}

const AI_QUOTA_KEYS: ReadonlySet<CounterQuotaKey> = new Set<CounterQuotaKey>(["aiRequestsPerMonth", "aiTokensPerMonth"]);

/**
 * Throws `FeatureGateError` when the feature isn't enabled for the
 * tenant. Safe-by-default: no subscription row → deny.
 */
export async function ensureFeature(
  organizationId: string,
  key: keyof TierFeatureFlags,
): Promise<void> {
  try {
    const tier = await getCurrentTier(organizationId);
    if (!tier) {
      throw new FeatureGateError(key, null);
    }
    const ended = (TRIAL_PAUSED_FLAGS as readonly string[]).includes(key) ? trialRefusal(tier) : null;
    if (ended) throw new FeatureGateError(key, tier.tierName, ended);
    if (!tier.effectiveFlags[key]) {
      throw new FeatureGateError(key, tier.tierName);
    }
  } catch (err) {
    if (err instanceof FeatureGateError) throw err;
    // Unexpected DB / lookup failure: log and deny. Failing open would
    // leak gated features.
    log.error("[ensureFeature]", "lookup failed", {
      error: err,
      organizationId,
      key,
    });
    throw new FeatureGateError(key, null);
  }
}

const DENY_ALL_FLAGS: TierFeatureFlags = {
  aiAutoDraft: false,
  winnerAnalysis: false,
  complianceMatrix: false,
  bulkExport: false,
  apiAccess: false,
  customTemplates: false,
  advancedReporting: false,
};

function mergeFlags(
  base: TierFeatureFlags,
  overrides: Partial<TierFeatureFlags> | undefined,
): TierFeatureFlags {
  if (!overrides) return base;
  return {
    aiAutoDraft: overrides.aiAutoDraft ?? base.aiAutoDraft,
    winnerAnalysis: overrides.winnerAnalysis ?? base.winnerAnalysis,
    complianceMatrix: overrides.complianceMatrix ?? base.complianceMatrix,
    bulkExport: overrides.bulkExport ?? base.bulkExport,
    apiAccess: overrides.apiAccess ?? base.apiAccess,
    customTemplates: overrides.customTemplates ?? base.customTemplates,
    advancedReporting: overrides.advancedReporting ?? base.advancedReporting,
  };
}

function mergeQuotas(
  base: TierQuotas,
  overrides: Partial<TierQuotas> | undefined,
): TierQuotas {
  if (!overrides) return base;
  return {
    aiRequestsPerMonth:
      overrides.aiRequestsPerMonth ?? base.aiRequestsPerMonth,
    aiTokensPerMonth: overrides.aiTokensPerMonth ?? base.aiTokensPerMonth,
    webSearchesPerMonth: overrides.webSearchesPerMonth ?? base.webSearchesPerMonth,
    partnerUsersIncluded: overrides.partnerUsersIncluded ?? base.partnerUsersIncluded,
    portalsIncluded: overrides.portalsIncluded ?? base.portalsIncluded,
    seatsIncluded: overrides.seatsIncluded ?? base.seatsIncluded,
    storageGb: overrides.storageGb ?? base.storageGb,
    proposalsPerMonth: overrides.proposalsPerMonth ?? base.proposalsPerMonth,
  };
}

// ─────────────────────────────────────────────────────────────────────
// BL-16 Phase B-3 — quota enforcement
// ─────────────────────────────────────────────────────────────────────

/**
 * Quota keys that map to monthly counter values in
 * `tenant_usage_counter`. Distinguished from `seatsIncluded` /
 * `storageGb` which are measured live from their source tables and
 * don't need a counter row.
 */
export type CounterQuotaKey =
  | "aiRequestsPerMonth"
  | "aiTokensPerMonth"
  | "proposalsPerMonth"
  | "webSearchesPerMonth";

/** Any quota key — counter-backed or live-measured. */
export type QuotaKey = keyof TierQuotas;

export class QuotaExceededError extends Error {
  readonly quotaKey: QuotaKey;
  readonly limit: number;
  readonly used: number;
  readonly tierName: string | null;

  constructor(
    quotaKey: QuotaKey,
    limit: number,
    used: number,
    tierName: string | null,
    customMessage?: string,
  ) {
    super(
      customMessage ??
        (tierName
          ? `Monthly quota "${quotaKey}" exceeded on the ${tierName} tier: ${used}/${limit} used. Upgrade or contact support.`
          : `Monthly quota "${quotaKey}" exceeded: ${used}/${limit} used.`),
    );
    this.name = "QuotaExceededError";
    this.quotaKey = quotaKey;
    this.limit = limit;
    this.used = used;
    this.tierName = tierName;
  }
}

/**
 * Returns the first-of-month + first-of-next-month boundaries (UTC)
 * for the current calendar period. New counter rows lazily appear
 * on the first `enforceQuota` call of each month.
 */
function currentMonthPeriod(now: Date = new Date()): {
  periodStart: Date;
  periodEnd: Date;
} {
  const periodStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0),
  );
  const periodEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0),
  );
  return { periodStart, periodEnd };
}

/**
 * Enforces a monthly quota and atomically increments the counter on
 * the same call. Returns silently when the quota is `0` (unlimited
 * semantics, Platinum) — no counter row is written in that case to
 * avoid pointless writes.
 *
 * Throws `QuotaExceededError` when `currentValue + delta > limit`.
 * The increment IS still applied when the check fails — over-quota
 * usage is recorded so admins can see how far past the limit a
 * tenant tried to push. If you don't want the over-quota counter
 * to advance, branch on the check before calling.
 *
 * Concurrency: relies on Postgres' atomic UPSERT
 * (`INSERT ... ON CONFLICT DO UPDATE SET value = ... + EXCLUDED.value
 * RETURNING value`). Two concurrent calls won't lose counts. The
 * race window for "both calls succeed when only one should fit
 * under the limit" still exists — that's accepted; quotas are
 * advisory ceilings, not strict transactional caps. If a tenant
 * sneaks one extra call through, they paid for the request and we
 * billed them; the gate's job is to refuse the NEXT one.
 *
 * Safe-by-default: any DB / lookup failure logs and throws
 * QuotaExceededError to deny the action. Same posture as
 * `ensureFeature`.
 */
export async function enforceQuota(
  organizationId: string,
  key: CounterQuotaKey,
  delta: number = 1,
): Promise<{ used: number; limit: number }> {
  if (delta <= 0) {
    return { used: 0, limit: 0 };
  }

  try {
    const tier = await getCurrentTier(organizationId);
    if (!tier) {
      throw new QuotaExceededError(key, 0, 0, null);
    }
    // An ended trial pauses AI only; proposals and the rest stay open.
    const ended = AI_QUOTA_KEYS.has(key) ? trialRefusal(tier) : null;
    if (ended) throw new QuotaExceededError(key, 0, 0, tier.tierName, ended);

    const limit = tier.effectiveQuotas[key] ?? 0;
    // Quota = 0 means unlimited (Platinum semantics). Skip the
    // counter increment entirely — saves a write on the hot path.
    if (limit === 0) {
      return { used: 0, limit: 0 };
    }

    const { periodStart, periodEnd } = currentMonthPeriod();

    // Atomic UPSERT. Postgres `INSERT ... ON CONFLICT DO UPDATE
    // SET value = tenant_usage_counter.value + EXCLUDED.value
    // RETURNING value`. Concurrent calls compose correctly.
    const [row] = await db
      .insert(tenantUsageCounters)
      .values({
        organizationId,
        key,
        periodStart,
        periodEnd,
        value: delta,
      })
      .onConflictDoUpdate({
        target: [
          tenantUsageCounters.organizationId,
          tenantUsageCounters.key,
          tenantUsageCounters.periodStart,
        ],
        set: {
          value: sql`${tenantUsageCounters.value} + ${delta}`,
          updatedAt: new Date(),
        },
      })
      .returning({ value: tenantUsageCounters.value });

    const used = row?.value ?? delta;

    if (used > limit) {
      throw new QuotaExceededError(key, limit, used, tier.tierName);
    }

    return { used, limit };
  } catch (err) {
    if (err instanceof QuotaExceededError) throw err;
    log.error("[enforceQuota]", "lookup/upsert failed", {
      error: err,
      organizationId,
      key,
      delta,
    });
    throw new QuotaExceededError(key, 0, 0, null);
  }
}

/**
 * Read-only counter peek. Returns `0` if no row exists yet for the
 * current period. Used by admin dashboards that want to surface
 * "you've used X of Y this month" without incrementing.
 */
export async function getCurrentUsage(
  organizationId: string,
  key: CounterQuotaKey,
): Promise<number> {
  const { periodStart } = currentMonthPeriod();
  const [row] = await db
    .select({ value: tenantUsageCounters.value })
    .from(tenantUsageCounters)
    .where(
      and(
        eq(tenantUsageCounters.organizationId, organizationId),
        eq(tenantUsageCounters.key, key),
        eq(tenantUsageCounters.periodStart, periodStart),
      ),
    )
    .limit(1);
  return row?.value ?? 0;
}

/**
 * BL-16 Phase B-3d — refund a previously-charged counter slot.
 *
 * Use when `enforceQuota` charged a slot but the underlying work
 * didn't actually happen — most commonly an AI provider error that
 * surfaces AFTER the upfront charge but before the model returned any
 * usable output. Atomic decrement with a `GREATEST(0, …)` clamp so a
 * stray refund never produces a negative counter.
 *
 * No-op (silent return) when:
 *   - `count <= 0`
 *   - Tier resolves with quota = 0 (unlimited — no counter row was ever written)
 *   - No counter row exists yet for the current period (UPDATE matches zero rows)
 *
 * Best-effort: any DB / lookup failure logs and returns. Callers are
 * already surfacing the original failure to the user; a refund miss
 * is accounting-level noise, not a user-blocking error.
 */
export async function refundQuota(
  organizationId: string,
  key: CounterQuotaKey,
  count: number = 1,
): Promise<void> {
  if (count <= 0) return;

  try {
    const tier = await getCurrentTier(organizationId);
    if (!tier) return;
    if ((tier.effectiveQuotas[key] ?? 0) === 0) return;

    const { periodStart } = currentMonthPeriod();
    await db
      .update(tenantUsageCounters)
      .set({
        value: sql`GREATEST(0, ${tenantUsageCounters.value} - ${count})`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tenantUsageCounters.organizationId, organizationId),
          eq(tenantUsageCounters.key, key),
          eq(tenantUsageCounters.periodStart, periodStart),
        ),
      );
  } catch (err) {
    log.warn("[refundQuota]", "refund failed", {
      error: err,
      organizationId,
      key,
      count,
    });
  }
}

// ─────────────────────────────────────────────────────────────────────
// BL-16 Phase B-3c — live-measure quotas (seats + storage)
// ─────────────────────────────────────────────────────────────────────
//
// Unlike `aiRequestsPerMonth` / `proposalsPerMonth` which use counter
// rows, these two quotas are measured live from their source tables.
// No counter row is written; each call computes the current value via
// aggregate. Accurate even without rollover-cron concerns and
// resilient to row deletions (e.g., a removed user's membership row
// is no longer counted toward seats).

/**
 * Counts active members of the org. Used by `enforceSeatsQuota` and
 * available standalone for admin dashboards that want to surface
 * "X / Y seats used".
 */
export async function getActiveMembershipCount(
  organizationId: string,
): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(memberships)
    .where(
      and(
        eq(memberships.organizationId, organizationId),
        eq(memberships.status, "active"),
        // BL-ACCESS-REQUEST phase 3a — partner users have their own allowance, not a seat.
        ne(memberships.role, "partner"),
      ),
    );
  return Number(row?.n ?? 0);
}

/**
 * BL-STAB-2e — every file the tenant stores, in bytes: knowledge files,
 * solicitation and companion-document files, Word templates, and uploads
 * in progress (asked for and not yet expired, arrived, or being filed), and
 * the emails received at the company's bid address (BL-SCOUT-INBOX).
 * One meter for `enforceStorageQuota` and the admin views; a filed upload
 * counts once, as its record. (BL-16 B-3c counted knowledge files only.)
 */
export async function getStorageBytesUsed(
  organizationId: string,
): Promise<number> {
  const total = async (q: Promise<{ bytes: string | null }[]>) => Number((await q)[0]?.bytes ?? 0);
  const parts = await Promise.all([
    total(db.select({ bytes: sum(knowledgeArtifacts.fileSize) }).from(knowledgeArtifacts).where(eq(knowledgeArtifacts.organizationId, organizationId))),
    total(
      db
        .select({ bytes: sum(solicitations.fileSize) })
        .from(solicitations)
        .where(and(eq(solicitations.organizationId, organizationId), ne(solicitations.storagePath, ""))),
    ),
    total(
      db
        .select({ bytes: sum(solicitationDocuments.fileSize) })
        .from(solicitationDocuments)
        .where(and(eq(solicitationDocuments.organizationId, organizationId), ne(solicitationDocuments.storagePath, ""))),
    ),
    total(db.select({ bytes: sum(proposalTemplates.docxFileSize) }).from(proposalTemplates).where(eq(proposalTemplates.organizationId, organizationId))),
    // BL-SCOUT-INBOX — the emails portals send to the company's bid address, as received.
    total(db.select({ bytes: sum(inboundEmails.rawSize) }).from(inboundEmails).where(eq(inboundEmails.organizationId, organizationId))),
    getReservedUploadBytes(organizationId),
  ]);
  return parts.reduce((a, b) => a + b, 0);
}

/** Bytes this organization has asked to upload but not yet filed or dropped, for the storage meter. */
export async function getReservedUploadBytes(organizationId: string): Promise<number> {
  const counted = UPLOAD_PURPOSES.filter((p) => UPLOAD_POLICIES[p].countsTowardQuota);
  const [row] = await db
    .select({
      // A pending upload counts until the sweep would fail it (its link's life plus the grace in which the PUT may still land).
      bytes: sql<number>`coalesce(sum(${fileUploads.declaredSize}) filter (where (${fileUploads.status} = 'pending' and ${fileUploads.purgeAfter} > now()) or ${fileUploads.status} in ('stored', 'claiming')), 0)`,
    })
    .from(fileUploads)
    .where(and(eq(fileUploads.organizationId, organizationId), inArray(fileUploads.purpose, counted)));
  return Number(row?.bytes ?? 0);
}

/**
 * Refuses a new member invite when the tenant is at or over its
 * `seatsIncluded` limit. `seatsIncluded = 0` means unlimited
 * (Platinum semantics). Throws `QuotaExceededError`.
 *
 * Counts the membership BEFORE the invite is added, so the check is
 * "are there already N members?" not "would adding one bring us to
 * N+1?". A tenant with seats=5 can have 5 members; the 6th invite
 * fails.
 */
export async function enforceSeatsQuota(
  organizationId: string,
): Promise<{ used: number; limit: number }> {
  try {
    const tier = await getCurrentTier(organizationId);
    if (!tier) {
      throw new QuotaExceededError("seatsIncluded", 0, 0, null);
    }
    const limit = tier.effectiveQuotas.seatsIncluded;
    if (limit === 0) return { used: 0, limit: 0 };

    const used = await getActiveMembershipCount(organizationId);
    if (used >= limit) {
      throw new QuotaExceededError(
        "seatsIncluded",
        limit,
        used,
        tier.tierName,
        `Seat limit reached on the ${tier.tierName} tier: ${used}/${limit} seats used. Upgrade or contact support to add more seats.`,
      );
    }
    return { used, limit };
  } catch (err) {
    if (err instanceof QuotaExceededError) throw err;
    log.error("[enforceSeatsQuota]", "lookup failed", {
      error: err,
      organizationId,
    });
    throw new QuotaExceededError("seatsIncluded", 0, 0, null);
  }
}

/**
 * Refuses an upload when the tenant is at or over its `storageGb`
 * limit. `storageGb = 0` means unlimited. Tier values are in GB;
 * we convert to bytes (1 GB = 1024^3) for the comparison. Throws
 * `QuotaExceededError` when the new file would push the total over.
 *
 * Pass `additionalBytes` = size of the file about to be inserted.
 */
export async function enforceStorageQuota(
  organizationId: string,
  additionalBytes: number,
): Promise<{ usedBytes: number; limitBytes: number }> {
  try {
    const tier = await getCurrentTier(organizationId);
    if (!tier) {
      throw new QuotaExceededError(
        "storageGb",
        0,
        0,
        null,
        "This workspace has no plan assigned, so files can't be stored yet. A ForgeAXI platform admin assigns one under Admin → Organizations.",
      );
    }
    const limitGb = tier.effectiveQuotas.storageGb;
    if (limitGb === 0) return { usedBytes: 0, limitBytes: 0 };

    const limitBytes = limitGb * 1024 * 1024 * 1024;
    const usedBytes = await getStorageBytesUsed(organizationId);
    if (usedBytes + additionalBytes > limitBytes) {
      const usedGb = (usedBytes / (1024 * 1024 * 1024)).toFixed(1);
      throw new QuotaExceededError(
        "storageGb",
        limitBytes,
        usedBytes + additionalBytes,
        tier.tierName,
        `Storage limit reached on the ${tier.tierName} tier: ${usedGb} GB / ${limitGb} GB used. Upgrade or contact support to add more storage.`,
      );
    }
    return { usedBytes, limitBytes };
  } catch (err) {
    if (err instanceof QuotaExceededError) throw err;
    log.error("[enforceStorageQuota]", "lookup failed", {
      error: err,
      organizationId,
      additionalBytes,
    });
    throw new QuotaExceededError("storageGb", 0, 0, null);
  }
}

// ─────────────────────────────────────────────────────────────────────
// BL-NAV-LIFECYCLE 5b — web search allowance
//
// A search is billed per search on the Anthropic account, so this quota is
// strict where the others are advisory: the plan's `webSearchesPerMonth`
// (a missing key or 0 = none included, never unlimited), lowered by the
// tenant's own cap, counted in the same `tenant_usage_counter` table as
// every other monthly quota. A run reserves its searches BEFORE it starts
// with one atomic statement that refuses to pass the cap, then gives back
// what it did not use. Two runs racing cannot overspend.
//
// 5b-2a — when the plan's searches are gone, the run draws the tenant's
// prepaid pack balance (src/lib/search-credits.ts). The plan always goes
// first, a give-back returns to the pack first, and the tenant's own cap
// limits the plan's searches only: a pack is already paid for.
// ─────────────────────────────────────────────────────────────────────

/** The searches a tenant has this month: the plan's, after the tenant's own cap, and what is used. */
export async function getWebSearchAllowance(organizationId: string): Promise<{
  planAllowance: number;
  cap: number;
  used: number;
  remaining: number;
  trialEnded: boolean;
  /** Prepaid pack searches held (used only after the plan's). */
  packBalance: number;
  /** What a run can take now: the plan's remaining plus the pack; 0 when the trial has ended. */
  available: number;
}> {
  const { searchAllowance } = await import("@/lib/research-logic");
  const { getSearchCreditBalance } = await import("@/lib/search-credits");
  const tier = await getCurrentTier(organizationId);
  const [used, packBalance] = await Promise.all([
    getCurrentUsage(organizationId, "webSearchesPerMonth"),
    getSearchCreditBalance(organizationId),
  ]);
  const a = searchAllowance({
    planAllowance: tier?.platformQuotas.webSearchesPerMonth,
    tenantCap: typeof tier?.overrides.research?.monthlyCap === "number" ? tier.overrides.research.monthlyCap : null,
    used,
  });
  const trialEnded = trialRefusal(tier) !== null;
  const remaining = trialEnded ? 0 : a.remaining;
  return { ...a, remaining, trialEnded, packBalance, available: trialEnded ? 0 : remaining + packBalance };
}

/**
 * Reserve up to `want` searches (all or fewer: what is left). The plan's
 * monthly allowance goes first, with a single guarded upsert that never
 * takes the counter past the cap; the rest comes from the tenant's prepaid
 * pack balance, which cannot go below zero. Returns how many were
 * reserved and from where; 0 means do not search.
 */
export async function reserveWebSearches(
  organizationId: string,
  want: number,
  opts: { proposalId?: string | null } = {},
): Promise<{ reserved: number; fromPlan: number; fromPack: number; cap: number; used: number }> {
  const { searchesToReserve } = await import("@/lib/research-logic");
  const allowance = await getWebSearchAllowance(organizationId);
  const none = { reserved: 0, fromPlan: 0, fromPack: 0, cap: allowance.cap, used: allowance.used };
  const wanted = Math.max(0, Math.floor(want));
  if (wanted === 0 || allowance.trialEnded) return none;

  let fromPlan = 0;
  let used = allowance.used;
  const n = searchesToReserve(allowance.remaining, wanted);
  if (n > 0) {
    const { periodStart, periodEnd } = currentMonthPeriod();
    try {
      const rows = await db
        .insert(tenantUsageCounters)
        .values({ organizationId, key: "webSearchesPerMonth", periodStart, periodEnd, value: n })
        .onConflictDoUpdate({
          target: [tenantUsageCounters.organizationId, tenantUsageCounters.key, tenantUsageCounters.periodStart],
          set: { value: sql`${tenantUsageCounters.value} + ${n}`, updatedAt: new Date() },
          setWhere: sql`${tenantUsageCounters.value} + ${n} <= ${allowance.cap}`,
        })
        .returning({ value: tenantUsageCounters.value });
      // No row back: another run took the room first; nothing was added.
      if (rows.length > 0) {
        fromPlan = n;
        used = rows[0].value;
      }
    } catch (err) {
      log.error("[reserveWebSearches]", "reserve failed", { error: err, organizationId, want });
      return none;
    }
  }

  let fromPack = 0;
  if (wanted > fromPlan && allowance.packBalance > 0) {
    try {
      const { drawSearchCredits } = await import("@/lib/search-credits");
      fromPack = await drawSearchCredits({ organizationId, want: wanted - fromPlan, proposalId: opts.proposalId });
    } catch (err) {
      log.error("[reserveWebSearches]", "pack draw failed", { error: err, organizationId, want });
    }
  }
  return { reserved: fromPlan + fromPack, fromPlan, fromPack, cap: allowance.cap, used };
}

/**
 * Give back reserved searches that were not run. `fromPack` is how many of
 * the reservation came from the pack: those go back first, so paid searches
 * are never spent while included ones are returned. Never below zero.
 */
export async function releaseWebSearches(
  organizationId: string,
  count: number,
  opts: { fromPack?: number; proposalId?: string | null } = {},
): Promise<void> {
  if (count <= 0) return;
  const toPack = Math.max(0, Math.min(Math.floor(count), Math.floor(opts.fromPack ?? 0)));
  const toPlan = count - toPack;
  if (toPack > 0) {
    try {
      const { returnSearchCredits } = await import("@/lib/search-credits");
      await returnSearchCredits({ organizationId, count: toPack, proposalId: opts.proposalId });
    } catch (err) {
      log.error("[releaseWebSearches]", "pack release failed", { error: err, organizationId, count: toPack });
    }
  }
  if (toPlan <= 0) return;
  const { periodStart } = currentMonthPeriod();
  try {
    await db
      .update(tenantUsageCounters)
      .set({ value: sql`GREATEST(0, ${tenantUsageCounters.value} - ${toPlan})`, updatedAt: new Date() })
      .where(
        and(
          eq(tenantUsageCounters.organizationId, organizationId),
          eq(tenantUsageCounters.key, "webSearchesPerMonth"),
          eq(tenantUsageCounters.periodStart, periodStart),
        ),
      );
  } catch (err) {
    log.warn("[releaseWebSearches]", "release failed", { error: err, organizationId, count: toPlan });
  }
}
