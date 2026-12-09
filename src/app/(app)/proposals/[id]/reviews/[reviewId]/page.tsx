import Link from "next/link";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import {
  organizations,
  proposalReviewAssignments,
  proposalReviewComments,
  proposalReviews,
  proposalSections,
  proposals,
  users,
} from "@/db/schema";
import { Panel } from "@/components/ui/Panel";
import { loadResourceJob } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import {
  REVIEW_COLOR_HEX,
  REVIEW_COLOR_LABELS,
  STATUS_COLORS,
  STATUS_LABELS,
  VERDICT_COLORS,
  VERDICT_LABELS,
  computeOverallVerdict,
} from "@/lib/review-types";
import { getReviewWorkflow } from "@/lib/review-workflow";
import { DEFAULT_REMINDER_CADENCE, checklistProgress, consolidateComments, consolidatedReport, sanitizeReminderCadence } from "@/lib/review-workflow-logic";
import { ReviewerList } from "./ReviewerList";
import { SubmitVerdictPanel } from "./SubmitVerdictPanel";
import { CommentsPanel } from "./CommentsPanel";
import { CloseReviewPanel } from "./CloseReviewPanel";
import { ChecklistPanel } from "./ChecklistPanel";
import { ConsolidatedReport } from "./ConsolidatedReport";
import { CoveragePanel } from "./CoveragePanel";
import { ReviewSummaryPanel } from "./ReviewSummaryPanel";
import { ReminderPanel } from "./ReminderPanel";
import { MeetingPanel } from "./MeetingPanel";
import { listOrgReviewers } from "../actions";
import { withAlpha } from "@/lib/theme-colors";
import { ColorTeamTag } from "@/components/ui/ColorTeamTag";

export const dynamic = "force-dynamic";
// BL-STAB-15 part 3a — "Summarise this round" runs in the background after
// the click returns, and a failed run once more: the function stays alive.
export const maxDuration = 300;

