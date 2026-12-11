/**
 * BL-STAB-3c — the AI check of an unsure file label, pure parts: which
 * labels are checked, and an answer is kept only when the line it quotes
 * is in the file.
 */
import { describe, expect, it } from "vitest";
import { buildFileLabelPrompt, LABEL_CHECK_MAX_CHARS, needsLabelCheck, validateFileLabelCheck } from "@/lib/file-label-ai-logic";
import { classifySolicitationFile, type FileClassification } from "@/lib/solicitation-file-classify";

const TEXT = "ATTACHMENT 3\nHelp desk staffing and hours\n1. Scope. The contractor shall operate the help desk.";
const RULES: FileClassification = { label: "j_attachment", confidence: 0.5, basis: "rules", evidence: [], amendmentNumber: "", weak: true };

describe("needsLabelCheck", () => {
  it("checks an unsure rule-based label whose text was read, and nothing else", () => {
    expect(needsLabelCheck({ label: "other", weak: true, basis: "rules", note: "" })).toBe(true);
    expect(needsLabelCheck({ label: "other", weak: false, basis: "rules", note: "" })).toBe(false);
    expect(needsLabelCheck({ label: "other", weak: true, basis: "ai", note: "" })).toBe(false);
    expect(needsLabelCheck({ label: "other", weak: true, basis: "rules", note: "An image: labelled from its name only." })).toBe(false);
  });

  it("never sends what may be a pricing sheet or a form: those labels and spreadsheets are not checked", () => {
    expect(needsLabelCheck({ label: "pricing", weak: true, basis: "rules", note: "" })).toBe(false);
    expect(needsLabelCheck({ label: "form", weak: true, basis: "rules", note: "" })).toBe(false);
    expect(needsLabelCheck({ label: "other", weak: true, basis: "rules", note: "", format: "xlsx" })).toBe(false);
  });

  it("a name and a text that disagree make the label unsure", () => {
    const c = classifySolicitationFile({ fileName: "Attachment 3.txt", text: TEXT });
    expect(needsLabelCheck({ ...c, note: "" })).toBe(true);
  });
});

describe("buildFileLabelPrompt", () => {
  it("sends the name, the rules' label and the start of the text only", () => {
    const p = buildFileLabelPrompt({ fileName: "Attachment 3.pdf", text: `${TEXT}\n${"x".repeat(LABEL_CHECK_MAX_CHARS)}TAIL`, ruleLabel: "j_attachment" });
    expect(p.system).toContain("pws: PWS");
    expect(p.messages[0]!.content).toContain("File name: Attachment 3.pdf");
    expect(p.messages[0]!.content).toContain("The rules read it as: j_attachment");
    expect(p.messages[0]!.content).not.toContain("TAIL");
  });
});

describe("validateFileLabelCheck", () => {
  it("keeps an answer whose quote is in the file, as an AI-based label with that line as evidence", () => {
    const out = validateFileLabelCheck({ label: "pws", confidence: 0.9, quote: "help desk  staffing and hours", amendmentNumber: "" }, TEXT, RULES);
    expect(out).toEqual({ label: "pws", confidence: 0.9, basis: "ai", evidence: [{ from: "text", quote: "help desk staffing and hours" }], amendmentNumber: "", weak: false });
  });

  it("drops an answer whose quote is not in the file", () => {
    expect(validateFileLabelCheck({ label: "pws", confidence: 0.9, quote: "Statement of Objectives", amendmentNumber: "" }, TEXT, RULES)).toBeNull();
    expect(validateFileLabelCheck({ label: "pws", confidence: 0.9, quote: "", amendmentNumber: "" }, TEXT, RULES)).toBeNull();
  });

  it("an unsure answer stays unsure, and confidence is kept within bounds", () => {
    expect(validateFileLabelCheck({ label: "pws", confidence: 0.4, quote: "Help desk staffing and hours", amendmentNumber: "" }, TEXT, RULES)).toMatchObject({ confidence: 0.4, weak: true });
    expect(validateFileLabelCheck({ label: "pws", confidence: 7, quote: "Help desk staffing and hours", amendmentNumber: "" }, TEXT, RULES)?.confidence).toBe(0.95);
  });

  it("an amendment keeps the rules' number, else takes the AI's only when the text states it", () => {
    const sf30 = "AMENDMENT OF SOLICITATION\nThis amendment 0004 extends the due date.";
    const q = { label: "amendment" as const, confidence: 0.8, quote: "AMENDMENT OF SOLICITATION" };
    expect(validateFileLabelCheck({ ...q, amendmentNumber: "0004" }, sf30, RULES)?.amendmentNumber).toBe("0004");
    expect(validateFileLabelCheck({ ...q, amendmentNumber: "0009" }, sf30, RULES)?.amendmentNumber).toBe("");
    expect(validateFileLabelCheck({ ...q, amendmentNumber: "0004" }, sf30, { ...RULES, amendmentNumber: "0003" })?.amendmentNumber).toBe("0003");
    expect(validateFileLabelCheck({ label: "pws", confidence: 0.8, quote: "AMENDMENT OF SOLICITATION", amendmentNumber: "0004" }, sf30, RULES)?.amendmentNumber).toBe("");
  });
});
