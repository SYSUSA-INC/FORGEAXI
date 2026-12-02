/**
 * BL-SCOUT-WHY part 2 — when the same reason for "Not for us" repeats for
 * the same NAICS code, agency or set-aside, Scout SUGGESTS a settings
 * change. This file only counts; it changes nothing (owner, 2026-12-02:
 * "suggest", never apply).
 *
 * Pure: no database, no network, no AI. It reads the finds already decided
 * and the settings as they are, and says, for each code, agency or
 * set-aside that was set aside for its matching reason at least
 * `threshold` times, how often, how often a find with the same value was
 * added to the pipeline instead, and where that value sits in today's
 * settings (so the screen can say what change, if any, would follow).
 *
 * Each reason of a find counts (a find can carry several): a find set
 * aside as "NAICS code is not really ours" and "Agency or customer we do
 * not pursue" counts once towards its code and once towards its agency.
 */
import { setAsideEligibility, type SocioEconomic } from "@/lib/pwin-model";
import { focusAgencyOf, naicsCodeOf } from "@/lib/scout-logic";
import { scoutDismissReasons } from "@/lib/scout-reasons";

export type SuggestionDimension = "naics" | "agency" | "set_aside";

/** The reason that, repeated, points at each kind of setting. */
export const SUGGESTION_REASON: Record<SuggestionDimension, string> = {
  naics: "naics_not_ours",
  agency: "agency",
  set_aside: "set_aside",
};

/** Proposed to the owner 2026-12-02: three times for the same value. */
export const SUGGESTION_THRESHOLD = 3;

export type DecidedFind = {
  id: string;
  status: string;
  dismissReason: string | null;
  naicsCode: string;
  agency: string;
  setAside: string;
  decidedAt: Date | null;
};

export type SuggestionSettings = {
  /** The Scout page's own NAICS codes. */
  extraNaics: readonly string[];
  /** The company's primary code and listed codes (Settings → Company). */
  companyNaics: readonly string[];
  focusAgencies: readonly string[];
  socio: SocioEconomic | null;
  /** Outcomes at or before this are not read (Scout's learning reset). */
  since: Date | null;
  /** Suggestions the admin said "No thanks" to, with the count at that moment. */
  declined: readonly { key: string; count: number }[];
};

/**
 * Where the value sits in today's settings:
 *   scout_codes      a code on the Scout page's own list;
 *   company_codes    a code on the company's list (Settings → Company);
 *   focus_agency     the agency is one of the focus agencies;
 *   says_eligible    the company profile says it qualifies for this set-aside;
 *   not_eligible     FORGE already knows it does not (such finds rank lower);
 *   none             no setting holds it today.
 */
export type SuggestionPlace = "scout_codes" | "company_codes" | "focus_agency" | "says_eligible" | "not_eligible" | "none";

export type ScoutSuggestion = {
  key: string;
  dimension: SuggestionDimension;
  /** The code, the agency as SAM.gov names it, or the set-aside as written on the notice. */
  value: string;
  /** The focus agency entry it matched, for place "focus_agency". */
  setting: string | null;
  place: SuggestionPlace;
  /** Finds set aside for the matching reason. */
  count: number;
  /** Finds with the same value added to the pipeline in the same period. */
  added: number;
  findIds: string[];
  lastAt: Date | null;
};

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

function valueOf(dimension: SuggestionDimension, f: DecidedFind): string {
  if (dimension === "naics") return naicsCodeOf(f.naicsCode);
  if (dimension === "agency") return squash(f.agency);
  const s = squash(f.setAside);
  return /unrestricted|full and open|^none$|^n\/a$/i.test(s) ? "" : s;
}

export function suggestionKey(dimension: SuggestionDimension, value: string): string {
  return `${dimension}:${value.toLowerCase()}`;
}

function placeOf(dimension: SuggestionDimension, value: string, s: SuggestionSettings): { place: SuggestionPlace; setting: string | null } {
  if (dimension === "naics") {
    if (s.extraNaics.map(naicsCodeOf).includes(value)) return { place: "scout_codes", setting: value };
    if (s.companyNaics.map(naicsCodeOf).includes(value)) return { place: "company_codes", setting: value };
    return { place: "none", setting: null };
  }
  if (dimension === "agency") {
    const f = focusAgencyOf(value, s.focusAgencies);
    return f ? { place: "focus_agency", setting: f } : { place: "none", setting: null };
  }
  const e = setAsideEligibility(value, s.socio);
  return { place: e === true ? "says_eligible" : e === false ? "not_eligible" : "none", setting: null };
}

/**
 * The suggestions due now, most repeated first. A value is suggested when
 * its finds were set aside for the matching reason at least `threshold`
 * times, more often than finds with the same value were added to the
 * pipeline, and not since declined (a declined suggestion comes back only
 * after `threshold` more repeats).
 */
export function scoutSuggestions(finds: readonly DecidedFind[], settings: SuggestionSettings, threshold = SUGGESTION_THRESHOLD): ScoutSuggestion[] {
  const tally = new Map<string, ScoutSuggestion>();
  const added = new Map<string, number>();
  const inWindow = (f: DecidedFind) => !settings.since || (f.decidedAt !== null && f.decidedAt > settings.since);
  for (const f of finds) {
    if (!inWindow(f)) continue;
    const dims = Object.keys(SUGGESTION_REASON) as SuggestionDimension[];
    if (f.status === "imported") {
      for (const d of dims) {
        const v = valueOf(d, f);
        if (v) added.set(suggestionKey(d, v), (added.get(suggestionKey(d, v)) ?? 0) + 1);
      }
      continue;
    }
    if (f.status !== "dismissed") continue;
    const reasons = new Set(scoutDismissReasons(f.dismissReason).map((r) => r.key));
    for (const d of dims) {
      if (!reasons.has(SUGGESTION_REASON[d])) continue;
      const v = valueOf(d, f);
      if (!v) continue;
      const key = suggestionKey(d, v);
      const t = tally.get(key) ?? { key, dimension: d, value: v, setting: null, place: "none" as SuggestionPlace, count: 0, added: 0, findIds: [], lastAt: null };
      t.count += 1;
      t.findIds.push(f.id);
      if (f.decidedAt && (!t.lastAt || f.decidedAt > t.lastAt)) t.lastAt = f.decidedAt;
      tally.set(key, t);
    }
  }
  const declined = new Map(settings.declined.map((d) => [d.key, d.count]));
  const out: ScoutSuggestion[] = [];
  for (const t of tally.values()) {
    t.added = added.get(t.key) ?? 0;
    if (t.count < threshold || t.count <= t.added) continue;
    const before = declined.get(t.key);
    if (before !== undefined && t.count < before + threshold) continue;
    out.push({ ...t, ...placeOf(t.dimension, t.value, settings) });
  }
  return out.sort((a, b) => b.count - a.count || (b.lastAt?.getTime() ?? 0) - (a.lastAt?.getTime() ?? 0) || a.key.localeCompare(b.key));
}
