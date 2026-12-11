/**
 * BL-COMPLIANCE-OPP — the compliance matrix's pure logic: the rows that
 * need no AI (standing, Section L), the AI's items, "every requirement
 * lands once" across the two matrices, what a rebuild keeps, and which
 * suggestions are accepted.
 */
import { describe, expect, it } from "vitest";
import { buildCapabilityQuestionsPrompt } from "@/lib/capability-matrix-prompt";
import { buildQuestionSet, uncoveredRequirements } from "@/lib/capability-matrix-types";
import { buildCapabilitySuggestionsPrompt } from "@/lib/capability-suggestions-prompt";
import {
  acceptComplianceSuggestions,
  alreadyListedCompliance,
  buildComplianceItems,
  carryOverCompliance,
  complianceCounts,
  draftedBuildSchema,
  keepAddedItems,
  suggestFromPriorCompliance,
  type ComplianceAnswer,
  type ComplianceItem,
} from "@/lib/compliance-matrix-types";

const reqs = [
  { kind: "shall" as const, ref: "C.1", text: "The contractor shall operate a 24x7 service desk." },
  { kind: "shall" as const, ref: "L.4", text: "Offerors shall submit a signed SF 1449." },
  { kind: "shall" as const, ref: "L.4", text: "Offerors shall include a small business subcontracting plan." },
  { kind: "shall" as const, ref: "L.6", text: "Proposals are due by 2:00 PM Eastern." },
];
const sectionL = {
  volumes: [{ name: "Volume I Technical", pageLimit: 30, pageLimitText: "30 pages", contents: "Technical approach", quote: "Volume I shall not exceed 30 pages." }],
  formatRules: [{ rule: "12-point Times New Roman, 1-inch margins", quote: "Text shall be 12-point Times New Roman." }],
  submission: [{ rule: "Submit through PIEE by the due date", quote: "Proposals shall be submitted through PIEE." }],
};
const answer = (value: ComplianceAnswer["value"]): ComplianceAnswer => ({ value, note: "", updatedAt: "2026-12-01T00:00:00.000Z", updatedByUserId: "u1" });

describe("BL-COMPLIANCE-OPP — compliance items", () => {
  const questions = buildQuestionSet([{ text: "A 24x7 service desk in operation", refs: ["R1", "R2"], kind: "shall", area: "Delivery" }], reqs);
  const items = buildComplianceItems({
    drafted: [
      { text: "Signed SF 1449 included", refs: ["R2"], kind: "form" },
      { text: "Small business subcontracting plan included", refs: ["R3"], kind: "document" },
      { text: "Submitted by the due date and time", refs: ["R4"], kind: "submission" },
      { text: "An item nothing stands behind", refs: ["R99"], kind: "document" },
    ],
    requirements: reqs,
    sectionL,
    setAside: "SDVOSB",
    questions,
  });

  it("lists the standing rows, then Section L as already read, then the AI's items", () => {
    expect(items.map((i) => [i.id, i.origin, i.kind])).toEqual([
      ["cs1", "standing", "submission"],
      ["cs2", "standing", "eligibility"],
      ["cs3", "standing", "eligibility"],
      ["l1", "section_l", "volume"],
      ["l2", "section_l", "format"],
      ["l3", "section_l", "submission"],
      ["c1", "ai", "document"],
    ]);
    expect(items[3]).toMatchObject({ text: "Volume I Technical: 30 pages; Technical approach", quote: "Volume I shall not exceed 30 pages." });
    expect(items[6]).toMatchObject({ text: "Small business subcontracting plan included", refs: ["L.4"], quote: reqs[2]!.text });
  });

  it("leaves the set-aside row out when the opportunity has no set-aside", () => {
    const none = buildComplianceItems({ drafted: [], requirements: [], sectionL: null, setAside: " ", questions: [] });
    expect(none.map((i) => i.id)).toEqual(["cs1", "cs2"]);
    expect(alreadyListedCompliance({ sectionL, setAside: "" })).toHaveLength(5);
  });

  it("every requirement lands once: a requirement a capability row cites is not cited again, and an item left citing nothing is dropped", () => {
    // R2 was cited by the capability row, so the SF 1449 item has nothing left to stand on.
    expect(items.some((i) => i.text.includes("SF 1449"))).toBe(false);
    // R4 repeats a standing row: the requirement moves onto that row instead of a second one.
    expect(items[0]!.sources).toEqual([{ ref: "L.6", kind: "shall", text: reqs[3]!.text }]);
    expect(uncoveredRequirements(reqs, [...questions, ...items])).toEqual([]);
    expect(uncoveredRequirements(reqs, questions).map((r) => r.text)).toEqual([reqs[2]!.text, reqs[3]!.text]);
  });

  it("with no requirements parsed, the AI's items from the notice text are kept without citations", () => {
    const fromNotice = buildComplianceItems({ drafted: [{ text: "Capability statement of five pages", refs: [], kind: "document" }], requirements: [], sectionL: null, setAside: "", questions: [] });
    expect(fromNotice.map((i) => i.id)).toEqual(["cs1", "cs2", "c1"]);
  });

  it("a rebuild keeps answers by id for standing rows and by wording for the rest, and keeps rows added by hand", () => {
    const added: ComplianceItem = { id: "u1", text: "Bid bond attached", kind: "document", refs: [], quote: "", origin: "ai", added: true };
    const previous = [...items, added];
    const next = keepAddedItems(previous, buildComplianceItems({ drafted: [{ text: "Small business subcontracting plan included", refs: ["R3"], kind: "document" }], requirements: reqs, sectionL: { ...sectionL, volumes: [] }, setAside: "SDVOSB", questions }));
    expect(next.map((i) => i.id)).toEqual(["cs1", "cs2", "cs3", "l1", "l2", "c1", "u1"]);
    const kept = carryOverCompliance(previous, { cs2: answer("can_meet"), l1: answer("can_meet"), l2: answer("cannot_meet"), c1: answer("na"), u1: answer("can_meet") }, next);
    // l1 (the volume) is gone; the format rule was l2 and is now l1.
    expect(Object.fromEntries(Object.entries(kept).map(([k, v]) => [k, v.value]))).toEqual({ cs2: "can_meet", l1: "cannot_meet", c1: "na", u1: "can_meet" });
    expect(complianceCounts(next, kept)).toEqual({ can_meet: 2, cannot_meet: 1, na: 1, open: 3 });
  });
});

