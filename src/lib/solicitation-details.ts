/**
 * BL-EXTRACT-FIELDS — the opportunity details a solicitation states
 * beyond its title, agency, number, NAICS, set-aside and due date: the
 * notice id, link, estimated value, release and award dates, PSC,
 * contract type, place of performance, incumbent and a scope summary.
 *
 * The AI reads them with the front matter; this module cleans what it
 * returned (dates, money, codes, links), maps set-aside and contract
 * type onto the form's choices, and fills the fields that have a fixed
 * shape (NAICS, PSC, SAM.gov link and notice id, issue and award dates)
 * from the text when the AI left them empty. It also finds the passages
 * of a long document the front-matter excerpt leaves out that carry
 * these details (place and period of performance, estimated value,
 * contract type, incumbent), so they can be read at little extra cost.
 *
 * Pure: no DB, no AI; unit-tested on the fixtures in
 * tests/fixtures/extract-fields.
 */

import { CONTRACT_TYPES, SET_ASIDES } from "@/lib/opportunity-types";

export type SolicitationDetails = {
  noticeId: string;
  sourceUrl: string;
  /** As the form takes it: "$2.5M", "$750K", "$1,200". */
  valueLow: string;
  valueHigh: string;
  /** YYYY-MM-DD, or "" when the document doesn't say. */
  releaseDate: string;
  awardDate: string;
  pscCode: string;
  /** One of the form's contract types, or "". */
  contractType: string;
  placeOfPerformance: string;
  incumbent: string;
  description: string;
};

export const EMPTY_DETAILS: SolicitationDetails = {
  noticeId: "", sourceUrl: "", valueLow: "", valueHigh: "", releaseDate: "", awardDate: "",
  pscCode: "", contractType: "", placeOfPerformance: "", incumbent: "", description: "",
};

/** The fields of a stored `extracted_details` value, whatever shape it has. */
export function detailsFrom(value: unknown): SolicitationDetails {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const out = { ...EMPTY_DETAILS };
  for (const k of Object.keys(EMPTY_DETAILS) as (keyof SolicitationDetails)[]) {
    if (typeof v[k] === "string") out[k] = v[k] as string;
  }
  return out;
}

// ── Cleaning what the AI returned ─────────────────────────────────────

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function validDay(y: number, m: number, d: number): string {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return "";
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return "";
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * A day as YYYY-MM-DD from the forms documents use: 2026-03-14,
 * 03/14/2026, 14 March 2026, March 14, 2026, 14-MAR-26. "" otherwise.
 */
export function isoDayOf(raw: string | null | undefined): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return validDay(+m[1]!, +m[2]!, +m[3]!);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  if (m) return validDay(yearOf(m[3]!), +m[1]!, +m[2]!);
  m = s.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})\.?[\s,-]+(\d{2,4})\b/);
  if (m && MONTHS[m[2]!.slice(0, 3).toLowerCase()]) return validDay(yearOf(m[3]!), MONTHS[m[2]!.slice(0, 3).toLowerCase()]!, +m[1]!);
  m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (m && MONTHS[m[1]!.slice(0, 3).toLowerCase()]) return validDay(+m[3]!, MONTHS[m[1]!.slice(0, 3).toLowerCase()]!, +m[2]!);
  return "";
}

function yearOf(y: string): number {
  return y.length === 2 ? 2000 + Number(y) : Number(y);
}

/**
 * A dollar amount as the form shows it: "$2.5M", "$750K", "$1,200".
 * Takes "$2,500,000.00", "2.5 million", "$2.5M", "USD 750,000". "" when
 * there is no amount in it.
 */
export function moneyOf(raw: string | null | undefined): string {
  const s = (raw ?? "").replace(/usd/gi, "").trim();
  const m = s.match(/\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(billion|million|thousand|bn|b|mm|m|k)?\b/i);
  if (!m) return "";
  const n = Number(m[1]!.replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0) return "";
  const unit = (m[2] ?? "").toLowerCase();
  const scale = unit.startsWith("b") ? 1e9 : unit === "million" || unit === "m" || unit === "mm" ? 1e6 : unit === "thousand" || unit === "k" ? 1e3 : 1;
  return formatMoney(n * scale);
}

