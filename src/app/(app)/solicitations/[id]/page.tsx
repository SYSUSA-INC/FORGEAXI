import Link from "next/link";
import { notFound } from "next/navigation";
import { describeCoverage } from "@/lib/extraction-coverage";
import { describeSource } from "@/lib/requirement-provenance";
import { activeRequirements, reviewCounts, type ReviewedRequirement } from "@/lib/requirement-review";
import { mergeLmStructures } from "@/lib/solicitation-lm";
import { buildReviewBasis, reviewFreshness } from "@/lib/review-basis";
import { resolvePolicy } from "@/lib/upload-policy";
import { LmPanel } from "./LmPanel";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  solicitationQuestionSets,
  solicitationReviews,
  solicitations,
  users,
} from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { latestJobForResource } from "@/lib/jobs";
import { describeJobStatus } from "@/lib/jobs-policy";
import { safeQuery } from "@/lib/schema-resilience";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { listAmendmentsAction } from "../actions";
import { AmendmentsPanel } from "./AmendmentsPanel";
import { SolicitationActions } from "./SolicitationActions";
import { SolicitationReviewPanel } from "./SolicitationReviewPanel";
import { loadResourceJob } from "@/lib/ai-jobs";
import { TeamPanel } from "./TeamPanel";
import { listSolicitationAssignmentsAction, loadDocumentTeamAction } from "./team-actions";
import { PlanTeamPanel } from "./PlanTeamPanel";
import { listSolicitationDocumentsAction } from "./document-actions";
import { SolicitationDocumentsPanel } from "./SolicitationDocumentsPanel";
import { KeyDateTimeline } from "./KeyDateTimeline";
import { CustomerHistoryPanel } from "./CustomerHistoryPanel";
import { QaPanel } from "./QaPanel";
import { RecompeteRadarPanel } from "@/components/intelligence/RecompeteRadarPanel";
import { AgencyContactsPanel } from "@/components/crm/AgencyContactsPanel";
import { listSolicitationQa } from "@/lib/solicitation-qa";
import { getSamKeyStatus } from "@/lib/samgov-key";
import { samKeyNotice } from "@/lib/samgov-key-logic";
import { normalizeRef } from "@/lib/solicitation-qa-logic";
import { withAlpha, THEME } from "@/lib/theme-colors";

export const dynamic = "force-dynamic";
// BL-STAB-2c — room for filing an upload and starting its parse from this page.
export const maxDuration = 300;

const STATUS_LABEL: Record<string, string> = {
  uploaded: "Uploaded",
  parsing: "Parsing",
  parsed: "Parsed",
  failed: "Failed",
};

const STATUS_COLOR: Record<string, string> = {
  uploaded: THEME.muted,
  parsing: THEME.indigo,
  parsed: THEME.green,
  failed: THEME.red,
};

const KIND_COLOR: Record<string, string> = {
  shall: THEME.red,
  should: THEME.brass,
  may: THEME.muted,
};

