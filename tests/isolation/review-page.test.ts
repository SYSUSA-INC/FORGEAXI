/**
 * BL-REVIEW-PAGE (owner, 2026-12-04) — the Information Review and
 * Validation page. Asserts: "Open the original" serves an uploaded
 * document's file before it is on an opportunity, audits the read, and
 * refuses another tenant's document; the "n of 18 fields read" count
 * counts only the fields a document can fill.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";

const session = vi.hoisted(() => ({ userId: "", email: "", organizationId: "" }));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => ({ id: session.userId, email: session.email }),
  requireCurrentOrg: async () => ({ organizationId: session.organizationId, user: { id: session.userId, email: session.email } }),
}));

import { db } from "@/db";
import { auditLogs, solicitations } from "@/db/schema";
import { getStorageProvider } from "@/lib/storage";
import { GET } from "@/app/api/solicitations/[id]/file/route";
import { fieldsRead, initialFromDocument, READABLE_FIELDS } from "@/app/(app)/pipeline/review/review-logic";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const PDF = new TextEncoder().encode("%PDF-1.7\nRequest for Proposals CVWA-2026-114\n");

describe("BL-REVIEW-PAGE — open the original before it is in the pipeline (runtime)", () => {
  let fx: TwoTenantFixture;
  const as = (t: TwoTenantFixture["orgA"]) => {
    session.userId = t.userId;
    session.email = "a@example.test";
    session.organizationId = t.organizationId;
  };
  const open = (id: string) => GET(new Request("http://x/"), { params: { id } });

  beforeEach(async () => {
    fx = await createTwoTenants("review-page");
  });
  afterEach(async () => {
    await fx.cleanup();
  });

  async function uploaded() {
    const t = fx.orgA;
    const key = `org/${t.organizationId}/solicitation/${Math.random().toString(36).slice(2)}/rfp.pdf`;
    await getStorageProvider().put({ key, bytes: PDF, contentType: "application/pdf" });
    const [row] = await db
      .insert(solicitations)
      .values({ organizationId: t.organizationId, fileName: "rfp.pdf", fileSize: PDF.byteLength, contentType: "application/pdf", storagePath: key, parseStatus: "parsed" })
      .returning({ id: solicitations.id });
    return row!.id;
  }

  it("opens the file in the browser and audits the read", async () => {
    const id = await uploaded();
    as(fx.orgA);
    const res = await open(id);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toMatch(/^inline; filename="rfp\.pdf"/);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PDF);
    const audit = await db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "solicitation.file.read")));
    expect(audit).toHaveLength(1);
    expect(audit[0]!.resourceId).toBe(id);
  });

  it("refuses another tenant's document and a malformed id", async () => {
    const id = await uploaded();
    as(fx.orgB);
    expect((await open(id)).status).toBe(404);
    expect((await open("not-an-id")).status).toBe(404);
  });
});

describe("BL-REVIEW-PAGE — fields read", () => {
  it("counts the fields a document can fill, not the team's own", () => {
    expect(READABLE_FIELDS).toBe(18);
    expect(fieldsRead({ title: "CMMS", agency: "Clearwater", valueHigh: "$1.2M", responseDueDate: "2027-01-15", pWin: 40, stage: "identified", ownerUserId: "u1" })).toBe(4);
    expect(fieldsRead({ title: "  ", description: "" })).toBe(0);
  });

  // BL-STAB-14b item 7 — the Review page is the only way a document becomes an opportunity.
  it("starts the form from the document, with the SAM.gov link from the notice id when none was read", () => {
    const initial = initialFromDocument({
      title: "",
      fileName: "CMMS RFP.pdf",
      agency: "Clearwater",
      office: "",
      solicitationNumber: "CVWA-2026-114",
      noticeId: "8c2f61a9d04b4e7fa3b5c9e1d7f20a64",
      naicsCode: "541512",
      setAside: "",
      responseDueDate: new Date("2027-01-15T00:00:00Z"),
      postedDate: null,
      extractedDetails: null,
    });
    expect(initial).toMatchObject({
      title: "CMMS RFP",
      solicitationNumber: "CVWA-2026-114",
      sourceUrl: "https://sam.gov/opp/8c2f61a9d04b4e7fa3b5c9e1d7f20a64/view",
      responseDueDate: "2027-01-15",
      stage: "identified",
    });
  });
});
