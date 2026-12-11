import Link from "next/link";
import { IntelTabs } from "@/components/intel/IntelTabs";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { formatDollars } from "@/lib/money";
import { lessonLoopStats } from "@/lib/lessons-read";
import { nextActionStats } from "@/lib/next-action-read";
import { nextActionsTakenRate } from "@/lib/next-actions";
import { loadReportOpportunities, reportsRefusal } from "@/lib/reports";
import { safeQuery } from "@/lib/schema-resilience";
import { buildReport, formatRate, parseReportRange, rangeStart, REPORT_RANGE_LABELS } from "@/lib/reports-logic";
import { ReportsClient } from "./ReportsClient";

export const dynamic = "force-dynamic";

/**
 * BL-PACKAGES add-ons Slice 2c — Reports: win rate by agency, NAICS and
 * set-aside, the stage funnel with conversion, and twelve months of
 * opportunities created and won, each downloadable as CSV. Behind the
 * `advancedReporting` flag (a tier, an override or a feature add-on).
 */
export default async function ReportsPage({ searchParams }: { searchParams: { range?: string } }) {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const refusal = await reportsRefusal(organizationId);

  if (refusal) {
    return (
      <>
        <PageHeader eyebrow="Platform Intelligence · Insights" title="Reports" subtitle="Win rates, the stage funnel and pipeline trends for your workspace." />
        <IntelTabs group="insights" />
        <Panel title="Not in your plan" eyebrow="Reports">
          <p className="font-body text-[14px] leading-relaxed text-muted">{refusal}</p>
          <Link href="/settings/billing" className="aur-btn aur-btn-primary mt-3 inline-block">
            Open billing
          </Link>
        </Panel>
      </>
    );
  }

  const range = parseReportRange(searchParams.range);
  const report = buildReport(await loadReportOpportunities(organizationId), range);
  const s = report.summary;
  // BL-LESSONS-LOOP 4c — the loop in numbers, beside the win rate.
  const loop = await safeQuery(() => lessonLoopStats(organizationId), { proposed: 0, confirmed: 0, applied: 0, closed: 0 }, { tag: "reports.lessons" });
  // BL-NEXT-ACTION 5b — the share of FORGE's proposed actions a person marked done, over the range.
  const actions = await safeQuery(() => nextActionStats(organizationId, rangeStart(range)), { done: 0, dismissed: 0, open: 0, preparedDrafts: 0, acceptedDrafts: 0 }, { tag: "reports.nextActions" });
  const taken = nextActionsTakenRate(actions);

  return (
    <>
      <PageHeader
        eyebrow="Platform Intelligence · Insights"
        title="Reports"
        subtitle={`Opportunities created ${REPORT_RANGE_LABELS[range].toLowerCase()}. Win rate counts won ÷ (won + lost); no-bids are shown beside it.`}
        meta={[
          { label: "Opportunities", value: String(s.total) },
          { label: "Win rate", value: formatRate(s.winRate), accent: "emerald" },
          { label: "Won value", value: formatDollars(s.wonValue) },
          { label: "Open pipeline", value: formatDollars(s.openValue) },
          { label: "Lessons closed the loop", value: `${loop.closed} of ${loop.confirmed}`, accent: loop.closed > 0 ? "emerald" : undefined },
          { label: "Next actions taken", value: taken === null ? "—" : `${actions.done} of ${actions.done + actions.dismissed}`, accent: taken !== null && taken >= 0.5 ? "emerald" : undefined },
          { label: "Prepared drafts taken up", value: actions.preparedDrafts === 0 ? "—" : `${actions.acceptedDrafts} of ${actions.preparedDrafts}`, accent: actions.acceptedDrafts > 0 ? "emerald" : undefined },
        ]}
      />
      <IntelTabs group="insights" />
      <ReportsClient report={report} />
    </>
  );
}