export default async function SolicitationDetail({
  params,
}: {
  params: { id: string };
}) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const [row] = await db
    .select({
      s: solicitations,
      uploaderName: users.name,
      uploaderEmail: users.email,
    })
    .from(solicitations)
    .leftJoin(users, eq(users.id, solicitations.uploadedByUserId))
    .where(
      and(
        eq(solicitations.id, params.id),
        eq(solicitations.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!row) notFound();
  const s = row.s;
  const statusColor = STATUS_COLOR[s.parseStatus] ?? THEME.muted;
  // BL-STAB-14b item 8: a document with an opportunity shows the Plan tab's team, read-only.
  const planTeam = s.opportunityId ? await loadDocumentTeamAction(s.id) : null;
  const assignments = planTeam ? [] : await listSolicitationAssignmentsAction(s.id);

  // BL-AIP-4c — the parse is a durable job; say where it stands while
  // it is not finished (queued for retry, running, stuck, failed).
  const parseJob =
    s.parseStatus === "parsed"
      ? null
      : await safeQuery(
          () =>
            latestJobForResource({
              organizationId,
              kind: "solicitation_parse",
              resourceId: s.id,
            }),
          null,
          { tag: "solicitation.parseJob" },
        );
  const parseJobNote =
    parseJob && parseJob.status !== "done" ? describeJobStatus(parseJob) : "";

  // BL-FB-SOL-AMEND-DIFF — load amendment context. If this solicitation
  // is itself an amendment, fetch the parent's display info; otherwise
  // list its child amendments so the panel can render the right view.
  const amendments = await listAmendmentsAction(s.id);
  let parentSolicitation: {
    id: string;
    amendmentNumber: string;
    title: string;
  } | null = null;
  if (s.parentSolicitationId) {
    const [parent] = await db
      .select({
        id: solicitations.id,
        amendmentNumber: solicitations.amendmentNumber,
        title: solicitations.title,
      })
      .from(solicitations)
      .where(
        and(
          eq(solicitations.id, s.parentSolicitationId),
          eq(solicitations.organizationId, organizationId),
        ),
      )
      .limit(1);
    parentSolicitation = parent ?? null;
  }

  // BL-FB-SOL-BUNDLE — load companion documents for the bundle panel.
  const companionDocs = await listSolicitationDocumentsAction(s.id);
  // BL-AIX Phase 2b — Sections L and M: the solicitation's own, else a companion document's.
  const lm = mergeLmStructures([s.lmStructure, ...companionDocs.map((d) => d.lm)]);
  const coverageNotes = [
    ...(describeCoverage(s.extractionCoverage) ?? []),
    ...companionDocs.flatMap((d) => (d.coverageWarnings ?? []).map((w) => `${d.fileName}: ${w}`)),
  ];

  // BL-FB-SOL-QA — the contracting officer's answers and the requirement
  // references they refine (marked in the requirements list below).
  const qa = await safeQuery(() => listSolicitationQa({ organizationId, solicitationId: s.id }), [], {
    tag: "solicitationQa",
  });
  const qaRefs = new Set(qa.flatMap((q) => q.affectedRefs));
  // BL-AIX Phase 2a — how many requirements the documents say word for word.
  // BL-AIX Phase 2c — the team's verdicts: rejected clauses are not listed.
  const allRequirements = s.extractedRequirements as ReviewedRequirement[];
  const requirements = activeRequirements(allRequirements);
  const verdicts = reviewCounts(allRequirements);
  const located = requirements.filter((r) => r.source);
  const verbatim = located.filter((r) => r.source!.quote === "exact").length;

  // BL-23: review + question state for the review panel (BL-STAB-13f: the
  // capability matrix is the opportunity's, on its Capability page).
  // Wrapped in safeQuery so a missing 0033 migration on a deployed
  // DB degrades to "no review yet" rather than crashing the page.
  const [reviewRow, questionRow] =
    await Promise.all([
      safeQuery(
        () =>
          db
            .select()
            .from(solicitationReviews)
            .where(
              and(
                eq(solicitationReviews.solicitationId, s.id),
                eq(solicitationReviews.organizationId, organizationId),
              ),
            )
            .limit(1)
            .then((r) => r[0] ?? null),
        null,
        { tag: "solicitationReviews" },
      ),
      safeQuery(
        () =>
          db
            .select()
            .from(solicitationQuestionSets)
            .where(
              and(
                eq(solicitationQuestionSets.solicitationId, s.id),
                eq(solicitationQuestionSets.organizationId, organizationId),
              ),
            )
            .limit(1)
            .then((r) => r[0] ?? null),
        null,
        { tag: "solicitationQuestionSets" },
      ),
    ]);

  // BL-STAB-9 — the review is built on this parse; say when it no longer matches.
  const freshness = reviewRow?.status === "complete"
    ? reviewFreshness(
        reviewRow.result,
        buildReviewBasis({ requirements: allRequirements, lm, sectionLSummary: s.sectionLSummary, sectionMSummary: s.sectionMSummary }).hash,
      )
    : null;
  const reviewState = {
    status: reviewRow?.status ?? ("none" as const),
    result: reviewRow?.result ?? null,
    error: reviewRow?.error ?? "",
    stubbed: reviewRow?.stubbed ?? false,
    model: reviewRow?.model ?? "",
    completedAt: reviewRow?.completedAt
      ? reviewRow.completedAt.toISOString()
      : null,
  };
  const questionState = questionRow
    ? {
        questions: questionRow.questions,
        stubbed: questionRow.stubbed,
        createdAt: questionRow.createdAt.toISOString(),
      }
    : null;

  return (
    <>
      <PageHeader
        eyebrow={`Solicitation${s.solicitationNumber ? ` · ${s.solicitationNumber}` : ""}`}
        title={s.title || s.fileName || "Untitled solicitation"}
        subtitle={
          s.agency || s.naicsCode
            ? [s.agency, s.naicsCode ? `NAICS ${s.naicsCode}` : ""]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        actions={
          <>
            <Link href={s.opportunityId ? `/opportunities/${s.opportunityId}` : "/pipeline/evaluate"} className="aur-link">
              Back
            </Link>
            <SolicitationActions
              id={s.id}
              parseStatus={s.parseStatus}
              parseUpdatedAt={s.updatedAt ? new Date(s.updatedAt).toISOString() : null}
              opportunityId={s.opportunityId}
              hasStorage={!!s.storagePath}
            />
          </>
        }
        meta={[
          {
            label: "Parse",
            value:
              (STATUS_LABEL[s.parseStatus] ?? s.parseStatus) +
              (parseJobNote ? ` · ${parseJobNote}` : ""),
          },
          {
            label: "Type",
            value: s.type === "other" ? "—" : s.type.toUpperCase().replace("_", " "),
          },
          {
            label: "Due",
            value: s.responseDueDate
              ? s.responseDueDate.toISOString().slice(0, 10)
              : "—",
            accent: s.responseDueDate ? "rose" : undefined,
          },
          {
            label: "Set-aside",
            value: s.setAside || "—",
          },
        ]}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-layer/10 bg-layer/[0.02] px-3 py-2 font-mono text-[11px]">
        <span
          className="rounded px-1.5 py-0.5 uppercase tracking-widest"
          style={{
            color: statusColor,
            backgroundColor: withAlpha(statusColor, 0.1),
            border: `1px solid ${withAlpha(statusColor, 0.31)}`,
          }}
        >
          {STATUS_LABEL[s.parseStatus] ?? s.parseStatus}
        </span>
        <span className="text-muted">
          {s.fileName} · {Math.max(1, Math.round(s.fileSize / 1024))} KB
        </span>
        <span className="text-subtle">
          uploaded {s.createdAt.toISOString().slice(0, 10)}
          {row.uploaderName || row.uploaderEmail
            ? ` by ${row.uploaderName ?? row.uploaderEmail}`
            : ""}
        </span>
        {s.opportunityId ? (
          <Link
            href={`/opportunities/${s.opportunityId}`}
            className="ml-auto text-teal underline"
          >
            View linked opportunity →
          </Link>
        ) : null}
      </div>

      {/* BL-FB-WIN-RECOMPETE — have we bid this before? Renders nothing when not. */}
      <RecompeteRadarPanel
        organizationId={organizationId}
        target={{ kind: "solicitation", id: s.id }}
        className="mb-4"
      />

      {/* BL-FB-SOL-CUSTOMER-PATTERN — what we already know about this agency */}
      <div className="mb-4">
        <CustomerHistoryPanel
          organizationId={organizationId}
          solicitationId={s.id}
          agency={s.agency}
          naicsCode={s.naicsCode}
          linkedOpportunityId={s.opportunityId}
        />
      </div>

      {/* BL-FB-X-CRM Slice 2 — who we know at this agency, before the bid decision */}
      <AgencyContactsPanel organizationId={organizationId} agency={s.agency} className="mb-4" />

      <div className="mb-4">
        <AmendmentsPanel
          solicitationId={s.id}
          parentSolicitation={parentSolicitation}
          amendments={amendments}
          maxBytes={resolvePolicy("document", process.env).maxBytes}
        />
      </div>

      {/* BL-FB-SOL-QA — the contracting officer's answers */}
      <div className="mb-4">
        <QaPanel
          solicitationId={s.id}
          noticeId={s.noticeId}
          qaCheckedAt={s.qaCheckedAt ? s.qaCheckedAt.toISOString() : null}
          sam={await getSamKeyStatus(organizationId).then((k) => ({ usable: k.usable, notice: samKeyNotice(k) }))}
          initial={qa}
          opportunityId={s.opportunityId}
          maxBytes={resolvePolicy("document", process.env).maxBytes}
          suggestJob={await loadResourceJob({ organizationId, userId: user.id, kind: "qa_suggest", resourceId: s.id })}
        />
      </div>

      {/* BL-FB-SOL-BUNDLE — companion document bundle */}
      <div className="mb-4">
        <SolicitationDocumentsPanel
          solicitationId={s.id}
          initial={companionDocs}
          maxBytes={resolvePolicy("document", process.env).maxBytes}
        />
      </div>

      <div className="mb-4">
        <SolicitationReviewPanel
          solicitationId={s.id}
          initialReview={reviewState}
          initialQuestions={questionState}
          opportunityId={s.opportunityId}
          hasRawText={!!s.rawText && s.rawText.trim().length > 0}
          parsed={s.parseStatus === "parsed"}
          freshness={freshness}
          reviewJob={await loadResourceJob({ organizationId, userId: user.id, kind: "solicitation_review", resourceId: s.id })}
          questionsJob={await loadResourceJob({ organizationId, userId: user.id, kind: "solicitation_questions", resourceId: s.id })}
        />
      </div>

      {s.parseStatus === "failed" && s.parseError ? (
        <Panel title="Parse error">
          <pre className="whitespace-pre-wrap rounded-md border border-rose/40 bg-rose/[0.06] p-3 font-mono text-[12px] leading-relaxed text-rose">
            {s.parseError}
          </pre>
          <p className="mt-3 font-body text-[12px] leading-relaxed text-muted">
            Scanned-image PDFs and images go through vision OCR
            automatically; if that also failed, re-upload a text-layer
            version. Otherwise click <strong>Re-parse</strong> once the cause
            is fixed.
          </p>
        </Panel>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-4">
          {s.sectionLSummary ? (
            <Panel
              title="Section L · Instructions to offerors"
              eyebrow="AI summary"
            >
              <p className="whitespace-pre-wrap font-body text-[13px] leading-relaxed text-text">
                {s.sectionLSummary}
              </p>
            </Panel>
          ) : null}

          {s.sectionMSummary ? (
            <Panel
              title="Section M · Evaluation criteria"
              eyebrow="AI summary"
            >
              <p className="whitespace-pre-wrap font-body text-[13px] leading-relaxed text-text">
                {s.sectionMSummary}
              </p>
            </Panel>
          ) : null}

          <LmPanel lm={lm} />

          <Panel
            title="Requirements"
            eyebrow={`${requirements.length} extracted${companionDocs.length > 0 ? " (merged)" : ""}${
              located.length > 0 ? ` · ${verbatim} of ${located.length} word for word` : ""
            }${verdicts.rejected > 0 ? ` · ${verdicts.rejected} rejected` : ""}`}
            actions={
              // BL-AIX Phase 2c — also when nothing was extracted, to add what the extraction missed.
              allRequirements.length > 0 || s.parseStatus === "parsed" ? (
                <Link
                  href={`/solicitations/${s.id}/verify`}
                  className="aur-btn aur-btn-ghost"
                  title="Confirm, edit or reject each requirement against the document"
                >
                  {allRequirements.length === 0 ? "Add requirements" : `Verify${verdicts.unreviewed > 0 ? ` (${verdicts.unreviewed} to review)` : ""}`}
                </Link>
              ) : null
            }
          >
            {/* BL-AIX Phase 0d — say plainly what the sweep didn't read. */}
            {coverageNotes.length > 0 ? (
              <div className="mb-3 rounded-md border border-gold/40 bg-gold/10 px-3 py-2">
                <div className="font-mono text-[10px] uppercase tracking-label text-gold">Not everything was read</div>
                <ul className="mt-1 flex flex-col gap-1 font-body text-[12px] leading-relaxed text-text">
                  {coverageNotes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {requirements.length === 0 ? (
              <p className="font-body text-[13px] text-muted">
                {allRequirements.length > 0
                  ? `All ${allRequirements.length} extracted requirements were rejected on the verify screen.`
                  : s.parseStatus === "parsed"
                  ? "No requirements extracted. The document may not have explicit shall/should/may language."
                  : s.parseStatus === "failed"
                    ? "Parsing failed — see error above."
                    : "Parsing in progress…"}
              </p>
            ) : (
              <ul className="flex flex-col">
                {requirements.map((r, i) => {
                  const color = KIND_COLOR[r.kind] ?? THEME.muted;
                  const sourceDoc = r.sourceDocId
                    ? companionDocs.find((d) => d.id === r.sourceDocId)
                    : null;
                  const where = describeSource(r.source);
                  return (
                    <li
                      key={i}
                      className="flex items-start gap-3 border-t border-layer/10 py-2"
                    >
                      <span
                        className="mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest"
                        style={{
                          color,
                          backgroundColor: withAlpha(color, 0.1),
                          border: `1px solid ${withAlpha(color, 0.31)}`,
                        }}
                      >
                        {r.kind}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-body text-[13px] leading-relaxed text-text">
                          {r.text}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2">
                          {r.ref ? (
                            <span className="font-mono text-[10px] uppercase tracking-widest text-subtle">
                              {r.ref}
                            </span>
                          ) : null}
                          {where ? (
                            <span className="font-mono text-[10px] tracking-widest text-subtle" title="Where this sits in the document">
                              {where}
                            </span>
                          ) : null}
                          {r.review && r.review.status !== "confirmed" ? (
                            <span className="font-mono text-[10px] uppercase tracking-widest text-emerald" title="Changed by your team on the verify screen">
                              {r.review.status}
                            </span>
                          ) : null}
                          {r.source?.quote === "none" && !r.review ? (
                            /* BL-AIX Phase 2a — the document doesn't say this word for word */
                            <span
                              className="rounded border border-gold/40 bg-gold/10 px-1 py-0.5 font-mono text-[10px] uppercase tracking-widest text-gold"
                              title="This wording was not found in the document. It may be paraphrased, merged from two clauses or misread; check it against the source."
                            >
                              not found in source
                            </span>
                          ) : null}
                          {r.ref && qaRefs.has(normalizeRef(r.ref)) ? (
                            /* BL-FB-SOL-QA — a contracting-officer answer refines this clause */
                            <span
                              className="rounded border border-amber-400/40 bg-amber-400/10 px-1 py-0.5 font-mono text-[10px] uppercase tracking-widest text-amber-200"
                              title="An answer the agency released refines this requirement — see Answers the agency released above"
                            >
                              amended by Q&A
                            </span>
                          ) : null}
                          {sourceDoc ? (
                            <span
                              className="rounded px-1 py-0.5 font-mono text-[10px] uppercase tracking-widest"
                              style={{
                                color: THEME.muted,
                                backgroundColor: withAlpha(THEME.cobalt, 0.1),
                                border: `1px solid ${withAlpha(THEME.cobalt, 0.19)}`,
                              }}
                              title={sourceDoc.fileName}
                            >
                              {sourceDoc.documentType.toUpperCase().replace("_", "-")}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>

        <div className="flex flex-col gap-4">
          {planTeam?.opportunityId ? (
            <PlanTeamPanel opportunityId={planTeam.opportunityId} rows={planTeam.rows} />
          ) : (
            <TeamPanel solicitationId={s.id} initial={assignments} />
          )}

          {(s.keyDates?.length ?? 0) > 0 ? (
            <KeyDateTimeline keyDates={s.keyDates ?? []} />
          ) : null}

          <Panel title="Extracted facts">
            <dl className="flex flex-col gap-1.5 font-mono text-[11px]">
              <Row label="Title" value={s.title} />
              <Row label="Solicitation #" value={s.solicitationNumber} />
              <Row label="Agency" value={s.agency} />
              <Row label="Office" value={s.office} />
              <Row label="NAICS" value={s.naicsCode} />
              <Row label="Set-aside" value={s.setAside} />
              <Row
                label="Type"
                value={
                  s.type === "other" ? "" : s.type.toUpperCase().replace("_", " ")
                }
              />
              <Row
                label="Due date"
                value={
                  s.responseDueDate
                    ? s.responseDueDate.toISOString().slice(0, 10)
                    : ""
                }
              />
            </dl>
          </Panel>

          {s.rawText ? (
            <Panel title="Raw text" eyebrow="First 2000 chars" dense>
              <pre className="max-h-[420px] overflow-y-auto whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-muted">
                {s.rawText.slice(0, 2000)}
                {s.rawText.length > 2000 ? "\n…" : ""}
              </pre>
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-layer/5 pb-1.5 last:border-b-0">
      <dt className="text-[10px] uppercase tracking-label text-subtle">
        {label}
      </dt>
      <dd className="text-right text-text">{value || "—"}</dd>
    </div>
  );
}
