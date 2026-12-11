import { and, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { companies, opportunities, opportunityCapabilityMatrices } from "@/db/schema";
import { loadResourceJob } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { loadComplianceMatrix } from "@/lib/capability-matrix-build";
import { listPartnerAnswerSheets } from "@/lib/capture-store";
import { CAPABILITY_DESCRIPTION_MIN, CAPABILITY_SOURCE_TEXT_MAX, capabilityBuildCost, parseVersionOf, uncoveredRequirements, type CapabilitySource } from "@/lib/capability-matrix-types";
import { latestReports } from "@/lib/opportunity-report-store";
import { compareMatrix } from "@/lib/partner-compare-logic";
import { loadOpportunityRequirements } from "@/lib/solicitation-requirements";
import { CapabilityMatrixPanel, type RowGap } from "../evaluation/CapabilityMatrixPanel";

export const dynamic = "force-dynamic";
// BL-STAB-13c — a Build is one AI call per 40 requirements, three at a time; the action runs under this page's limit.
export const maxDuration = 300;

/**
 * BL-NAV-LIFECYCLE phase 2b (FORGE II footnote 5, E-5 to E-8) — the
 * Capability Matrix on a page of its own: the required capabilities
 * extracted from the solicitation's requirements, answered Yes /
 * Partial % / No, its coverage and gaps. Evaluate's "Capability Matrix"
 * opens it with `?build=1`, which starts the build when there is none
 * (BL-STAB-13g, owner 2026-12-01). BL-STAB-13d: one table, with a
 * column per partner on the opportunity; `?show=gaps` keeps the rows we
 * answered No or Partial (where Partners → Compare now leads).
 */
export default async function OpportunityCapabilityPage({ params, searchParams }: { params: { id: string }; searchParams?: { build?: string; show?: string } }) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const [opp] = await db
    .select({ id: opportunities.id, description: opportunities.description })
    .from(opportunities)
    .where(and(eq(opportunities.id, params.id), eq(opportunities.organizationId, organizationId)))
    .limit(1);
  if (!opp) notFound();

  const [[matrix], reqs, partners, reports, sheets] = await Promise.all([
    db
      .select()
      .from(opportunityCapabilityMatrices)
      .where(and(eq(opportunityCapabilityMatrices.opportunityId, params.id), eq(opportunityCapabilityMatrices.organizationId, organizationId)))
      .limit(1),
    loadOpportunityRequirements({ organizationId, opportunityId: params.id }),
    db
      .select({ id: companies.id, name: companies.name, relationship: companies.relationship })
      .from(companies)
      .where(and(eq(companies.organizationId, organizationId), inArray(companies.relationship, ["teaming_partner", "subcontractor"])))
      .orderBy(companies.name)
      .limit(200),
    latestReports(organizationId, params.id),
    listPartnerAnswerSheets(organizationId, params.id, { unanswered: true }),
  ]);
  const cmp = compareMatrix(matrix?.questions ?? [], matrix?.answers ?? {}, sheets);
  const rowGaps: Record<string, RowGap> = {};
  for (const r of cmp.rows) rowGaps[r.question.id] = { gap: r.gap, closedBy: r.closedBy, namedPartnerId: r.named?.partnerId ?? null };
  const totals = new Map(cmp.partners.map((p) => [p.id, p]));
  const matrixReport = reports.find((r) => r.kind === "matrix") ?? null;

  // BL-STAB-13i — the requirements under each section, for references on a matrix whose rows do not keep their own.
  const sectionTexts: Record<string, CapabilitySource[]> = {};
  if (matrix && matrix.questions.some((q) => q.refs.length > 0 && !q.sources)) {
    for (const r of reqs.requirements) {
      const ref = r.ref.trim();
      if (ref) (sectionTexts[ref] ??= []).push({ ref, kind: r.kind, text: r.text.slice(0, CAPABILITY_SOURCE_TEXT_MAX) });
    }
  }

  // BL-COMPLIANCE-OPP — a requirement on a compliance item is covered: it is on the other matrix of the same Build.
  const complianceItems = matrix ? ((await loadComplianceMatrix(params.id, organizationId))?.items ?? []) : [];

  return (
    <CapabilityMatrixPanel
      opportunityId={params.id}
      matrix={
        matrix
          ? {
              questions: matrix.questions,
              answers: matrix.answers,
              suggestions: matrix.suggestions,
              rowComments: matrix.rowComments ?? {},
              parseVersion: matrix.parseVersion,
              builtAt: matrix.builtAt ? matrix.builtAt.toISOString() : null,
            }
          : null
      }
      currentParseVersion={parseVersionOf(reqs)}
      hasRequirements={reqs.requirements.length > 0 || opp.description.trim().length >= CAPABILITY_DESCRIPTION_MIN}
      requirementCount={reqs.requirements.length}
      buildCost={capabilityBuildCost(reqs.requirements.length)}
      uncovered={matrix ? uncoveredRequirements(reqs.requirements, [...matrix.questions, ...complianceItems]).map((r) => ({ ref: r.ref, text: r.text.slice(0, 240) })) : []}
      sectionTexts={sectionTexts}
      autoBuild={searchParams?.build === "1"}
      partners={partners}
      partnerColumns={sheets.map((s) => ({ id: s.id, name: s.name, status: s.status, answers: s.answers, enteredBy: s.enteredBy, answeredAt: s.answeredAt, answered: totals.get(s.id)?.answered ?? 0, closed: totals.get(s.id)?.closed ?? 0 }))}
      rowGaps={rowGaps}
      gapsOnly={searchParams?.show === "gaps"}
      initialJob={await loadResourceJob({ organizationId, userId: user.id, kind: "capability_matrix_build", resourceId: params.id })}
      initialSuggestJob={await loadResourceJob({ organizationId, userId: user.id, kind: "capability_suggest", resourceId: params.id })}
      latestReport={matrixReport ? { id: matrixReport.id, version: matrixReport.version, createdAt: matrixReport.createdAt } : null}
    />
  );
}
