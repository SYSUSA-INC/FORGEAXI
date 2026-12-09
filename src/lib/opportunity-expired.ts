/**
 * BL-EVAL-EXPIRED (owner, 2026-12-02: "As soon as dates have passed, it
 * moves to expired unless there was an amendment that changed the date
 * or the customer changed the date.") — the one rule for "expired",
 * read by the Opportunities list, the Command Center tiles and the
 * Pipeline stage pages.
 *
 * An opportunity is expired from the day AFTER its response date, while
 * it is still at a stage that works toward that date. Nothing is stored:
 * the answer is worked out from the date each time, so an amendment or
 * an edit that moves the date brings the opportunity back by itself.
 * Nothing is deleted. On the Pipeline page and the stage pages an
 * expired opportunity is shown for `EXPIRED_SHOWN_DAYS` and then hidden
 * there (BL-PIPELINE-EXPIRED).
 *
 * Days are UTC calendar days: a date typed by hand is stored as UTC
 * midnight, so comparing instants would call it passed at the start of
 * its own due day. Pure; unit-tested.
 */
import type { OpportunityStage } from "@/db/schema";

/**
 * The stages an opportunity can expire at: every stage before Submitted
 * (owner, 2026-12-09, BL-PIPELINE-EXPIRED, answering open decision 27;
 * Identified and Evaluated only before). Submitted and the closed stages
 * never expire: the date is meant to have passed there.
 */
export const EXPIRING_STAGES: readonly OpportunityStage[] = ["identified", "sources_sought", "qualification", "capture", "pre_proposal", "writing"];

/**
 * BL-PIPELINE-EXPIRED (owner, 2026-12-09: "Expired opportunities should
 * be purged after 7 days"; decided "Hide, keep the record") — how many
 * days after its response date an expired opportunity is still shown on
 * the Pipeline page and the stage pages' Expired panel. After that it is
 * hidden there (and from their counts) but stays in Opportunities and
 * every report; correcting the date brings it back. Nothing is deleted.
 */
export const EXPIRED_SHOWN_DAYS = 7;

/** The key the Expired tile and filter use beside the stage keys. */
export const EXPIRED_KEY = "expired";

const utcDay = (d: Date) => Math.floor(d.getTime() / 86_400_000);

/** Whether the UTC calendar day of `due` is before today's. False without a readable date. */
export function dateHasPassed(due: Date | string | null | undefined, now: Date = new Date()): boolean {
  if (!due) return false;
  const d = typeof due === "string" ? new Date(due) : due;
  if (Number.isNaN(d.getTime())) return false;
  return utcDay(d) < utcDay(now);
}

/** Whole UTC calendar days from `due` to today: 1 the day after it, 0 on it, negative before it. Null without a readable date. */
export function daysPastDue(due: Date | string | null | undefined, now: Date = new Date()): number | null {
  if (!due) return null;
  const d = typeof due === "string" ? new Date(due) : due;
  if (Number.isNaN(d.getTime())) return null;
  return utcDay(now) - utcDay(d);
}

/** Whether an opportunity belongs under Expired instead of its stage. */
export function isExpired(o: { stage: OpportunityStage; responseDueDate: Date | string | null | undefined }, now: Date = new Date()): boolean {
  return EXPIRING_STAGES.includes(o.stage) && dateHasPassed(o.responseDueDate, now);
}

/**
 * BL-PIPELINE-EXPIRED — expired for longer than `EXPIRED_SHOWN_DAYS`:
 * left off the Pipeline page and the stage pages (still in Opportunities).
 */
export function isHiddenExpired(o: { stage: OpportunityStage; responseDueDate: Date | string | null | undefined }, now: Date = new Date()): boolean {
  return isExpired(o, now) && (daysPastDue(o.responseDueDate, now) ?? 0) > EXPIRED_SHOWN_DAYS;
}

/**
 * A list in three: the opportunities still live at their stage (order
 * kept), the expired ones still shown (the most recently passed first)
 * and the hidden ones (expired more than `EXPIRED_SHOWN_DAYS` ago).
 */
export function splitExpired<T extends { stage: OpportunityStage; responseDueDate: Date | string | null | undefined }>(rows: readonly T[], now: Date = new Date()): { live: T[]; expired: T[]; hidden: T[] } {
  const live: T[] = [];
  const expired: T[] = [];
  const hidden: T[] = [];
  for (const r of rows) (!isExpired(r, now) ? live : isHiddenExpired(r, now) ? hidden : expired).push(r);
  expired.sort((a, b) => (daysPastDue(a.responseDueDate, now) ?? 0) - (daysPastDue(b.responseDueDate, now) ?? 0));
  return { live, expired, hidden };
}
