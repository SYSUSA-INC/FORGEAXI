/**
 * BL-FILE-ACCESS part 1 (docs/design/BL-FILE-ACCESS.md §4.1) — what a
 * tick on "Shared with partners" does, by who ticks. Pure: no database,
 * safe in client components.
 */

export const SHARE_NOTE_MAX = 500;
export const SHARE_REASON_MIN = 3;
export const SHARE_REASON_MAX = 500;

export type ShareTickOutcome = "share" | "unshare" | "request" | "withdraw" | "unchanged" | "refused";

/** Roles that cannot touch the tick at all. */
export function mayTickShare(role: string | null): boolean {
  return role !== null && role !== "viewer" && role !== "partner";
}

export function shareTickOutcome(i: { role: string | null; lead: boolean; wantShared: boolean; isShared: boolean }): ShareTickOutcome {
  if (!i.lead && !mayTickShare(i.role)) return "refused";
  if (i.wantShared) {
    if (i.isShared) return "unchanged";
    return i.lead ? "share" : "request";
  }
  // Unsharing never waits: it only narrows access.
  return i.isShared ? "unshare" : "withdraw";
}

/**
 * BL-FILE-ACCESS part 2a (design §5.2; owner, 2026-12-09: "Yes, leads
 * open it") — who opens a protected file: admins and a super admin, the
 * pricing role, the opportunity's team leads, and the people named on
 * it. Partners never do. An unprotected file is the team's as before.
 */
export function mayOpenProtected(i: { role: string | null; isSuperadmin: boolean; isLead: boolean; isNamed: boolean }): boolean {
  if (i.role === "partner") return false;
  return i.isSuperadmin || i.role === "admin" || i.role === "pricing" || i.isLead || i.isNamed;
}