export default async function ReviewDetailPage({
  params,
}: {
  params: { id: string; reviewId: string };
}) {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const [review] = await db
    .select()
    .from(proposalReviews)
    .innerJoin(proposals, eq(proposals.id, proposalReviews.proposalId))
    .where(
      and(
        eq(proposalReviews.id, params.reviewId),
        eq(proposalReviews.proposalId, params.id),
        eq(proposals.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!review) notFound();
  const r = review.proposal_review;

  const assignmentRows = await db
    .select({
      userId: proposalReviewAssignments.userId,
      verdict: proposalReviewAssignments.verdict,
      summary: proposalReviewAssignments.summary,
      submittedAt: proposalReviewAssignments.submittedAt,
      name: users.name,
      email: users.email,
    })
    .from(proposalReviewAssignments)
    .leftJoin(users, eq(users.id, proposalReviewAssignments.userId))
    .where(and(eq(proposalReviewAssignments.reviewId, r.id), eq(proposalReviewAssignments.organizationId, organizationId)));

  const sections = await db
    .select({
      id: proposalSections.id,
      title: proposalSections.title,
      ordering: proposalSections.ordering,
    })
    .from(proposalSections)
    .where(and(eq(proposalSections.proposalId, params.id), eq(proposalSections.organizationId, organizationId)))
    .orderBy(asc(proposalSections.ordering));

  const commentRows = await db
    .select({
      id: proposalReviewComments.id,
      sectionId: proposalReviewComments.sectionId,
      userId: proposalReviewComments.userId,
      body: proposalReviewComments.body,
      resolved: proposalReviewComments.resolved,
      createdAt: proposalReviewComments.createdAt,
      authorName: users.name,
      authorEmail: users.email,
      carriedFromCommentId: proposalReviewComments.carriedFromCommentId,
    })
    .from(proposalReviewComments)
    .leftJoin(users, eq(users.id, proposalReviewComments.userId))
    .where(and(eq(proposalReviewComments.reviewId, r.id), eq(proposalReviewComments.organizationId, organizationId)))
    .orderBy(desc(proposalReviewComments.createdAt));

  // Slice 2 — which earlier round each carried comment came from, and the round this one carries.
  const carriedIds = commentRows.map((c) => c.carriedFromCommentId).filter((id): id is string => !!id);
  const carriedSources =
    carriedIds.length === 0
      ? []
      : await db
          .select({ id: proposalReviewComments.id, color: proposalReviews.color })
          .from(proposalReviewComments)
          .innerJoin(proposalReviews, eq(proposalReviews.id, proposalReviewComments.reviewId))
          .where(and(eq(proposalReviewComments.organizationId, organizationId), inArray(proposalReviewComments.id, carriedIds), eq(proposalReviews.organizationId, organizationId)));
  const carriedColor = new Map(carriedSources.map((s) => [s.id, REVIEW_COLOR_LABELS[s.color]] as const));
  const [carriedRound] = r.carriedFromReviewId
    ? await db.select({ color: proposalReviews.color }).from(proposalReviews).where(and(eq(proposalReviews.id, r.carriedFromReviewId), eq(proposalReviews.organizationId, organizationId))).limit(1)
    : [];

  const reviewers = await listOrgReviewers();
  // Slice 4 — the team's reminder cadence, for the round's Reminders panel.
  const [org] = await db
    .select({ daysBefore: organizations.reviewReminderDaysBefore, repeatDays: organizations.reviewReminderRepeatDays })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);
  const teamCadence = sanitizeReminderCadence({ daysBefore: org?.daysBefore, repeatDays: org?.repeatDays }) ?? DEFAULT_REMINDER_CADENCE;
  const actorAssignment = assignmentRows.find((a) => a.userId === actor.id);
  const canClose = r.status === "in_progress";
  const overallVerdict = computeOverallVerdict(
    assignmentRows.map((a) => a.verdict ?? null),
  );

  // BL-FB-X-COLOR-TEAM — section scopes, checklist ticks, consolidated comments.
  const workflow = await getReviewWorkflow({ organizationId, reviewId: r.id });
  // BL-STAB-15 part 3a — the round debrief running in the background, or just settled.
  const summaryJob = await loadResourceJob({ organizationId, userId: actor.id, kind: "review_summary", resourceId: r.id }).catch(() => null);
  const roundReviewers = assignmentRows.map((a) => ({ userId: a.userId, name: a.name ?? null, email: a.email ?? "" }));
  const groups = consolidateComments(
    sections,
    commentRows.map((c) => ({
      id: c.id,
      sectionId: c.sectionId,
      body: c.body,
      resolved: c.resolved,
      authorName: c.userId ? c.authorName ?? c.authorEmail ?? "Reviewer" : null,
      createdAt: c.createdAt.toISOString(),
    })),
  );
  const sectionNumbers = Object.fromEntries(sections.map((s) => [s.id, s.ordering] as const));
  const report = consolidatedReport({
    proposalTitle: review.proposal.title,
    colorLabel: REVIEW_COLOR_LABELS[r.color],
    dueDate: r.dueDate ? new Date(r.dueDate).toLocaleDateString() : null,
    instructions: r.instructions,
    groups,
    sectionNumbers: new Map(Object.entries(sectionNumbers)),
    verdicts: assignmentRows.map((a) => ({
      name: a.name ?? a.email ?? "Reviewer",
      verdict: a.verdict ? VERDICT_LABELS[a.verdict] : null,
      summary: a.summary,
    })),
    checklist: checklistProgress(r.checklist, workflow.checklistStates, roundReviewers.map((x) => x.userId)),
  });

  const colorHex = REVIEW_COLOR_HEX[r.color];
  const statusColor = STATUS_COLORS[r.status];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-layer/10 bg-layer/[0.02] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/proposals/${params.id}/reviews`}
            className="font-mono text-[11px] text-muted hover:text-text"
          >
            ← All reviews
          </Link>
          <ColorTeamTag color={colorHex}>{REVIEW_COLOR_LABELS[r.color]}</ColorTeamTag>
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest"
            style={{
              color: statusColor,
              backgroundColor: withAlpha(statusColor, 0.1),
              border: `1px solid ${withAlpha(statusColor, 0.25)}`,
            }}
          >
            {STATUS_LABELS[r.status]}
          </span>
          {r.verdict ? (
            <span
              className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest"
              style={{
                color: VERDICT_COLORS[r.verdict],
                backgroundColor: withAlpha(VERDICT_COLORS[r.verdict], 0.1),
                border: `1px solid ${withAlpha(VERDICT_COLORS[r.verdict], 0.25)}`,
              }}
            >
              Final: {VERDICT_LABELS[r.verdict]}
            </span>
          ) : null}
          {r.dueDate ? (
            <span className="font-mono text-[10px] text-muted">
              Due {new Date(r.dueDate).toLocaleDateString()}
            </span>
          ) : null}
          {carriedRound ? (
            <span className="rounded border border-indigo-400/20 bg-indigo-400/5 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-indigo-300">
              Carries {REVIEW_COLOR_LABELS[carriedRound.color]} open comments
            </span>
          ) : null}
        </div>
      </div>

      {r.instructions ? (
        <div className="rounded-lg border border-indigo-400/20 bg-indigo-400/5 px-4 py-3">
          <div className="font-mono text-[10px] uppercase tracking-label text-indigo-300">Instructions to reviewers</div>
          <p className="mt-1 whitespace-pre-wrap font-body text-[13px] leading-relaxed text-text">{r.instructions}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2 flex flex-col gap-4">
          <CoveragePanel
            reviewId={r.id}
            sections={sections}
            reviewers={roundReviewers}
            sectionAssignments={workflow.sectionAssignments}
            currentUserId={actor.id}
            canEdit={r.status === "in_progress"}
          />
          <ReviewSummaryPanel reviewId={r.id} summary={r.aiSummary ?? null} summaryAt={r.aiSummaryAt ? r.aiSummaryAt.toISOString() : null} initialJob={summaryJob} />
          <CommentsPanel
            reviewId={r.id}
            proposalId={params.id}
            sections={sections}
            currentUserId={actor.id}
            isSuperadmin={actor.isSuperadmin}
            members={reviewers.map((m) => ({
              id: m.id,
              name: m.name,
              email: m.email,
            }))}
            comments={commentRows.map((c) => ({
              id: c.id,
              sectionId: c.sectionId,
              userId: c.userId,
              body: c.body,
              resolved: c.resolved,
              createdAt: c.createdAt.toISOString(),
              // BL-AIP-6 — pre-review comments carry no user; label them.
              authorName: c.authorName ?? (c.userId ? null : "ForgeAXI"),
              authorEmail: c.authorEmail,
              carriedFrom: c.carriedFromCommentId ? carriedColor.get(c.carriedFromCommentId) ?? "an earlier round" : null,
            }))}
          />
        </div>

        <div className="flex flex-col gap-4">
          <ChecklistPanel
            reviewId={r.id}
            items={r.checklist}
            states={workflow.checklistStates}
            reviewers={roundReviewers}
            currentUserId={actor.id}
            canTick={!!actorAssignment && r.status === "in_progress"}
          />
          <ReviewerList
            reviewId={r.id}
            assignments={assignmentRows.map((a) => ({
              userId: a.userId,
              name: a.name ?? null,
              email: a.email ?? "",
              verdict: a.verdict ?? null,
              summary: a.summary,
              submittedAt: a.submittedAt ? a.submittedAt.toISOString() : null,
            }))}
            candidates={reviewers}
            canEdit={r.status === "in_progress"}
          />

          {actorAssignment && r.status === "in_progress" ? (
            <SubmitVerdictPanel
              reviewId={r.id}
              initialVerdict={actorAssignment.verdict ?? null}
              initialSummary={actorAssignment.summary ?? ""}
              alreadySubmitted={!!actorAssignment.submittedAt}
            />
          ) : null}

          {canClose || r.meetingUrl ? (
            <MeetingPanel
              reviewId={r.id}
              url={r.meetingUrl}
              at={r.meetingAt ? r.meetingAt.toISOString() : null}
              invitesSentAt={r.meetingInvitesSentAt ? r.meetingInvitesSentAt.toISOString() : null}
              reminderSentAt={r.meetingReminderSentAt ? r.meetingReminderSentAt.toISOString() : null}
              reviewerCount={assignmentRows.length}
              canEdit={canClose}
            />
          ) : null}

          {canClose ? (
            <ReminderPanel
              reviewId={r.id}
              dueDate={r.dueDate ? new Date(r.dueDate).toISOString() : null}
              sentAt={r.dueReminderSentAt ? r.dueReminderSentAt.toISOString() : null}
              team={teamCadence}
              round={{ daysBefore: r.reminderDaysBefore, repeatDays: r.reminderRepeatDays }}
              pendingNames={assignmentRows.filter((a) => !a.submittedAt).map((a) => a.name ?? a.email ?? "Reviewer")}
              colorLabel={REVIEW_COLOR_LABELS[r.color]}
              proposalTitle={review.proposal.title}
              canEdit
            />
          ) : null}

          {canClose ? (
            <CloseReviewPanel
              reviewId={r.id}
              overallVerdict={overallVerdict}
              initialSummary={r.summary}
            />
          ) : r.closedAt ? (
            <Panel title="Outcome">
              <div className="font-mono text-[11px] text-muted">
                Closed {new Date(r.closedAt).toLocaleDateString()}
              </div>
              {r.summary ? (
                <div className="mt-2 whitespace-pre-wrap font-mono text-[12px] text-text">
                  {r.summary}
                </div>
              ) : null}
            </Panel>
          ) : null}

          <ConsolidatedReport groups={groups} sectionNumbers={sectionNumbers} report={report} />
        </div>
      </div>
    </div>
  );
}
