import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { opportunities, solicitationQuestionSets, solicitationReviews, solicitations } from "@/db/schema";
import { loadResourceJobs } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { Panel } from "@/components/ui/Panel";
import { listSolicitationQa } from "@/lib/solicitation-qa";
import { QuestionnaireClient, type QuestionnaireDocument } from "./QuestionnaireClient";

export const dynamic = "force-dynamic";
// BL-STAB-15 part 2a — "Generate questionnaire" runs in the background after
// the click returns, and a failed run once more: the function stays alive.
export const maxDuration = 300;

/**
 * BL-STAB-13b part 2 (owner, 2026-12-01) — the Questionnaire: the
 * clarification questions to send to the agency, in their own place on
 * the opportunity, beside the answers the agency released, so the
 * questions sent and the answers received read as one thread. One block
 * per document of the opportunity. The capability matrix (what the
 * solicitation requires of a bidder) is a different thing, on the
 * Capability page.
 */
export default async function OpportunityQuestionnairePage({ params }: { params: { id: string } }) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const [opp] = await db
    .select({ id: opportunities.id })
    .from(opportunities)
    .where(and(eq(opportunities.id, params.id), eq(opportunities.organizationId, organizationId)))
    .limit(1);
  if (!opp) notFound();

  const docs = await db
    .select({ id: solicitations.id, title: solicitations.title, fileName: solicitations.fileName, solicitationNumber: solicitations.solicitationNumber })
    .from(solicitations)
    .where(and(eq(solicitations.opportunityId, opp.id), eq(solicitations.organizationId, organizationId)))
    .orderBy(asc(solicitations.createdAt));
  const ids = docs.map((d) => d.id);

  const [reviews, sets, answers] = ids.length === 0
    ? [[], [], []]
    : await Promise.all([
        db
          .select({ solicitationId: solicitationReviews.solicitationId, status: solicitationReviews.status })
          .from(solicitationReviews)
          .where(and(eq(solicitationReviews.organizationId, organizationId), inArray(solicitationReviews.solicitationId, ids))),
        db
          .select({ solicitationId: solicitationQuestionSets.solicitationId, questions: solicitationQuestionSets.questions, stubbed: solicitationQuestionSets.stubbed, updatedAt: solicitationQuestionSets.updatedAt })
          .from(solicitationQuestionSets)
          .where(and(eq(solicitationQuestionSets.organizationId, organizationId), inArray(solicitationQuestionSets.solicitationId, ids))),
        Promise.all(ids.map((solicitationId) => listSolicitationQa({ organizationId, solicitationId }))),
      ]);

  const documents: QuestionnaireDocument[] = docs.map((d, i) => {
    const set = sets.find((s) => s.solicitationId === d.id) ?? null;
    return {
      id: d.id,
      title: d.title || d.fileName || "Untitled document",
      solicitationNumber: d.solicitationNumber,
      reviewComplete: reviews.some((r) => r.solicitationId === d.id && r.status === "complete"),
      questions: set?.questions ?? [],
      stubbed: set?.stubbed ?? false,
      generatedAt: set ? set.updatedAt.toISOString() : null,
      answers: (answers[i] ?? []).map((a) => ({ id: a.id, question: a.question, answer: a.answer, sourceRef: a.sourceRef, postedAt: a.postedAt, affectedRefs: a.affectedRefs })),
    };
  });

  return (
    <Panel title="Questionnaire" eyebrow="Questions to the agency">
      <p className="mb-4 font-body text-[13px] leading-relaxed text-muted">
        The questionnaire is the list of clarification questions to send to the contracting officer before the question
        deadline, with the answers the agency has released beside it. What the solicitation requires of a bidder is on the{" "}
        <Link href={`/opportunities/${opp.id}/capability`} className="aur-link">capability matrix</Link>.
      </p>
      {documents.length === 0 ? (
        <p className="font-body text-[13px] text-muted">
          No documents on this opportunity yet. Add the solicitation under Documents &amp; AI review on the{" "}
          <Link href={`/opportunities/${opp.id}`} className="aur-link">Overview</Link>; the questionnaire is drafted from its review.
        </p>
      ) : (
        <QuestionnaireClient
          documents={documents}
          jobs={await loadResourceJobs({ organizationId, userId: user.id, kind: "solicitation_questions", resourceIds: documents.map((d) => d.id) })}
        />
      )}
    </Panel>
  );
}
