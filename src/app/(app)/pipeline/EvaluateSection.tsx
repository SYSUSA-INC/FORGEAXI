import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { solicitations } from "@/db/schema";
import { Panel } from "@/components/ui/Panel";
import { requireCurrentOrg } from "@/lib/auth-helpers";
import { RECOMMENDATION_LABELS, isRecommendation } from "@/lib/brief-logic";
import { complianceComplete, DECISION_LABELS, daysLeft, decisionGaps, evaluateOrder, filtersFor, matchesEvaluateFilter, matrixComplete, type EvaluateFilter } from "@/lib/opportunity-decision";
import { evaluateSignals, type EvaluateSignals } from "@/lib/opportunity-decision-store";
import { answerMatrixLabel } from "@/lib/opportunity-steps";
import { safeQuery } from "@/lib/schema-resilience";
import type { StageListRow } from "./StageList";
import { ExpiredList } from "./ExpiredList";
import { isExpired, splitExpired } from "@/lib/opportunity-expired";
import { SourceLink } from "@/components/opportunities/SourceLink";

const DECISION_TONE = { go: "text-green", no_go: "text-red", partner: "text-indigo" } as const;

/**
 * BL-NAV-LIFECYCLE phase 2a (FORGE II footnote 5, E-1, E-2) — the Evaluate
 * page: every opportunity at Identified or Sources sought, one row each
 * with its Analyze and Capability Matrix and, once both exist, the
 * decision. Below, the solicitation documents not yet on an opportunity
 * (the old Solicitations list), each with Create opportunity from it.
 *
 * BL-NAV-DECIDE (owner, 2026-12-02) — the same rows serve two pages:
 * Evaluate keeps the opportunities whose capability matrix is not
 * complete (not built, or a row without an answer), Decide the ones
 * whose matrix is, each with the Decide button. A row
 * on Decide that has not been analysed keeps its Analyze control.
 *
 * BL-NAV-OPP-STEPS (owner, 2026-12-02) — Decide shows only on the Decide
 * page. On Evaluate the last control names what is left: answer the
 * capability matrix (with the count, opening the questions), or what has
 * not been run yet; and the matrix reads "1 of 38 answered", its
 * coverage only once every row has an answer.
 */
