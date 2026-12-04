/**
 * BL-EXTRACT-FIELDS (owner, 2026-12-04: "we will have RFP/RFI/etc. coming
 * in all different formats, so we need to have an ability to extract
 * maximum information to populate the fields we have") — the parts of
 * the read that need no AI, checked on the sample documents in
 * tests/fixtures/extract-fields: cleaning what the AI returns (dates,
 * money, codes, links, the form's set-aside and contract-type choices),
 * filling the fixed-shape fields from the text, and the passages of a
 * long document that are added to the read. The AI's own accuracy on the
 * same documents is measured live by `npm run eval:extract-fields`.
 */
import { describe, expect, it } from "vitest";
import { buildSolicitationExtractPrompt } from "@/lib/ai-prompts";
import {
  backfillDetails,
  contractTypeOf,
  detailSnippets,
  EMPTY_DETAILS,
  isoDayOf,
  moneyOf,
  normalizeDetails,
  setAsideOf,
} from "@/lib/solicitation-details";
import { FIELDS, loadSamples, scoreField, scoreRead } from "../helpers/extract-fields";

const samples = loadSamples();
const sample = (name: string) => samples.find((s) => s.name === name)!;

describe("cleaning what the AI returns", () => {
  it("reads a day from the formats documents use", () => {
    expect(isoDayOf("2026-10-30")).toBe("2026-10-30");
    expect(isoDayOf("09/15/2026")).toBe("2026-09-15");
    expect(isoDayOf("30 OCT 2026")).toBe("2026-10-30");
    expect(isoDayOf("14-MAR-27")).toBe("2027-03-14");
    expect(isoDayOf("December 1, 2026")).toBe("2026-12-01");
    expect(isoDayOf("Nov 12, 2026 09:14 am EST")).toBe("2026-11-12");
    expect(isoDayOf("2026-02-30")).toBe("");
    expect(isoDayOf("TBD")).toBe("");
  });

  it("writes money as the form shows it", () => {
    expect(moneyOf("$45,000,000")).toBe("$45M");
    expect(moneyOf("$1.2 million")).toBe("$1.2M");
    expect(moneyOf("USD 750,000")).toBe("$750K");
    expect(moneyOf("$2.5B")).toBe("$2.5B");
    expect(moneyOf("$1,200")).toBe("$1,200");
    expect(moneyOf("not stated")).toBe("");
  });

  it("maps the document's wording onto the form's choices", () => {
    expect(setAsideOf("100% Total Small Business Set-Aside (FAR 19.502-2)")).toBe("Small Business");
    expect(setAsideOf("Service-Disabled Veteran-Owned Small Business (SDVOSB)")).toBe("SDVOSB");
    expect(setAsideOf("8(a) sole source")).toBe("8(a)");
    expect(setAsideOf("Full and open competition")).toBe("Full & Open");
    // No choice for it: kept as written, so it is not lost.
    expect(setAsideOf("MWBE participation goal 15%")).toBe("MWBE participation goal 15%");
    expect(contractTypeOf("IDIQ with firm-fixed-price and T&M task orders")).toBe("IDIQ");
    expect(contractTypeOf("Professional Services Agreement on a time-and-materials basis")).toBe("T&M");
    expect(contractTypeOf("firm-fixed-price")).toBe("FFP");
    expect(contractTypeOf("Cost-Plus-Fixed-Fee")).toBe("CPFF");
    expect(contractTypeOf("grant agreement")).toBe("Other");
  });

  it("cleans a whole answer, and never keeps 'None' as an incumbent", () => {
    const d = normalizeDetails({
      valueLow: "$45,000,000",
      valueHigh: "$60,000,000",
      releaseDate: "09/15/2026",
      awardDate: "15 February 2027",
      pscCode: "PSC DA01",
      contractType: "Indefinite Delivery/Indefinite Quantity",
      sourceUrl: "See https://sam.gov/opp/8c2f61a9d04b4e7fa3b5c9e1d7f20a64/view.",
      incumbent: "None (new program)",
      placeOfPerformance: "  Fort Belvoir,\n VA ",
    });
    expect(d).toMatchObject({
      valueLow: "$45M",
      valueHigh: "$60M",
      releaseDate: "2026-09-15",
      awardDate: "2027-02-15",
      pscCode: "DA01",
      contractType: "IDIQ",
      sourceUrl: "https://sam.gov/opp/8c2f61a9d04b4e7fa3b5c9e1d7f20a64/view",
      noticeId: "8c2f61a9d04b4e7fa3b5c9e1d7f20a64",
      incumbent: "",
      placeOfPerformance: "Fort Belvoir, VA",
    });
    // A single estimate is both ends; a ceiling alone stays the high end.
    expect(normalizeDetails({ valueLow: "$5M" })).toMatchObject({ valueLow: "$5M", valueHigh: "$5M" });
    expect(normalizeDetails({ valueHigh: "$1,200,000" })).toMatchObject({ valueLow: "", valueHigh: "$1.2M" });
  });
});

