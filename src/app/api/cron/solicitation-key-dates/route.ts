import { NextResponse, type NextRequest } from "next/server";
import { dispatchKeyDateReminders } from "@/lib/solicitation-key-date-cron";
import { dispatchOpportunityDueSoon } from "@/lib/opportunity-due-soon-cron";
import { dispatchMeetingReminders, dispatchReviewDueReminders } from "@/lib/review-reminders";
import { dispatchContactTouchReminders } from "@/lib/crm-reminders";
import { dispatchMilestoneDueSoon } from "@/lib/milestone-due-soon-cron";
import { dispatchSectionOverdue } from "@/lib/section-overdue-cron";
import { log } from "@/lib/log";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * BL-FB-SOL-CALENDAR — Vercel Cron handler for key-date reminders.
 *
 * Wired in vercel.json:
 *   { "path": "/api/cron/solicitation-key-dates", "schedule": "0 8 * * *" }
 *
 * Fires daily at 08:00 UTC. Scans all solicitations with stored keyDates,
 * finds dates exactly 1, 3, or 7 days away from today, and sends in-app
 * notifications to all assigned team members.
 *
 * BL-AIP-3 — the same daily tick also fires the rules-engine
 * `opportunity_due_soon` trigger for open opportunities whose response
 * is due in 1, 3 or 7 days (see `dispatchOpportunityDueSoon`). The two
 * scans are independent; a failure in one is reported in the response
 * without blocking the other.
 *
 * BL-NAV-LIFECYCLE 4b-1 — the same tick fires `milestone_due_soon` to
 * the owner of a planned milestone 7, 3 or 1 days away
 * (`dispatchMilestoneDueSoon`).
 *
 * BL-NAV-LIFECYCLE 4b-2 — and `proposal_section_overdue` to the owner of
 * a section past its due date with no draft (`dispatchSectionOverdue`).
 *
 * BL-STAB-7d — the Q&A check (BL-FB-SOL-QA) moved to its own route,
 * /api/cron/solicitation-qa, which has the time SAM.gov calls need.
 *
 * Auth: Bearer ${CRON_SECRET} — same pattern as all other cron routes.
 */
export async function GET(req: NextRequest) {
  const denied = verifyCronAuth(req, "[solicitation-key-date-cron]");
  if (denied) return denied;

  const [keyDates, dueSoon, reviewReminders, meetingReminders, contactReminders, milestones, sectionsOverdue] = await Promise.allSettled([
    dispatchKeyDateReminders(),
    dispatchOpportunityDueSoon(),
    // BL-FB-X-COLOR-TEAM Slice 2 — day-before nudge to unsubmitted reviewers.
    dispatchReviewDueReminders(),
    // BL-NAV-LIFECYCLE 5c — the review meeting's day-before reminder, with the pasted link.
    dispatchMeetingReminders(),
    // BL-FB-X-CRM Slice 2 — follow-up owed to a customer contact's owner.
    dispatchContactTouchReminders(),
    // BL-NAV-LIFECYCLE 4b-1 — a planned milestone's owner, at T-7 / T-3 / T-1.
    dispatchMilestoneDueSoon(),
    // BL-NAV-LIFECYCLE 4b-2 — a part past its due date with no draft, once per date.
    dispatchSectionOverdue(),
  ]);

  const failures: string[] = [];
  if (sectionsOverdue.status === "rejected") {
    const message = sectionsOverdue.reason instanceof Error ? sectionsOverdue.reason.message : String(sectionsOverdue.reason);
    log.error("[solicitation-key-date-cron]", "section overdue scan failed", { error: message });
    failures.push("sectionOverdue");
  }
  if (milestones.status === "rejected") {
    const message = milestones.reason instanceof Error ? milestones.reason.message : String(milestones.reason);
    log.error("[solicitation-key-date-cron]", "milestone reminders failed", { error: message });
    failures.push("milestoneDueSoon");
  }
  if (contactReminders.status === "rejected") {
    const message = contactReminders.reason instanceof Error ? contactReminders.reason.message : String(contactReminders.reason);
    log.error("[solicitation-key-date-cron]", "contact reminders failed", { error: message });
    failures.push("contactReminders");
  }
  if (meetingReminders.status === "rejected") {
    const message = meetingReminders.reason instanceof Error ? meetingReminders.reason.message : String(meetingReminders.reason);
    log.error("[solicitation-key-date-cron]", "meeting reminders failed", { error: message });
    failures.push("meetingReminders");
  }
  if (reviewReminders.status === "rejected") {
    const message = reviewReminders.reason instanceof Error ? reviewReminders.reason.message : String(reviewReminders.reason);
    log.error("[solicitation-key-date-cron]", "review reminders failed", { error: message });
    failures.push("reviewReminders");
  }
  if (keyDates.status === "rejected") {
    const message =
      keyDates.reason instanceof Error
        ? keyDates.reason.message
        : String(keyDates.reason);
    log.error("[solicitation-key-date-cron]", "key-date scan failed", {
      error: message,
    });
    failures.push("keyDates");
  }
  if (dueSoon.status === "rejected") {
    const message =
      dueSoon.reason instanceof Error
        ? dueSoon.reason.message
        : String(dueSoon.reason);
    log.error("[solicitation-key-date-cron]", "due-soon scan failed", {
      error: message,
    });
    failures.push("opportunityDueSoon");
  }

  const body = {
    ...(keyDates.status === "fulfilled" ? keyDates.value : {}),
    opportunityDueSoon:
      dueSoon.status === "fulfilled" ? dueSoon.value : null,
    reviewReminders: reviewReminders.status === "fulfilled" ? reviewReminders.value : null,
    meetingReminders: meetingReminders.status === "fulfilled" ? meetingReminders.value : null,
    contactReminders: contactReminders.status === "fulfilled" ? contactReminders.value : null,
    milestoneDueSoon: milestones.status === "fulfilled" ? milestones.value : null,
    sectionOverdue: sectionsOverdue.status === "fulfilled" ? sectionsOverdue.value : null,
  };

  if (failures.length > 0) {
    return NextResponse.json(
      { ok: false, error: `Failed: ${failures.join(", ")}; see logs.`, ...body },
      { status: 500 },
    );
  }
  log.info("[solicitation-key-date-cron]", "dispatch complete", body);
  return NextResponse.json({ ok: true, ...body });
}
