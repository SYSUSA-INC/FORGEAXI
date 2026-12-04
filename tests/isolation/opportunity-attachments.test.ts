/**
 * BL-PIPELINE-FLOW part 2 (decision 4) — an opportunity's attachments,
 * against Postgres. Two tenants. Asserts: the list holds the files filed
 * on the opportunity and the companion files under them, and nothing of
 * another opportunity or tenant; the route opens a PDF in the browser,
 * downloads any other file (and a renamed one) as plain bytes, and audits
 * each read; tenant B gets 404 for tenant A's file, through its own
 * opportunity or tenant A's; a file whose bytes are gone reads 410.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";

const session = vi.hoisted(() => ({ userId: "", email: "", organizationId: "" }));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => ({ id: session.userId, email: session.email }),
  requireCurrentOrg: async () => ({ organizationId: session.organizationId, user: { id: session.userId, email: session.email } }),
}));

import { db } from "@/db";
import { auditLogs, opportunities, solicitationDocuments, solicitations } from "@/db/schema";
import { getStorageProvider } from "@/lib/storage";
import { attachmentDisposition, listOpportunityAttachments } from "@/lib/opportunity-attachments";
import { GET } from "@/app/api/opportunities/[id]/attachments/[kind]/[fileId]/route";
import { createTwoTenants, type TenantFixture, type TwoTenantFixture } from "../helpers/fixtures";

const PDF = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n");
const TEXT = new TextEncoder().encode("Section L instructions");

async function store(t: TenantFixture, name: string, bytes: Uint8Array): Promise<string> {
  const key = `org/${t.organizationId}/solicitation/${Math.random().toString(36).slice(2)}/${name}`;
  await getStorageProvider().put({ key, bytes, contentType: "application/octet-stream" });
  return key;
}

async function addFile(t: TenantFixture, opportunityId: string, name: string, bytes: Uint8Array, over: Partial<typeof solicitations.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(solicitations)
    .values({ organizationId: t.organizationId, opportunityId, title: name, fileName: name, fileSize: bytes.byteLength, contentType: "application/pdf", storagePath: await store(t, name, bytes), source: "samgov-watch", ...over })
    .returning({ id: solicitations.id });
  return row!.id;
}

function as(t: TenantFixture) {
  session.userId = t.userId;
  session.email = `${t.userId}@example.com`;
  session.organizationId = t.organizationId;
}

const open = (opportunityId: string, kind: string, fileId: string) => GET(new Request("http://x/"), { params: { id: opportunityId, kind, fileId } });

describe("BL-PIPELINE-FLOW part 2 — an opportunity's attachments", () => {
  let fx: TwoTenantFixture;

  beforeEach(async () => {
    fx = await createTwoTenants("opp-attachments");
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("lists the opportunity's files and companion files, and nothing else", async () => {
    const a = fx.orgA;
    const rfp = await addFile(a, a.opportunityId, "RFP.pdf", PDF);
    await addFile(a, a.opportunityId, "Amendment 0001.pdf", PDF, { parentSolicitationId: rfp, amendmentNumber: "0001", source: "portal-email" });
    await db.insert(solicitationDocuments).values({ organizationId: a.organizationId, solicitationId: rfp, fileName: "Pricing.xlsx", fileSize: TEXT.byteLength, contentType: "application/vnd.ms-excel", storagePath: await store(a, "Pricing.xlsx", TEXT) });
    // A pasted notice with no file is not an attachment.
    await db.insert(solicitations).values({ organizationId: a.organizationId, opportunityId: a.opportunityId, title: "Pasted", source: "gsa-paste" });
    const [other] = await db.insert(opportunities).values({ organizationId: a.organizationId, title: "Other pursuit" }).returning({ id: opportunities.id });
    await addFile(a, other!.id, "Elsewhere.pdf", PDF);
    await addFile(fx.orgB, fx.orgB.opportunityId, "B.pdf", PDF);

    const files = await listOpportunityAttachments({ organizationId: a.organizationId, opportunityId: a.opportunityId });
    expect(files.map((f) => [f.fileName, f.kind, f.origin, f.amendmentNumber])).toEqual([
      ["RFP.pdf", "solicitation", "SAM.gov", ""],
      ["Amendment 0001.pdf", "solicitation", "Email", "0001"],
      ["Pricing.xlsx", "document", "SAM.gov", ""],
    ]);
    // Tenant B, given tenant A's opportunity, sees nothing.
    expect(await listOpportunityAttachments({ organizationId: fx.orgB.organizationId, opportunityId: a.opportunityId })).toEqual([]);
  });

  it("opens a PDF in the browser, downloads anything else, and audits each read", async () => {
    const a = fx.orgA;
    const pdf = await addFile(a, a.opportunityId, "RFP.pdf", PDF);
    const txt = await addFile(a, a.opportunityId, "Notes.txt", TEXT, { contentType: "text/plain" });
    const fake = await addFile(a, a.opportunityId, "Fake.pdf", TEXT);
    as(a);

    const r1 = await open(a.opportunityId, "solicitation", pdf);
    expect(r1.status).toBe(200);
    expect(r1.headers.get("content-type")).toBe("application/pdf");
    expect(r1.headers.get("content-disposition")).toBe('inline; filename="RFP.pdf"');
    expect(r1.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r1.headers.get("cache-control")).toBe("private, no-store");
    expect(new Uint8Array(await r1.arrayBuffer())).toEqual(PDF);

    const r2 = await open(a.opportunityId, "solicitation", txt);
    expect(r2.headers.get("content-type")).toBe("application/octet-stream");
    expect(r2.headers.get("content-disposition")).toBe('attachment; filename="Notes.txt"');

    // A file named .pdf that is not a PDF is not rendered.
    const r3 = await open(a.opportunityId, "solicitation", fake);
    expect(r3.headers.get("content-disposition")).toBe('attachment; filename="Fake.pdf"');

    const reads = await db
      .select({ metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, a.organizationId), eq(auditLogs.action, "opportunity.attachment.read")));
    expect(reads).toHaveLength(3);
    expect(reads.map((r) => (r.metadata as { fileName: string; opened: boolean }).opened).sort()).toEqual([false, false, true]);
  });

  it("refuses another tenant's file with 404, and reads 410 when the bytes are gone", async () => {
    const a = fx.orgA;
    const pdf = await addFile(a, a.opportunityId, "RFP.pdf", PDF);
    as(fx.orgB);
    expect((await open(a.opportunityId, "solicitation", pdf)).status).toBe(404);
    expect((await open(fx.orgB.opportunityId, "solicitation", pdf)).status).toBe(404);
    expect((await open(a.opportunityId, "document", pdf)).status).toBe(404);
    expect((await open(a.opportunityId, "other", pdf)).status).toBe(404);
    const denied = await db.select({ id: auditLogs.id }).from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgB.organizationId), eq(auditLogs.action, "opportunity.attachment.read")));
    expect(denied).toHaveLength(0);

    as(a);
    const [row] = await db.select({ storagePath: solicitations.storagePath }).from(solicitations).where(eq(solicitations.id, pdf));
    await getStorageProvider().delete(row!.storagePath);
    expect((await open(a.opportunityId, "solicitation", pdf)).status).toBe(410);
  });

  it("renders only real PDFs and raster pictures, never SVG", () => {
    expect(attachmentDisposition("a.pdf", PDF).inline).toBe(true);
    expect(attachmentDisposition("a.png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d])).contentType).toBe("image/png");
    expect(attachmentDisposition("a.svg", new TextEncoder().encode("<svg/>"))).toEqual({ inline: false, contentType: "application/octet-stream" });
    expect(attachmentDisposition("a.html", PDF).inline).toBe(false);
  });
});
