/**
 * BL-STAB-15 part 3b — a proposal's PDF, Word and crosswalk exports run as
 * background jobs.
 *
 * Two tenants. Asserts: the click checks the compliance gate and refuses
 * at once (queuing nothing) without a reason; a reason from someone who
 * may not override is refused; an admin's override is audited at the
 * click and the job queued; the crosswalk is never gated; "Download as
 * PDF" goes through the Word template when the proposal has one; each
 * render runs for the person who started it and links the ribbon to its
 * download; another tenant cannot start an export on A's proposal.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, backgroundJobs } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; organizationId: string; role: string; isSuperadmin: boolean },
}));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.current!,
  requireCurrentOrg: async () => ({ user: session.current!, organizationId: session.current!.organizationId, isImpersonating: false }),
  getSessionUser: async () => session.current,
}));
const background: (() => Promise<unknown>)[] = [];
vi.mock("@/lib/background", () => ({
  runInBackground: (_label: string, work: () => Promise<unknown>) => void background.push(work),
  backgroundIsDurable: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const gate = vi.hoisted(() => ({ blocked: false }));
vi.mock("@/lib/compliance-gate", () => ({
  getComplianceGateStatus: async () => ({ blocked: gate.blocked, notAddressedCount: gate.blocked ? 2 : 0, partialCount: 0, needsCitationCount: 0, needsCitationSections: [] }),
  complianceGateBlockMessage: () => "Export blocked: 2 requirements are not addressed.",
}));
const render = vi.hoisted(() => ({ pdf: vi.fn(), docx: vi.fn(), docxPdf: vi.fn(), crosswalk: vi.fn(), docxTemplate: false }));
vi.mock("@/lib/proposal-export", async (orig) => ({
  ...(await orig<typeof import("@/lib/proposal-export")>()),
  getProposalExportCapability: async () => ({ hasDocxTemplate: render.docxTemplate, hasHtmlTemplate: !render.docxTemplate, templateName: "T" }),
  renderProposalPdf: (...a: unknown[]) => render.pdf(...a),
  renderProposalDocx: (...a: unknown[]) => render.docx(...a),
  renderProposalDocxAsPdf: (...a: unknown[]) => render.docxPdf(...a),
  renderComplianceCrosswalk: (...a: unknown[]) => render.crosswalk(...a),
}));

import { startProposalExportAction } from "@/app/(app)/proposals/[id]/pdf/export-actions";

async function drain() {
  while (background.length > 0) await background.shift()!();
}

const ok = (renderId: string, contentType = "application/pdf") => ({ ok: true, id: renderId, contentType, provider: "browserless", stubbed: false, byteSize: 20_480, downloadUrl: `/api/proposals/p/pdf/${renderId}`, renderedAt: "" });

describe("BL-STAB-15 part 3b — exports in the background", () => {
  let fx: TwoTenantFixture;
  const jobRow = async (id: string) => (await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id)))[0]!;
  const as = (o: TwoTenantFixture["orgA"], role = "member") => {
    session.current = { id: o.userId, email: "a@example.test", organizationId: o.organizationId, role, isSuperadmin: false };
  };

  beforeEach(async () => {
    fx = await createTwoTenants("ai-bg-export");
    background.length = 0;
    gate.blocked = false;
    render.docxTemplate = false;
    render.pdf.mockReset().mockImplementation(async () => ok("r-pdf"));
    render.docx.mockReset().mockImplementation(async () => ({ ok: true, id: "r-docx", byteSize: 4096, downloadUrl: "/api/proposals/p/pdf/r-docx", renderedAt: "" }));
    render.docxPdf.mockReset().mockImplementation(async () => ({ ...ok("r-dp"), contentType: "pdf" }));
    render.crosswalk.mockReset().mockImplementation(async () => ok("r-cw", "text/html"));
    as(fx.orgA);
  });

  afterEach(async () => {
    session.current = null;
    await fx.cleanup();
  });

  it("renders the PDF as a job for the starter and links the ribbon to the download", async () => {
    const started = await startProposalExportAction(fx.orgA.proposalId, { format: "pdf" });
    if (!started.ok) throw new Error(started.error);
    expect(render.pdf).not.toHaveBeenCalled();
    await drain();
    expect(render.pdf).toHaveBeenCalledWith(fx.orgA.organizationId, { id: fx.orgA.userId, email: expect.any(String) }, fx.orgA.proposalId);
    expect(await jobRow(started.job.id)).toMatchObject({ kind: "proposal_pdf", status: "done", result: { message: "20 KB.", href: "/api/proposals/p/pdf/r-pdf" } });
  });

  it("goes through the Word template when the proposal has one, and renders Word and the crosswalk", async () => {
    render.docxTemplate = true;
    const pdf = await startProposalExportAction(fx.orgA.proposalId, { format: "pdf" });
    const docx = await startProposalExportAction(fx.orgA.proposalId, { format: "docx" });
    const cw = await startProposalExportAction(fx.orgA.proposalId, { format: "crosswalk" });
    if (!pdf.ok || !docx.ok || !cw.ok) throw new Error("not started");
    await drain();
    expect(render.docxPdf).toHaveBeenCalledTimes(1);
    expect(render.pdf).not.toHaveBeenCalled();
    expect((await jobRow(pdf.job.id)).result).toEqual({ message: "20 KB, from your Word template.", href: "/api/proposals/p/pdf/r-dp" });
    expect((await jobRow(docx.job.id)).result).toEqual({ message: "4 KB.", href: "/api/proposals/p/pdf/r-docx" });
    expect((await jobRow(cw.job.id)).result.message).toBe("Stub mode: an HTML file, not a real PDF — 20 KB.");
  });

  it("refuses at the click while the gate blocks; only an admin's written reason passes, and it is audited", async () => {
    gate.blocked = true;
    expect(await startProposalExportAction(fx.orgA.proposalId, { format: "pdf" })).toEqual({ ok: false, error: "Export blocked: 2 requirements are not addressed." });
    const member = await startProposalExportAction(fx.orgA.proposalId, { format: "docx", override: { reason: "Agency confirmed by email" } });
    expect(member).toMatchObject({ ok: false, error: expect.stringMatching(/^Only an org admin or this proposal's manager/) });
    expect(background).toHaveLength(0);

    // The crosswalk is never gated.
    expect((await startProposalExportAction(fx.orgA.proposalId, { format: "crosswalk" })).ok).toBe(true);

    as(fx.orgA, "admin");
    const admin = await startProposalExportAction(fx.orgA.proposalId, { format: "pdf", override: { reason: "Agency confirmed by email" } });
    expect(admin.ok).toBe(true);
    const audits = await db
      .select({ metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "proposal.export.gate_override")));
    expect(audits).toHaveLength(1);
    expect(audits[0]!.metadata).toMatchObject({ format: "pdf", reason: "Agency confirmed by email" });
  });

  it("refuses another tenant's proposal", async () => {
    as(fx.orgB);
    expect(await startProposalExportAction(fx.orgA.proposalId, { format: "crosswalk" })).toEqual({ ok: false, error: "Proposal not found." });
    expect(await startProposalExportAction(fx.orgA.proposalId, { format: "pdf" })).toEqual({ ok: false, error: "Proposal not found." });
    expect(background).toHaveLength(0);
  });
});
