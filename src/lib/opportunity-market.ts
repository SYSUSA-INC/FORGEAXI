/**
 * BL-WIN-MAP (owner, 2026-12-05) — the market each opportunity belongs
 * to, and its US state, so the Dashboard can show where a company bids
 * and wins: federal agencies, states, local governments, schools,
 * universities, commercial buyers. Owner's choices: seven markets;
 * filled automatically and editable.
 *
 * Pure: a stored market wins; otherwise a guess from the source
 * (SAM.gov is federal), the agency's name and the place of performance.
 * The guess errs toward Other rather than a wrong market.
 */

export const MARKETS = ["federal", "state", "local", "k12", "higher_ed", "commercial", "other"] as const;
export type Market = (typeof MARKETS)[number];

export const MARKET_LABELS: Record<Market, string> = {
  federal: "Federal",
  state: "State",
  local: "Local",
  k12: "K-12 education",
  higher_ed: "Higher education",
  commercial: "Commercial",
  other: "Other",
};

export function isMarket(v: unknown): v is Market {
  return typeof v === "string" && (MARKETS as readonly string[]).includes(v);
}

/** The 50 states, DC and Puerto Rico. */
export const US_STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon",
  PA: "Pennsylvania", PR: "Puerto Rico", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas",
  UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

export function isStateCode(v: unknown): v is string {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(US_STATES, v);
}

// Longest names first, so "West Virginia" is found before "Virginia".
const BY_NAME = Object.entries(US_STATES).sort((a, b) => b[1].length - a[1].length);

/** A state named in the text: its full name anywhere, or ", XX" / " XX " as a two-letter code at the end of a place. */
export function stateIn(text: string): string {
  const t = ` ${text} `;
  for (const [code, name] of BY_NAME) {
    const re = new RegExp(`\\b${name.replace(/ /g, "\\s+")}\\b`, "i");
    if (re.test(t)) {
      // "Washington, DC" and "Washington Navy Yard" are DC or federal, not the state.
      if (code === "WA" && /washington\s*,?\s*d\.?\s*c\b|navy yard/i.test(t)) continue;
      return code;
    }
  }
  const m = t.match(/,\s*([A-Z]{2})\b(?:\s+\d{5})?\s*$/) ?? t.match(/,\s*([A-Z]{2})\b/);
  return m && isStateCode(m[1]) ? m[1]! : "";
}

const FEDERAL = /\b(department of (defense|the army|the navy|the air force|energy|veterans affairs|homeland security|health and human services|the treasury|justice|state|commerce|labor|agriculture|transportation|education|the interior|housing)|dept\.? of (defense|the army|the navy|the air force|veterans affairs|homeland security)|u\.?s\.? (army|navy|air force|space force|marine corps|coast guard)|federal|nasa|national aeronautics|gsa\b|general services administration|dhs\b|dod\b|disa\b|dla\b|defense logistics|faa\b|nih\b|cdc\b|fda\b|irs\b|ssa\b|social security administration|usda\b|usps\b|veterans affairs|naval|army corps|national institutes|environmental protection agency|small business administration|nara\b|national archives|cisa\b)/i;
const HIGHER_ED = /\b(university|college|community college|state university|institute of technology|board of regents|polytechnic)\b/i;
const K12 = /\b(school district|public schools|unified school|independent school district|isd\b|board of education|county schools|city schools|charter school|k-12|elementary|high school|school board)\b/i;
const LOCAL = /\b(city of|town of|village of|borough of|county|parish|municipal|municipality|township|metropolitan|metro\b|transit authority|port authority|housing authority|water district|utility district|sheriff)\b/i;
const STATE = /\b(state of|commonwealth of|state department|department of (?!defense|the army|the navy|the air force|energy|veterans|homeland|health and human services|the treasury|justice|commerce|labor|agriculture|transportation|education|the interior|housing)|state agency|office of the governor|state police|state university)\b/i;
const COMMERCIAL = /\b(inc\.?|llc|corp\.?|corporation|company|co\.|ltd|plc|holdings|group)\s*$/i;

export type MarketRow = { source?: string | null; agency?: string | null; placeOfPerformance?: string | null };

/** The first guess for an opportunity that has none stored. */
export function guessMarket(r: MarketRow): { market: Market; state: string } {
  const agency = (r.agency ?? "").trim();
  const place = (r.placeOfPerformance ?? "").trim();
  const source = (r.source ?? "").toLowerCase();
  if (source.startsWith("sam") || source === "gsa" || source === "ebuy") return { market: "federal", state: "" };
  if (HIGHER_ED.test(agency)) return { market: "higher_ed", state: stateIn(agency) || stateIn(place) };
  if (K12.test(agency)) return { market: "k12", state: stateIn(agency) || stateIn(place) };
  // "Texas Department of Transportation": a state's own department, not the federal one of the same name.
  const lead = BY_NAME.find(([code, name]) => code !== "DC" && new RegExp(`^(the\\s+)?${name.replace(/ /g, "\\s+")}\\b(?!\\s+(headquarters|navy|national guard))`, "i").test(agency));
  if (lead && !LOCAL.test(agency)) return { market: "state", state: lead[0] };
  if (FEDERAL.test(agency)) return { market: "federal", state: "" };
  if (LOCAL.test(agency)) return { market: "local", state: stateIn(agency) || stateIn(place) };
  const named = stateIn(agency);
  if (STATE.test(agency) || named) return { market: "state", state: named || stateIn(place) };
  if (COMMERCIAL.test(agency)) return { market: "commercial", state: "" };
  return { market: "other", state: stateIn(place) };
}

/** The market and state to show: what is stored, else the guess (a stored market with no state still takes a guessed state). */
export function marketOf(r: MarketRow & { market?: string | null; marketState?: string | null }): { market: Market; state: string; guessed: boolean } {
  const g = guessMarket(r);
  if (isMarket(r.market)) return { market: r.market, state: isStateCode(r.marketState) ? r.marketState! : r.market === "federal" ? "" : g.state, guessed: false };
  return { ...g, guessed: true };
}

/** One buyer's name for grouping: spaces collapsed, an all-capitals name in title case, the office after a "." or "·" dropped. */
export function buyerName(agency: string | null | undefined): string {
  let a = (agency ?? "").split(/\s[·|]\s|\.(?=[A-Z])/)[0]!.replace(/\s+/g, " ").trim();
  if (!a) return "";
  if (a === a.toUpperCase() && /[A-Z]{4,}/.test(a)) {
    a = a.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\b(Of|The|And|For)\b/g, (w) => w.toLowerCase());
  }
  return a;
}
