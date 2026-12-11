"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { Panel } from "@/components/ui/Panel";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { CAPABILITY_QUESTION_TEXT_MAX, CAPABILITY_ROW_COMMENT_MAX } from "@/lib/capability-matrix-types";
import {
  COMPLIANCE_ANSWER_LABELS,
  COMPLIANCE_ANSWER_VALUES,
  COMPLIANCE_KIND_LABELS,
  COMPLIANCE_KINDS,
  COMPLIANCE_NOTE_MAX,
  complianceCounts,
  type ComplianceAnswer,
  type ComplianceAnswerValue,
  type ComplianceItem,
  type ComplianceItemKind,
  type ComplianceSuggestion,
} from "@/lib/compliance-matrix-types";
import { startCapabilityBuildAction, startCapabilitySuggestAction } from "../capability-matrix-actions";
import {
  addComplianceItemAction,
  answerComplianceItemAction,
  clearComplianceAnswerAction,
  dismissComplianceSuggestionAction,
  removeComplianceItemAction,
  saveComplianceRowCommentAction,
  updateComplianceItemAction,
} from "../compliance-matrix-actions";

/**
 * BL-COMPLIANCE-OPP a2 — review and answer the compliance items. Every
 * change saves at once through a server action and the page re-renders
 * from the stored row. Build and Suggest answers are the capability
 * matrix's background jobs (one run fills both matrices), so the page
 * is never held.
 */
type Matrix = { items: ComplianceItem[]; answers: Record<string, ComplianceAnswer>; suggestions: Record<string, ComplianceSuggestion>; rowComments: Record<string, string>; parseVersion: string };
type Result = { ok: true } | { ok: false; error: string };

const TONE: Record<ComplianceAnswerValue, string> = { can_meet: "border-green/50 bg-green/10 text-green", cannot_meet: "border-red/50 bg-red/10 text-red", na: "border-layer/30 bg-layer/5 text-text" };
const ORIGIN_LABEL: Record<ComplianceItem["origin"], string> = { standing: "Standing: not from the document", section_l: "From the instructions to offerors", ai: "" };