describe("filling fixed-shape fields from the text", () => {
  it("finds the NAICS, PSC, SAM.gov link and notice id the AI left empty", () => {
    const { details, naicsCode } = backfillDetails({ ...EMPTY_DETAILS }, { rawText: sample("sam-sources-sought").text });
    expect(naicsCode).toBe("541330");
    expect(details).toMatchObject({
      pscCode: "R425",
      sourceUrl: "https://sam.gov/opp/8c2f61a9d04b4e7fa3b5c9e1d7f20a64/view",
      noticeId: "8c2f61a9d04b4e7fa3b5c9e1d7f20a64",
    });
    const federal = backfillDetails({ ...EMPTY_DETAILS }, { rawText: sample("federal-sf33-rfp").text });
    expect(federal.naicsCode).toBe("541512");
    expect(federal.details.pscCode).toBe("DA01");
  });

  it("takes the release and award dates from the key dates, and never replaces what the AI found", () => {
    const keyDates = [
      { label: "Issue Date", isoDate: "2026-12-01", type: "other" },
      { label: "Amendment 1 issued", isoDate: "2026-12-05", type: "other" },
      { label: "Anticipated Contract Award", isoDate: "2027-03-03", type: "expected_award" },
    ];
    expect(backfillDetails({ ...EMPTY_DETAILS }, { keyDates }).details).toMatchObject({ releaseDate: "2026-12-01", awardDate: "2027-03-03" });
    const found = { ...EMPTY_DETAILS, releaseDate: "2026-11-30", pscCode: "D307" };
    expect(backfillDetails(found, { keyDates, rawText: sample("federal-sf33-rfp").text }).details).toMatchObject({ releaseDate: "2026-11-30", pscCode: "D307" });
  });

  it("invents nothing for a document that states none of it", () => {
    const { details, naicsCode } = backfillDetails({ ...EMPTY_DETAILS }, { rawText: sample("commercial-rfi").text });
    expect(naicsCode).toBe("");
    expect(details).toEqual(EMPTY_DETAILS);
  });
});

describe("a long document's details beyond the excerpt", () => {
  it("adds the passages naming the place of performance and the incumbent, a few thousand characters", () => {
    const long = sample("federal-sf33-rfp-long");
    expect(long.text.length).toBeGreaterThan(120_000);
    const prompt = buildSolicitationExtractPrompt(long.text).messages[0]!.content as string;
    expect(prompt).toContain("Passages from the rest of the document");
    expect(prompt).toContain("National Capital Region");
    expect(prompt).toContain("Keystone Federal Solutions");
    const passages = detailSnippets(long.text, [[0, 40_000]]);
    expect(passages.length).toBeGreaterThan(0);
    expect(passages.reduce((n, p) => n + p.text.length, 0)).toBeLessThan(20_000);
  });

  it("adds nothing to a document read whole", () => {
    const prompt = buildSolicitationExtractPrompt(sample("federal-sf33-rfp").text).messages[0]!.content as string;
    expect(prompt).not.toContain("Passages from the rest of the document");
  });

  it("tells the AI the rules for every field, for any issuer", () => {
    const system = buildSolicitationExtractPrompt("x").system;
    for (const field of ["placeOfPerformance", "incumbent", "valueLow", "valueHigh", "releaseDate", "awardDate", "pscCode", "contractType", "noticeId", "sourceUrl", "description"]) {
      expect(system).toContain(field);
    }
    expect(system).not.toMatch(/not a federal solicitation/i);
    expect(system).toMatch(/state, local/);
  });
});

describe("the per-field scoring", () => {
  it("counts a right value, a correct blank, a miss and an invention", () => {
    expect(scoreField(["Fort Belvoir"], "Fort Belvoir, VA")).toBe("right");
    expect(scoreField("", "")).toBe("empty");
    expect(scoreField("2026-10-30", "")).toBe("missed");
    expect(scoreField("", "SDVOSB")).toBe("invented");
    expect(scoreField("IDIQ", "FFP")).toBe("wrong");
  });

  it("scores a read of the expected answers as all right", () => {
    for (const s of samples) {
      const perfect = Object.fromEntries(FIELDS.map((f) => [f, Array.isArray(s.expected[f]) ? (s.expected[f] as string[]).join(" ") : s.expected[f]]));
      const score = scoreRead(s, perfect);
      expect(Object.values(score).every((o) => o === "right" || o === "empty"), s.name).toBe(true);
    }
  });
});
