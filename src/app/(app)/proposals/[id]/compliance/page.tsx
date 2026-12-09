import { and, asc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import {
  complianceItemEvidence,
  complianceItems,
  proposalSections,
  proposals,
  solicitationQa,
  users,
} from "@/db/schema";
import { Panel } from "@/components/ui/Panel";
import { loadResourceJob } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { safeQuery } from "@/lib/schema-resilience";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  OWNER_STATUS_COLORS,
  OWNER_STATUS_LABELS,
  OWNER_STATUSES,
  STATUS_COLORS,
  STATUS_LABELS,
  STATUSES,
  computeCompletion,
} from "@/lib/compliance-types";
import { listProposalTeamCandidates } from "../../actions";
import { ComplianceClient } from "./ComplianceClient";
import { THEME } from "@/lib/theme-colors";

export const dynamic = "force-dynamic";
// BL-STAB-15 part 3d — Run pre-flight runs in the background after the click returns.
export const maxDuration = 300;

export default async function ProposalCompliancePage({
  params,
}: {
  params: { id: string };
}) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  // BL-STAB-15 part 3d — the pre-flight's job, running or just settled.
  const preflightJob = await safeQuery(
    () => loadResourceJob({ organizationId, userId: user.id, kind: "proposal_preflight", resourceId: params.id }),
    null,
    { tag: "compliance.preflightJob" },
  );

  const [p] = await db
    .select({ id: proposals.id })
    .from(proposals)
    .where(
      and(
        eq(proposals.id, params.id),
        eq(proposals.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!p) notFound();

  const items = await db
    .select({
      id: complianceItems.id,
      category: complianceItems.category,
      number: complianceItems.number,
      requirementText: complianceItems.requirementText,
      volume: complianceItems.volume,
      rfpPageReference: complianceItems.rfpPageReference,
      proposalSectionId: complianceItems.proposalSectionId,
      proposalPageReference: complianceItems.proposalPageReference,
      status: complianceItems.status,
      notes: complianceItems.notes,
      ordering: complianceItems.ordering,
      ownerUserId: complianceItems.ownerUserId,
      ownerStatus: complianceItems.ownerStatus,
      ownerName: users.name,
      ownerEmail: users.email,
      sectionTitle: proposalSections.title,
      sectionOrdering: proposalSections.ordering,
      aiAssessment: complianceItems.aiAssessment,
      aiAssessedAt: complianceItems.aiAssessedAt,
      amendedByQaId: complianceItems.amendedByQaId,
    })
    .from(complianceItems)
    .leftJoin(users, eq(users.id, complianceItems.ownerUserId))
    .leftJoin(
      proposalSections,
      eq(proposalSections.id, complianceItems.proposalSectionId),
    )
    .where(and(eq(proposalSections.organizationId, organizationId), eq(complianceItems.proposalId, params.id), eq(complianceItems.organizationId, organizationId)))
    .orderBy(asc(complianceItems.ordering));

  const sections = await db
    .select({
      id: proposalSections.id,
      title: proposalSections.title,
      ordering: proposalSections.ordering,
    })
    .from(proposalSections)
    .where(and(eq(proposalSections.proposalId, params.id), eq(proposalSections.organizationId, organizationId)))
    .orderBy(asc(proposalSections.ordering));

  // BL-FB-CM-EVIDENCE — load evidence for every item in this proposal.
  // Single SELECT scoped to the proposal's item ids AND the org, so the
  // read does not depend on the parent check above staying in place.
  const itemIds = items.map((i) => i.id);
  const evidenceRows = itemIds.length > 0
    ? await db
        .select()
        .from(complianceItemEvidence)
        .where(
          and(
            eq(complianceItemEvidence.organizationId, organizationId),
            inArray(complianceItemEvidence.complianceItemId, itemIds),
          ),
        )
        .orderBy(asc(complianceItemEvidence.createdAt))
    : [];
  const evidenceByItem = new Map<string, typeof evidenceRows>();
  for (const e of evidenceRows) {
    const arr = evidenceByItem.get(e.complianceItemId) ?? [];
    arr.push(e);
    evidenceByItem.set(e.complianceItemId, arr);
  }

  // BL-FB-SOL-QA — the contracting-officer answers that refine rows.
  const qaIds = [...new Set(items.map((i) => i.amendedByQaId).filter((x): x is string => Boolean(x)))];
  const qaRows =
    qaIds.length > 0
      ? await db
          .select({
            id: solicitationQa.id,
            solicitationId: solicitationQa.solicitationId,
            question: solicitationQa.question,
            answer: solicitationQa.answer,
          })
          .from(solicitationQa)
          .where(and(eq(solicitationQa.organizationId, organizationId), inArray(solicitationQa.id, qaIds)))
      : [];
  const qaById = new Map(qaRows.map((q) => [q.id, q]));

  const team = await listProposalTeamCandidates();

  const stats = computeCompletion(items.map((i) => ({ status: i.status })));
  const byCategory: Record<string, number> = {};
  for (const i of items) byCategory[i.category] = (byCategory[i.category] ?? 0) + 1;

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Compliance rollup" eyebrow="Section L/M traceability">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat
            label="Total items"
            value={stats.total}
          />
          <Stat
            label="Complete"
            value={stats.complete}
            color={THEME.green}
          />
          <Stat
            label="Partial"
            value={stats.partial}
            color={THEME.brass}
          />
          <Stat
            label="Not addressed"
            value={stats.notAddressed}
            color={THEME.red}
          />
        </div>
        <div className="mt-4 rounded-full bg-layer/5">
          <div
            className="h-2 rounded-full transition-all"
            style={{
              width: `${stats.percent}%`,
              background:
                `linear-gradient(90deg, ${THEME.red} 0%, ${THEME.brass} 50%, ${THEME.green} 100%)`,
            }}
          />
        </div>
        <div className="mt-1 text-center font-mono text-[11px] uppercase tracking-label text-muted">
          {stats.percent}% weighted completion ({stats.na} N/A excluded)
        </div>
      </Panel>

      <ComplianceClient
        proposalId={params.id}
        preflightJob={preflightJob}
        categories={CATEGORIES}
        statuses={STATUSES}
        ownerStatuses={OWNER_STATUSES}
        ownerStatusLabels={OWNER_STATUS_LABELS}
        ownerStatusColors={OWNER_STATUS_COLORS}
        categoryLabels={CATEGORY_LABELS}
        statusLabels={STATUS_LABELS}
        statusColors={STATUS_COLORS}
        sections={sections.map((s) => ({
          id: s.id,
          title: s.title,
          ordering: s.ordering,
        }))}
        team={team}
        byCategory={byCategory}
        items={items.map((i) => ({
          id: i.id,
          category: i.category,
          number: i.number,
          requirementText: i.requirementText,
          volume: i.volume,
          rfpPageReference: i.rfpPageReference,
          proposalSectionId: i.proposalSectionId,
          proposalPageReference: i.proposalPageReference,
          status: i.status,
          notes: i.notes,
          ownerUserId: i.ownerUserId,
          ownerStatus: i.ownerStatus,
          ownerName: i.ownerName,
          ownerEmail: i.ownerEmail,
          sectionTitle: i.sectionTitle ?? null,
          sectionOrdering: i.sectionOrdering ?? null,
          aiAssessment: i.aiAssessment ?? null,
          aiAssessedAt: i.aiAssessedAt
            ? i.aiAssessedAt.toISOString()
            : null,
          amendedByQa: i.amendedByQaId ? (qaById.get(i.amendedByQaId) ?? null) : null,
          evidence: (evidenceByItem.get(i.id) ?? []).map((e) => ({
            id: e.id,
            kind: e.kind,
            refId: e.refId,
            label: e.label,
            snippet: e.snippet,
            createdAt: e.createdAt.toISOString(),
          })),
        }))}
      />
    </div>
  );
}

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color?: string;
}) {
  return (
    <div className="aur-card px-4 py-3">
      <div className="font-mono text-[10px] uppercase tracking-label text-muted">
        {label}
      </div>
      <div
        className="mt-1 font-display text-2xl font-semibold tabular-nums tracking-tight"
        style={color ? { color } : undefined}
      >
        {value}
      </div>
    </div>
  );
}