export function formatMoney(n: number): string {
  const short = (v: number, suffix: string) => `$${Number(v.toFixed(2)).toString()}${suffix}`;
  if (n >= 1e9) return short(n / 1e9, "B");
  if (n >= 1e6) return short(n / 1e6, "M");
  if (n >= 1e4) return short(n / 1e3, "K");
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

/** A six-digit NAICS code from "541512", "NAICS 541512 – Computer Systems Design". */
export function naicsOf(raw: string | null | undefined): string {
  const m = (raw ?? "").match(/\b(\d{6})\b/);
  return m ? m[1]! : "";
}

/** A four-character PSC (product and service code): "D307", "R408", "7030". */
export function pscOf(raw: string | null | undefined): string {
  const m = (raw ?? "").toUpperCase().match(/\b([A-Z]\d{3}|[A-Z]{2}\d{2}|\d{4}|[A-Z]\d[A-Z0-9]{2})\b/);
  return m ? m[1]! : "";
}

/** A web link, kept only when it is an http(s) address. */
export function urlOf(raw: string | null | undefined): string {
  const m = (raw ?? "").match(/https?:\/\/[^\s<>"')\]]+/i);
  return m ? m[0]!.replace(/[.,;:]+$/, "").slice(0, 500) : "";
}

/** A SAM.gov notice id: 32 hexadecimal characters. */
export function noticeIdOf(raw: string | null | undefined): string {
  const m = (raw ?? "").match(/\b([0-9a-f]{32})\b/i);
  return m ? m[1]!.toLowerCase() : "";
}

const CONTRACT_TYPE_WORDS: [RegExp, string][] = [
  [/indefinite[\s-]+deliver|\bidiq\b|\bid\/iq\b|multiple[\s-]+award\s+task|\bmatoc\b|\bsatoc\b/i, "IDIQ"],
  [/blanket\s+purchase|\bbpa\b/i, "BPA"],
  [/time[\s-]+(?:and|&)[\s-]+materials?|\bt\s*&\s*m\b|labor[\s-]+hour/i, "T&M"],
  [/cost[\s-]+plus[\s-]+fixed[\s-]+fee|\bcpff\b/i, "CPFF"],
  [/cost[\s-]+plus[\s-]+incentive|\bcpif\b/i, "CPIF"],
  [/cost[\s-]+plus[\s-]+award|\bcpaf\b/i, "CPAF"],
  [/firm[\s-]+fixed[\s-]+price|\bffp\b|fixed[\s-]+price|lump[\s-]+sum/i, "FFP"],
];

/**
 * The form's contract type for the document's wording. An IDIQ or BPA
 * wins over the pricing of its orders ("an IDIQ with firm-fixed-price
 * task orders" is an IDIQ); a type the form doesn't list is "Other".
 */
export function contractTypeOf(raw: string | null | undefined): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  const exact = CONTRACT_TYPES.find((t) => t && t.toLowerCase() === s.toLowerCase());
  if (exact) return exact;
  for (const [re, type] of CONTRACT_TYPE_WORDS) if (re.test(s)) return type;
  return /not\s+(?:stated|specified)|unknown|n\/a|tbd/i.test(s) ? "" : "Other";
}

const SET_ASIDE_WORDS: [RegExp, string][] = [
  [/service[\s-]+disabled|\bsdvosb\b|\bsdvo\b/i, "SDVOSB"],
  [/women[\s-]+owned|\bwosb\b|\bedwosb\b/i, "WOSB"],
  [/hub[\s-]?zone/i, "HUBZone"],
  [/\b8\s*\(\s*a\s*\)/i, "8(a)"],
  [/sole[\s-]+source|single[\s-]+source/i, "Sole Source"],
  [/full\s+(?:and|&)\s+open|unrestricted|no\s+set[\s-]+aside|not\s+set[\s-]+aside|open\s+competition/i, "Full & Open"],
  [/small[\s-]+business|\bsb\s+set|\btotal\s+sb\b/i, "Small Business"],
];

/**
 * The form's set-aside for the document's wording ("Total Small Business
 * Set-Aside (FAR 19.5)" → "Small Business"). A preference the form has no
 * choice for (a state's MWBE or DBE goal, say) is kept as written, so it
 * is not lost; the form shows it as its own choice.
 */
export function setAsideOf(raw: string | null | undefined): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  const exact = SET_ASIDES.find((t) => t && t.toLowerCase() === s.toLowerCase());
  if (exact) return exact;
  for (const [re, choice] of SET_ASIDE_WORDS) if (re.test(s)) return choice;
  return /not\s+(?:stated|specified)|unknown|n\/a|none/i.test(s) ? "" : s.slice(0, 64);
}

/** "None", "N/A (new requirement)", "Not stated": no incumbent named. */
const NO_INCUMBENT = /^(?:none|n\/a|not\s+(?:stated|applicable|specified|identified)|unknown|no\s+incumbent|new\s+(?:requirement|program|work))\b/i;

/** What the AI returned for the details, as plain strings. */
export type DetailsAnswer = Partial<Record<keyof SolicitationDetails, string | null>>;

/** Clean the AI's details: dates, money, codes, links and choices, each clamped. */
export function normalizeDetails(raw: DetailsAnswer): SolicitationDetails {
  const text = (k: keyof SolicitationDetails, max: number) => (raw[k] ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const valueLow = moneyOf(raw.valueLow);
  // A low figure alone is the estimate: it is also the high end.
  const valueHigh = moneyOf(raw.valueHigh) || valueLow;
  const sourceUrl = urlOf(raw.sourceUrl);
  return {
    noticeId: noticeIdOf(raw.noticeId) || noticeIdOf(sourceUrl),
    sourceUrl,
    valueLow,
    valueHigh,
    releaseDate: isoDayOf(raw.releaseDate),
    awardDate: isoDayOf(raw.awardDate),
    pscCode: pscOf(raw.pscCode),
    contractType: contractTypeOf(raw.contractType),
    placeOfPerformance: text("placeOfPerformance", 256),
    incumbent: NO_INCUMBENT.test(text("incumbent", 256)) ? "" : text("incumbent", 256),
    description: (raw.description ?? "").trim().slice(0, 2000),
  };
}

// ── Filling fixed-shape fields from the text ──────────────────────────

type KeyDateLike = { label: string; isoDate: string | null; type: string };

/** The first match of `re` (with a capture) in the text, or "". */
function find(text: string, re: RegExp): string {
  const m = text.match(re);
  return m ? (m[1] ?? "").trim() : "";
}

/**
 * Fill the fields that have a fixed shape when the AI left them empty:
 * a NAICS code, a PSC, a SAM.gov link and notice id from the text, the
 * release and award dates from the key dates the AI listed. Never
 * replaces what the AI found.
 */
export function backfillDetails(
  details: SolicitationDetails,
  input: { rawText?: string; keyDates?: KeyDateLike[]; naicsCode?: string },
): { details: SolicitationDetails; naicsCode: string } {
  const out = { ...details };
  const text = (input.rawText ?? "").slice(0, 400_000);
  let naicsCode = naicsOf(input.naicsCode);
  if (text) {
    if (!naicsCode) naicsCode = naicsOf(find(text, /\bNAICS(?:\s+(?:code|number))?\s*(?:is|:|#|no\.?)?\s*\(?(\d{6})\b/i));
    if (!out.pscCode) out.pscCode = pscOf(find(text, /\b(?:PSC|product\s+(?:and|&)?\s*service\s+code|product\s+service\s+code|FSC)(?:\s*\((?:PSC|FSC)\))?\s*(?:code)?\s*(?:is|:|#)?\s*([A-Z0-9]{4})\b/i));
    if (!out.sourceUrl) out.sourceUrl = urlOf(find(text, /(https?:\/\/(?:www\.)?sam\.gov\/(?:opp|workspace\/contract\/opp)\/[^\s<>"')\]]+)/i));
    if (!out.noticeId) out.noticeId = noticeIdOf(find(text, /\bnotice\s+id\s*(?::|#|is)?\s*([0-9a-f]{32})\b/i)) || noticeIdOf(out.sourceUrl);
  }
  const dated = (input.keyDates ?? []).filter((d) => d.isoDate);
  if (!out.awardDate) {
    const award = dated.find((d) => d.type === "expected_award" || /\baward\b/i.test(d.label));
    if (award) out.awardDate = isoDayOf(award.isoDate);
  }
  if (!out.releaseDate) {
    const issue = dated.find((d) => /\b(?:issue[ds]?|release[ds]?|posted|publish\w*|date\s+of\s+(?:issuance|solicitation))\b/i.test(d.label) && !/\bamend/i.test(d.label));
    if (issue) out.releaseDate = isoDayOf(issue.isoDate);
  }
  return { details: out, naicsCode };
}

// ── Passages a long document's excerpt leaves out ─────────────────────

/** Phrases that sit next to the details the front-matter excerpt may miss. */
const DETAIL_CUES =
  /place\s+of\s+performance|period\s+of\s+performance|performance\s+location|work\s+(?:will\s+be\s+)?performed\s+at|estimated\s+(?:total\s+)?(?:contract\s+)?value|not[\s-]+to[\s-]+exceed|ceiling\s+(?:price|value)|maximum\s+(?:order|contract)\s+(?:value|amount)|contract\s+type|type\s+of\s+contract|incumbent|current\s+contractor|currently\s+performed\s+by|predecessor\s+contract|anticipated\s+award|award\s+(?:is\s+)?(?:expected|anticipated)/gi;

const SNIPPET_BEFORE = 400;
const SNIPPET_AFTER = 1_100;
const MAX_SNIPPETS = 8;

/**
 * Short passages around the detail cues that lie outside the ranges an
 * excerpt already covers, merged where they overlap: at most
 * MAX_SNIPPETS passages of about 1,500 characters, so a long document's
 * Section B, Section F or statement of work adds a few thousand
 * characters to the read, not the whole text.
 */
export function detailSnippets(rawText: string, covered: [number, number][]): { at: number; text: string }[] {
  const text = rawText ?? "";
  const inside = (i: number) => covered.some(([a, b]) => i >= a && i < b);
  const ranges: [number, number][] = [];
  DETAIL_CUES.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DETAIL_CUES.exec(text)) !== null) {
    if (inside(m.index)) continue;
    const start = Math.max(0, m.index - SNIPPET_BEFORE);
    const end = Math.min(text.length, m.index + SNIPPET_AFTER);
    const last = ranges[ranges.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else {
      if (ranges.length >= MAX_SNIPPETS) break;
      ranges.push([start, end]);
    }
  }
  return ranges.map(([a, b]) => ({ at: a, text: text.slice(a, Math.min(b, a + SNIPPET_BEFORE + SNIPPET_AFTER * 2)) }));
}

/** A stored YYYY-MM-DD as a Date for a date column, or null. */
export function dayOrNull(iso: string): Date | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00Z`) : null;
}
