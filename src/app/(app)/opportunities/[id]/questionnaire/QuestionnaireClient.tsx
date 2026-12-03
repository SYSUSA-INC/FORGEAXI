"use client";

import Link from "next/link";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import type { SolicitationQuestion } from "@/db/schema";
import { QuestionnaireList } from "@/components/solicitation/QuestionnaireList";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { startQuestionGeneratorAction } from "../../../solicitations/[id]/review-job-actions";

export type QuestionnaireDocument = {
  id: string;
  title: string;
  solicitationNumber: string;
  /** The AI document review is complete; the questionnaire is drafted from it. */
  reviewComplete: boolean;
  questions: SolicitationQuestion[];
  stubbed: boolean;
  generatedAt: string | null;
  /** The agency's released answers (Q&A from the contracting officer). */
  answers: { id: string; question: string; answer: string; sourceRef: string; postedAt: string | null; affectedRefs: string[] }[];
};

/** BL-STAB-13b part 2 — per document: the questions to send, then the answers the agency released. */
export function QuestionnaireClient({ documents, jobs = {} }: { documents: QuestionnaireDocument[]; jobs?: Record<string, AiJobView> }) {
  return (
    <div className="flex flex-col gap-6">
      {documents.map((d) => (
        <section key={d.id} className="border-t border-layer/10 pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="min-w-0">
              <Link href={`/solicitations/${d.id}`} className="font-display text-[14px] font-semibold text-text hover:underline">
                {d.title}
              </Link>
              <div className="font-mono text-[10px] text-muted">
                {d.solicitationNumber || "(no solicitation number)"}
                {d.stubbed ? <span className="ml-2 text-brass">stub mode</span> : null}
              </div>
            </div>
            {d.reviewComplete ? (
              <GenerateButton solicitationId={d.id} again={d.questions.length > 0} initialJob={jobs[d.id] ?? null} />
            ) : (
              <Link href={`/solicitations/${d.id}`} className="font-mono text-[11px] text-cobalt hover:underline" title="The questionnaire is drafted from the AI document review.">
                Run the document review first →
              </Link>
            )}
          </div>

          <div className="mt-3 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 font-mono text-[10px] uppercase tracking-label text-muted">Questions to send · {d.questions.length}</h3>
              {d.questions.length > 0 ? (
                <QuestionnaireList questions={d.questions} />
              ) : (
                <p className="font-body text-[13px] text-muted">No questionnaire for this document yet.</p>
              )}
            </div>
            <div>
              <h3 className="mb-2 font-mono text-[10px] uppercase tracking-label text-muted">Answers the agency released · {d.answers.length}</h3>
              {d.answers.length > 0 ? (
                <ul className="flex flex-col">
                  {d.answers.map((a) => (
                    <li key={a.id} className="border-t border-layer/10 py-2">
                      {a.question ? <div className="font-body text-[13px] leading-relaxed text-muted">Q: {a.question}</div> : null}
                      <div className="font-body text-[13px] leading-relaxed text-text">A: {a.answer}</div>
                      <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-subtle">
                        {[a.sourceRef, a.postedAt ? a.postedAt.slice(0, 10) : "", a.affectedRefs.length > 0 ? `Refines ${a.affectedRefs.join(", ")}` : ""].filter(Boolean).join(" · ")}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-body text-[13px] text-muted">No answers from the agency on this document yet.</p>
              )}
              <Link href={`/solicitations/${d.id}`} className="mt-2 inline-block font-mono text-[11px] text-cobalt hover:underline">
                Check SAM.gov or paste answers on the document&apos;s page →
              </Link>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * BL-STAB-15 part 2a — "Generate questionnaire" runs in the background: the
 * click returns at once, the page stays free, and the list refreshes when
 * the questions are ready (the ribbon says so on any other page).
 */
function GenerateButton({ solicitationId, again, initialJob }: { solicitationId: string; again: boolean; initialJob: AiJobView | null }) {
  const job = useAiJob({ kind: "solicitation_questions", resourceId: solicitationId, initial: initialJob });
  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void job.start(() => startQuestionGeneratorAction(solicitationId))}
        disabled={job.starting || job.open}
        className="aur-btn aur-btn-ghost disabled:opacity-50"
        title="Drafts the questions from the document's review: one AI request. Re-generating replaces the list."
      >
        {job.starting ? "Starting…" : job.open ? "Generating…" : again ? "Re-generate questionnaire · 1 AI request" : "Generate questionnaire · 1 AI request"}
      </button>
      <AiJobStatus job={job.job} error={job.error} />
    </span>
  );
}
