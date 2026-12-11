/**
 * BL-STAB-3c — the AI check of a file label the rules left unsure, pure
 * parts (the call itself is in `file-label-ai.ts`).
 *
 * A file dropped on New Solicitation is labelled by rules first
 * (`solicitation-file-classify.ts`). When the rules are thin, or the name
 * and the text point at different things, the label is `weak`; this asks
 * the AI what the file is from its name and the start of its text, and
 * keeps the answer only when the line it quotes is in the file. The
 * check is free: it is not counted against the company's monthly AI
 * requests (owner, 2026-12-11, decision 19).
 *
 * No database or provider here, so the prompt can be versioned and
 * tested from fixtures.
 */
import { z } from "zod";
import type { AIMessage } from "@/lib/ai";
import { FILE_LABELS, FILE_LABEL_NAMES, WEAK_CONFIDENCE, type FileClassification } from "@/lib/solicitation-file-classify";

/** The start of the file the AI reads: the cover page and the first pages carry what a file is. */
export const LABEL_CHECK_MAX_CHARS = 8_000;
const QUOTE_CHARS = 160;

/**
 * A label worth an AI check: the rules were unsure, and there is text to
 * read. Pricing sheets and forms are never sent to AI (BL-STAB-3 and
 * BL-FILE-ACCESS), so a file the rules lean toward either is not
 * checked, and nor is a spreadsheet (`format`, known on the server).
 */
export function needsLabelCheck(file: Pick<FileClassification, "weak" | "basis" | "label"> & { note: string; format?: string | null }): boolean {
  if (file.label === "pricing" || file.label === "form" || file.format === "xlsx") return false;
  return file.weak && file.basis === "rules" && !file.note;
}

export const fileLabelCheckSchema = z.object({
  label: z.enum(FILE_LABELS).describe("What the file is, one of the listed labels."),
  confidence: z.number().describe("How sure, 0 to 1."),
  quote: z.string().describe("One line copied exactly from the document that shows what it is."),
  amendmentNumber: z.string().describe('For an amendment: its number as the document states it ("0002"); otherwise empty.'),
});
export type FileLabelCheckOutput = z.infer<typeof fileLabelCheckSchema>;

export function buildFileLabelPrompt(input: { fileName: string; text: string; ruleLabel: FileClassification["label"] }): { system: string; messages: AIMessage[] } {
  const labels = FILE_LABELS.map((l) => `- ${l}: ${FILE_LABEL_NAMES[l]}`).join("\n");
  const system = [
    "You sort the files of a U.S. government solicitation package before they are filed.",
    "Say what one file is, choosing exactly one of these labels:",
    labels,
    "base is the solicitation itself (the RFP, RFQ or RFI with its cover form, Sections B to M or their equivalent). amendment is an SF 30 or a notice that changes the solicitation.",
    "qa is the contracting officer's answers to offerors' questions. pws and sow describe the work; cdrl lists the data deliverables; j_attachment is a numbered Section J attachment that is none of those.",
    "rfp is another volume or part of the solicitation that is not its main document. pricing is a price or cost workbook to fill in; form is a form to complete and sign.",
    "Quote one line copied exactly from the document that shows what it is. Give a low confidence when the text does not settle it.",
  ].join("\n");
  const messages: AIMessage[] = [
    {
      role: "user",
      content: `File name: ${input.fileName}\nThe rules read it as: ${input.ruleLabel}\n\n<document>\n${input.text.slice(0, LABEL_CHECK_MAX_CHARS)}\n</document>`,
    },
  ];
  return { system, messages };
}

function squash(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/**
 * The AI's label, as the file's classification, or null when it does not
 * rest on the file (its quote is not in the text the AI was shown). The
 * quote becomes the evidence; the amendment number is the rules' when
 * they found one, else the AI's when the text states it.
 */
export function validateFileLabelCheck(output: FileLabelCheckOutput, text: string, rules: FileClassification): FileClassification | null {
  const shown = text.slice(0, LABEL_CHECK_MAX_CHARS);
  const quote = output.quote.replace(/\s+/g, " ").trim();
  const needle = squash(quote).slice(0, 120);
  if (needle.length < 4 || !squash(shown).includes(needle)) return null;
  const confidence = Math.round(Math.min(0.95, Math.max(0.2, Number.isFinite(output.confidence) ? output.confidence : 0)) * 100) / 100;
  let amendmentNumber = "";
  if (output.label === "amendment") {
    const stated = output.amendmentNumber.trim().slice(0, 64);
    amendmentNumber = rules.amendmentNumber || (stated && squash(shown).includes(squash(stated)) ? stated.toUpperCase() : "");
  }
  return {
    label: output.label,
    confidence,
    basis: "ai",
    evidence: [{ from: "text", quote: quote.length > QUOTE_CHARS ? `${quote.slice(0, QUOTE_CHARS - 1)}…` : quote }],
    amendmentNumber,
    weak: confidence < WEAK_CONFIDENCE,
  };
}
