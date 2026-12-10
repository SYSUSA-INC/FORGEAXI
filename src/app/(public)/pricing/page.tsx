import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  subscriptionTiers,
  type TierFeatureFlags,
  type TierQuotas,
} from "@/db/schema";
import { auth } from "@/auth";
import { listAddonCatalog } from "@/lib/addons";
import { describeAddon, formatMonthlyPrice } from "@/lib/addons-logic";

export const dynamic = "force-dynamic";

/**
 * BL-PACKAGES Slice 4 — public pricing page.
 *
 * Anyone can browse the subscription tiers we offer. Each card renders
 * the tier's name + tagline, price (monthly + yearly), included
 * features, and quota allowances. CTA routes to /sign-up with the
 * tier pre-selected (signup flow reads ?tier= to remember the intent).
 *
 * Source-of-truth: `subscription_tier` rows configured by superadmin
 * via `/admin/tiers`. Toggling `active=false` on a tier removes it
 * from this page immediately — no separate marketing flag needed.
 *
 * Cross-tenant access posture: this is intentionally PUBLIC (no auth
 * gate, no organizationId scope) because subscription tiers are a
 * platform catalogue, not tenant data. Auth-config whitelists this
 * route in `authConfig.callbacks.authorized`.
 */

const FEATURE_LABELS: Record<keyof TierFeatureFlags, string> = {
  aiAutoDraft: "AI auto-draft for proposal sections",
  winnerAnalysis: "Winner analysis (lost-bid debriefs)",
  complianceMatrix: "Compliance matrix preflight",
  bulkExport: "Bulk export (CSV / Excel)",
  apiAccess: "Public API access",
  customTemplates: "Custom proposal templates",
  advancedReporting: "Reports: win rates, stage funnel, pipeline trends",
};

const QUOTA_LABELS: Record<keyof TierQuotas, string> = {
  aiRequestsPerMonth: "AI requests / month",
  aiTokensPerMonth: "AI tokens / month",
  seatsIncluded: "Seats included",
  storageGb: "Storage (GB)",
  proposalsPerMonth: "Proposals / month",
  webSearchesPerMonth: "Web searches / month (draft research)",
  partnerUsersIncluded: "Partner users (your partners' people, per opportunity)",
  portalsIncluded: "Procurement portals read into Scout",
};

function formatPrice(cents: number, cadence: "mo" | "yr"): string {
  if (cents === 0) return "Free";
  // Whole dollars for clean display; tiers with cents will round.
  const dollars = Math.round(cents / 100);
  return `$${dollars.toLocaleString()}/${cadence}`;
}

