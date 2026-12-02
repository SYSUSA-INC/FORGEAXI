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
 * Nothing is deleted.
 *
 * Days are UTC calendar days: a date typed by hand is stored as UTC
 * midnight, so comparing instants would call it passed at the start of
 * its own due day. Pure; unit-tested.
 */
import type { OpportunityStage } from "@/db/schema";

/**
 * The stages an opportunity can expire at. Open owner decision 27: the
 * stages after these and before Submitted (qualification, capture,
 * pre_proposal, writing) join this list if the owner chooses "every
 * stage before Submitted". Submitted and the closed stages never
 * expire: the date is meant to have passed there.
 */
export const EXPIRING_STAGES: readonly OpportunityStage[] = ["identified", "sources_sought"];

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

/** Whether an opportunity belongs under Expired instead of its stage. */
export function isExpired(o: { stage: OpportunityStage; responseDueDate: Date | string | null | undefined }, now: Date = new Date()): boolean {
  return EXPIRING_STAGES.includes(o.stage) && dateHasPassed(o.responseDueDate, now);
}

/** A list in two: the opportunities still live at their stage, and the expired ones (order kept). */
export function splitExpired<T extends { stage: OpportunityStage; responseDueDate: Date | string | null | undefined }>(rows: readonly T[], now: Date = new Date()): { live: T[]; expired: T[] } {
  const live: T[] = [];
  const expired: T[] = [];
  for (const r of rows) (isExpired(r, now) ? expired : live).push(r);
  return { live, expired };
}
