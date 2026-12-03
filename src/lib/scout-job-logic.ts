/**
 * BL-STAB-15 part 4a — the pure rules of a scout run started as a
 * background job: what the payload carries and what the ribbon says.
 * No database here; unit-tested.
 */
import type { ScoutRunSummary } from "@/lib/scout-logic";

/** search: the bar's Search; backfill: "Search every open notice"; onboarding: Getting started's first run. */
export type ScoutJobMode = "search" | "backfill" | "onboarding";

/** The bar's one-off criteria on a job's payload (strings and numbers only); none uses the saved ones. */
export function scoutJobOptions(criteria: { keywords: string; extraNaics: string; postedDaysBack: number } | undefined): Record<string, string | number> {
  if (!criteria) return {};
  return {
    keywords: String(criteria.keywords ?? "").slice(0, 2000),
    extraNaics: String(criteria.extraNaics ?? "").slice(0, 500),
    postedDaysBack: Number(criteria.postedDaysBack) || 3,
  };
}

function splitTerms(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The criteria a job's payload holds, as the scout reads them; null when it holds none. */
export function scoutJobCriteria(payload: Record<string, unknown>): { keywords: string[]; extraNaics: string[]; postedDaysBack: number } | null {
  if (typeof payload.keywords !== "string" && typeof payload.extraNaics !== "string") return null;
  return {
    keywords: splitTerms(String(payload.keywords ?? "")),
    extraNaics: splitTerms(String(payload.extraNaics ?? "")),
    postedDaysBack: Number(payload.postedDaysBack) || 3,
  };
}

/** The words on the ribbon and under the button when the run is done. */
export function scoutRunMessage(mode: ScoutJobMode, s: Pick<ScoutRunSummary, "found" | "created" | "triaged" | "errors" | "note">): string {
  const note = s.note ? ` ${s.note}` : "";
  if (mode === "backfill") return `Read everything still open in your codes: ${s.found} found, ${s.created} new.${note}`;
  return `Found ${s.found}, ${s.created} new, ${s.triaged} reviewed by the AI${s.errors ? `, ${s.errors} error${s.errors === 1 ? "" : "s"}` : ""}.${note}`;
}