describe("BL-COMPLIANCE-OPP — one request, two lists", () => {
  it("a Build answer may carry no compliance list, an empty capability list, or a kind the matrix does not have", () => {
    expect(draftedBuildSchema.parse({ questions: [{ text: "x", refs: [], kind: "shall", area: "A" }] }).compliance).toEqual([]);
    const parsed = draftedBuildSchema.parse({ questions: [], compliance: [{ text: "Signed form", refs: ["R1"], kind: "paperwork" }] });
    expect(parsed.compliance[0]!.kind).toBe("document");
  });

  it("the Build prompt asks for both lists, sends requirements that ask nothing of capability to compliance, and shows what is already listed", () => {
    const p = buildCapabilityQuestionsPrompt({
      opportunity: { title: "T", agency: "", naicsCode: "", setAside: "", placeOfPerformance: "", incumbent: "", description: "" },
      requirements: reqs,
      sectionLSummary: "",
      sectionMSummary: "",
      complianceListed: alreadyListedCompliance({ sectionL, setAside: "" }),
    });
    expect(p.system).toContain('one capability in "questions" or one item in "compliance", never both');
    expect(p.system).toContain("- Volume I Technical: 30 pages; Technical approach");
    expect(p.system).not.toContain("goes in one row for its area");
  });

  it("the suggestions prompt carries the open compliance items", () => {
    const p = buildCapabilitySuggestionsPrompt({
      opportunity: { title: "T", agency: "", naicsCode: "", setAside: "", placeOfPerformance: "", incumbent: "" },
      questions: [],
      complianceItems: [{ id: "cs2", kind: "eligibility", text: "SAM.gov registration active" }],
      pastPerformance: [],
      knowledgeEntries: [],
    });
    expect(p.messages[0]!.content).toContain("- id=cs2 | Eligibility | SAM.gov registration active");
  });

  it("a compliance suggestion is kept only for an open item and only with a source the prompt showed", () => {
    const allowed = new Map([["knowledge:k1", { kind: "knowledge" as const, label: "SAM registration" }]]);
    const out = acceptComplianceSuggestions({
      parsed: [
        { itemId: "cs2", value: "can_meet", reason: "Registration is active through 2027.", sources: ["knowledge:k1", "knowledge:invented"] },
        { itemId: "l1", value: "can_meet", reason: "We always meet page limits.", sources: [] },
        { itemId: "zz", value: "na", reason: "No such item.", sources: ["knowledge:k1"] },
      ],
      items: [{ id: "cs2" }, { id: "l1" }],
      allowed,
      now: "2026-12-11T00:00:00.000Z",
    });
    expect(out).toEqual({ cs2: { value: "can_meet", reason: "Registration is active through 2027.", sources: [{ kind: "knowledge", ref: "knowledge:k1", label: "SAM registration" }], suggestedAt: "2026-12-11T00:00:00.000Z" } });
  });

  it("the SAM.gov row's last answer is suggested from an earlier opportunity; opportunity facts are not", () => {
    const out = suggestFromPriorCompliance({
      items: [{ id: "cs1" }, { id: "cs2" }],
      prior: [{ opportunityId: "o1", title: "Earlier bid", answers: { cs1: answer("can_meet"), cs2: answer("can_meet") } }],
      now: "n",
    });
    expect(Object.keys(out)).toEqual(["cs2"]);
    expect(out.cs2).toMatchObject({ value: "can_meet", sources: [{ kind: "prior", ref: "o1", label: "Earlier bid" }] });
  });
});
