/**
 * BL-STAB-13e — the capability matrix as an Excel workbook, in the layout
 * of the owner's sample workbooks: rows under area headings, one required
 * capability per row, a column per company, a Comments column; and a
 * second sheet with the solicitation requirements behind each row.
 *
 * `capabilityWorkbookModel` is pure (the cells as plain text, for tests);
 * `capabilityWorkbookBytes` writes them with exceljs. Every value is
 * written as text, never as a formula, whatever a partner typed.
 */
import { answerLabel, uncoveredRequirements, type CapabilityAnswer, type CapabilityQuestion, type CapabilityQuestionKind } from "@/lib/capability-matrix-types";
import type { PartnerAnswer, PartnerAnswerEntry } from "@/lib/partner-invite-logic";

export type WorkbookPartner = { name: string; answers: Record<string, PartnerAnswer>; enteredBy: Record<string, PartnerAnswerEntry> };

export type CapabilityWorkbookInput = {
  opportunityTitle: string;
  agency: string;
  companyName: string;
  exportedAt: Date;
  questions: readonly CapabilityQuestion[];
  answers: Readonly<Record<string, CapabilityAnswer>>;
  rowComments: Readonly<Record<string, string>>;
  partners: readonly WorkbookPartner[];
  requirements: readonly { ref: string; text: string; kind: string }[];
  /** BL-COMPLIANCE-OPP — the compliance matrix's rows; the requirements they cover are not listed as "in no row". */
  complianceItems?: readonly Pick<CapabilityQuestion, "refs" | "sources">[];
};

/** One line of a sheet: an area heading spanning the columns, or a row of cells. */
export type SheetLine = { heading: string } | { cells: string[] };

export type CapabilityWorkbookModel = {
  title: string;
  subtitle: string;
  matrix: { header: string[]; lines: SheetLine[] };
  references: { header: string[]; lines: SheetLine[] };
};

const WEIGHT: Record<CapabilityQuestionKind, string> = { shall: "Required", should: "Expected", may: "Desirable", standing: "Standing" };

/** "Yes, proven" with the comment on the next line; empty when unanswered. */
function ourCell(a: CapabilityAnswer | undefined): string {
  if (!a) return "";
  return [answerLabel(a), a.evidence?.trim() ?? ""].filter(Boolean).join("\n");
}

function partnerCell(a: PartnerAnswer | undefined, by: PartnerAnswerEntry | undefined): string {
  if (!a) return "";
  const label = a.answer === "yes" ? "Yes" : a.answer === "no" ? "No" : `Partial, ${a.percent ?? 50}%`;
  return [label, a.evidence?.trim() ?? "", by ? `(entered by ${by.name}, ${by.at.slice(0, 10)})` : ""].filter(Boolean).join("\n");
}

function byArea(questions: readonly CapabilityQuestion[]): { area: string; questions: CapabilityQuestion[] }[] {
  const out: { area: string; questions: CapabilityQuestion[] }[] = [];
  for (const q of questions) {
    const area = q.area || "General";
    let g = out.find((x) => x.area === area);
    if (!g) out.push((g = { area, questions: [] }));
    g.questions.push(q);
  }
  return out;
}

