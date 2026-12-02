import { describe, expect, it } from "vitest";
import {
  buildQuestionSet,
  CAPABILITY_BATCH_SIZE,
  CAPABILITY_REFS_MAX,
  capabilityBatches,
  capabilityBuildCost,
  uncoveredRequirements,
  carryOverAnswers,
  draftedQuestionSchema,
  parseVersionOf,
  STANDING_QUESTIONS,
  type CapabilityAnswer,
} from "@/lib/capability-matrix-types";

const drafted = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    text: `Can we deliver item ${i + 1}?`,
    refs: [`C.${i + 1}`, "X.9"],
    kind: "shall" as const,
    area: "Technical",
  }));
const known = ["C.1", "C.2", "C.3", "C.4", "C.5"].map((ref) => ({ kind: "shall" as const, text: `Requirement ${ref}`, ref }));
const answer = (value: CapabilityAnswer["value"]): CapabilityAnswer => ({
  value,
  evidence: "",
  partnerCompanyId: null,
  updatedAt: "2026-10-25T00:00:00Z",
  updatedByUserId: "u1",
});

describe("buildQuestionSet", () => {
  it("puts the standing questions first, numbers drafted ones, and drops invented refs", () => {
    const qs = buildQuestionSet(drafted(3), known);
    expect(qs.slice(0, STANDING_QUESTIONS.length).every((q) => q.kind === "standing" && q.refs.length === 0)).toBe(true);
    const q1 = qs[STANDING_QUESTIONS.length]!;
    expect(q1.id).toBe("q1");
    expect(q1.refs).toEqual(["C.1"]);
  });

  it("BL-STAB-13c — de-duplicates by text and keeps every row: no ceiling of 20", () => {
    const many = [...drafted(65), ...drafted(2)];
    const qs = buildQuestionSet(many, known).filter((q) => q.kind !== "standing");
    expect(qs.length).toBe(65);
    expect(new Set(qs.map((q) => q.text)).size).toBe(65);
    expect(qs.map((q) => q.id)).toEqual(qs.map((_, i) => `q${i + 1}`));
  });

  it("BL-STAB-13c — two batches saying the same thing make one row citing both, at the stronger kind", () => {
    const qs = buildQuestionSet(
      [
        { text: "ServiceNow administrators with CSA certification", refs: ["C.1"], kind: "should", area: "Staffing" },
        { text: "Monthly status reports", refs: ["C.3"], kind: "may", area: "Reporting" },
        { text: "ServiceNow administrators, with CSA certification.", refs: ["C.2"], kind: "shall", area: "staffing" },
        { text: "Cleared help-desk staff on site", refs: ["C.4"], kind: "shall", area: "STAFFING" },
      ],
      known,
    ).filter((q) => q.kind !== "standing");
    expect(qs.map((q) => q.text)).toEqual(["ServiceNow administrators with CSA certification", "Cleared help-desk staff on site", "Monthly status reports"]);
    expect(qs[0]).toMatchObject({ id: "q1", refs: ["C.1", "C.2"], kind: "shall", area: "Staffing" });
    // Areas that differ only in case are one area, and its rows sit together.
    expect(qs.map((q) => q.area)).toEqual(["Staffing", "Staffing", "Reporting"]);
  });

  it("BL-STAB-13 — an answer over the limits is trimmed, not thrown away", () => {
    // What a long solicitation produces: dozens of lines, one citing every requirement, a long area label, a stray stub.
    const manyRefs = Array.from({ length: 30 }, (_, i) => `C.${i + 1}`);
    const answer = {
      questions: [
        { text: "Can we staff every labor category the PWS names, at the stated clearance levels?", refs: [...manyRefs, "C.1"], kind: "shall" as const, area: "Staffing, key personnel and clearance requirements across all task areas" },
        { text: "Yes?", refs: [], kind: "may" as const, area: "" },
        { text: `Can we ${"deliver the platform ".repeat(40)}?`, refs: ["C.2"], kind: "should" as const, area: " " },
        ...drafted(40),
      ],
    };
    const parsed = draftedQuestionSchema.safeParse(answer);
    expect(parsed.success).toBe(true);
    const allKnown = manyRefs.map((ref) => ({ kind: "shall" as const, text: `Requirement ${ref}`, ref }));
    const qs = buildQuestionSet(parsed.data!.questions, allKnown).filter((q) => q.kind !== "standing");
    expect(qs.length).toBe(42);
    expect(qs[0]!.refs).toHaveLength(CAPABILITY_REFS_MAX);
    expect(new Set(qs[0]!.refs).size).toBe(CAPABILITY_REFS_MAX);
    expect(qs[0]!.area.length).toBeLessThanOrEqual(40);
    expect(qs.some((q) => q.text === "Yes?")).toBe(false);
    expect(qs[1]!.text.length).toBeLessThanOrEqual(400);
    expect(qs[1]!.area).toBe("General");
  });

  it("still refuses an answer with no lines, or a kind it does not know", () => {
    expect(draftedQuestionSchema.safeParse({ questions: [] }).success).toBe(false);
    expect(draftedQuestionSchema.safeParse({ questions: [{ text: "Can we do the work?", refs: [], kind: "must", area: "Technical" }] }).success).toBe(false);
  });

  it("drops a drafted question that repeats a standing one", () => {
    const qs = buildQuestionSet([{ text: STANDING_QUESTIONS[0]!.text, refs: [], kind: "may", area: "Position" }], known);
    expect(qs.length).toBe(STANDING_QUESTIONS.length);
  });
});

