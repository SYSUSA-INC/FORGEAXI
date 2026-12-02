"use client";

import { useMemo } from "react";
import type { SolicitationQuestion } from "@/db/schema";

const CATEGORY_LABEL: Record<SolicitationQuestion["category"], string> = {
  scope_ambiguity: "Scope ambiguity",
  evaluation_criteria: "Evaluation criteria",
  submission_logistics: "Submission logistics",
  technical_constraints: "Technical constraints",
  security_clearance: "Security / clearance",
  subcontracting: "Subcontracting / set-aside",
};

/**
 * BL-STAB-13b — the Questionnaire: the clarification questions to send
 * to the agency, grouped by category, each with why it is asked and the
 * section it comes from. Shown on a document's page and on the
 * opportunity's Questionnaire page.
 */
export function QuestionnaireList({ questions }: { questions: SolicitationQuestion[] }) {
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
