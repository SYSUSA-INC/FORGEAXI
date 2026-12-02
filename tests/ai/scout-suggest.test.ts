/**
 * BL-SCOUT-WHY part 2 — the counting behind Scout's settings suggestions.
 */
import { describe, expect, it } from "vitest";
import { scoutSuggestions, suggestionKey, type DecidedFind, type SuggestionSettings } from "@/lib/scout-suggest";

const base: SuggestionSettings = { extraNaics: [], companyNaics: [], focusAgencies: [], socio: null, since: null, declined: [] };
let n = 0;
function find(p: Partial<DecidedFind>): DecidedFind {
  n += 1;
  return { id: `f${n}`, status: "dismissed", dismissReason: null, naicsCode: "", agency: "", setAside: "", decidedAt: new Date(Date.UTC(2026, 11, 1, 0, n)), ...p };
}
const times = (k: number, p: Partial<DecidedFind>) => Array.from({ length: k }, () => find(p));

describe("scoutSuggestions", () => {
  it("suggests nothing below three repeats", () => {
    expect(scoutSuggestions(times(2, { dismissReason: "naics_not_ours", naicsCode: "541512" }), base)).toEqual([]);
  });

  it("suggests a code set aside three times for its NAICS, and says where the code sits", () => {
    const out = scoutSuggestions(times(3, { dismissReason: "naics_not_ours", naicsCode: "541512" }), { ...base, extraNaics: ["541512 Computer systems design"] });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ key: "naics:541512", dimension: "naics", value: "541512", count: 3, added: 0, place: "scout_codes" });
    expect(scoutSuggestions(times(3, { dismissReason: "naics_not_ours", naicsCode: "541512" }), { ...base, companyNaics: ["541512"] })[0]!.place).toBe("company_codes");
    expect(scoutSuggestions(times(3, { dismissReason: "naics_not_ours", naicsCode: "541512" }), base)[0]!.place).toBe("none");
  });

  it("counts only the reason that matches the setting, and every reason of a find", () => {
    const finds = times(3, { dismissReason: "agency,naics_not_ours", naicsCode: "541512", agency: "DEPT OF DEFENSE · DEPT OF THE ARMY" });
    const other = times(3, { dismissReason: "not_our_work", naicsCode: "541519", agency: "DEPT OF ENERGY" });
    const out = scoutSuggestions([...finds, ...other], { ...base, focusAgencies: ["Army"] });
    expect(out.map((s) => s.key).sort()).toEqual(["agency:dept of defense · dept of the army", "naics:541512"]);
    expect(out.find((s) => s.dimension === "agency")).toMatchObject({ place: "focus_agency", setting: "Army" });
  });

  it("does not suggest when as many finds with the same value were added to the pipeline", () => {
    const set = times(3, { dismissReason: "agency", agency: "GSA" });
    expect(scoutSuggestions([...set, ...times(3, { status: "imported", agency: "GSA" })], base)).toEqual([]);
    expect(scoutSuggestions([...set, ...times(2, { status: "imported", agency: "GSA" })], base)[0]).toMatchObject({ count: 3, added: 2 });
  });

  it("reads the set-aside against the company profile, and ignores unrestricted notices", () => {
    const sb = times(3, { dismissReason: "set_aside", setAside: "8(a) Set-Aside (FAR 19.8)" });
    const socio = { sba8a: true, smallBusiness: true, sdb: false, wosb: false, sdvosb: false, hubzone: false };
    expect(scoutSuggestions(sb, { ...base, socio })[0]!.place).toBe("says_eligible");
    expect(scoutSuggestions(sb, { ...base, socio: { ...socio, sba8a: false } })[0]!.place).toBe("not_eligible");
    expect(scoutSuggestions(times(3, { dismissReason: "set_aside", setAside: "Unrestricted" }), base)).toEqual([]);
  });

  it("ignores finds still waiting, set aside before reasons existed, or before a learning reset", () => {
    expect(scoutSuggestions(times(3, { status: "new", dismissReason: "agency", agency: "GSA" }), base)).toEqual([]);
    expect(scoutSuggestions(times(3, { dismissReason: null, agency: "GSA" }), base)).toEqual([]);
    const set = times(3, { dismissReason: "agency", agency: "GSA" });
    expect(scoutSuggestions(set, { ...base, since: new Date(Date.UTC(2027, 0, 1)) })).toEqual([]);
  });

  it("keeps a declined suggestion quiet until three more repeats", () => {
    const key = suggestionKey("agency", "GSA");
    expect(key).toBe("agency:gsa");
    const declined = [{ key, count: 3 }];
    expect(scoutSuggestions(times(5, { dismissReason: "agency", agency: "GSA" }), { ...base, declined })).toEqual([]);
    expect(scoutSuggestions(times(6, { dismissReason: "agency", agency: "GSA" }), { ...base, declined })[0]!.count).toBe(6);
  });

  it("puts the most repeated first", () => {
    const out = scoutSuggestions([...times(3, { dismissReason: "agency", agency: "GSA" }), ...times(4, { dismissReason: "naics_not_ours", naicsCode: "236220" })], base);
    expect(out.map((s) => s.key)).toEqual(["naics:236220", "agency:gsa"]);
  });
});