describe("carryOverAnswers", () => {
  it("keeps standing answers by id and drafted answers by text, through a renumbering", () => {
    const prev = buildQuestionSet(drafted(3), known);
    const prevAnswers = { s1: answer("have_proven"), q2: answer("partial"), q3: answer("gap_none") };
    // Rebuild drops item 1, so former q2 becomes q1 and q3 becomes q2.
    const next = buildQuestionSet(drafted(3).slice(1), known);
    const carried = carryOverAnswers(prev, prevAnswers, next);
    expect(carried.s1?.value).toBe("have_proven");
    expect(carried.q1?.value).toBe("partial");
    expect(carried.q2?.value).toBe("gap_none");
    expect(Object.keys(carried).length).toBe(3);
  });
});

describe("BL-STAB-13c — batches, cost and coverage", () => {
  const reqs = (n: number) => Array.from({ length: n }, (_, i) => ({ ref: `R.${i + 1}`, text: `Requirement ${i + 1}`, kind: "shall" as const }));

  it("reads every requirement, in order, 40 at a time", () => {
    const batches = capabilityBatches(reqs(95));
    expect(batches.map((b) => b.length)).toEqual([CAPABILITY_BATCH_SIZE, CAPABILITY_BATCH_SIZE, 15]);
    expect(batches.flat().map((r) => r.ref)).toEqual(reqs(95).map((r) => r.ref));
    expect(capabilityBatches([])).toEqual([]);
  });

  it("costs one AI request per batch, and one when only the notice text is read", () => {
    expect([0, 1, 40, 41, 100, 200, 400].map(capabilityBuildCost)).toEqual([1, 1, 1, 2, 3, 5, 10]);
  });

  it("names the requirements no row cites", () => {
    const left = uncoveredRequirements(reqs(5), [{ refs: ["R.1", "R.2"] }, { refs: [] }, { refs: ["R.4"] }]);
    expect(left.map((r) => r.ref)).toEqual(["R.3", "R.5"]);
  });
});

describe("carryOverAnswers by requirement", () => {
  it("BL-STAB-13c — keeps an answer when the row is reworded but covers the same requirements", () => {
    const prev = buildQuestionSet([{ text: "Can we migrate the ITSM workflows?", refs: ["C.2", "C.1"], kind: "shall", area: "Technical" }, { text: "Can we staff the help desk?", refs: ["C.3"], kind: "shall", area: "Staffing" }], known);
    const next = buildQuestionSet([{ text: "Migration of the ITSM workflows", refs: ["C.1", "C.2"], kind: "shall", area: "Technical" }, { text: "Help desk staffing and reporting", refs: ["C.3", "C.4"], kind: "shall", area: "Staffing" }], known);
    const carried = carryOverAnswers(prev, { q1: answer("have_proven"), q2: answer("partial") }, next);
    expect(carried.q1?.value).toBe("have_proven");
    // A row that now covers more is a different row: its answer is not assumed.
    expect(carried.q2).toBeUndefined();
  });

  it("does not guess between two earlier rows over the same requirements", () => {
    const prev = buildQuestionSet([{ text: "First wording of it", refs: ["C.1"], kind: "shall", area: "Technical" }, { text: "Second wording of it", refs: ["C.1"], kind: "shall", area: "Technical" }], known);
    const next = buildQuestionSet([{ text: "A third wording of it", refs: ["C.1"], kind: "shall", area: "Technical" }], known);
    expect(carryOverAnswers(prev, { q1: answer("have_proven"), q2: answer("gap_none") }, next)).toEqual({});
  });
});

