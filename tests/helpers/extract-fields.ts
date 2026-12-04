/**
 * BL-EXTRACT-FIELDS — the sample documents, the right answer for each of
 * their fields, and the scoring that compares a read with them. Used by
 * the regression test (tests/ai/extract-fields.test.ts) and by the live
 * accuracy run (tests/live/extract-fields.live.ts).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const DIR = path.resolve(__dirname, "../fixtures/extract-fields");

/** Every field the opportunity form is filled with from a document. */
export const FIELDS = [
  "title",
  "agency",
  "solicitationNumber",
  "type",
  "naicsCode",
  "setAside",
  "responseDueDate",
  "noticeId",
  "sourceUrl",
  "valueLow",
  "valueHigh",
  "releaseDate",
  "awardDate",
  "pscCode",
  "contractType",
  "placeOfPerformance",
  "incumbent",
  "description",
] as const;
export type Field = (typeof FIELDS)[number];

/** A list: words the value must contain. "": must be empty. Else: exact. */
export type Expected = Record<Field, string | string[]>;
export type Sample = { name: string; text: string; expected: Expected };

const SHORT = ["federal-sf33-rfp", "va-sf1449-rfq", "sam-sources-sought", "city-water-rfp", "commercial-rfi"];

/** Filler statement-of-work text, numbered so it reads like a real Section C. */
function filler(chars: number): string {
  const out: string[] = [];
  let n = 5;
  while (out.join("\n").length < chars) {
    out.push(
      `C.${n} The contractor shall document each incident in the ticketing system with its category, priority, affected configuration item, the steps taken to diagnose it and the resolution, and shall review open incidents older than five business days with the service owner every week.`,
    );
    n += 1;
  }
  return out.join("\n");
}

/**
 * The SF-33 RFP grown past the front-matter excerpt (about 130,000
 * characters): Sections F and H, which hold the place of performance
 * and the incumbent, now sit beyond the beginning that is read whole.
 */
function longFederal(text: string): string {
  const at = text.indexOf("SECTION F - DELIVERIES");
  return `${text.slice(0, at)}${filler(120_000)}\n\n${text.slice(at)}`;
}

export function loadSamples(): Sample[] {
  const expected = JSON.parse(readFileSync(path.join(DIR, "expected.json"), "utf8")) as Record<string, Expected>;
  const samples: Sample[] = SHORT.map((name) => ({
    name,
    text: readFileSync(path.join(DIR, `${name}.txt`), "utf8"),
    expected: expected[name]!,
  }));
  const federal = samples[0]!;
  samples.push({
    name: "federal-sf33-rfp-long",
    text: longFederal(federal.text),
    expected: { ...federal.expected, placeOfPerformance: ["Fort Belvoir", "National Capital Region"] },
  });
  return samples;
}

export type Outcome = "right" | "missed" | "wrong" | "invented" | "empty";

/** How one field of a read compares with the right answer. */
export function scoreField(expected: string | string[], found: string | null | undefined): Outcome {
  const got = (found ?? "").trim();
  if (Array.isArray(expected)) {
    if (!got) return "missed";
    const lower = got.toLowerCase();
    return expected.every((w) => lower.includes(w.toLowerCase())) ? "right" : "wrong";
  }
  if (expected === "") return got ? "invented" : "empty";
  if (!got) return "missed";
  return got.toLowerCase() === expected.toLowerCase() ? "right" : "wrong";
}

export type Read = Partial<Record<Field, string | null>>;

export function scoreRead(sample: Sample, read: Read): Record<Field, Outcome> {
  return Object.fromEntries(FIELDS.map((f) => [f, scoreField(sample.expected[f], read[f])])) as Record<Field, Outcome>;
}

/** Right or correctly empty, per field across the samples: "5/6". */
export function fieldTable(scores: Record<Field, Outcome>[]): { field: Field; correct: number; total: number; misses: Outcome[] }[] {
  return FIELDS.map((field) => {
    const outs = scores.map((s) => s[field]);
    const correct = outs.filter((o) => o === "right" || o === "empty").length;
    return { field, correct, total: outs.length, misses: outs.filter((o) => o !== "right" && o !== "empty") };
  });
}