export function CompliancePanel({
  opportunityId,
  matrix,
  capabilityBuilt,
  currentParseVersion,
  hasRequirements,
  requirementCount,
  buildCost,
  uncovered,
  initialBuildJob,
  initialSuggestJob,
}: {
  opportunityId: string;
  matrix: Matrix | null;
  capabilityBuilt: boolean;
  currentParseVersion: string;
  hasRequirements: boolean;
  requirementCount: number;
  buildCost: number;
  uncovered: { ref: string; text: string }[];
  initialBuildJob: AiJobView | null;
  initialSuggestJob: AiJobView | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const buildJob = useAiJob({ kind: "capability_matrix_build", resourceId: opportunityId, initial: initialBuildJob });
  const suggestJob = useAiJob({ kind: "capability_suggest", resourceId: opportunityId, initial: initialSuggestJob });
  const building = buildJob.starting || buildJob.open;
  const suggesting = suggestJob.starting || suggestJob.open;

  const items = matrix?.items ?? [];
  const counts = complianceCounts(items, matrix?.answers ?? {});
  const suggested = items.filter((i) => !matrix!.answers[i.id] && matrix!.suggestions[i.id]).length;
  const stale = !!matrix && matrix.parseVersion !== currentParseVersion;
  const cannot = items.filter((i) => matrix!.answers[i.id]?.value === "cannot_meet");

  function run(work: () => Promise<Result>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const res = await work();
      if (!res.ok) return setError(res.error);
      after?.();
      router.refresh();
    });
  }

  const buildLabel = matrix ? "Rebuild both matrices" : capabilityBuilt ? "Build compliance matrix" : "Build both matrices";
  return (
    <Panel
      title="Compliance matrix"
      eyebrow={matrix ? `${items.length - counts.open} of ${items.length} answered${suggested > 0 ? ` · ${suggested} suggested` : ""}` : "Not built yet"}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {matrix && counts.open > 0 ? (
            <button
              type="button"
              className="aur-btn aur-btn-ghost"
              disabled={pending || suggesting || building}
              onClick={() => void suggestJob.start(() => startCapabilitySuggestAction({ opportunityId }))}
              title="One AI request suggests answers for both matrices: here, Can meet, Cannot meet or N/A where your company model, knowledge base or past performance shows it. Most forms and format rules get no suggestion. You confirm each one."
            >
              {suggesting ? "Suggesting…" : "Suggest answers"}
            </button>
          ) : null}
          <button
            type="button"
            className="aur-btn aur-btn-primary"
            disabled={pending || building || !hasRequirements}
            onClick={() => void buildJob.start(() => startCapabilityBuildAction({ opportunityId }))}
            title={
              hasRequirements
                ? `One run reads the solicitation and fills the Capability matrix and this one. It uses ${buildCost} AI request${buildCost === 1 ? "" : "s"}, the same as building the capability matrix alone. Answers on rows that are still there are kept on both.`
                : "Add and parse a solicitation on this opportunity first."
            }
          >
            {building ? "Building both matrices…" : `${buildLabel}${hasRequirements ? ` · ${buildCost} AI request${buildCost === 1 ? "" : "s"}` : ""}`}
          </button>
        </div>
      }
    >
      <div className="mb-3">
        <AiJobStatus job={buildJob.job} error={buildJob.error} align="left" />
        <AiJobStatus job={suggestJob.job} error={suggestJob.error} align="left" />
      </div>
      <p className="mb-3 font-body text-[13px] leading-[1.5] text-muted">
        The compliance matrix lists what the submission must contain or obey to be accepted: the documents and attachments, the forms and certifications, each volume and its page limit, the format rules,
        the submission rules and the eligibility conditions. It lists what ForgeAXI found, not everything the solicitation requires: add a row for anything it missed. Answer each one{" "}
        <strong className="font-medium text-text">Can meet</strong>, <strong className="font-medium text-text">Cannot meet</strong> or <strong className="font-medium text-text">N/A</strong>. A suggestion counts
        only once you confirm it. Once every item here and every row of the capability matrix has an answer, the opportunity moves to Decide; an item you cannot
        meet does not stop the decision, it is shown on it in red.
      </p>
      {error ? <p className="mb-3 font-body text-[13px] text-red" role="alert">{error}</p> : null}
      {stale ? <p className="mb-3 font-body text-[13px] text-brass">The solicitation has been read again since this matrix was built. Rebuild to pick up the changes; answers on rows that are still there are kept.</p> : null}

      {!matrix ? (
        <p className="border-t border-layer/10 pt-3 font-body text-[13px] text-muted">
          {capabilityBuilt
            ? "This opportunity's capability matrix was built before the compliance matrix existed. Build runs the same read again for both; your capability answers are kept."
            : hasRequirements
              ? "Nothing is built yet. Build reads the solicitation once and fills both matrices."
              : "There is nothing to read yet: add the solicitation's files and parse them, then build."}
        </p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-layer/10 pt-3 font-mono text-[11px] uppercase tracking-label">
            <span className="text-green">{counts.can_meet} can meet</span>
            <span className={counts.cannot_meet > 0 ? "text-red" : "text-muted"}>{counts.cannot_meet} cannot meet</span>
            <span className="text-muted">{counts.na} N/A</span>
            <span className={counts.open > 0 ? "text-brass" : "text-muted"}>{counts.open} with no answer</span>
          </div>
          {cannot.length > 0 ? (
            <p className="mb-3 font-body text-[13px] text-red">
              {cannot.length} item{cannot.length === 1 ? "" : "s"} cannot be met: {cannot.map((i) => i.text).join("; ").slice(0, 400)}
            </p>
          ) : null}
          <div className="overflow-x-auto">
            <table className="aur-table">
              <thead>
                <tr>
                  <th scope="col" className="pl-1">Compliance item</th>
                  <th scope="col">Answer</th>
                  <th scope="col">Comments</th>
                </tr>
              </thead>
              <tbody>
                {COMPLIANCE_KINDS.filter((k) => items.some((i) => i.kind === k)).flatMap((kind) => [
                  <tr key={kind}>
                    <th scope="colgroup" colSpan={3} className="bg-layer/5 pl-1 text-left text-text">
                      {COMPLIANCE_KIND_LABELS[kind]}
                    </th>
                  </tr>,
                  ...items
                    .filter((i) => i.kind === kind)
                    .map((item) => (
                      <Row
                        key={item.id}
                        item={item}
                        answer={matrix.answers[item.id]}
                        suggestion={matrix.answers[item.id] ? undefined : matrix.suggestions[item.id]}
                        comment={matrix.rowComments[item.id] ?? ""}
                        editing={editing === item.id}
                        setEditing={(on) => setEditing(on ? item.id : null)}
                        pending={pending}
                        opportunityId={opportunityId}
                        run={run}
                      />
                    )),
                ])}
              </tbody>
            </table>
          </div>
          {requirementCount > 0 && uncovered.length > 0 ? (
            <details className="mt-3 font-body text-[13px] text-muted">
              <summary className="cursor-pointer text-brass">
                {uncovered.length} of {requirementCount} requirements are on no row of either matrix
              </summary>
              <ul className="mt-2 flex flex-col gap-1">
                {uncovered.slice(0, 60).map((r, i) => (
                  <li key={i}>
                    <span className="font-mono text-[11px] text-subtle">{r.ref || "no section"}</span> {r.text}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <AddRow pending={pending} onAdd={(text, kind, done) => run(() => addComplianceItemAction({ opportunityId, text, kind }), done)} />
        </>
      )}
    </Panel>
  );
}

function Row({
  item,
  answer,
  suggestion,
  comment,
  editing,
  setEditing,
  pending,
  opportunityId,
  run,
}: {
  item: ComplianceItem;
  answer: ComplianceAnswer | undefined;
  suggestion: ComplianceSuggestion | undefined;
  comment: string;
  editing: boolean;
  setEditing: (on: boolean) => void;
  pending: boolean;
  opportunityId: string;
  run: (work: () => Promise<Result>, after?: () => void) => void;
}) {
  const [text, setText] = useState(item.text);
  const [kind, setKind] = useState<ComplianceItemKind>(item.kind);
  const id = { opportunityId, itemId: item.id };
  const answerWith = (value: ComplianceAnswerValue, note?: string) => run(() => answerComplianceItemAction({ ...id, value, note: note ?? answer?.note ?? "" }));
  return (
    <tr className="align-top">
      <td className="min-w-[18rem] pl-1">
        {editing ? (
          <div className="flex flex-col gap-2">
            <input className="aur-input" value={text} maxLength={CAPABILITY_QUESTION_TEXT_MAX} onChange={(e) => setText(e.target.value)} aria-label="Compliance item" />
            <div className="flex flex-wrap items-center gap-2">
              <KindSelect value={kind} onChange={setKind} />
              <button type="button" className="aur-btn aur-btn-primary" disabled={pending} onClick={() => run(() => updateComplianceItemAction({ ...id, text, kind }), () => setEditing(false))}>
                Save
              </button>
              <button type="button" className="aur-btn aur-btn-ghost" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="font-body text-[13px] text-text">{item.text}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-label text-subtle">
              {item.refs.length > 0 ? <span>{item.refs.join(", ")}</span> : null}
              {item.added ? <span>Added by hand</span> : ORIGIN_LABEL[item.origin] ? <span>{ORIGIN_LABEL[item.origin]}</span> : null}
              {item.origin !== "standing" ? (
                <>
                  <button type="button" className="uppercase text-cobalt hover:underline" onClick={() => setEditing(true)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="uppercase text-red hover:underline"
                    disabled={pending}
                    onClick={() => {
                      if (window.confirm(`Delete this row${answer ? " and its answer" : ""}? A rebuild may list it again.`)) run(() => removeComplianceItemAction(id));
                    }}
                  >
                    Delete
                  </button>
                </>
              ) : null}
            </p>
            {item.quote ? (
              <details className="mt-1 font-body text-[12px] text-muted">
                <summary className="cursor-pointer">The solicitation&apos;s words</summary>
                <p className="mt-1 border-l-2 border-layer/15 pl-3">{item.quote}</p>
              </details>
            ) : null}
          </>
        )}
      </td>
      <td className="min-w-[16rem]">
        <div className="flex flex-wrap items-center gap-1.5">
          {COMPLIANCE_ANSWER_VALUES.map((v) => (
            <button
              key={v}
              type="button"
              disabled={pending}
              aria-pressed={answer?.value === v}
              onClick={() => (answer?.value === v ? run(() => clearComplianceAnswerAction(id)) : answerWith(v))}
              title={answer?.value === v ? "Press again to take the answer off" : undefined}
              className={`rounded border px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest ${answer?.value === v ? TONE[v] : "border-layer/15 text-muted hover:text-text"}`}
            >
              {COMPLIANCE_ANSWER_LABELS[v]}
            </button>
          ))}
        </div>
        {answer ? (
          <input
            key={answer.updatedAt}
            className="aur-input mt-2 w-full"
            defaultValue={answer.note}
            maxLength={COMPLIANCE_NOTE_MAX}
            placeholder="Note (optional): how, or why not"
            aria-label="Note on the answer"
            onBlur={(e) => {
              if (e.target.value.trim() !== answer.note) answerWith(answer.value, e.target.value);
            }}
          />
        ) : suggestion ? (
          <div className="mt-2 border-l-2 border-cobalt-400 pl-3 font-body text-[12px] text-muted">
            <p>
              <span className="font-medium text-text">Suggested: {COMPLIANCE_ANSWER_LABELS[suggestion.value]}.</span> {suggestion.reason}
            </p>
            {suggestion.sources.length > 0 ? <p className="mt-0.5 text-subtle">From: {suggestion.sources.map((s) => s.label).join("; ")}</p> : null}
            <div className="mt-1 flex gap-3 font-mono text-[10px] uppercase tracking-label">
              <button type="button" className="uppercase text-cobalt hover:underline" disabled={pending} onClick={() => answerWith(suggestion.value, suggestion.reason)}>
                Confirm
              </button>
              <button type="button" className="uppercase text-subtle hover:text-text" disabled={pending} onClick={() => run(() => dismissComplianceSuggestionAction(id))}>
                Dismiss
              </button>
            </div>
          </div>
        ) : null}
      </td>
      <td className="min-w-[12rem]">
        <textarea
          key={comment}
          className="aur-input w-full"
          rows={2}
          defaultValue={comment}
          maxLength={CAPABILITY_ROW_COMMENT_MAX}
          placeholder="Comment"
          aria-label="Comment on this row"
          onBlur={(e) => {
            if (e.target.value.trim() !== comment) run(() => saveComplianceRowCommentAction({ ...id, comment: e.target.value }));
          }}
        />
      </td>
    </tr>
  );
}

function KindSelect({ value, onChange }: { value: ComplianceItemKind; onChange: (k: ComplianceItemKind) => void }) {
  return (
    <select className="aur-input w-auto" value={value} onChange={(e) => onChange(e.target.value as ComplianceItemKind)} aria-label="Kind of item">
      {COMPLIANCE_KINDS.map((k) => (
        <option key={k} value={k}>
          {COMPLIANCE_KIND_LABELS[k]}
        </option>
      ))}
    </select>
  );
}

function AddRow({ pending, onAdd }: { pending: boolean; onAdd: (text: string, kind: ComplianceItemKind, done: () => void) => void }) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<ComplianceItemKind>("document");
  return (
    <form
      className="mt-4 flex flex-wrap items-end gap-2 border-t border-layer/10 pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(text, kind, () => setText(""));
      }}
    >
      <label className="flex min-w-[16rem] flex-1 flex-col gap-1 font-mono text-[10px] uppercase tracking-label text-subtle">
        Add a compliance item
        <input className="aur-input" value={text} maxLength={CAPABILITY_QUESTION_TEXT_MAX} onChange={(e) => setText(e.target.value)} placeholder="For example: Signed SF 1449 included" />
      </label>
      <KindSelect value={kind} onChange={setKind} />
      <button type="submit" className="aur-btn aur-btn-ghost" disabled={pending || text.trim().length < 8}>
        Add row
      </button>
    </form>
  );
}
