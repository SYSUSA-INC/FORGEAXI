"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import { StubModeBanner } from "@/components/ui/StubModeBanner";
import {
  runQuestionGeneratorAction,
  runSolicitationReviewAction,
} from "./review-actions";
import type {
  SolicitationQuestion,
  SolicitationReviewResult,
  SolicitationReviewStatus,
} from "@/db/schema";

const STATUS_LABEL: Record<SolicitationReviewStatus | "none", string> = {
  none: "Not started",
  pending: "Pending",
  running: "Running",
  complete: "Complete",
  failed: "Failed",
};

const STATUS_TONE: Record<SolicitationReviewStatus | "none", string> = {
  none: "border-layer/15 bg-layer/5 text-muted",
  pending: "border-amber-400/40 bg-amber-400/10 text-amber-200",
  running: "border-cobalt-400/40 bg-cobalt-400/10 text-cobalt",
  complete: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
  failed: "border-rose/40 bg-rose/10 text-rose",
};

const CATEGORY_LABEL: Record<SolicitationQuestion["category"], string> = {
  scope_ambiguity: "Scope ambiguity",
  evaluation_criteria: "Evaluation criteria",
  submission_logistics: "Submission logistics",
  technical_constraints: "Technical constraints",
  security_clearance: "Security / clearance",
  subcontracting: "Subcontracting / set-aside",
};

type ReviewState = {
  status: SolicitationReviewStatus | "none";
  result: SolicitationReviewResult | null;
  error: string;
  stubbed: boolean;
  model: string;
  completedAt: string | null;
};

type QuestionState = {
  questions: SolicitationQuestion[];
  stubbed: boolean;
  createdAt: string | null;
} | null;

/**
 * BL-23 orchestrator panel — surfaces the three-button workflow on
 * a solicitation detail page (Initiate Review / Open the capability
 * matrix / Generate Questions) plus collapsible result sections for
 * the review and the questions. BL-STAB-13f: the capability matrix is
 * the opportunity's one matrix on the Capability page; this panel
 * links to it and no longer scores or shows a matrix of its own.
 */
