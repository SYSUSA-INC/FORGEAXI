import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { recordRead } from "@/lib/audit-log";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { loadCapabilityMatrix, loadComplianceMatrix, loadOwnedOpportunity } from "@/lib/capability-matrix-build";
import { capabilityWorkbookBytes, capabilityWorkbookFileName, capabilityWorkbookModel } from "@/lib/capability-matrix-xlsx";
import { listPartnerAnswerSheets } from "@/lib/capture-store";
import { loadOpportunityRequirements } from "@/lib/solicitation-requirements";

export const dynamic = "force-dynamic";

/**
 * BL-STAB-13e — Export to Excel: the opportunity's capability matrix as a
 * workbook (the table, and the requirements behind each row), for a
 * member of the organization. No AI request; the download is recorded.
 */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const [opp, matrix] = await Promise.all([loadOwnedOpportunity(params.id, organizationId), loadCapabilityMatrix(params.id, organizationId)]);
  if (!opp) return NextResponse.json({ error: "Opportunity not found." }, { status: 404 });
  if (!matrix || matrix.questions.length === 0) return NextResponse.json({ error: "Build the capability matrix first." }, { status: 404 });
  const [partners, reqs, [org]] = await Promise.all([
    listPartnerAnswerSheets(organizationId, opp.id, { unanswered: true }),
    loadOpportunityRequirements({ organizationId, opportunityId: opp.id }),
    db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId)).limit(1),
  ]);
  const model = capabilityWorkbookModel({
    opportunityTitle: opp.title,
    agency: opp.agency ?? "",
    companyName: org?.name ?? "",
    exportedAt: new Date(),
    questions: matrix.questions,
    answers: matrix.answers ?? {},
    rowComments: matrix.rowComments ?? {},
    partners,
    requirements: reqs.requirements,
    complianceItems: (await loadComplianceMatrix(opp.id, organizationId))?.items ?? [],
  });
  const bytes = await capabilityWorkbookBytes(model);
  await recordRead({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "opportunity.capability_questions.export",
    resourceType: "opportunity",
    resourceId: opp.id,
    metadata: { rows: matrix.questions.length, partners: partners.length },
  });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${capabilityWorkbookFileName(opp.title)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
