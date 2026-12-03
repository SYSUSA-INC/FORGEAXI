"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import {
  CAPABILITY_PWIN_MIN_ANSWERED,
  CAPABILITY_PWIN_MIN_ANSWERED_SHARE,
  CAPABILITY_TEAMING_THRESHOLD,
  capabilityPwinFeature,
  computeCapabilityCoverage,
} from "@/lib/capability-coverage";
import {
  type CapabilitySource,
  answerLabel,
  answeredCount,
  CAPABILITY_ROW_COMMENT_MAX,
  clampPartialPercent,
  PARTIAL_PERCENT,
  storedValueOf,
  unansweredRowNumbers,
  THREE_ANSWER_LABELS,
  threeAnswerOf,
  type CapabilityAnswer,
  type CapabilityAnswerValue,
  type ThreeAnswer,
  type CapabilityQuestion,
  type CapabilitySuggestion,
} from "@/lib/capability-matrix-types";
import { pendingSuggestions } from "@/lib/capability-suggestions";
import type { PartnerAnswer, PartnerAnswerEntry } from "@/lib/partner-invite-logic";
import {
  addCapabilityQuestionAction,
  answerCapabilityQuestionAction,
  clearCapabilityAnswerAction,
  buildCapabilityQuestionsAction,
  dismissCapabilitySuggestionAction,
  enterPartnerAnswerAction,
  removeCapabilityQuestionAction,
  saveCapabilityRowCommentAction,
  saveMatrixReportAction,
  suggestCapabilityAnswersAction,
  updateCapabilityQuestionAction,
} from "../capability-matrix-actions";

/**
 * BL-CAP-MATRIX phase A — review and answer the capability questions.
 * Every change saves at once through a server action; the page re-renders
 * from the stored row, so what you see is what is saved.
 *
 * BL-STAB-13d — one table, as in the owner's workbooks: rows grouped
 * under area headings, a column for the company, one per partner on the
 * opportunity and a Comments column. Our answer stays the scored one
 * (coverage and PWin read it alone); a partner's cell holds what the
 * partner answered through its link, or what one of us entered for it.
 */
/** A partner's column: its answers, and which of them one of us entered. */
export type PartnerColumn = {
  id: string;
  name: string;
  status: string;
  answers: Record<string, PartnerAnswer>;
  enteredBy: Record<string, PartnerAnswerEntry>;
  /** When the partner submitted through its own link; null when it has not. */
  answeredAt: string | null;
  answered: number;
  closed: number;
};
/** Per row: whether our answer leaves a gap, which partners close it, and the partner we named on it. */
export type RowGap = { gap: "no" | "partial" | null; closedBy: string[]; namedPartnerId: string | null };

const STATUS_LABEL: Record<string, string> = { candidate: "candidate", invited: "invited", answered: "answered", chosen: "chosen" };
/** Status colours (DESIGN_SYSTEM §4): green yes, brass partial, red no. */
const TONE: Record<string, string> = { yes: "text-green", partial: "text-brass", no: "text-red" };

export type CapabilityMatrixView = {
  questions: CapabilityQuestion[];
  answers: Record<string, CapabilityAnswer>;
  /** Phase C — FORGE's suggestions for unanswered questions; a person confirms each. */
  suggestions: Record<string, CapabilitySuggestion>;
  rowComments: Record<string, string>;
  parseVersion: string;
  builtAt: string | null;
};