export async function EvaluateSection({ rows: stageRows, page, filter: asked }: { rows: StageListRow[]; page: "evaluate" | "decide"; filter: EvaluateFilter }) {
  const { organizationId } = await requireCurrentOrg();
  const signals = await safeQuery<Map<string, EvaluateSignals>>(() => evaluateSignals(organizationId, stageRows.map((r) => r.id)), new Map(), { tag: "pipeline.evaluate.signals" });
  const docs = await safeQuery(
    () =>
      db
        .select({ id: solicitations.id, title: solicitations.title, fileName: solicitations.fileName, agency: solicitations.agency, number: solicitations.solicitationNumber, due: solicitations.responseDueDate, status: solicitations.parseStatus, createdAt: solicitations.createdAt })
        .from(solicitations)
        .where(and(eq(solicitations.organizationId, organizationId), isNull(solicitations.opportunityId), isNull(solicitations.parentSolicitationId)))
        .orderBy(desc(solicitations.createdAt))
        .limit(50),
    [],
    { tag: "pipeline.evaluate.docs" },
  );

  const onPage = stageRows
    .map((r) => {
      const s = signals.get(r.id);
      const compliance = s?.compliance ?? null;
      const gaps = decisionGaps({ analysed: !!s?.analysed, questions: s?.questions ?? 0, answered: s?.answered ?? 0, compliance });
      return { r, s, gaps, compliance, analysed: !!s?.analysed, matrixBuilt: (s?.questions ?? 0) > 0, complianceDone: complianceComplete(compliance) };
    })
    // BL-COMPLIANCE-OPP b — Decide holds the opportunities whose two matrices are both complete; the rest stay on Evaluate.
    .filter((x) => matrixComplete({ questions: x.s?.questions ?? 0, answered: x.s?.answered ?? 0, compliance: x.compliance }) === (page === "decide"));
  // BL-EVAL-EXPIRED — a passed response date takes the opportunity out of the list and its counts, into Expired below.
  const all = onPage.filter((x) => !isExpired(x.r));
  const expired = splitExpired(onPage.map((x) => x.r)).expired;
  const rows = all.map((x) => x.r);
  const base = page === "decide" ? "/pipeline/decide" : "/pipeline/evaluate";
  const filters = filtersFor(page);
  const filter = filters.some((f) => f.key === asked) ? asked : "all";
  const counts = Object.fromEntries(filters.map((f) => [f.key, all.filter((x) => matchesEvaluateFilter(x, f.key)).length]));
  // BL-EVAL-ORDER — questions waiting for an answer first, the earliest response date on top.
  const shown = evaluateOrder(all.filter((x) => matchesEvaluateFilter(x, filter)).map((x) => ({ ...x, questions: x.s?.questions ?? 0, answered: x.s?.answered ?? 0, days: daysLeft(x.r.responseDueDate) })));

  return (
    <div className="flex flex-col gap-4">
      <Panel title={page === "decide" ? "To decide" : "To evaluate"} eyebrow={`${rows.length} ${rows.length === 1 ? "opportunity" : "opportunities"}`}>
        <nav aria-label={page === "decide" ? "Decide filters" : "Evaluate filters"} className="mb-3 flex flex-wrap gap-1">
          {filters.map((f) => (
            <Link
              key={f.key}
              href={f.key === "all" ? base : `${base}?filter=${f.key}`}
              aria-current={filter === f.key ? "page" : undefined}
              className={`rounded border px-2 py-1 font-mono text-[11px] ${filter === f.key ? "border-accent/50 bg-accent/10 text-text" : "border-layer/10 text-muted hover:text-text"}`}
            >
              {f.label} <span className="text-subtle">{counts[f.key]}</span>
            </Link>
          ))}
        </nav>
        {shown.length === 0 ? (
          <p className="font-body text-[13px] leading-[1.5] text-muted">{rows.length > 0 ? "Nothing under this filter." : page === "decide" ? "Nothing is waiting for a decision. An opportunity arrives here from Evaluate once its capability matrix and its compliance matrix are built and every row of both has an answer." : "Nothing is waiting for evaluation. Opportunities you add under Identify arrive here; one whose capability and compliance matrices are complete moves on to Decide."}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-layer/10">
            {shown.map(({ r, s, gaps, compliance, analysed, matrixBuilt, complianceDone, days }) => {
              const capabilityDone = matrixBuilt && (s?.answered ?? 0) >= (s?.questions ?? 0);
              const complianceBuilt = (compliance?.rows ?? 0) > 0;
              const call = s?.call && isRecommendation(s.call) ? RECOMMENDATION_LABELS[s.call] : null;
              const decision = s?.decision ?? null;
              return (
                <li key={r.id} className={`grid grid-cols-1 gap-2 py-2.5 md:items-center ${page === "decide" ? "md:grid-cols-[minmax(0,1fr)_5rem_9rem_10rem_10rem_11rem]" : "md:grid-cols-[minmax(0,1fr)_5rem_9rem_10rem_10rem_17rem]"}`}>
                  <div className="min-w-0">
                    <Link href={`/opportunities/${r.id}`} className="block truncate font-body text-[14px] text-text hover:underline">
                      {r.title}
                    </Link>
                    <p className="flex min-w-0 items-baseline gap-1 font-mono text-[11px] text-muted">
                    <span className="truncate">{[r.agency, r.solicitationNumber, r.owner ?? "unassigned"].filter(Boolean).join(" · ")}</span>
                    {r.sourceUrl ? <span aria-hidden="true">·</span> : null}
                    <SourceLink source={r.source} url={r.sourceUrl} className="shrink-0" />
                  </p>
                  </div>
                  <span className={`font-mono text-[11px] ${days !== null && days < 5 ? "text-red" : "text-muted"}`}>{days === null ? "no due date" : days <= 0 ? "due today" : `${days}d left`}</span>
                  {analysed ? (
                    <Link href={`/opportunities/${r.id}/analysis`} className="font-mono text-[11px] text-text hover:underline">
                      PWin {s?.analysisPwin ?? r.pWin}%{call ? ` · ${call}` : ""}
                    </Link>
                  ) : (
                    <Link href={`/opportunities/${r.id}/analysis`} className="aur-btn aur-btn-ghost justify-self-start">
                      Analyze
                    </Link>
                  )}
                  {matrixBuilt ? (
                    <Link href={`/opportunities/${r.id}/capability`} className="font-mono text-[11px] text-text hover:underline">
                      {s?.coverage == null || page === "evaluate" ? `${s?.answered ?? 0} of ${s?.questions ?? 0} answered` : `Coverage ${Math.round(s.coverage * 100)}%`}
                    </Link>
                  ) : (
                    <Link href={`/opportunities/${r.id}/capability?build=1`} className="aur-btn aur-btn-ghost justify-self-start whitespace-nowrap" title="Opens the capability matrix and builds it from the solicitation: one AI request per 40 requirements">
                      Capability Matrix
                    </Link>
                  )}
                  {complianceBuilt ? (
                    <Link href={`/opportunities/${r.id}/compliance`} className={`font-mono text-[11px] hover:underline ${(compliance?.cannot.length ?? 0) > 0 ? "text-red" : "text-text"}`}>
                      {complianceDone && (compliance?.cannot.length ?? 0) > 0 ? `${compliance!.cannot.length} cannot be met` : `Compliance ${compliance!.answered} of ${compliance!.rows}`}
                    </Link>
                  ) : (
                    <Link href={`/opportunities/${r.id}/compliance`} className="aur-btn aur-btn-ghost justify-self-start whitespace-nowrap" title="Opens the compliance matrix: what the submission must contain or obey to be accepted. One Build fills it and the capability matrix together.">
                      Compliance Matrix
                    </Link>
                  )}
                  {decision ? (
                    <Link href={`/opportunities/${r.id}/evaluation#decision`} className={`font-mono text-[11px] uppercase tracking-widest hover:underline ${DECISION_TONE[decision.decision]}`}>
                      {DECISION_LABELS[decision.decision]}
                    </Link>
                  ) : page === "decide" ? (
                    <Link href={`/opportunities/${r.id}/evaluation#decision`} className="aur-btn aur-btn-primary justify-self-start whitespace-nowrap" title={gaps.length === 0 ? undefined : `Not complete yet: ${gaps.join("; ")}. Deciding now asks for a justification.`}>
                      Decide
                    </Link>
                  ) : (
                    matrixBuilt && !capabilityDone ? (
                    <Link href={`/opportunities/${r.id}/capability`} className="aur-btn aur-btn-primary justify-self-start whitespace-nowrap" title="Opens the capability questions. Once every row of the capability matrix and of the compliance matrix has an answer, the opportunity moves to Decide.">
                      {answerMatrixLabel({ questions: s?.questions ?? 0, answered: s?.answered ?? 0 })}
                    </Link>
                    ) : capabilityDone ? (
                    <Link href={`/opportunities/${r.id}/compliance`} className="aur-btn aur-btn-primary justify-self-start whitespace-nowrap" title="The capability matrix is complete. Once every compliance item has an answer too, the opportunity moves to Decide.">
                      {complianceBuilt ? `Answer compliance matrix · ${compliance!.answered} of ${compliance!.rows}` : "Build compliance matrix"}
                    </Link>
                    ) : (
                    <span className="font-mono text-[11px] text-muted">{analysed ? "Needs matrix" : "Needs both reports"}</span>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <ExpiredList rows={expired} />
      {page === "decide" ? null : (
      <Panel
        title="Documents not yet on an opportunity"
        eyebrow={`${docs.length} ${docs.length === 1 ? "document" : "documents"}`}
        actions={
          <Link href="/pipeline/identify?tab=create" className="aur-btn aur-btn-ghost">
            + Upload solicitation
          </Link>
        }
      >
        {docs.length === 0 ? (
          <p className="font-body text-[13px] leading-[1.5] text-muted">Every uploaded solicitation is on an opportunity. A document on an opportunity opens from that opportunity.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-layer/10">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <Link href={`/solicitations/${d.id}`} className="min-w-0 flex-1 truncate font-body text-[14px] text-text hover:underline">
                  {d.title || d.fileName || "Untitled"}
                </Link>
                <span className="font-mono text-[11px] text-muted">{[d.agency, d.number, d.due ? `due ${d.due.toISOString().slice(0, 10)}` : "", d.status === "parsed" ? "" : d.status].filter(Boolean).join(" · ")}</span>
                <Link href={`/pipeline/review?from=${d.id}&wait=0`} className="aur-btn aur-btn-ghost">
                  Create opportunity from it
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      )}
    </div>
  );
}