describe("parseVersionOf", () => {
  it("changes when the requirement refs change and not when their order does", () => {
    const a = parseVersionOf({ primarySolicitationId: "sol", requirements: [{ kind: "shall", text: "", ref: "A" }, { kind: "may", text: "", ref: "B" }] });
    const b = parseVersionOf({ primarySolicitationId: "sol", requirements: [{ kind: "may", text: "", ref: "B" }, { kind: "shall", text: "", ref: "A" }] });
    const c = parseVersionOf({ primarySolicitationId: "sol", requirements: [{ kind: "shall", text: "", ref: "A" }] });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

describe("BL-STAB-13d — carry-over of what else is kept per row", () => {
  it("moves any per-row value by the same rule as our answers", () => {
    const prev = buildQuestionSet(drafted(3), known);
    const next = buildQuestionSet(drafted(3).slice(1), known);
    expect(carryOverAnswers(prev, { s1: "standing note", q1: "gone with its row", q3: "third" }, next)).toEqual({ s1: "standing note", q2: "third" });
  });
});

describe("BL-STAB-13h — rows added by hand, and the rows missed", () => {
  it("keeps an added row through a rebuild unless the rebuilt set says the same thing", async () => {
    const { keepAddedRows, unansweredRowNumbers } = await import("@/lib/capability-matrix-types");
    const next = buildQuestionSet(drafted(2), known);
    const mine = { id: "u1", text: "A cleared help desk in Norfolk", refs: [], kind: "shall" as const, area: "Staffing", added: true };
    const same = { ...mine, id: "u2", text: next.at(-1)!.text.toUpperCase() };
    const kept = keepAddedRows([...next, mine, same], next);
    expect(kept.map((q) => q.id)).toEqual([...next.map((q) => q.id), "u1"]);
    expect(unansweredRowNumbers([{ id: "a" }, { id: "b" }, { id: "c" }], { b: {} })).toEqual([1, 3]);
  });
});


describe("BL-STAB-13i — each row keeps the requirements it covers", () => {
  // Three requirements share a section, one has no section at all: a section reference cannot tell them apart.
  const list = [
    { kind: "shall" as const, ref: "SOW Section 3.1", text: "Each developer holds an interim Top Secret clearance." },
    { kind: "shall" as const, ref: "SOW Section 3.1", text: "Each developer meets the DCWF System Developer role." },
    { kind: "should" as const, ref: "SOW Section 4.2", text: "Developers complete annual cybersecurity training." },
    { kind: "shall" as const, ref: "", text: "A statement confirming each developer's clearance eligibility." },
  ];
  const rows = () =>
    buildQuestionSet(
      [
        { text: "Developers hold an interim Top Secret clearance", refs: ["R1"], kind: "shall", area: "Security" },
        { text: "Developers meet the DCWF role and keep their training current", refs: ["[R2]", "r3", "R99"], kind: "shall", area: "Security" },
        { text: "Statement of clearance eligibility in the proposal", refs: ["R4"], kind: "shall", area: "Security" },
      ],
      list,
    ).filter((q) => q.kind !== "standing");

  it("gives every row its sections, all of them, and the text behind each", () => {
    const [a, b, c] = rows();
    expect(a!.refs).toEqual(["SOW Section 3.1"]);
    expect(a!.sources).toEqual([{ ref: "SOW Section 3.1", kind: "shall", text: list[0]!.text }]);
    // Two requirements in two sections: both sections are listed; an invented number is dropped.
    expect(b!.refs).toEqual(["SOW Section 3.1", "SOW Section 4.2"]);
    expect(b!.sources!.map((s) => s.text)).toEqual([list[1]!.text, list[2]!.text]);
    // The solicitation gave this requirement no section: no reference to show, but its text is kept.
    expect(c!.refs).toEqual([]);
    expect(c!.sources).toEqual([{ ref: "", kind: "shall", text: list[3]!.text }]);
  });

  it("counts coverage requirement by requirement, so a shared or missing section hides nothing", () => {
    expect(uncoveredRequirements(list, rows())).toEqual([]);
    const two = rows().slice(0, 1);
    expect(uncoveredRequirements(list, two).map((r) => r.text)).toEqual([list[1]!.text, list[2]!.text, list[3]!.text]);
    // A matrix built before keeps the old check, by section.
    expect(uncoveredRequirements(list, [{ refs: ["SOW Section 3.1"] }]).map((r) => r.ref)).toEqual(["SOW Section 4.2", ""]);
  });

  it("still accepts a citation written as the section: it stands for every requirement under it", () => {
    const [q] = buildQuestionSet([{ text: "Cleared and qualified developers", refs: ["sow section 3.1"], kind: "shall", area: "Security" }], list).filter((x) => x.kind !== "standing");
    expect(q!.sources!.map((s) => s.text)).toEqual([list[0]!.text, list[1]!.text]);
  });

  it("two rows saying the same thing become one that keeps both sets of requirements", () => {
    const [q] = buildQuestionSet(
      [
        { text: "Cleared developers", refs: ["R1"], kind: "should", area: "Security" },
        { text: "Cleared developers.", refs: ["R3", "R1"], kind: "shall", area: "Security" },
      ],
      list,
    ).filter((x) => x.kind !== "standing");
    expect(q!.refs).toEqual(["SOW Section 3.1", "SOW Section 4.2"]);
    expect(q!.sources).toHaveLength(2);
  });
});
