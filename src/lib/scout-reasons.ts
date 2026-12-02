/**
 * BL-SCOUT-WHY — why a Scout find was set aside ("Not for us").
 *
 * Pure: no database, no network. One list, read by the picker on the
 * Scout page, by the server when it stores a decision, and by both of
 * Scout's learning paths (the nightly AI review's examples and the
 * learned fit adjustment). Three groups (owner, 2026-12-02):
 *
 *   teaches      the reason says something about what the company wants,
 *                so similar finds should rank lower;
 *   notice       the reason is about this one notice only, so Scout
 *                learns nothing from it;
 *   fit_not_now  the work suited the company and something else decided
 *                (workload, time), so it counts FOR similar finds, never
 *                against.
 *
 * A find set aside before this existed has no reason and is treated as
 * it always was: a plain "passed on".
 */

export type ScoutReasonGroup = "teaches" | "notice" | "fit_not_now";

export type ScoutDismissReason = {
  key: string;
  group: ScoutReasonGroup;
  /** What the person clicks. */
  label: string;
  /**
   * What the reason says about whether similar WORK suits the company, as
   * the learned fit adjustment reads it (it compares the text of finds, so
   * a reason about the set-aside or the place says little about the work).
   * Negative: fewer like it. 0: nothing. Positive: more like it.
   */
  learnWeight: number;
};

export const SCOUT_DISMISS_REASONS: readonly ScoutDismissReason[] = [
  { key: "not_our_work", group: "teaches", label: "Not the kind of work we do", learnWeight: -0.6 },
  { key: "product_purchase", group: "teaches", label: "A product or licence purchase, not services", learnWeight: -0.6 },
  { key: "naics_not_ours", group: "teaches", label: "NAICS code is not really ours", learnWeight: -0.6 },
  { key: "set_aside", group: "teaches", label: "Set-aside we do not qualify for", learnWeight: -0.15 },
  { key: "agency", group: "teaches", label: "Agency or customer we do not pursue", learnWeight: -0.3 },
  { key: "size", group: "teaches", label: "Too large or too small for us", learnWeight: -0.3 },
  { key: "location", group: "teaches", label: "Location or on-site requirement", learnWeight: -0.15 },
  { key: "missing_qualification", group: "teaches", label: "Needs a clearance, certification or contract vehicle we lack", learnWeight: -0.3 },
  { key: "incumbent", group: "teaches", label: "Incumbent too strong", learnWeight: -0.3 },
  { key: "no_bandwidth", group: "fit_not_now", label: "No bandwidth: too much workload right now", learnWeight: 0.2 },
  { key: "no_time", group: "fit_not_now", label: "Not enough time to respond", learnWeight: 0.2 },
  { key: "other_priorities", group: "fit_not_now", label: "Other pursuits come first right now", learnWeight: 0.2 },
  { key: "duplicate", group: "notice", label: "Already known to us, or a duplicate", learnWeight: 0 },
  { key: "notice_type", group: "notice", label: "Notice type not useful (an award, a cancellation)", learnWeight: 0 },
  { key: "other", group: "notice", label: "Other (say why)", learnWeight: 0 },
];

export const SCOUT_REASON_GROUPS: readonly { key: ScoutReasonGroup; title: string; hint: string }[] = [
  { key: "teaches", title: "Not a fit", hint: "Scout shows fewer finds like this one." },
  { key: "fit_not_now", title: "A good fit, but not now", hint: "Scout keeps showing finds like this one." },
  { key: "notice", title: "About this notice only", hint: "Scout learns nothing from it." },
];

/** A find set aside before reasons existed: today's weight, unchanged. */
export const LEGACY_DISMISS_WEIGHT = -0.6;
export const SCOUT_NOTE_MAX = 200;

const BY_KEY = new Map(SCOUT_DISMISS_REASONS.map((r) => [r.key, r]));

export function scoutDismissReason(key: string | null | undefined): ScoutDismissReason | null {
  return key ? BY_KEY.get(key) ?? null : null;
}

/** The group of a stored reason; null for none (a find set aside before reasons existed) or an unknown key. */
export function scoutReasonGroup(key: string | null | undefined): ScoutReasonGroup | null {
  return scoutDismissReason(key)?.group ?? null;
}

/** What the picker sent, checked: a known reason, a note within the limit, and a note when the reason is "Other". */
export function checkDismissReason(reason: unknown, note: unknown): { ok: true; reason: string; note: string } | { ok: false; error: string } {
  const r = typeof reason === "string" ? scoutDismissReason(reason) : null;
  if (!r) return { ok: false, error: "Choose a reason for setting this find aside." };
  const n = (typeof note === "string" ? note : "").replace(/\s+/g, " ").trim();
  if (n.length > SCOUT_NOTE_MAX) return { ok: false, error: `Keep the note to ${SCOUT_NOTE_MAX} characters.` };
  if (r.key === "other" && !n) return { ok: false, error: "Say in a few words why, for “Other”." };
  return { ok: true, reason: r.key, note: n };
}
