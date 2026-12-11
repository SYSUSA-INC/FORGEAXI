/**
 * BL-STAB-4b — the order amendments were issued in, so each one is
 * compared with the one before it rather than only with the base
 * solicitation. Pure.
 *
 * Order: by amendment number ("0001" < "2" < "P00003", read as numbers;
 * a letter before the digits is ignored), then by posted date, then by
 * the time it was uploaded. An amendment with no number goes after the
 * numbered ones, by posted date then upload time.
 */

export type AmendmentOrderRow = {
  id: string;
  amendmentNumber: string;
  postedDate: Date | null;
  createdAt: Date;
};

/** The amendment number as a number, or null when it states none. */
export function amendmentSequence(amendmentNumber: string): number | null {
  const digits = /(\d+)/.exec(amendmentNumber || "");
  if (!digits) return null;
  const n = Number(digits[1]);
  return Number.isFinite(n) ? n : null;
}

function time(d: Date | null): number {
  return d ? d.getTime() : Number.POSITIVE_INFINITY;
}

export function orderAmendments<T extends AmendmentOrderRow>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const sa = amendmentSequence(a.amendmentNumber);
    const sb = amendmentSequence(b.amendmentNumber);
    if (sa !== null && sb !== null && sa !== sb) return sa - sb;
    if (sa === null && sb !== null) return 1;
    if (sa !== null && sb === null) return -1;
    const pa = time(a.postedDate);
    const pb = time(b.postedDate);
    if (pa !== pb) return pa < pb ? -1 : 1;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });
}

/**
 * The amendment issued just before `amendmentId` among its siblings,
 * or null when it is the first (it is then compared with the base).
 */
export function previousAmendment<T extends AmendmentOrderRow>(
  siblings: T[],
  amendmentId: string,
): T | null {
  const ordered = orderAmendments(siblings);
  const i = ordered.findIndex((r) => r.id === amendmentId);
  return i > 0 ? ordered[i - 1]! : null;
}