function formatQuota(key: keyof TierQuotas, value: number): string {
  // A search costs money: 0 or absent means none included, never unlimited.
  if (key === "webSearchesPerMonth" || key === "partnerUsersIncluded" || key === "portalsIncluded") return value > 0 ? value.toLocaleString() : "Not included";
  if (value === 0) return "Unlimited";
  if (key === "aiTokensPerMonth" && value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return value.toLocaleString();
}

export default async function PricingPage() {
  const session = await auth();
  const signedIn = !!session?.user;

  const tiers = await db
    .select({
      id: subscriptionTiers.id,
      slug: subscriptionTiers.slug,
      name: subscriptionTiers.name,
      description: subscriptionTiers.description,
      priceMonthlyCents: subscriptionTiers.priceMonthlyCents,
      priceYearlyCents: subscriptionTiers.priceYearlyCents,
      featureFlags: subscriptionTiers.featureFlags,
      quotas: subscriptionTiers.quotas,
      sortOrder: subscriptionTiers.sortOrder,
    })
    .from(subscriptionTiers)
    .where(eq(subscriptionTiers.active, true))
    .orderBy(asc(subscriptionTiers.sortOrder));
  // BL-PACKAGES add-ons Slice 2b — the à la carte catalogue, also public.
  const addons = await listAddonCatalog({ activeOnly: true });

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:py-20">
      <div className="text-center">
        <div className="font-mono text-[10px] uppercase tracking-label text-teal">
          ForgeAXI pricing
        </div>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-text md:text-4xl">
          One platform for the proposal lifecycle.
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-balance font-body text-[15px] leading-relaxed text-muted">
          Capture, compliance, drafting, review, and submission — built for
          federal and commercial procurement teams. Pick the plan that fits
          your pursuit volume; upgrade any time as deals land.
        </p>
      </div>

      {tiers.length === 0 ? (
        <div className="mt-16 text-center font-body text-[14px] text-muted">
          Pricing tiers are being configured. Check back shortly or{" "}
          <Link href="/sign-up" className="text-teal hover:underline">
            create an account
          </Link>{" "}
          to start with the default plan.
        </div>
      ) : (
        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tiers.map((tier) => {
            const flags = tier.featureFlags as TierFeatureFlags;
            const quotas = tier.quotas as TierQuotas;
            const enabled = (Object.keys(flags) as (keyof TierFeatureFlags)[])
              .filter((k) => flags[k]);
            const upgradeHref = signedIn
              ? `/settings?upgrade=${tier.slug}`
              : `/sign-up?tier=${tier.slug}`;
            return (
              <div
                key={tier.id}
                className="aur-card relative flex flex-col overflow-hidden p-6"
              >
                <div className="font-mono text-[10px] uppercase tracking-label text-muted">
                  {tier.slug}
                </div>
                <h2 className="mt-1 font-display text-xl font-semibold tracking-tight text-text">
                  {tier.name}
                </h2>
                {tier.description ? (
                  <p className="mt-2 min-h-[3rem] font-body text-[13px] leading-relaxed text-muted">
                    {tier.description}
                  </p>
                ) : (
                  <p className="mt-2 min-h-[3rem] font-body text-[13px] leading-relaxed text-muted">
                    &nbsp;
                  </p>
                )}

                <div className="mt-5">
                  <div className="font-display text-2xl font-semibold tracking-tight text-text">
                    {formatPrice(tier.priceMonthlyCents, "mo")}
                  </div>
                  {tier.priceYearlyCents > 0 &&
                  tier.priceYearlyCents < tier.priceMonthlyCents * 12 ? (
                    <div className="mt-1 font-mono text-[11px] text-muted">
                      or {formatPrice(tier.priceYearlyCents, "yr")} (save{" "}
                      {Math.round(
                        100 -
                          (tier.priceYearlyCents /
                            (tier.priceMonthlyCents * 12)) *
                            100,
                      )}
                      %)
                    </div>
                  ) : tier.priceYearlyCents > 0 ? (
                    <div className="mt-1 font-mono text-[11px] text-muted">
                      or {formatPrice(tier.priceYearlyCents, "yr")}
                    </div>
                  ) : null}
                </div>

                <ul className="mt-6 flex flex-col gap-2">
                  {(Object.keys(QUOTA_LABELS) as (keyof TierQuotas)[]).map(
                    (k) => (
                      <li
                        key={k}
                        className="flex items-baseline justify-between border-b border-layer/[0.04] pb-1.5 font-mono text-[11px]"
                      >
                        <span className="text-muted">{QUOTA_LABELS[k]}</span>
                        <span className="font-semibold text-text">
                          {formatQuota(k, quotas[k] ?? 0)}
                        </span>
                      </li>
                    ),
                  )}
                </ul>

                {enabled.length > 0 && (
                  <ul className="mt-4 flex flex-col gap-1.5">
                    {enabled.map((k) => (
                      <li
                        key={k}
                        className="flex items-start gap-2 font-body text-[12.5px] leading-relaxed text-text/90"
                      >
                        <span aria-hidden className="mt-0.5 text-emerald-400">
                          ✓
                        </span>
                        <span>{FEATURE_LABELS[k]}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-auto pt-6">
                  <Link
                    href={upgradeHref}
                    className="aur-btn aur-btn-primary w-full justify-center"
                  >
                    {signedIn ? "Upgrade" : "Get started"} →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {addons.length > 0 ? (
        <section className="mt-16">
          <div className="text-center">
            <div className="font-mono text-[10px] uppercase tracking-label text-teal">Add-ons</div>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-text">Add what your plan doesn&apos;t include.</h2>
            <p className="mx-auto mt-2 max-w-2xl font-body text-[14px] leading-relaxed text-muted">
              Add-ons sit on top of any plan, bill monthly on the same invoice, and can be changed or removed any time under Settings → Billing.
            </p>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {addons.map((a) => (
              <div key={a.id} className="aur-card flex flex-col p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-[15px] font-semibold text-text">{a.name}</h3>
                  <div className="font-display text-[15px] text-text">{a.stripePriceId || a.priceMonthlyCents > 0 ? formatMonthlyPrice(a.priceMonthlyCents) : "Contact sales"}</div>
                </div>
                <div className="mt-1 font-mono text-[10px] uppercase tracking-label text-muted">{describeAddon(a)}</div>
                {a.description ? <p className="mt-2 font-body text-[12.5px] leading-relaxed text-muted">{a.description}</p> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-16 text-center">
        <p className="font-body text-[13px] text-muted">
          Need an enterprise plan, FedRAMP/CMMC-aligned hosting, or volume
          pricing for an agency procurement program?
        </p>
        <p className="mt-2 font-body text-[14px] text-text">
          Email{" "}
          <a href="mailto:sales@sysgov.com" className="text-teal hover:underline">
            sales@sysgov.com
          </a>{" "}
          and we&apos;ll route you to a human.
        </p>
      </div>
    </div>
  );
}