export function capabilityWorkbookModel(input: CapabilityWorkbookInput): CapabilityWorkbookModel {
  const groups = byArea(input.questions);
  const matrixLines: SheetLine[] = [];
  const refLines: SheetLine[] = [];
  const textByRef = new Map(input.requirements.map((r) => [r.ref, r]));
  for (const g of groups) {
    matrixLines.push({ heading: g.area });
    refLines.push({ heading: g.area });
    for (const q of g.questions) {
      matrixLines.push({ cells: [q.text, WEIGHT[q.kind], ourCell(input.answers[q.id]), ...input.partners.map((p) => partnerCell(p.answers[q.id], p.enteredBy[q.id])), input.rowComments[q.id] ?? ""] });
      if (q.refs.length === 0 && !(q.sources && q.sources.length > 0)) {
        refLines.push({ cells: [q.text, "", "", q.kind === "standing" ? "A standing capability, on every opportunity's matrix; it cites no requirement." : "This row cites no requirement."] });
        continue;
      }
      if (q.sources && q.sources.length > 0) {
        // BL-STAB-13i — the requirements the row itself covers, one line each.
        q.sources.forEach((s, i) => refLines.push({ cells: [i === 0 ? q.text : "", s.ref, s.kind, s.text] }));
        continue;
      }
      q.refs.forEach((ref, i) => {
        const r = textByRef.get(ref);
        refLines.push({ cells: [i === 0 ? q.text : "", ref, r?.kind ?? "", r?.text ?? "No longer among the solicitation's parsed requirements."] });
      });
    }
  }
  // BL-COMPLIANCE-OPP — a requirement on a compliance item of the same Build is not "in no row".
  const left = uncoveredRequirements(input.requirements, [...input.questions, ...(input.complianceItems ?? [])]);
  if (left.length > 0) {
    refLines.push({ heading: "Requirements in no row" });
    for (const r of left) refLines.push({ cells: ["", r.ref, r.kind, r.text] });
  }
  return {
    title: `Capability matrix: ${input.opportunityTitle}`,
    subtitle: [input.agency, `Exported ${input.exportedAt.toISOString().slice(0, 10)} from ForgeAXI`].filter(Boolean).join(" · "),
    matrix: { header: ["Required capability", "Weight", input.companyName || "Our company", ...input.partners.map((p) => p.name), "Comments"], lines: matrixLines },
    references: { header: ["Required capability", "Reference", "Kind", "Requirement in the solicitation"], lines: refLines },
  };
}

/** The download's file name: the opportunity's title, made safe. */
export function capabilityWorkbookFileName(title: string): string {
  const safe = title.replace(/[^\w\- ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `Capability matrix - ${safe || "opportunity"}.xlsx`;
}

type Cell = { value: unknown; font?: object; alignment?: object };
type Row = { getCell: (i: number) => Cell; font?: object; alignment?: object };
type Sheet = { addRow: (values: unknown[]) => Row; mergeCells: (a: number, b: number, c: number, d: number) => void; columns: { width?: number }[]; rowCount: number; views: object[] };

function writeSheet(ws: Sheet, title: string, subtitle: string, sheet: { header: string[]; lines: SheetLine[] }, widths: number[]) {
  const n = sheet.header.length;
  ws.columns = widths.map((width) => ({ width }));
  ws.addRow([title]).font = { bold: true, size: 14 };
  ws.mergeCells(1, 1, 1, n);
  ws.addRow([subtitle]);
  ws.mergeCells(2, 1, 2, n);
  ws.addRow([]);
  const head = ws.addRow(sheet.header);
  head.font = { bold: true };
  head.alignment = { vertical: "top", wrapText: true };
  ws.views = [{ state: "frozen", ySplit: 4 }];
  for (const line of sheet.lines) {
    if ("heading" in line) {
      ws.addRow([line.heading]).font = { bold: true };
      ws.mergeCells(ws.rowCount, 1, ws.rowCount, n);
    } else {
      // String() and an explicit text value: nothing a partner typed is ever a formula.
      ws.addRow(line.cells.map((c) => String(c))).alignment = { vertical: "top", wrapText: true };
    }
  }
}

export async function capabilityWorkbookBytes(model: CapabilityWorkbookModel): Promise<Uint8Array> {
  const ExcelJS = (await import("exceljs")) as unknown as { Workbook: new () => { creator: string; addWorksheet: (name: string) => Sheet; xlsx: { writeBuffer: () => Promise<ArrayBuffer> } } };
  const wb = new ExcelJS.Workbook();
  wb.creator = "ForgeAXI";
  const companies = model.matrix.header.length - 3;
  writeSheet(wb.addWorksheet("Capability matrix"), model.title, model.subtitle, model.matrix, [60, 12, ...Array.from({ length: companies }, () => 32), 40]);
  writeSheet(wb.addWorksheet("Requirements"), model.title, model.subtitle, model.references, [60, 14, 10, 90]);
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
