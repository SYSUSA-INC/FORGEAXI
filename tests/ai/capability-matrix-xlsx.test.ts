/**
 * BL-STAB-13e — the capability matrix as a workbook: the cells of both
 * sheets (pure), and the written file read back with exceljs.
 */
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { capabilityWorkbookBytes, capabilityWorkbookFileName, capabilityWorkbookModel, type CapabilityWorkbookInput } from "@/lib/capability-matrix-xlsx";

const ours = (value: string, evidence = "", percent: number | null = null) => ({ value, evidence, percent, partnerCompanyId: null, updatedAt: "", updatedByUserId: "u" }) as never;
const input: CapabilityWorkbookInput = {
  opportunityTitle: "ServiceNow staff augmentation",
  agency: "Dept of the Navy",
  companyName: "Acme Federal",
  exportedAt: new Date("2026-12-02T10:00:00Z"),
  questions: [
    { id: "s2", text: "The clearances the work needs", refs: [], kind: "standing", area: "Security" },
    { id: "q1", text: "Operate a 24x7 SOC", refs: ["C.3.1", "C.9"], kind: "shall", area: "Security" },
    { id: "q2", text: "ITSM administration", refs: ["C.4.1"], kind: "should", area: "Technical" },
  ],
  answers: { s2: ours("have_proven", "FCL since 2019"), q2: ours("partial", "", 40) },
  rowComments: { q1: "Ask Alpha for CPARS" },
  partners: [
    { name: "Alpha", answers: { q1: { answer: "yes", percent: null, evidence: "=HYPERLINK(\"http://x\")", updatedAt: "" }, q2: { answer: "partial", percent: 70, evidence: "", updatedAt: "" } }, enteredBy: { q2: { userId: "u", name: "Lee", at: "2026-12-01T09:00:00Z" } } },
    { name: "Beta", answers: {}, enteredBy: {} },
  ],
  requirements: [
    { ref: "C.3.1", kind: "shall", text: "The contractor shall operate a SOC." },
    { ref: "C.4.1", kind: "should", text: "The contractor should administer ITSM." },
    { ref: "C.7", kind: "may", text: "The contractor may propose automation." },
  ],
};

describe("BL-STAB-13e — capability matrix workbook", () => {
  it("lays the matrix out by area, one column per company, with the comments", () => {
    const m = capabilityWorkbookModel(input);
    expect(m.title).toBe("Capability matrix: ServiceNow staff augmentation");
    expect(m.subtitle).toBe("Dept of the Navy · Exported 2026-12-02 from ForgeAXI");
    expect(m.matrix.header).toEqual(["Required capability", "Weight", "Acme Federal", "Alpha", "Beta", "Comments"]);
    expect(m.matrix.lines).toEqual([
      { heading: "Security" },
      { cells: ["The clearances the work needs", "Standing", "Yes, proven\nFCL since 2019", "", "", ""] },
      { cells: ["Operate a 24x7 SOC", "Required", "", "Yes\n=HYPERLINK(\"http://x\")", "", "Ask Alpha for CPARS"] },
      { heading: "Technical" },
      { cells: ["ITSM administration", "Expected", "Partial, 40%", "Partial, 70%\n(entered by Lee, 2026-12-01)", "", ""] },
    ]);
  });

  it("lists the requirements behind each row, and those in no row", () => {
    const m = capabilityWorkbookModel(input);
    expect(m.references.lines).toEqual([
      { heading: "Security" },
      { cells: ["The clearances the work needs", "", "", "A standing capability, on every opportunity's matrix; it cites no requirement."] },
      { cells: ["Operate a 24x7 SOC", "C.3.1", "shall", "The contractor shall operate a SOC."] },
      { cells: ["", "C.9", "", "No longer among the solicitation's parsed requirements."] },
      { heading: "Technical" },
      { cells: ["ITSM administration", "C.4.1", "should", "The contractor should administer ITSM."] },
      { heading: "Requirements in no row" },
      { cells: ["", "C.7", "may", "The contractor may propose automation."] },
    ]);
  });

  it("writes a workbook Excel can read, with a partner's text as text and never a formula", async () => {
    const bytes = await capabilityWorkbookBytes(capabilityWorkbookModel(input));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes.buffer as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Capability matrix", "Requirements"]);
    const ws = wb.worksheets[0]!;
    expect(ws.getRow(4).values).toEqual([undefined, "Required capability", "Weight", "Acme Federal", "Alpha", "Beta", "Comments"]);
    expect(ws.getCell("A5").value).toBe("Security");
    const cell = ws.getCell("D7");
    expect(cell.value).toBe("Yes\n=HYPERLINK(\"http://x\")");
    expect(cell.type).toBe(ExcelJS.ValueType.String);
    expect(wb.worksheets[1]!.getCell("B7").value).toBe("C.3.1");
  });

  it("names the file after the opportunity, safely", () => {
    expect(capabilityWorkbookFileName('RFP "N55/23": IT\r\nsupport')).toBe("Capability matrix - RFP N55 23 IT support.xlsx");
    expect(capabilityWorkbookFileName("  ")).toBe("Capability matrix - opportunity.xlsx");
  });
});
