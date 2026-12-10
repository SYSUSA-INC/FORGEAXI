import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { solicitationQuestionSets, solicitations } from "@/db/schema";
import { Panel } from "@/components/ui/Panel";
import { loadResourceJob } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { RECOMMENDATION_LABELS, isRecommendation } from "@/lib/brief-logic";
import { evaluateSignals } from "@/lib/opportunity-decision-store";
import { asAnalysisReport } from "@/lib/opportunity-report";
import { getReport, latestReports } from "@/lib/opportunity-report-store";
import { safeQuery } from "@/lib/schema-resilience";
import { RunAnalysisButton } from "./analysis/RunAnalysisButton";

/**
 * BL-PIPELINE-FLOW part 2b (decision 4) — under the attachments, the
 * Evaluate work in the owner's order: Analyze, the capability matrix,
 * (the pursuit brief and the document review, rendered by the page), the
 * questionnaire. Analyze runs from here; the matrix and the questionnaire
 * are summaries that open their own pages.
 */

export async function AnalyzeSection({ opportunityId }: { opportunityId: string }) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const [latest, job] = await Promise.all([
    safeQuery(async () => (await latestReports(organizationId, opportunityId)).find((r) => r.kind === "analysis") ?? null, null, { tag: "opportunity.evaluate.analysis" }),
    safeQuery(() => loadResourceJob({ organizationId, userId: user.id, kind: "opportunity_analysis", resourceId: opportunityId }), null, { tag: "opportunity.evaluate.analysisJob" }),
  ]);
  const found = latest ? await safeQuery(() => getReport(organizationId, latest.id), null, { tag: "opportunity.evaluate.report" }) : null;
  const body = found ? asAnalysisReport(found.report.body) : null;
  const call = body && isRecommendation(body.call) ? RECOMMENDATION_LABELS[body.call] : null;

  return (
    <div id="analysis" className="scroll-mt-24">
      <Panel
        title="Analyze"
        eyebrow={latest ? `Version ${latest.version} · ${latest.createdAt.slice(0, 10)}` : "Not run yet"}
        actions={<RunAnalysisButton opportunityId={opportunityId} again={!!latest} initialJob={job} />}
      >
        {body ? (
          <>
            <p className="font-mono text-[12px] text-text">
              {body.pwin ? `ForgeAXI's estimate ${body.pwin.pwin}%` : "No estimate yet"}
              {call ? ` · ${call}` : ""}
            </p>
            <p className="mt-2 line-clamp-3 font-body text-[13px] leading-[1.5] text-muted">{body.summary}</p>
            <Link href={`/opportunities/${opportunityId}/analysis`} className="aur-link mt-3 inline-block font-mono text-[11px] uppercase tracking-widest">
              Open the Analysis Report
            </Link>
          </>
        ) : (
          <p className="font-body text-[13px] leading-[1.5] text-muted">
            Scores the win probability, reuses or writes the pursuit brief, and writes a short report: the call and why, fit, competition, risks, and what would raise PWin. One AI request; each run is kept as a dated version.
          </p>
        )}
      </Panel>
    </div>
  );
}

export async function CapabilityMatrixSection({ opportunityId }: { opportunityId: string }) {
  const { organizationId } = await requireCurrentOrg();
  const signals = await safeQuery(() => evaluateSignals(organizationId, [opportunityId]), new Map(), { tag: "opportunity.evaluate.matrix" });
  const s = signals.get(opportunityId);
  const questions = s?.questions ?? 0;
  const answered = s?.answered ?? 0;
  const href = `/opportunities/${opportunityId}/capability`;

  return (
    <Panel title="Capability matrix" eyebrow={questions ? `${answered} of ${questions} answered` : "Not built yet"}>
      {questions ? (
        <>
          <p className="font-body text-[13px] leading-[1.5] text-muted">
            {answered === questions
              ? `Every requirement has an answer${s?.coverage != null ? `: coverage ${Math.round(s.coverage * 100)}%` : ""}. The opportunity is ready to decide.`
              : `${questions - answered} ${questions - answered === 1 ? "requirement still needs" : "requirements still need"} an answer before the decision.`}
          </p>
          <Link href={href} className="aur-link mt-3 inline-block font-mono text-[11px] uppercase tracking-widest">
            Open the capability matrix
          </Link>
        </>
      ) : (
        <>
          <p className="font-body text-[13px] leading-[1.5] text-muted">
            Lists what the solicitation requires of a bidder, each answered Yes, Partial or No. Built from the documents: one AI request per 40 requirements.
          </p>
          <Link href={`${href}?build=1`} className="aur-btn aur-btn-ghost mt-3 inline-flex">
            Build the capability matrix
          </Link>
        </>
      )}
    </Panel>
  );
}

export async function QuestionnaireSection({ opportunityId }: { opportunityId: string }) {
  const { organizationId } = await requireCurrentOrg();
  const sets = await safeQuery(
    async () => {
      const docs = await db
        .select({ id: solicitations.id })
        .from(solicitations)
        .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId)));
      if (docs.length === 0) return { documents: 0, questions: 0 };
      const rows = await db
        .select({ questions: solicitationQuestionSets.questions })
        .from(solicitationQuestionSets)
        .where(and(eq(solicitationQuestionSets.organizationId, organizationId), inArray(solicitationQuestionSets.solicitationId, docs.map((d) => d.id))));
      return { documents: docs.length, questions: rows.reduce((n, r) => n + (Array.isArray(r.questions) ? r.questions.length : 0), 0) };
    },
    { documents: 0, questions: 0 },
    { tag: "opportunity.evaluate.questionnaire" },
  );

  return (
    <Panel title="Questionnaire" eyebrow={sets.questions ? `${sets.questions} ${sets.questions === 1 ? "question" : "questions"}` : "Not drafted yet"}>
      <p className="font-body text-[13px] leading-[1.5] text-muted">
        {sets.documents === 0
          ? "Clarification questions for the contracting officer, drafted from the document review once a document is on the opportunity."
          : sets.questions
            ? "Clarification questions for the contracting officer, with the answers the agency has released beside them."
            : "No questions drafted yet. Draft them from the document review, before the question deadline."}
      </p>
      <Link href={`/opportunities/${opportunityId}/questionnaire`} className="aur-link mt-3 inline-block font-mono text-[11px] uppercase tracking-widest">
        Open the questionnaire
      </Link>
    </Panel>
  );
}
