import Link from "next/link";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { dashboardHeadline, deadlineDots, monthlyAdded, outcomes, valueByStage, winsByMarket } from "@/lib/dashboard-charts";
import { formatDollars } from "@/lib/money";
import { getOrganizationSnapshot } from "@/lib/org-snapshot";
import { STAGE_LABELS as PROP_STAGE_LABELS } from "@/lib/proposal-types";
import { THEME } from "@/lib/theme-colors";
import { CompanyModelNudgePanel } from "./CompanyModelNudgePanel";
import { DeadlinesPanel, MonthlyTrendPanel, OutcomesPanel, StageBarsPanel, ValueDonutPanel } from "./DashboardCharts";
import { GettingStartedPanel } from "./GettingStartedPanel";
import { LessonsNudgePanel } from "./LessonsNudgePanel";
import { NextActionsPanel } from "./NextActionsPanel";
import { PwinMoversPanel } from "./PwinMoversPanel";
import { RecompeteAttentionPanel } from "./RecompeteAttentionPanel";
import { WhereYouWinPanel } from "./WhereYouWinPanel";

export const dynamic = "force-dynamic";
// BL-STAB-15 part 4a — Getting started's first scout search runs after the save returns.
export const maxDuration = 300;

/**
 * BL-NAV-DASHBOARD (owner, 2026-12-05) — the Dashboard, at the top of the
 * menu: what was the Command Center, renamed; the full opportunities
 * list is not repeated here, it lives under Pipeline ("See all", and the
 * charts open it filtered at `/opportunities`).
 *
 * BL-DASHBOARD-VISUAL (owner, 2026-12-05: "make it really visually
 * pleasing and something that attracts the eye and conveys the message";
 * "bar charts and pie charts, trends") — the headline numbers, then the
 * pictures: the pipeline by stage (bars), its value by stage (a donut),
 * the deadlines ahead (a timeline), the outcomes (win rate and a split
 * bar), where you win by market, buyer and state (BL-WIN-MAP), new
 * opportunities by month (a trend), proposals by stage. All
 * from `getOrganizationSnapshot()`, so they match the Pipeline page.
 */
export default async function DashboardPage() {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const isOrgAdmin = user.role === "admin" || user.isSuperadmin;

  const snap = await getOrganizationSnapshot(organizationId);
  const now = new Date();
  const head = dashboardHeadline(snap.oppRows, now);
  const activeProposals = snap.activeProposalRows.length;
  const recentProposals = snap.activeProposalRows.slice(0, 5);

  const propByStage = new Map<string, number>();
  for (const p of snap.activeProposalRows) {
    const k = PROP_STAGE_LABELS[p.stage as keyof typeof PROP_STAGE_LABELS] ?? p.stage;
    propByStage.set(k, (propByStage.get(k) ?? 0) + 1);
  }
  const propMax = Math.max(1, ...Array.from(propByStage.values()));

  return (
    <>
      <PageHeader
        eyebrow="Opportunity Management"
        title="Dashboard"
        subtitle="Where your pursuits stand, what is due, and how the pipeline is converting."
        actions={
          <>
            <Link href="/opportunities/new" className="aur-btn">
              New opportunity
            </Link>
            <Link href="/proposals/new" className="aur-btn aur-btn-primary">
              New proposal
            </Link>
          </>
        }
        meta={[
          { label: "Live pursuits", value: String(head.active) },
          { label: "Pipeline value", value: head.pipelineValue ? formatDollars(head.pipelineValue) : "—" },
          { label: "Due in 30 days", value: String(head.dueIn30), accent: head.dueIn30 > 0 ? "gold" : undefined },
          { label: "Overdue", value: String(head.overdue), accent: head.overdue > 0 ? "rose" : undefined },
        ]}
      />

      {/* Shown only when there is something to say. */}
      <GettingStartedPanel organizationId={organizationId} isOrgAdmin={isOrgAdmin} />
      <CompanyModelNudgePanel isOrgAdmin={isOrgAdmin} />
      <LessonsNudgePanel canConfirm={isOrgAdmin || user.role === "capture"} />

      <section className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
        <StageBarsPanel stageStats={snap.oppStageStats} />
        <ValueDonutPanel slices={valueByStage(snap.oppRows, now)} />
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
        <DeadlinesPanel dots={deadlineDots(snap.oppRows, now)} />
        <OutcomesPanel o={outcomes(snap.oppRows)} />
      </section>

      {/* BL-WIN-MAP — by market, buyer and state. */}
      <WhereYouWinPanel markets={winsByMarket(snap.oppRows, now)} />

      <NextActionsPanel />

      <section className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
        <MonthlyTrendPanel months={monthlyAdded(snap.oppRows, now)} />
        <Panel
          title="Proposals by stage"
          eyebrow={`${activeProposals} active${snap.proposalsInReview ? ` · ${snap.proposalsInReview} in review` : ""}`}
          actions={
            <Link href="/proposals" className="font-mono text-[10px] uppercase tracking-widest text-accent hover:underline">
              View all →
            </Link>
          }
        >
          {activeProposals === 0 ? (
            <p className="font-body text-[13px] text-muted">No active proposals.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {Array.from(propByStage.entries()).map(([stage, count]) => (
                <li key={stage} className="grid grid-cols-[7rem_1fr] items-center gap-3">
                  <span className="truncate font-body text-[13px] text-text">{stage}</span>
                  <span className="flex items-center gap-2">
                    <span className="block h-3 rounded-r-[4px]" style={{ width: `${Math.max(4, (count / propMax) * 100)}%`, background: THEME.indigo }} />
                    <span className="font-mono text-[12px] font-semibold tabular-nums text-text">{count}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {recentProposals.length ? (
            <div className="mt-4 border-t border-layer/10 pt-3">
              <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-muted">Recently updated</div>
              <ul className="flex flex-col divide-y divide-layer/10">
                {recentProposals.map((p) => (
                  <li key={p.id}>
                    <Link href={`/proposals/${p.id}`} className="flex items-center justify-between gap-3 py-1.5 hover:text-accent">
                      <span className="min-w-0 truncate font-body text-[13px] text-text">{p.title}</span>
                      <span className="shrink-0 font-mono text-[10px] uppercase tracking-widest text-subtle">{p.updatedAt.toISOString().slice(0, 10)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Panel>
      </section>

      {/* Render nothing when there is nothing to show. */}
      <RecompeteAttentionPanel organizationId={organizationId} />
      <PwinMoversPanel organizationId={organizationId} />
    </>
  );
}
