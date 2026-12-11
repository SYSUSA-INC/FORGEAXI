/**
 * BL-STAB-5 — contracting officer Q&A in the format it was released:
 * spreadsheet rows, Word tables and CSV are read as tables (a Question
 * column and an Answer column); marked lines ("Q1:" / "A1:") still read
 * as before; whichever reads more answers wins.
 */
import { describe, expect, it } from "vitest";
import { csvToQaText, docxHtmlToQaText, looksLikeQaDocument, parseQaTable, readQaPairs } from "@/lib/solicitation-qa-logic";
import { extractQaText } from "@/lib/qa-extract";

describe("BL-STAB-5 — Q&A as a table", () => {
  it("reads a spreadsheet's rows under a Question / Government Response header", () => {
    const text = [
      "=== Sheet: Q&A ===",
      "No.\tRFP Reference\tQuestion\tGovernment Response",
      "1\tL.5.2\tAre resumes required for all key personnel?\tOnly the program manager and the technical lead.",
      "2\tM.3\tIs past performance rated?\t",
      "3\tC.4\tMay we propose remote work?\tYes, up to 50 percent.",
    ].join("\n");
    expect(parseQaTable(text)).toEqual([
      { ordinal: 1, question: "Are resumes required for all key personnel?", answer: "Only the program manager and the technical lead." },
      { ordinal: 2, question: "May we propose remote work?", answer: "Yes, up to 50 percent." },
    ]);
  });

  it("starts again at each sheet and ignores rows before a header", () => {
    const text = [
      "=== Sheet: Cover ===",
      "Solicitation\tW912-26-R-0001",
      "=== Sheet: Round 1 ===",
      "Vendor Question\tAnswer",
      "Is there an incumbent?\tYes.",
      "=== Sheet: Notes ===",
      "Some\tnote",
    ].join("\n");
    expect(parseQaTable(text).map((p) => p.answer)).toEqual(["Yes."]);
  });

  it("reads a Word table kept as rows", () => {
    const html =
      "<p>Questions and Answers, Amendment 0002</p>" +
      "<table><tr><td><p><strong>#</strong></p></td><td><p>Question</p></td><td><p>Response</p></td></tr>" +
      "<tr><td><p>1</p></td><td><p>Does the page limit</p><p>include the cover?</p></td><td><p>No &amp; tabs are excluded.</p></td></tr>" +
      "<tr><td><p>2</p></td><td><p>Is a site visit planned?</p></td><td><p>Yes, on 12&nbsp;January.</p></td></tr></table>";
    const text = docxHtmlToQaText(html);
    expect(text.split("\n")[0]).toBe("Questions and Answers, Amendment 0002");
    expect(readQaPairs(text)).toEqual([
      { ordinal: 1, question: "Does the page limit include the cover?", answer: "No & tabs are excluded." },
      { ordinal: 2, question: "Is a site visit planned?", answer: "Yes, on 12 January." },
    ]);
  });

  it("reads CSV, with quoted cells holding commas, quotes and line breaks", () => {
    const csv = 'Question,Answer\n"Is the CLIN structure, as posted, final?","Yes. See ""Attachment J-2""."\n"Can the\nTechnical Volume use 10-point type?",No.\n';
    expect(readQaPairs(csvToQaText(csv))).toEqual([
      { ordinal: 1, question: "Is the CLIN structure, as posted, final?", answer: 'Yes. See "Attachment J-2".' },
      { ordinal: 2, question: "Can the Technical Volume use 10-point type?", answer: "No." },
    ]);
  });

  it("keeps the marked-line reader for Q:/A: text, and counts a table toward a Q&A document", () => {
    const lines = "Q1: Is there a page limit?\nA1: 25 pages.\nQ2: Is a draft due?\nA2: No.";
    expect(readQaPairs(lines).map((p) => p.answer)).toEqual(["25 pages.", "No."]);
    expect(looksLikeQaDocument("attachment-3.xlsx", "Question\tAnswer\nA?\tB.\nC?\tD.")).toBe(true);
  });
});

describe("BL-STAB-5 — reading the file", () => {
  it("an Excel file: each row one line, a cell's line breaks folded", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Industry Questions");
    ws.addRow(["Item", "Question", "Government Answer"]);
    ws.addRow([1, "Will the Government\naccept electronic signatures?", "Yes.\nSee L.3."]);
    const bytes = new Uint8Array(await wb.xlsx.writeBuffer());
    const text = await extractQaText(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "QA.xlsx");
    expect(readQaPairs(text)).toEqual([
      { ordinal: 1, question: "Will the Government accept electronic signatures?", answer: "Yes. See L.3." },
    ]);
  });

  it("a CSV file, which the general reader does not read", async () => {
    const bytes = new TextEncoder().encode("Question,Response\nIs a bond required?,No.\n");
    expect(readQaPairs(await extractQaText(bytes, "text/csv", "qa.csv"))).toEqual([
      { ordinal: 1, question: "Is a bond required?", answer: "No." },
    ]);
  });
});
