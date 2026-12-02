/**
 * BL-SCOUT-WHY part 2 — the counting behind Scout's settings suggestions.
 */
import { describe, expect, it } from "vitest";
import { SUGGESTION_THRESHOLD, scoutSuggestions, suggestionKey, type DecidedFind, type SuggestionSettings } from "@/lib/scout-suggest";

const base: SuggestionSettings = { extraNaics: [], companyNaics: [], focusAgencies: [], socio: null, since: null, declined: [] };
let n = 0;
function find(p: Partial<DecidedFind>): DecidedFind {
  n += 1;
  return { id: `f${n}`, status: "dismissed", dismissReason: null, naicsCode: "", agency: "", setAside: "", decidedAt: new Date(Date.UTC(2026, 11, 1, 0, n)), ...p };
}
/** The rules below at 3 repeats; the default is checked on its own. */
const sugg = (f: DecidedFind[], s: SuggestionSettings) => scoutSuggestions(f, s, 3);
const times = (k: number, p: Partial<DecidedFind>) => Array.from({ length: k }, () => find(p));

describe("scoutSuggestions", () => {
  it("waits for 5 repeats by default (owner, 2026-12-02)", () => {
    expect(SUGGESTION_THRESHOLD).toBe(5);
    expect(scoutSuggestions(times(4, { dismissReason: "agency", agency: "GSA" }), base)).toEqual([]);
    expect(scoutSuggestions(times(5, { dismissReason: "agency", agency: "GSA" }), base)[0]!.count).toBe(5);
  });

  it("suggests nothing below the threshold", () => {
    expect(sugg(times(2, { dismissReason: "naics_not_ours", naicsCode: "541512" }), base)).toEqual([]);
  });

  it("suggests a code set aside three times for its NAICS, and says where the code sits", () => {
    const out = sugg(times(3, { dismissReason: "naics_not_ours", naicsCode: "541512" }), { ...base, extraNaics: ["541512 Computer systems design"] });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ key: "naics:541512", dimension: "naics", value: "541512", count: 3, added: 0, place: "scout_codes" });
    expect(sugg(times(3, { dismissReason: "naics_not_ours", naicsCode: "541512" }), { ...base, companyNaics: ["541512"] })[0]!.place).toBe("company_codes");
    expect(sugg(times(3, { dismissReason: "naics_not_ours", naicsCode: "541512" }), base)[0]!.place).toBe("none");
  });

  it("counts only the reason that matches the setting, and every reason of a find", () => {
    const finds = times(3, { dismissReason: "agency,naics_not_ours", naicsCode: "541512", agency: "DEPT OF DEFENSE · DEPT OF THE ARMY" });
    const other = times(3, { dismissReason: "not_our_work", naicsCode: "541519", agency: "DEPT OF ENERGY" });
    const out = sugg([...finds, ...other], { ...base, focusAgencies: ["Army"] });
    expect(out.map((s) => s.key).sort()).toEqual(["agency:dept of defense · dept of the army", "naics:541512"]);
    expect(out.find((s) => s.dimension === "agency")).toMatchObject({ place: "focus_agency", setting: "Army" });
  });

  it("does not suggest when as many finds with the same value were added to the pipeline", () => {
    const set = times(3, { dismissReason: "agency", agency: "GSA" });
    expect(sugg([...set, ...times(3, { status: "imported", agency: "GSA" })], base)).toEqual([]);
    expect(sugg([...set, ...times(2, { status: "imported", agency: "GSA" })], base)[0]).toMatchObject({ count: 3, added: 2 });
  });

  it("reads the set-aside against the company profile, and ignores unrestricted notices", () => {
    const sb = times(3, { dismissReason: "set_aside", setAside: "8(a) Set-Aside (FAR 19.8)" });
    const socio = { sba8a: true, smallBusiness: true, sdb: false, wosb: false, sdvosb: false, hubzone: false };
    expect(sugg(sb, { ...base, socio })[0]!.place).toBe("says_eligible");
    expect(sugg(sb, { ...base, socio: { ...socio, sba8a: false } })[0]!.place).toBe("not_eligible");
    expect(sugg(times(3, { dismissReason: "set_aside", setAside: "Unrestricted" }), base)).toEqual([]);
  });

  it("ignores finds still waiting, set aside before reasons existed, or before a learning reset", () => {
    expect(sugg(times(3, { status: "new", dismissReason: "agency", agency: "GSA" }), base)).toEqual([]);
    expect(sugg(times(3, { dismissReason: null, agency: "GSA" }), base)).toEqual([]);
    const set = times(3, { dismissReason: "agency", agency: "GSA" });
    expect(sugg(set, { ...base, since: new Date(Date.UTC(2027, 0, 1)) })).toEqual([]);
  });

  it("keeps a declined suggestion quiet until three more repeats", () => {
    const key = suggestionKey("agency", "GSA");
    expect(key).toBe("agency:gsa");
    const declined = [{ key, count: 3 }];
    expect(sugg(times(5, { dismissReason: "agency", agency: "GSA" }), { ...base, declined })).toEqual([]);
    expect(sugg(times(6, { dismissReason: "agency", agency: "GSA" }), { ...base, declined })[0]!.count).toBe(6);
  });

  it("puts the most repeated first", () => {
    const out = sugg([...times(3, { dismissReason: "agency", agency: "GSA" }), ...times(4, { dismissReason: "naics_not_ours", naicsCode: "236220" })], base);
    expect(out.map((s) => s.key)).toEqual(["naics:236220", "agency:gsa"]);
  });
});
