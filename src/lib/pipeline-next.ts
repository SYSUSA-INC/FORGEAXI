import type { OpportunityStage } from "@/db/schema";
import { canonicalStage } from "@/lib/opportunity-types";
import { daysPastDue, isExpired } from "@/lib/opportunity-expired";
import { normalizeSourceUrl, samNoticeUrl, sourceHost, sourceLabel } from "@/lib/opportunity-source";

/**
 * BL-PIPELINE-FLOW (owner, 2026-12-03, decision 2: "Next step on every
 * stage") — the button beside each opportunity listed on the Pipeline
 * page, and the stage it moves the opportunity to. Submitted has no
 * move: its outcome is recorded on the opportunity (won, lost or no
 * bid), so its button opens it. Closed stages have none.
 */
export type PipelineNextStep =
  | { kind: "move"; to: OpportunityStage; label: string }
  | { kind: "open"; label: string }
  | null;

const NEXT: Partial<Record<OpportunityStage, { to: OpportunityStage; label: string }>> = {
  identified: { to: "sources_sought", label: "Move to Evaluate" },
  sources_sought: { to: "qualification", label: "Move to Qualify" },
  qualification: { to: "capture", label: "Move to Capture" },
  capture: { to: "pre_proposal", label: "Move to Develop" },
  pre_proposal: { to: "submitted", label: "Mark submitted" },
};

export function pipelineNextStep(stage: OpportunityStage): PipelineNextStep {
  const s = canonicalStage(stage);
  if (s === "submitted") return { kind: "open", label: "Record outcome" };
  const n = NEXT[s];
  return n ? { kind: "move", ...n } : null;
}

/**
 * The label a row carries in its new stage just after a move (owner,
 * 2026-12-03: "the opportunity label shows 'Moved to Evaluate'"; it is
 * listed "under the phase where the opportunity is").
 */
const MOVED: Partial<Record<OpportunityStage, string>> = {
  sources_sought: "Moved to Evaluate",
  qualification: "Moved to Qualify",
  capture: "Moved to Capture",
  pre_proposal: "Moved to Develop",
  submitted: "Marked submitted",
};

export function movedLabel(stage: OpportunityStage): string | null {
  return MOVED[canonicalStage(stage)] ?? null;
}

/** How many opportunities each stage lists beside the funnel (decision 3: "First 5, then 'See all'"). */
export const PIPELINE_STAGE_LIST_SIZE = 5;

export type PipelineListRow = {
  id: string;
  title: string;
  agency: string;
  stage: OpportunityStage;
  responseDueDate: string | null;
  createdAt: Date;
  /** BL-PIPELINE-COLUMNS — where it came from (`opportunity.source`), its link and SAM.gov notice. */
  source?: string;
  sourceUrl?: string;
  noticeId?: string;
  /** The issue (release) date, ISO, or null. */
  releaseDate?: string | null;
  /** The name (or email) of the person who created it, for one entered by hand. */
  createdByName?: string | null;
};

/**
 * BL-PIPELINE-COLUMNS (owner, 2026-12-04): "Source is where we got it
 * from- if it came from Scout, then we put where Scout found it (SAM.gov,
 * or other portal name with link to that portal). it it was manually
 * created then we have teh name of the person who" — "yes you understood
 * what i meant". The Source column's words and link: the portal's name
 * linked to the notice (SAM.gov; for a portal, its address's host when
 * kept, e.g. "bidnetdirect.com"); "Uploaded document"; or, entered by
 * hand, the name of the person who created it. Pure.
 */
const NAMED_BY_HOST = new Set(["portal_email", "portal_login", "state", "local", "commercial", "gwac"]);

export function pipelineSource(r: Pick<PipelineListRow, "source" | "sourceUrl" | "noticeId" | "createdByName">): { label: string; href: string | null; title: string } {
  const source = r.source || "manual";
  const url = normalizeSourceUrl(r.sourceUrl) || (source === "samgov" ? samNoticeUrl(r.noticeId ?? "") : "");
  if (source === "manual") {
    const who = (r.createdByName ?? "").trim();
    return { label: who || "Entered by hand", href: url || null, title: who ? `Entered by hand by ${who}` : "Entered by hand" };
  }
  const host = url ? sourceHost(url) : "";
  const label = NAMED_BY_HOST.has(source) && host ? host : sourceLabel(source);
  return { label, href: url || null, title: url ? `${sourceLabel(source)}: open the notice` : sourceLabel(source) };
}

/**
 * The first rows of each stage: soonest due first (no date last), then
 * newest. An opportunity just added from Scout or just moved (`pins`)
 * leads its stage so the person sees where it landed.
 *
 * BL-PIPELINE-EXPIRED (owner, 2026-12-09: "any expired opportunities
 * should be moved down … the ones with the fewest days left until the
 * due date at the top") — an expired row (`isExpired`) comes after every
 * live one, the most recently passed first. The caller leaves out the
 * ones hidden after 7 days (`isHiddenExpired`).
 */
export function firstPerStage(rows: PipelineListRow[], pins: (string | null)[], size = PIPELINE_STAGE_LIST_SIZE, now: Date = new Date()): Map<OpportunityStage, PipelineListRow[]> {
  const pinned = new Set(pins.filter((p): p is string => !!p));
  const expired = new Set(rows.filter((r) => isExpired(r, now)).map((r) => r.id));
  const sorted = [...rows].sort((a, b) => {
    if (pinned.has(a.id) !== pinned.has(b.id)) return pinned.has(a.id) ? -1 : 1;
    if (expired.has(a.id) !== expired.has(b.id)) return expired.has(a.id) ? 1 : -1;
    if (expired.has(a.id)) {
      const diff = (daysPastDue(a.responseDueDate, now) ?? 0) - (daysPastDue(b.responseDueDate, now) ?? 0);
      if (diff !== 0) return diff;
      return b.createdAt.getTime() - a.createdAt.getTime();
    }
    const ad = a.responseDueDate ? Date.parse(a.responseDueDate) : NaN;
    const bd = b.responseDueDate ? Date.parse(b.responseDueDate) : NaN;
    const aHas = !Number.isNaN(ad);
    const bHas = !Number.isNaN(bd);
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (aHas && bHas && ad !== bd) return ad - bd;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
  const out = new Map<OpportunityStage, PipelineListRow[]>();
  for (const r of sorted) {
    const key = canonicalStage(r.stage);
    const list = out.get(key) ?? [];
    if (list.length < size) {
      list.push(r);
      out.set(key, list);
    }
  }
  return out;
}
