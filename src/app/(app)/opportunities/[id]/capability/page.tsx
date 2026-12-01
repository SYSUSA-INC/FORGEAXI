import { and, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { companies, opportunities, opportunityCapabilityMatrices } from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { CAPABILITY_DESCRIPTION_MIN, capabilityBuildCost, parseVersionOf, uncoveredRequirements } from "@/lib/capability-matrix-types";
import { latestReports } from "@/lib/opportunity-report-store";
import { loadOpportunityRequirements } from "@/lib/solicitation-requirements";
import { CapabilityMatrixPanel } from "../evaluation/CapabilityMatrixPanel";

export const dynamic = "force-dynamic";
// BL-STAB-13c — a Build is one AI call per 40 requirements, three at a time; the action runs under this page's limit.
export const maxDuration = 300;

/**
 * BL-NAV-LIFECYCLE phase 2b (FORGE II footnote 5, E-5 to E-8) — the
 * Capability Matrix on a page of its own: the required capabilities
 * extracted from the solicitation's requirements, answered Yes /
 * Partial % / No, its coverage and gaps. Evaluate's "Capability Matrix"
 * opens it with `?build=1`, which starts the build when there is none
 * (BL-STAB-13g, owner 2026-12-01).
 */
export default async function OpportunityCapabilityPage({ params, searchParams }: { params: { id: string }; searchParams?: { build?: string } }) {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const [opp] = await db
    .select({ id: opportunities.id, description: opportunities.description })
    .from(opportunities)
    .where(and(eq(opportunities.id, params.id), eq(opportunities.organizationId, organizationId)))
    .limit(1);
  if (!opp) notFound();

  const [[matrix], reqs, partners, reports] = await Promise.all([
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
  ]);
  const matrixReport = reports.find((r) => r.kind === "matrix") ?? null;

  return (
    <CapabilityMatrixPanel
      opportunityId={params.id}
      matrix={
        matrix
          ? {
              questions: matrix.questions,
              answers: matrix.answers,
              suggestions: matrix.suggestions,
              parseVersion: matrix.parseVersion,
              builtAt: matrix.builtAt ? matrix.builtAt.toISOString() : null,
            }
          : null
      }
      currentParseVersion={parseVersionOf(reqs)}
      hasRequirements={reqs.requirements.length > 0 || opp.description.trim().length >= CAPABILITY_DESCRIPTION_MIN}
      requirementCount={reqs.requirements.length}
      buildCost={capabilityBuildCost(reqs.requirements.length)}
      uncovered={matrix ? uncoveredRequirements(reqs.requirements, matrix.questions).map((r) => ({ ref: r.ref, text: r.text.slice(0, 240) })) : []}
      autoBuild={searchParams?.build === "1"}
      partners={partners}
      latestReport={matrixReport ? { id: matrixReport.id, version: matrixReport.version, createdAt: matrixReport.createdAt } : null}
    />
  );
}