export function SolicitationReviewPanel({
  solicitationId,
  initialReview,
  initialQuestions,
  opportunityId,
  hasRawText,
  parsed,
  freshness,
}: {
  solicitationId: string;
  initialReview: ReviewState;
  initialQuestions: QuestionState;
  /** BL-STAB-13f — the opportunity this document belongs to (null: none yet); its Capability page holds the one matrix. */
  opportunityId: string | null;
  /** Whether the underlying solicitation has parsed text yet. */
  hasRawText: boolean;
  /** BL-STAB-9 — the parse finished; the review builds on it. */
  parsed: boolean;
  /** BL-STAB-9 — whether the stored review still matches the parse (null: no review). */
  freshness: "current" | "stale" | "legacy" | null;
}) {
  const router = useRouter();
  const [review, setReview] = useState<ReviewState>(initialReview);
  const [questions, setQuestions] = useState<QuestionState>(initialQuestions);
  // BL-AIP-2 — adopt fresh server state after each action's
  // router.refresh(). The state was copied from props once and never
  // updated, so a finished review kept showing "Not started" and the
  // question button stayed disabled until a full reload.
  useEffect(() => setReview(initialReview), [initialReview]);
  useEffect(() => setQuestions(initialQuestions), [initialQuestions]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reviewing, startReview] = useTransition();
  const [questioning, startQuestion] = useTransition();
  const [openSection, setOpenSection] = useState<
    "review" | "questions" | null
  >(initialReview.status === "complete" ? "review" : null);

  const reviewComplete = review.status === "complete";
  const downstreamDisabled = !reviewComplete;
  function runReview() {
    setError(null);
    setNotice(null);
    startReview(async () => {
      const res = await runSolicitationReviewAction(solicitationId);
      if (!res.ok) {
        setError(res.error);
        // Refresh status anyway so failed state is reflected.
        router.refresh();
        return;
      }
      // The server action already revalidated the page; ask Next to
      // re-fetch so we get the persisted review state cleanly.
      router.refresh();
    });
  }

  function runQuestions() {
    setError(null);
    setNotice(null);
    startQuestion(async () => {
      const res = await runQuestionGeneratorAction(solicitationId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
      setOpenSection("questions");
    });
  }

  const canReview = hasRawText && parsed && !reviewing;

  return (
    <Panel
      title="AI document review"
      eyebrow="BL-23"
      actions={
        <span
          className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest ${STATUS_TONE[review.status]}`}
        >
          {STATUS_LABEL[review.status]}
        </span>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="font-body text-[13px] leading-relaxed text-muted">
          Run a deep AI read of this solicitation. Once the review is
          complete you can generate clarification questions for the
          contracting officer. What the solicitation requires of a
          bidder is answered on the opportunity&apos;s capability matrix.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={runReview}
            disabled={!canReview}
            className="aur-btn aur-btn-primary disabled:opacity-60"
            title={
              !hasRawText || !parsed
                ? "The review builds on the parsed requirements. Wait for the parse to finish, or re-parse."
                : reviewing
                  ? "Running…"
                  : reviewComplete
                    ? "Re-run the review with the latest doc text"
                    : "Run the review"
            }
          >
            {reviewing
              ? "Running review…"
              : reviewComplete
                ? "Re-run review"
                : "Initiate review"}
          </button>
          {opportunityId ? (
            <Link
              href={`/opportunities/${opportunityId}/capability`}
              className="aur-btn aur-btn-ghost"
              title="Opens the opportunity's capability matrix: every required capability, your answers and your partners'."
            >
              Open the capability matrix
            </Link>
          ) : (
            <span className="self-center font-mono text-[11px] text-muted">
              Capability matrix: link this document to an opportunity first.
            </span>
          )}
          <button
            type="button"
            onClick={runQuestions}
            disabled={downstreamDisabled || questioning}
            className="aur-btn aur-btn-ghost disabled:opacity-50"
            title={
              downstreamDisabled
                ? "Run the document review first."
                : questioning
                  ? "Running…"
                  : "Generate clarification questions for the contracting officer."
            }
          >
            {questioning
              ? "Generating…"
              : questions
                ? "Re-generate questions"
                : "Generate questions"}
          </button>
        </div>

        {!hasRawText || !parsed ? (
          <div className="rounded-md border border-amber-400/40 bg-amber-400/[0.06] px-3 py-2 font-mono text-[11px] text-amber-200">
            Waiting on the parse — the review builds on the requirements and
            Sections L and M it extracts, so it becomes available once the
            parse finishes.
          </div>
        ) : null}

        {reviewComplete && freshness === "stale" ? (
          <div className="rounded-md border border-amber-400/40 bg-amber-400/[0.06] px-3 py-2 font-mono text-[11px] text-amber-200">
            The requirements or evaluation factors changed since this review
            (a re-parse, an amendment or a verdict). Re-run the review to
            bring them in.
          </div>
        ) : null}
        {reviewComplete && freshness === "legacy" ? (
          <div className="rounded-md border border-amber-400/40 bg-amber-400/[0.06] px-3 py-2 font-mono text-[11px] text-amber-200">
            This review was made before reviews were built on the parse. Re-run
            it to use the full, verified requirement list and Sections L and M.
          </div>
        ) : null}

        {notice ? (
          <div className="rounded-md border border-layer/15 bg-layer/[0.04] px-3 py-2 font-mono text-[11px] text-muted">
            {notice}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
            {error}
          </div>
        ) : null}

        {review.stubbed && reviewComplete ? (
          <StubModeBanner
            envVar="ANTHROPIC_API_KEY"
            message="Document review ran in stub mode. The result panel below is a deterministic placeholder — set the env var to run a real review against the uploaded document."
          />
        ) : null}

        {review.status === "failed" && review.error ? (
          <div className="rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
            <strong>Review failed:</strong> {review.error}
          </div>
        ) : null}
      </div>

      {/* Result sections — collapsible. Auto-expand the most-recent
          one so capture managers see fresh output without an extra click. */}
      {reviewComplete && review.result ? (
        <div className="mt-5 flex flex-col gap-2">
          <Section
            title="Review output"
            eyebrow={`${review.result.requirements.length} requirements${review.result.basis ? " from the parse" : ""} · model ${review.model || "(unknown)"}`}
            open={openSection === "review"}
            onToggle={() =>
              setOpenSection((cur) => (cur === "review" ? null : "review"))
            }
          >
            <ReviewView result={review.result} />
          </Section>

          {questions ? (
            <Section
              title="Clarification questions"
              eyebrow={`${questions.questions.length} questions${questions.stubbed ? " · stub mode" : ""}`}
              open={openSection === "questions"}
              onToggle={() =>
                setOpenSection((cur) =>
                  cur === "questions" ? null : "questions",
                )
              }
            >
              <QuestionList questions={questions.questions} />
            </Section>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}

function Section({
  title,
  eyebrow,
  open,
  onToggle,
  children,
}: {
  title: string;
  eyebrow: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-layer/10">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-layer/[0.03]"
      >
        <div className="min-w-0 flex-1">
          <div className="font-display text-[13px] font-semibold text-text">
            {title}
          </div>
          <div className="mt-0.5 font-mono text-[10px] uppercase tracking-widest text-muted">
            {eyebrow}
          </div>
        </div>
        <span
          aria-hidden
          className="grid h-5 w-5 place-items-center rounded-md border border-layer/10 bg-layer/[0.03] font-mono text-[12px] text-muted"
        >
          {open ? "−" : "+"}
        </span>
      </button>
      {open ? (
        <div className="border-t border-layer/10 py-3">{children}</div>
      ) : null}
    </div>
  );
}

function ReviewView({ result }: { result: SolicitationReviewResult }) {
  return (
    <div className="flex flex-col gap-4">
      {result.summary ? (
        <div>
          <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-subtle">
            Summary
          </div>
          <p className="whitespace-pre-wrap font-body text-[13px] leading-relaxed text-text">
            {result.summary}
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {result.sectionL.length > 0 ? (
          <div>
            <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-subtle">
              Section L · Instructions
            </div>
            <ul className="flex list-disc flex-col gap-1 pl-4 font-body text-[13px] text-text">
              {result.sectionL.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {result.sectionM.length > 0 ? (
          <div>
            <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-subtle">
              Section M · Evaluation
            </div>
            <ul className="flex list-disc flex-col gap-1 pl-4 font-body text-[13px] text-text">
              {result.sectionM.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {result.evaluationFactors.length > 0 ? (
        <div>
          <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-subtle">
            Evaluation factors
          </div>
          <ul className="flex flex-col">
            {result.evaluationFactors.map((f, i) => (
              <li
                key={i}
                className="flex items-start justify-between gap-3 border-t border-layer/10 py-1.5 font-mono text-[11px]"
              >
                <span className="min-w-0 flex-1 truncate text-text">
                  {f.name}
                </span>
                {f.weight ? (
                  <span className="shrink-0 text-cobalt">{f.weight}</span>
                ) : null}
                {f.notes ? (
                  <span className="ml-2 hidden min-w-0 truncate text-muted md:inline">
                    {f.notes}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.requirements.length > 0 ? (
        <div>
          <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-subtle">
            Requirements ({result.requirements.length})
          </div>
          <ul className="flex flex-col">
            {result.requirements.map((r) => (
              <li
                key={r.id}
                className="flex items-start gap-3 border-t border-layer/10 py-2"
              >
                <span
                  className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest ${
                    r.kind === "shall"
                      ? "border border-rose/40 bg-rose/10 text-rose"
                      : r.kind === "should"
                        ? "border border-amber-400/40 bg-amber-400/10 text-amber-200"
                        : "border border-layer/15 bg-layer/5 text-muted"
                  }`}
                >
                  {r.kind}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-body text-[13px] leading-relaxed text-text">
                    {r.text}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 font-mono text-[10px] uppercase tracking-widest text-subtle">
                    {r.sectionRef ? <span>{r.sectionRef}</span> : null}
                    {r.capabilityArea ? (
                      <span className="text-cobalt">
                        {r.capabilityArea}
                      </span>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.flaggedQuestions.length > 0 ? (
        <div>
          <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-subtle">
            Questions flagged during review
          </div>
          <ul className="flex list-disc flex-col gap-1 pl-4 font-body text-[12px] text-text">
            {result.flaggedQuestions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {(result.periodOfPerformance ||
        result.placeOfPerformance ||
        result.setAside ||
        result.mandatoryCertifications.length > 0) && (
        <div className="grid grid-cols-1 gap-2 rounded-md border border-layer/10 bg-layer/[0.02] px-3 py-2 font-mono text-[11px] md:grid-cols-2">
          {result.periodOfPerformance ? (
            <Row label="PoP" value={result.periodOfPerformance} />
          ) : null}
          {result.placeOfPerformance ? (
            <Row label="Place" value={result.placeOfPerformance} />
          ) : null}
          {result.setAside ? <Row label="Set-aside" value={result.setAside} /> : null}
          {result.mandatoryCertifications.length > 0 ? (
            <Row
              label="Certs"
              value={result.mandatoryCertifications.join(", ")}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function QuestionList({ questions }: { questions: SolicitationQuestion[] }) {
  // Group by category for readability.
  const byCategory = useMemo(() => {
    const groups = new Map<string, SolicitationQuestion[]>();
    for (const q of questions) {
      const list = groups.get(q.category) ?? [];
      list.push(q);
      groups.set(q.category, list);
    }
    return groups;
  }, [questions]);

  function copyAll() {
    const text = questions
      .map(
        (q) =>
          `[${CATEGORY_LABEL[q.category]}] ${q.sectionRef ? `(${q.sectionRef}) ` : ""}${q.text}`,
      )
      .join("\n\n");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={copyAll}
          className="aur-btn aur-btn-ghost"
        >
          Copy all
        </button>
      </div>

      {Array.from(byCategory.entries()).map(([category, list]) => (
        <div key={category}>
          <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-cobalt">
            {CATEGORY_LABEL[category as SolicitationQuestion["category"]] ??
              category}{" "}
            · {list.length}
          </div>
          <ul className="flex flex-col">
            {list.map((q) => (
              <li
                key={q.id}
                className="border-t border-layer/10 py-2"
              >
                <div className="font-body text-[13px] leading-relaxed text-text">
                  {q.text}
                </div>
                {q.rationale ? (
                  <div className="mt-1 font-body text-[12px] leading-relaxed text-muted">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-subtle">
                      Why:
                    </span>{" "}
                    {q.rationale}
                  </div>
                ) : null}
                {q.sectionRef ? (
                  <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-subtle">
                    Source: {q.sectionRef}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="shrink-0 text-muted">{label}:</span>
      <span className="min-w-0 flex-1 truncate text-text">{value || "—"}</span>
    </div>
  );
}
