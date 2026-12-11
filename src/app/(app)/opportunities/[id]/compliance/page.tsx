import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { opportunities } from "@/db/schema";
import { loadResourceJob } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { loadCapabilityMatrix, loadComplianceMatrix } from "@/lib/capability-matrix-build";
import { CAPABILITY_DESCRIPTION_MIN, capabilityBuildCost, parseVersionOf, uncoveredRequirements } from "@/lib/capability-matrix-types";
import { loadOpportunityRequirements } from "@/lib/solicitation-requirements";
import { CompliancePanel } from "./CompliancePanel";

export const dynamic = "force-dynamic";

/**
 * BL-COMPLIANCE-OPP a2 — the opportunity's Compliance tab, beside
 * Capability: what the submission must contain or obey to be accepted,
 * answered Can meet / Cannot meet / N/A before the decision. The rows
 * come from the same Build as the capability matrix (one AI run fills
 * both); Build here starts that same background job.
 */
export default async function OpportunityCompliancePage({ params }: { params: { id: string } }) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const [opp] = await db
    .select({ id: opportunities.id, description: opportunities.description })
    .from(opportunities)
    .where(and(eq(opportunities.id, params.id), eq(opportunities.organizationId, organizationId)))
    .limit(1);
  if (!opp) notFound();

  const job = { organizationId, userId: user.id, resourceId: params.id };
  const [matrix, capability, reqs, buildJob, suggestJob] = await Promise.all([
    loadComplianceMatrix(params.id, organizationId),
    loadCapabilityMatrix(params.id, organizationId),
    loadOpportunityRequirements({ organizationId, opportunityId: params.id }),
    loadResourceJob({ ...job, kind: "capability_matrix_build" }),
    loadResourceJob({ ...job, kind: "capability_suggest" }),
  ]);

  return (
    <CompliancePanel
      opportunityId={params.id}
      matrix={matrix ? { items: matrix.items, answers: matrix.answers, suggestions: matrix.suggestions, rowComments: matrix.rowComments, parseVersion: matrix.parseVersion } : null}
      capabilityBuilt={!!capability}
      currentParseVersion={parseVersionOf(reqs)}
      hasRequirements={reqs.requirements.length > 0 || opp.description.trim().length >= CAPABILITY_DESCRIPTION_MIN}
      requirementCount={reqs.requirements.length}
      buildCost={capabilityBuildCost(reqs.requirements.length)}
      uncovered={matrix ? uncoveredRequirements(reqs.requirements, [...(capability?.questions ?? []), ...matrix.items]).map((r) => ({ ref: r.ref, text: r.text.slice(0, 240) })) : []}
      initialBuildJob={buildJob}
      initialSuggestJob={suggestJob}
    />
  );
}