export function CapabilityMatrixPanel({
  opportunityId,
  matrix,
  currentParseVersion,
  hasRequirements,
  requirementCount = 0,
  buildCost = 1,
  uncovered = [],
  partners,
  latestReport = null,
  autoBuild = false,
  partnerColumns = [],
  rowGaps = {},
  gapsOnly = false,
  sectionTexts = {},
}: {
  opportunityId: string;
  matrix: CapabilityMatrixView | null;
  currentParseVersion: string;
  /** There is something to build from: parsed requirements, or a notice description long enough to read. */
  hasRequirements: boolean;
  /** BL-STAB-13c — the parsed requirements on the opportunity, what a Build costs, and those no row cites. */
  requirementCount?: number;
  buildCost?: number;
  uncovered?: { ref: string; text: string }[];
  partners: { id: string; name: string; relationship: string }[];
  /** BL-NAV-LIFECYCLE 2b-2 — the latest saved Matrix Report. */
  latestReport?: { id: string; version: number; createdAt: string } | null;
  /** BL-STAB-13g — arrived from a "Capability Matrix" button: build at once when there is none. */
  autoBuild?: boolean;
  /** BL-STAB-13d — a column per partner on the opportunity, what each row's gap is, and the gaps-only view. */
  partnerColumns?: PartnerColumn[];
  rowGaps?: Record<string, RowGap>;
  gapsOnly?: boolean;
  /** BL-STAB-13i — the solicitation's requirements by section, for a row built before rows kept their own. */
  sectionTexts?: Record<string, CapabilitySource[]>;
}) {
  const router = useRouter();
  const [source, setSource] = useState<{ title: string; items: CapabilitySource[]; whole: boolean } | null>(null);
  // A reference opens the text behind it: the row's own requirements under that section, else everything read under it.
  const showSource = (q: CapabilityQuestion, ref: string | null) => {
    const own = (q.sources ?? []).filter((s) => ref === null || s.ref === ref);
    if (own.length > 0) return setSource({ title: ref ?? "Solicitation text", items: own, whole: false });
    setSource({ title: ref ?? "Solicitation text", items: ref ? (sectionTexts[ref] ?? []) : [], whole: true });
  };
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const total = matrix?.questions.length ?? 0;
  const answered = matrix ? answeredCount(matrix.questions, matrix.answers) : 0;
  const coverage = matrix ? computeCapabilityCoverage(matrix.questions, matrix.answers) : null;
  const pwinActive = coverage ? capabilityPwinFeature(coverage) !== null : false;
  const stale = !!matrix && matrix.parseVersion !== currentParseVersion;
  const suggested = matrix ? pendingSuggestions(matrix.questions, matrix.answers, matrix.suggestions) : 0;

  const groups = useMemo(() => {
    const out: { area: string; questions: CapabilityQuestion[] }[] = [];
    for (const q of matrix?.questions ?? []) {
      if (gapsOnly && !rowGaps[q.id]?.gap) continue;
      let g = out.find((x) => x.area === q.area);
      if (!g) {
        g = { area: q.area, questions: [] };
        out.push(g);
      }
      g.questions.push(q);
    }
    return out;
  }, [matrix, gapsOnly, rowGaps]);
  const gapCount = (matrix?.questions ?? []).filter((q) => rowGaps[q.id]?.gap).length;
  const base = `/opportunities/${opportunityId}/capability`;

  function build() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await buildCapabilityQuestionsAction({ opportunityId });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNotice(
        [
          `${res.questions} required capabilities listed`,
          res.requirements > 0 ? `${res.requirements - res.uncovered} of ${res.requirements} requirements covered` : "read from the notice text (no solicitation is parsed)",
          res.carried > 0 ? `${res.carried} earlier answers kept` : "",
          res.partnerCarried > 0 ? `${res.partnerCarried} partner answers kept with their rows` : "",
          res.partnerDropped > 0 ? `${res.partnerDropped} partner answer${res.partnerDropped === 1 ? "" : "s"} dropped (${res.partnerDropped === 1 ? "its row is" : "their rows are"} no longer in the matrix)` : "",
          `${res.aiRequests} AI request${res.aiRequests === 1 ? "" : "s"} used`,
          res.failedBatches > 0 ? `${res.failedBatches} part${res.failedBatches === 1 ? "" : "s"} of the solicitation could not be read and ${res.failedBatches === 1 ? "was" : "were"} not charged: press Rebuild matrix to try again` : "",
          res.limit ? res.limit.replace(/\.$/, "") : "",
        ]
          .filter(Boolean)
          .join("; ") + ".",
      );
      router.refresh();
    });
  }

  // BL-STAB-13g (owner, 2026-12-01) — "once you click Capability Matrix,
  // it should generate the capability matrix". The address loses
  // ?build=1 first, so a reload or Back never builds a second time.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoBuild || autoStarted.current) return;
    autoStarted.current = true;
    router.replace(`/opportunities/${opportunityId}/capability`, { scroll: false });
    if (!matrix && hasRequirements) build();
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function suggest() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await suggestCapabilityAnswersAction({ opportunityId });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const parts = [
        res.fromMatrix > 0 ? `${res.fromMatrix} from the solicitation's matrix` : "",
        res.fromPrior > 0 ? `${res.fromPrior} from earlier capability matrices` : "",
        res.fromAi > 0 ? `${res.fromAi} from past performance and the knowledge base` : "",
      ].filter(Boolean);
      setNotice(
        res.suggested === 0
          ? `Nothing to suggest${res.aiSkipped ? ` (${res.aiSkipped})` : ""}; answer each capability yourself.`
          : `${res.suggested} answer${res.suggested === 1 ? "" : "s"} suggested (${parts.join("; ")}). Confirm or change each one; none counts until you do.`,
      );
      router.refresh();
    });
  }

  // BL-STAB-13h (owner, 2026-12-02) — before the matrix is saved as a report, say which rows were missed.
  const missed = matrix ? unansweredRowNumbers(matrix.questions, matrix.answers) : [];
  const [missedOpen, setMissedOpen] = useState(false);
  const numberOf = useMemo(() => new Map((matrix?.questions ?? []).map((q, i) => [q.id, i + 1])), [matrix]);

  function saveReport() {
    setMissedOpen(false);
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await saveMatrixReportAction({ opportunityId });
      if (!res.ok) return setError(res.error);
      setNotice(`Saved as Matrix Report v${res.version}. It shows on the opportunity's Overview.`);
      router.refresh();
    });
  }

  return (
    <Panel
      title="Capability matrix"
      eyebrow={matrix ? `${answered} of ${total} answered${suggested > 0 ? ` · ${suggested} suggested` : ""}` : "Not built yet"}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {latestReport ? (
            <Link href={`/report/${latestReport.id}`} className="aur-link font-mono text-[11px] uppercase tracking-widest" title={`Saved ${latestReport.createdAt.slice(0, 10)}`}>
              Matrix Report v{latestReport.version}
            </Link>
          ) : null}
          {matrix ? (
            <Link
              href={`/opportunities/${opportunityId}/partners`}
              className="aur-btn"
              title="Send this matrix to a partner: on the Partners tab, add the partner and press Invite. The partner gets a personal link (no account) that shows the required capabilities only, never your answers, and its answers fill its column here."
            >
              Share with partners
            </Link>
          ) : null}
          {matrix ? (
            <a
              className="aur-btn"
              href={`/api/opportunities/${opportunityId}/capability-matrix`}
              title="Download the matrix as an Excel workbook: the table as you see it (every row, your column, each partner's, the comments), and a second sheet with the solicitation's requirements behind each row. No AI request."
            >
              Export to Excel
            </a>
          ) : null}
          {matrix && answered > 0 ? (
            <button
              type="button"
              className="aur-btn"
              disabled={pending}
              onClick={() => (missed.length > 0 ? setMissedOpen(true) : saveReport())}
              title="Keep the matrix as it stands now as a dated Matrix Report on the opportunity. Earlier reports are kept."
            >
              Save report
            </button>
          ) : null}
          {matrix && answered < total ? (
            <button
              type="button"
              className="aur-btn"
              disabled={pending}
              onClick={suggest}
              title="ForgeAXI pre-fills the unanswered capabilities from the solicitation's scored requirements, earlier capability matrices, past performance and the knowledge base. You confirm each one."
            >
              {pending ? "Working…" : "Suggest answers"}
            </button>
          ) : null}
          <button
            type="button"
            className="aur-btn aur-btn-primary"
            disabled={pending || !hasRequirements}
            onClick={build}
            title={
              hasRequirements
                ? requirementCount > 0
                  ? `ForgeAXI reads all ${requirementCount} parsed requirements, 40 at a time. This uses ${buildCost} AI request${buildCost === 1 ? "" : "s"}; a part that fails is not charged.`
                  : "No solicitation is parsed, so ForgeAXI reads the notice's description. This uses 1 AI request."
                : "Add and parse a solicitation on this opportunity first."
            }
          >
            {pending ? "Building the capability matrix…" : `${matrix ? "Rebuild matrix" : "Build capability matrix"}${hasRequirements ? ` · ${buildCost} AI request${buildCost === 1 ? "" : "s"}` : ""}`}
          </button>
        </div>
      }
    >
      <p className="mb-3 font-body text-[13px] leading-[1.5] text-muted">
        The capability matrix lists what the solicitation requires of a bidder: ForgeAXI extracts the required capabilities from
        its requirements and Section M, plus the standing ones every bid needs. Review them, drop or reword any, and assess the company against each one honestly: <strong className="font-medium text-text">Yes</strong> (tick
        proven when past performance shows it), <strong className="font-medium text-text">Partial</strong> with how much you cover, or{" "}
        <strong className="font-medium text-text">No</strong> (tick when a partner could cover it). The answers are what the coverage score, the
        partner decision and PWin read. <strong className="font-medium text-text">Suggest answers</strong> pre-fills
        what ForgeAXI can show evidence for; a suggestion counts only once you confirm it. Each partner on the opportunity has a
        column beside yours: it fills as the partner answers through its emailed link, or you can enter an answer for it (the cell
        then says who entered it). A partner&apos;s answers never change your coverage or PWin.
      </p>
      {matrix && requirementCount > 0 ? (
        uncovered.length === 0 ? (
          <p className="mb-3 font-mono text-[11px] text-muted">All {requirementCount} requirements of the solicitation are covered by a row.</p>
        ) : (
          <details className="mb-3 font-body text-[13px] text-text">
            <summary className="cursor-pointer text-brass">
              {requirementCount - uncovered.length} of {requirementCount} requirements are covered; {uncovered.length} {uncovered.length === 1 ? "is" : "are"} in no row. Show {uncovered.length === 1 ? "it" : "them"}
            </summary>
            <ul className="mt-2 flex flex-col divide-y divide-layer/10">
              {uncovered.slice(0, 100).map((r) => (
                <li key={r.ref} className="flex gap-2 py-1.5">
                  <span className="aur-tag shrink-0 text-muted">{r.ref}</span>
                  <span className="min-w-0 text-muted">{r.text}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 font-mono text-[11px] text-muted">Rebuild matrix reads the solicitation again; answers to rows that still cover the same requirements are kept.</p>
          </details>
        )
      ) : null}
      {stale ? (
        <p className="mb-3 font-body text-[13px] text-brass">
          The solicitation was re-parsed since this matrix was built. Rebuild to refresh it; answers
          to capabilities that did not change are kept.
        </p>
      ) : null}
      {source ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-layer/40 p-4" role="dialog" aria-modal="true" aria-labelledby="cap-source-title" onClick={() => setSource(null)}>
          <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded border border-layer/15 bg-paper p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
            <h2 id="cap-source-title" className="font-display text-[16px] font-semibold text-text">
              {source.title}
            </h2>
            <p className="mt-1 font-body text-[12px] leading-[1.5] text-muted">
              {source.items.length === 0
                ? "This reference is no longer among the solicitation's parsed requirements (the document was re-parsed). Rebuild the matrix to refresh it."
                : source.whole
                  ? "Everything ForgeAXI read under this section of the solicitation. This matrix was built before rows kept their own requirements; a rebuild narrows this to the ones the row covers."
                  : "The solicitation's requirements this row covers, as ForgeAXI read them from the document."}
            </p>
            <ul className="mt-3 flex flex-col gap-3 overflow-y-auto">
              {source.items.map((s, i) => (
                <li key={i} className="border-l-2 border-layer/15 pl-3">
                  <span className="font-mono text-[10px] uppercase tracking-label text-subtle">
                    {s.kind}
                    {s.ref ? ` · ${s.ref}` : ""}
                  </span>
                  <p className="whitespace-pre-wrap font-body text-[13px] leading-[1.5] text-text">{s.text}</p>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-end">
              <button type="button" className="aur-btn aur-btn-primary" autoFocus onClick={() => setSource(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {missedOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-layer/40 p-4" role="alertdialog" aria-modal="true" aria-labelledby="cap-missed-title">
          <div className="w-full max-w-md rounded border border-layer/15 bg-paper p-5 shadow-lg">
            <h2 id="cap-missed-title" className="font-display text-[16px] font-semibold text-text">
              {missed.length} required {missed.length === 1 ? "capability has" : "capabilities have"} no answer
            </h2>
            <p className="mt-2 font-body text-[13px] leading-[1.5] text-text">
              Missed {missed.length === 1 ? "row" : "rows"}: <span className="font-mono">{missed.map((n) => `#${n}`).join(", ")}</span>
            </p>
            <p className="mt-1 font-body text-[12px] leading-[1.5] text-muted">An unanswered row is left out of coverage and PWin. Answer it, mark it N/A, or save the report as it stands.</p>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button type="button" className="aur-btn" disabled={pending} onClick={saveReport}>
                Save anyway
              </button>
              <button type="button" className="aur-btn aur-btn-primary" autoFocus onClick={() => setMissedOpen(false)}>
                Go back and answer
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {matrix && missed.length > 0 ? (
        <p className="mb-3 font-mono text-[11px] text-brass">
          Not answered yet: {missed.slice(0, 40).map((n) => `#${n}`).join(", ")}
          {missed.length > 40 ? ` and ${missed.length - 40} more` : ""}
        </p>
      ) : null}
      {error ? <p className="mb-3 font-body text-[13px] text-rose">{error}</p> : null}
      {notice ? <p className="mb-3 font-body text-[13px] text-green">{notice}</p> : null}

      {matrix && coverage ? (
        <div className="mb-4 grid grid-cols-2 gap-3 border-t border-layer/10 pt-3 md:grid-cols-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-label text-muted">Coverage</div>
            <div className="font-display text-2xl tabular-nums text-text">
              {coverage.coverage === null ? "—" : `${Math.round(coverage.coverage * 100)}%`}
            </div>
            <div className="font-mono text-[10px] text-subtle">
              {coverage.shallCoverage === null ? "no shall answers yet" : `${Math.round(coverage.shallCoverage * 100)}% of shall`}
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-label text-muted">Partner</div>
            <div className={`font-display text-2xl ${coverage.partnerNeeded ? "text-brass" : "text-text"}`}>
              {coverage.coverage === null ? "—" : coverage.partnerNeeded ? "Needed" : "Not needed"}
            </div>
            <div className="font-mono text-[10px] text-subtle">
              {coverage.partnerNeeded
                ? `${coverage.shallGapsOpen} shall gap${coverage.shallGapsOpen === 1 ? "" : "s"} open · ${coverage.partnerCovered} covered`
                : `flagged under ${Math.round(CAPABILITY_TEAMING_THRESHOLD * 100)}% of shall`}
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-label text-muted">Gaps</div>
            <div className="font-display text-2xl tabular-nums text-text">{coverage.gaps.length}</div>
            <div className="font-mono text-[10px] text-subtle">answered as a gap</div>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-label text-muted">PWin</div>
            <div className={`font-display text-2xl ${pwinActive ? "text-text" : "text-muted"}`}>
              {pwinActive ? "Counting" : "Not yet"}
            </div>
            <div className="font-mono text-[10px] text-subtle">
              {pwinActive
                ? "capability coverage is a PWin factor"
                : `answer ${CAPABILITY_PWIN_MIN_ANSWERED}+ and ${Math.round(CAPABILITY_PWIN_MIN_ANSWERED_SHARE * 100)}% of the capabilities`}
            </div>
          </div>
          {coverage.gaps.length > 0 ? (
            <ul className="col-span-2 flex flex-col divide-y divide-layer/10 md:col-span-4">
              {coverage.gaps.map((g) => (
                <li key={g.questionId} className="flex flex-wrap items-center gap-2 py-1.5 font-body text-[13px] text-text">
                  <span className="min-w-0 flex-1">{g.text}</span>
                  {g.refs.map((r) => (
                    <span key={r} className="aur-tag text-muted">{r}</span>
                  ))}
                  <span className={`font-mono text-[10px] uppercase tracking-label ${g.partnerNamed ? "text-green" : "text-brass"}`}>
                    {g.value === "gap_none" ? "no plan" : g.partnerNamed ? "partner named" : "partner needed"}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {!matrix ? (
        <p className="font-body text-[13px] text-muted">
          {pending
            ? "Reading the solicitation and listing what it requires of a bidder. A long solicitation takes a minute or two; stay on this page."
            : hasRequirements
            ? "No capability matrix yet. Build it to list what the solicitation requires of a bidder."
            : "There is nothing to read yet: no solicitation on this opportunity is parsed and the notice has no description. Add the solicitation's files on the Overview and parse them."}
        </p>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-3 border-t border-layer/10 pt-3 font-mono text-[11px] uppercase tracking-label">
            <span className="text-muted">Show</span>
            <Link href={base} scroll={false} aria-current={gapsOnly ? undefined : "page"} className={gapsOnly ? "text-muted hover:text-text" : "text-cobalt"}>
              All {total} rows
            </Link>
            <Link href={`/opportunities/${opportunityId}/capability?show=gaps`} scroll={false} aria-current={gapsOnly ? "page" : undefined} className={gapsOnly ? "text-cobalt" : "text-muted hover:text-text"}>
              Gaps only ({gapCount})
            </Link>
          </div>
          {gapsOnly && groups.length === 0 ? (
            <p className="font-body text-[13px] text-muted">No gaps: no required capability is answered No or Partial.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="aur-table">
                <thead>
                  <tr>
                    <th scope="col" className="pl-1">Required capability</th>
                    <th scope="col">Our company</th>
                    {partnerColumns.map((p) => (
                      <th key={p.id} scope="col">
                        {p.name}
                        <span className="block normal-case tracking-normal text-subtle">
                          {STATUS_LABEL[p.status] ?? p.status} · {p.answered}/{total} answered{gapCount > 0 ? ` · closes ${p.closed} of ${gapCount}` : ""}
                          {p.answered > 0 && !p.answeredAt ? " · not submitted" : ""}
                        </span>
                      </th>
                    ))}
                    <th scope="col">Comments</th>
                  </tr>
                </thead>
                {groups.map((g) => (
                  <tbody key={g.area}>
                    <tr>
                      <th scope="colgroup" colSpan={3 + partnerColumns.length} className="bg-layer/5 pl-1 text-text">
                        {g.area}
                      </th>
                    </tr>
                    {g.questions.map((q) => (
                      <QuestionRow
                        key={`${q.id}:${matrix.builtAt ?? ""}`}
                        opportunityId={opportunityId}
                        number={numberOf.get(q.id) ?? 0}
                        question={q}
                        answer={matrix.answers[q.id] ?? null}
                        suggestion={matrix.answers[q.id] ? null : (matrix.suggestions[q.id] ?? null)}
                        partners={partners}
                        partnerColumns={partnerColumns}
                        rowGap={rowGaps[q.id] ?? null}
                        comment={matrix.rowComments[q.id] ?? ""}
                        onShowSource={(ref) => showSource(q, ref)}
                        onError={setError}
                      />
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          )}
          <AddRowForm opportunityId={opportunityId} areas={[...new Set(matrix.questions.map((q) => q.area))]} onError={setError} />
        </>
      )}
    </Panel>
  );
}

/** BL-STAB-13h — add a required capability by hand: its wording, its area (an existing one or a new one) and its weight. */
function AddRowForm({ opportunityId, areas, onError }: { opportunityId: string; areas: string[]; onError: (e: string | null) => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState("");
  const [area, setArea] = useState("");
  const [kind, setKind] = useState<"shall" | "should" | "may">("shall");
  function add(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    startTransition(async () => {
      const res = await addCapabilityQuestionAction({ opportunityId, text, area, kind });
      if (!res.ok) return onError(res.error);
      setText("");
      router.refresh();
    });
  }
  return (
    <form onSubmit={add} className="mt-4 flex flex-wrap items-end gap-2 border-t border-layer/10 pt-3">
      <label className="min-w-[16rem] flex-1 font-mono text-[10px] uppercase tracking-label text-muted">
        Add a required capability
        <input className="aur-input mt-1 w-full normal-case tracking-normal" value={text} maxLength={400} placeholder="What the bidder must have or do" onChange={(e) => setText(e.target.value)} />
      </label>
      <label className="font-mono text-[10px] uppercase tracking-label text-muted">
        Area
        <input className="aur-input mt-1 w-44 normal-case tracking-normal" list="cap-areas" value={area} maxLength={40} placeholder="General" onChange={(e) => setArea(e.target.value)} />
        <datalist id="cap-areas">
          {areas.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
      </label>
      <label className="font-mono text-[10px] uppercase tracking-label text-muted">
        Weight
        <select className="aur-input mt-1 normal-case tracking-normal" value={kind} onChange={(e) => setKind(e.target.value as "shall" | "should" | "may")}>
          <option value="shall">Required</option>
          <option value="should">Expected</option>
          <option value="may">Desirable</option>
        </select>
      </label>
      <button type="submit" className="aur-btn" disabled={pending || text.trim().length < 8}>
        {pending ? "Adding…" : "Add row"}
      </button>
    </form>
  );
}

function QuestionRow({
  opportunityId,
  number,
  question,
  answer,
  suggestion,
  partners,
  partnerColumns,
  rowGap,
  comment,
  onShowSource,
  onError,
}: {
  /** BL-STAB-13i — open the solicitation text behind one of the row's references (null: all of the row's). */
  onShowSource: (ref: string | null) => void;
  opportunityId: string;
  /** The row's number in the matrix, as the "missed rows" message names it. */
  number: number;
  question: CapabilityQuestion;
  answer: CapabilityAnswer | null;
  suggestion: CapabilitySuggestion | null;
  partners: { id: string; name: string; relationship: string }[];
  partnerColumns: PartnerColumn[];
  rowGap: RowGap | null;
  comment: string;
  onError: (e: string | null) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // BL-NAV-LIFECYCLE 2b — Yes / Partial % / No over the six stored values.
  const initial = answer ? threeAnswerOf(answer.value) : null;
  const [three, setThree] = useState<ThreeAnswer | "">(initial?.answer ?? "");
  const [proven, setProven] = useState(initial?.proven ?? false);
  const [partnerCould, setPartnerCould] = useState(initial?.partnerCould ?? false);
  const [percent, setPercent] = useState<number>(clampPartialPercent(answer?.percent ?? PARTIAL_PERCENT.default));
  const [evidence, setEvidence] = useState(answer?.evidence ?? "");
  const [partner, setPartner] = useState<string>(answer?.partnerCompanyId ?? "");
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(question.text);
  const [note, setNote] = useState(comment);

  function saveNote() {
    if (note.trim() === comment) return;
    onError(null);
    startTransition(async () => {
      const res = await saveCapabilityRowCommentAction({ opportunityId, questionId: question.id, comment: note });
      if (!res.ok) onError(res.error);
      else router.refresh();
    });
  }

  function save(next: { three?: ThreeAnswer | ""; proven?: boolean; partnerCould?: boolean; percent?: number; evidence?: string; partner?: string }) {
    const t = next.three ?? three;
    if (!t) return;
    const v: CapabilityAnswerValue = storedValueOf({ answer: t, proven: next.proven ?? proven, partnerCould: next.partnerCould ?? partnerCould });
    onError(null);
    startTransition(async () => {
      const res = await answerCapabilityQuestionAction({
        opportunityId,
        questionId: question.id,
        value: v,
        evidence: next.evidence ?? evidence,
        partnerCompanyId: v === "gap_partner" ? (next.partner ?? partner) || null : null,
        percent: v === "partial" ? next.percent ?? percent : null,
      });
      if (!res.ok) onError(res.error);
      else router.refresh();
    });
  }

  /** Pressing the selected answer again takes it off: the row is unanswered. */
  function clear() {
    setThree("");
    setProven(false);
    setPartnerCould(false);
    onError(null);
    startTransition(async () => {
      const res = await clearCapabilityAnswerAction({ opportunityId, questionId: question.id });
      if (!res.ok) onError(res.error);
      else router.refresh();
    });
  }
  function choose(t: ThreeAnswer) {
    if (three === t) return clear();
    setThree(t);
    save({ three: t });
  }

  function confirmSuggestion() {
    if (!suggestion) return;
    onError(null);
    const s3 = threeAnswerOf(suggestion.value);
    setThree(s3.answer);
    setProven(s3.proven);
    setPartnerCould(s3.partnerCould);
    setEvidence(suggestion.evidence);
    startTransition(async () => {
      const res = await answerCapabilityQuestionAction({
        opportunityId,
        questionId: question.id,
        value: suggestion.value,
        evidence: suggestion.evidence,
        partnerCompanyId: null,
        fromSuggestion: true,
      });
      if (!res.ok) onError(res.error);
      else router.refresh();
    });
  }

  function dismissSuggestion() {
    onError(null);
    startTransition(async () => {
      const res = await dismissCapabilitySuggestionAction({ opportunityId, questionId: question.id });
      if (!res.ok) onError(res.error);
      else router.refresh();
    });
  }

  function saveText() {
    setEditing(false);
    if (text.trim() === question.text) return;
    startTransition(async () => {
      const res = await updateCapabilityQuestionAction({ opportunityId, questionId: question.id, text });
      if (!res.ok) onError(res.error);
      else router.refresh();
    });
  }

  function remove() {
    startTransition(async () => {
      const res = await removeCapabilityQuestionAction({ opportunityId, questionId: question.id });
      if (!res.ok) onError(res.error);
      else router.refresh();
    });
  }

  return (
    <tr className="align-top">
      <td className="min-w-[18rem] pl-1">
        {editing ? (
          <input
            className="aur-input w-full"
            value={text}
            maxLength={400}
            autoFocus
            onChange={(e) => setText(e.target.value)}
            onBlur={saveText}
            onKeyDown={(e) => {
              if (e.key === "Enter") saveText();
              if (e.key === "Escape") {
                setText(question.text);
                setEditing(false);
              }
            }}
          />
        ) : (
          <button
            type="button"
            className="text-left font-body text-[14px] text-text hover:text-cobalt"
            onClick={() => setEditing(true)}
            title="Click to reword"
          >
            <span className="mr-2 font-mono text-[11px] text-subtle">#{number}</span>
            {question.text}
          </button>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {question.kind !== "standing" ? (
            <span className="font-mono text-[10px] uppercase tracking-label text-subtle">{question.kind}</span>
          ) : null}
          {question.added ? <span className="font-mono text-[10px] uppercase tracking-label text-subtle">added by hand</span> : null}
          {question.refs.map((r) => (
            <button key={r} type="button" className="aur-tag text-muted underline decoration-dotted underline-offset-2 hover:text-cobalt" title="Show the solicitation text behind this reference" onClick={() => onShowSource(r)}>
              {r}
            </button>
          ))}
          {question.refs.length === 0 && (question.sources?.length ?? 0) > 0 ? (
            <button type="button" className="aur-tag text-muted underline decoration-dotted underline-offset-2 hover:text-cobalt" title="The solicitation gives no section for this requirement; show its text" onClick={() => onShowSource(null)}>
              Solicitation text
            </button>
          ) : null}
          {question.refs.length === 0 && (question.sources?.length ?? 0) === 0 ? (
            <span className="font-mono text-[10px] uppercase tracking-label text-subtle" title={question.kind === "standing" ? "On every opportunity's matrix; it does not come from the solicitation" : question.added ? "Added by hand; it does not come from the solicitation" : "This row was built without a reference. Rebuild the matrix to give it one."}>
              {question.kind === "standing" ? "standing: not from the document" : question.added ? "" : "no reference: rebuild to add"}
            </span>
          ) : null}
          <button type="button" className="font-mono text-[10px] uppercase tracking-label text-subtle hover:text-cobalt" onClick={() => setEditing(true)} disabled={pending}>
            Edit
          </button>
          <button type="button" className="font-mono text-[10px] uppercase tracking-label text-subtle hover:text-rose" onClick={remove} disabled={pending}>
            Remove
          </button>
        </div>
        {suggestion ? (
          <div className="mt-2 border-l-2 border-cobalt/40 pl-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-label text-cobalt">Suggested</span>
              <span className="font-body text-[13px] text-text">{answerLabel({ value: suggestion.value })}</span>
              <button type="button" className="aur-btn aur-btn-ghost" onClick={confirmSuggestion} disabled={pending}>
                Confirm
              </button>
              <button
                type="button"
                className="font-mono text-[10px] uppercase tracking-label text-subtle hover:text-rose"
                onClick={dismissSuggestion}
                disabled={pending}
              >
                Dismiss
              </button>
            </div>
            <p className="mt-1 font-body text-[12px] leading-[1.5] text-muted">{suggestion.reason}</p>
            {suggestion.evidence ? (
              <p className="mt-0.5 font-body text-[12px] leading-[1.5] text-text">{suggestion.evidence}</p>
            ) : null}
            {suggestion.sources.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {suggestion.sources.map((src) => (
                  <span key={`${src.kind}:${src.ref}`} className="aur-tag text-muted" title={src.kind.replace("_", " ")}>
                    {src.kind === "matrix" ? `${src.ref}: ${src.label}` : src.label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </td>
      <td className="min-w-[14rem]">
        <div className="flex flex-col gap-2">
        <div role="radiogroup" aria-label="Answer" className="flex flex-wrap gap-1">
          {(["yes", "partial", "no"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={three === t}
              disabled={pending}
              onClick={() => choose(t)}
              title={three === t ? "Press again to take the answer off" : undefined}
              className={`rounded border px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest ${three === t ? (t === "yes" ? "border-green/50 bg-green/10 text-green" : t === "partial" ? "border-brass/50 bg-brass/10 text-brass" : "border-red/50 bg-red/10 text-red") : "border-layer/15 text-muted hover:text-text"}`}
            >
              {THREE_ANSWER_LABELS[t]}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={three === "na"}
            disabled={pending}
            onClick={() => choose("na")}
            className={`rounded border px-2 py-1 font-mono text-[10px] uppercase tracking-widest ${three === "na" ? "border-layer/30 bg-layer/5 text-text" : "border-transparent text-subtle hover:text-text"}`}
            title="The requirement doesn't apply: left out of coverage"
          >
            N/A
          </button>
        </div>
        {three === "yes" ? (
          <label className="flex items-center gap-2 font-body text-[12px] text-text">
            <input
              type="checkbox"
              checked={proven}
              disabled={pending}
              onChange={(e) => {
                setProven(e.target.checked);
                save({ proven: e.target.checked });
              }}
            />
            Proven by past performance
          </label>
        ) : null}
        {three === "partial" ? (
          <label className="flex items-center gap-2 font-body text-[12px] text-text">
            We cover
            <input
              type="number"
              className="aur-input w-20 py-1"
              min={PARTIAL_PERCENT.min}
              max={PARTIAL_PERCENT.max}
              step={PARTIAL_PERCENT.step}
              value={percent}
              disabled={pending}
              onChange={(e) => setPercent(Number(e.target.value))}
              onBlur={() => {
                const p = clampPartialPercent(percent);
                setPercent(p);
                save({ percent: p });
              }}
            />
            %
          </label>
        ) : null}
        {three === "no" ? (
          <label className="flex items-center gap-2 font-body text-[12px] text-text">
            <input
              type="checkbox"
              checked={partnerCould}
              disabled={pending}
              onChange={(e) => {
                setPartnerCould(e.target.checked);
                save({ partnerCould: e.target.checked });
              }}
            />
            A partner could cover it
          </label>
        ) : null}
        {three === "no" && partnerCould && partners.length === 0 ? (
          <a href="/companies/new" className="font-body text-[13px] text-accent hover:underline">
            Add a teaming partner or subcontractor in Companies →
          </a>
        ) : null}
        {three === "no" && partnerCould && partners.length > 0 ? (
          <select
            className="aur-input"
            value={partner}
            disabled={pending}
            onChange={(e) => {
              setPartner(e.target.value);
              save({ partner: e.target.value });
            }}
          >
            <option value="">Partner: not named yet</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.relationship.replace("_", " ")})
              </option>
            ))}
          </select>
        ) : null}
        <input
          className="aur-input w-full"
          aria-label="Our comment or evidence"
          placeholder="Comment or evidence"
          value={evidence}
          maxLength={1000}
          onChange={(e) => setEvidence(e.target.value)}
          onBlur={() => save({ evidence })}
        />
        </div>
      </td>
      {partnerColumns.map((p) => (
        <PartnerAnswerCell
          key={p.id}
          opportunityId={opportunityId}
          questionId={question.id}
          partner={p}
          closes={!!rowGap?.closedBy.includes(p.id)}
          named={rowGap?.namedPartnerId === p.id}
          onError={onError}
        />
      ))}
      <td className="min-w-[12rem]">
        <textarea
          className="aur-input w-full"
          rows={2}
          aria-label="Comments on this row"
          placeholder="Comment"
          value={note}
          maxLength={CAPABILITY_ROW_COMMENT_MAX}
          onChange={(e) => setNote(e.target.value)}
          onBlur={saveNote}
        />
      </td>
    </tr>
  );
}

/**
 * BL-STAB-13d — one cell of a partner's column: what the partner
 * answered, or what one of us entered for it (the cell says who), and
 * the small form to enter or change it on the partner's behalf.
 */
function PartnerAnswerCell({
  opportunityId,
  questionId,
  partner,
  closes,
  named,
  onError,
}: {
  opportunityId: string;
  questionId: string;
  partner: PartnerColumn;
  closes: boolean;
  named: boolean;
  onError: (e: string | null) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const a = partner.answers[questionId] ?? null;
  const by = partner.enteredBy[questionId] ?? null;
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<"yes" | "partial" | "no">(a?.answer ?? "yes");
  const [percent, setPercent] = useState<number>(clampPartialPercent(a?.percent ?? PARTIAL_PERCENT.default));
  const [evidence, setEvidence] = useState(a?.evidence ?? "");

  function send(answer: { answer: "yes" | "partial" | "no"; percent: number | null; evidence: string } | null) {
    onError(null);
    startTransition(async () => {
      const res = await enterPartnerAnswerAction({ opportunityId, partnerId: partner.id, questionId, answer });
      if (!res.ok) return onError(res.error);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <td className={`min-w-[12rem] ${closes ? "bg-cobalt/10" : ""}`}>
      {a ? (
        <>
          <div className={`font-mono text-[11px] uppercase tracking-label ${TONE[a.answer]}`}>
            {a.answer === "partial" ? `Partial ${a.percent ?? PARTIAL_PERCENT.default}%` : THREE_ANSWER_LABELS[a.answer]}
            {closes ? <span className="ml-1 text-cobalt">closes the gap</span> : null}
          </div>
          {a.evidence ? <p className="mt-0.5 font-body text-[12px] leading-[1.4] text-muted">{a.evidence}</p> : null}
          {by ? (
            <p className="mt-0.5 font-mono text-[10px] text-subtle">
              Entered by {by.name}, {by.at.slice(0, 10)}
            </p>
          ) : null}
        </>
      ) : (
        <div className="font-mono text-[11px] text-subtle">—</div>
      )}
      {named ? <p className="font-mono text-[10px] uppercase tracking-label text-cobalt">named on your answer</p> : null}
      {open ? (
        <div className="mt-2 flex flex-col gap-2 border-t border-layer/10 pt-2">
          <div role="radiogroup" aria-label={`${partner.name}: answer`} className="flex flex-wrap gap-1">
            {(["yes", "partial", "no"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={value === t}
                disabled={pending}
                onClick={() => setValue(t)}
                className={`rounded border px-2 py-1 font-mono text-[11px] uppercase tracking-widest ${value === t ? `border-layer/30 bg-layer/5 ${TONE[t]}` : "border-layer/15 text-muted hover:text-text"}`}
              >
                {THREE_ANSWER_LABELS[t]}
              </button>
            ))}
          </div>
          {value === "partial" ? (
            <label className="flex items-center gap-2 font-body text-[12px] text-text">
              Covers
              <input type="number" className="aur-input w-20 py-1" min={PARTIAL_PERCENT.min} max={PARTIAL_PERCENT.max} step={PARTIAL_PERCENT.step} value={percent} disabled={pending} onChange={(e) => setPercent(Number(e.target.value))} />
              %
            </label>
          ) : null}
          <input className="aur-input w-full" aria-label={`${partner.name}: comment`} placeholder="Comment" value={evidence} maxLength={1000} disabled={pending} onChange={(e) => setEvidence(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={() => send({ answer: value, percent: value === "partial" ? clampPartialPercent(percent) : null, evidence })}>
              {pending ? "Saving…" : "Save"}
            </button>
            {a ? (
              <button type="button" className="font-mono text-[10px] uppercase tracking-label text-subtle hover:text-rose" disabled={pending} onClick={() => send(null)}>
                Clear
              </button>
            ) : null}
            <button type="button" className="font-mono text-[10px] uppercase tracking-label text-subtle hover:text-text" disabled={pending} onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
          <p className="font-mono text-[10px] text-subtle">Saved as entered by you for {partner.name}.</p>
        </div>
      ) : (
        <button type="button" className="mt-1 font-mono text-[10px] uppercase tracking-label text-subtle hover:text-cobalt" onClick={() => setOpen(true)} title={`Enter ${partner.name}'s answer on its behalf (a phone call, an emailed workbook). The cell will say you entered it.`}>
          {a ? "Change" : "Enter for partner"}
        </button>
      )}
    </td>
  );
}
