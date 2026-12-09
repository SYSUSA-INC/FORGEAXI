/**
 * BL-FILE-ACCESS part 2a (docs/design/BL-FILE-ACCESS.md §5; owner,
 * 2026-12-09: "Yes, leads open it", only companion documents can be
 * protected) — a protected companion document opens for admins, the
 * pricing role, the opportunity's leads and the people named on it; it
 * is locked for everyone else, never reaches a partner, cannot be shared
 * or requested, and its requirements stay out of the shared list. A
 * grant in another company opens nothing.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { fileAccessGrants, memberships, opportunities, solicitationDocuments, solicitations, users } from "@/db/schema";
import { tickShareWithPartners } from "@/lib/file-share-requests";
import { mayOpenProtected } from "@/lib/file-share-logic";
import { listOpportunityAttachments, readOpportunityAttachment, setAttachmentShared } from "@/lib/opportunity-attachments";
import { mergeSolicitationRequirements } from "@/lib/solicitation-requirements";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const TAG = Date.now().toString(36);
const LEAD = `fp-lead-${TAG}`;
const WRITER = `fp-writer-${TAG}`;
const PRICER = `fp-pricer-${TAG}`;
const NAMED = `fp-named-${TAG}`;

let fx: TwoTenantFixture;
let solId = "";
let docId = "";
let openDocId = "";

const org = () => fx.orgA.organizationId;
const opp = () => fx.orgA.opportunityId;
const as = (id: string, role: string, isSuperadmin = false) => ({ id, role: role as never, isSuperadmin, email: `${id}@a.test`, name: id });

async function member(id: string, role: "author" | "capture" | "pricing") {
  await db.insert(users).values({ id, email: `${id}@a.test`, name: id, emailVerified: new Date() });
  await db.insert(memberships).values({ organizationId: org(), userId: id, role, status: "active" });
}

beforeEach(async () => {
  fx = await createTwoTenants("file-protect");
  await member(LEAD, "capture");
  await member(WRITER, "author");
  await member(PRICER, "pricing");
  await member(NAMED, "author");
  await db.update(opportunities).set({ ownerUserId: LEAD }).where(and(eq(opportunities.id, opp()), eq(opportunities.organizationId, org())));
  const [sol] = await db
    .insert(solicitations)
    .values({ organizationId: org(), opportunityId: opp(), title: "RFP", fileName: "rfp.pdf", fileSize: 10, contentType: "application/pdf", storagePath: `org/${org()}/solicitation/x/rfp.pdf`, source: "upload" })
    .returning({ id: solicitations.id });
  solId = sol!.id;
  const [doc] = await db
    .insert(solicitationDocuments)
    .values({
      organizationId: org(),
      solicitationId: solId,
      documentType: "pricing",
      fileName: "price.xlsx",
      fileSize: 10,
      storagePath: `org/${org()}/solicitation_document/x/price.xlsx`,
      parseStatus: "parsed",
      extractedRequirements: [{ kind: "shall", text: "Hidden pricing clause", ref: "B.1" }],
      protected: true,
      protectedAt: new Date(),
    })
    .returning({ id: solicitationDocuments.id });
  docId = doc!.id;
  const [open] = await db
    .insert(solicitationDocuments)
    .values({
      organizationId: org(),
      solicitationId: solId,
      documentType: "pws",
      fileName: "pws.pdf",
      fileSize: 10,
      storagePath: `org/${org()}/solicitation_document/x/pws.pdf`,
      parseStatus: "parsed",
      extractedRequirements: [{ kind: "shall", text: "Open PWS clause", ref: "C.1" }],
    })
    .returning({ id: solicitationDocuments.id });
  openDocId = open!.id;
});

afterEach(async () => {
  await fx.cleanup();
  await db.delete(users).where(inArray(users.id, [LEAD, WRITER, PRICER, NAMED]));
});

const lockedFor = async (viewer?: ReturnType<typeof as>) => {
  const files = await listOpportunityAttachments({ organizationId: org(), opportunityId: opp(), viewer });
  return files.find((f) => f.id === docId)!.locked;
};

describe("who opens a protected file", () => {
  it("the rule: admins, super admins, pricing, leads and named people; never a partner", () => {
    expect(mayOpenProtected({ role: "admin", isSuperadmin: false, isLead: false, isNamed: false })).toBe(true);
    expect(mayOpenProtected({ role: "author", isSuperadmin: true, isLead: false, isNamed: false })).toBe(true);
    expect(mayOpenProtected({ role: "pricing", isSuperadmin: false, isLead: false, isNamed: false })).toBe(true);
    expect(mayOpenProtected({ role: "author", isSuperadmin: false, isLead: true, isNamed: false })).toBe(true);
    expect(mayOpenProtected({ role: "author", isSuperadmin: false, isLead: false, isNamed: true })).toBe(true);
    expect(mayOpenProtected({ role: "author", isSuperadmin: false, isLead: false, isNamed: false })).toBe(false);
    expect(mayOpenProtected({ role: "partner", isSuperadmin: false, isLead: true, isNamed: true })).toBe(false);
  });

  it("the list locks it for a writer and without a viewer, not for a lead, the pricing role, an admin or a named person", async () => {
    expect(await lockedFor(as(WRITER, "author"))).toBe(true);
    expect(await lockedFor()).toBe(true);
    expect(await lockedFor(as(LEAD, "capture"))).toBe(false);
    expect(await lockedFor(as(PRICER, "pricing"))).toBe(false);
    expect(await lockedFor(as(WRITER, "admin"))).toBe(false);
    expect(await lockedFor(as(NAMED, "author"))).toBe(true);
    await db.insert(fileAccessGrants).values({ organizationId: org(), fileKind: "document", fileId: docId, userId: NAMED, grantedByUserId: LEAD });
    expect(await lockedFor(as(NAMED, "author"))).toBe(false);
    const files = await listOpportunityAttachments({ organizationId: org(), opportunityId: opp(), viewer: as(WRITER, "author") });
    expect(files.find((f) => f.id === openDocId)!.locked).toBe(false);
  });

  it("a grant written under another company opens nothing", async () => {
    await db.insert(fileAccessGrants).values({ organizationId: fx.orgB.organizationId, fileKind: "document", fileId: docId, userId: NAMED });
    expect(await lockedFor(as(NAMED, "author"))).toBe(true);
  });

  it("the read refuses a writer and a caller with no viewer, and lets a lead past the lock", async () => {
    const read = (viewer?: ReturnType<typeof as>) => readOpportunityAttachment({ organizationId: org(), opportunityId: opp(), kind: "document", id: docId, viewer });
    expect(await read(as(WRITER, "author"))).toEqual({ fileName: "price.xlsx", ok: false, locked: true });
    expect(await read()).toEqual({ fileName: "price.xlsx", ok: false, locked: true });
    // Past the lock, storage answers (no bytes in the test store): not locked.
    const lead = await read(as(LEAD, "capture"));
    expect(lead && "locked" in lead ? lead.locked : undefined).toBeUndefined();
  });
});

describe("protection beats sharing", () => {
  it("a partner never lists or reads it, even if its tick were on", async () => {
    await db.update(solicitationDocuments).set({ sharedWithPartners: true }).where(and(eq(solicitationDocuments.id, docId), eq(solicitationDocuments.organizationId, org())));
    const files = await listOpportunityAttachments({ organizationId: org(), opportunityId: opp(), sharedOnly: true });
    expect(files.map((f) => f.id)).not.toContain(docId);
    expect(await readOpportunityAttachment({ organizationId: org(), opportunityId: opp(), kind: "document", id: docId, sharedOnly: true })).toBeNull();
  });

  it("a lead cannot share it and a writer cannot ask", async () => {
    const tick = (user: ReturnType<typeof as>) => tickShareWithPartners({ organizationId: org(), opportunityId: opp(), kind: "document", fileId: docId, shared: true, user });
    expect(await tick(as(LEAD, "capture"))).toEqual({ ok: false, error: "Protected files are never shared with partners." });
    expect(await tick(as(WRITER, "author"))).toEqual({ ok: false, error: "Protected files are never shared with partners." });
    const direct = await setAttachmentShared({ organizationId: org(), opportunityId: opp(), kind: "document", id: docId, shared: true, actor: { userId: LEAD } });
    expect(direct.ok).toBe(false);
    const [row] = await db.select({ s: solicitationDocuments.sharedWithPartners }).from(solicitationDocuments).where(eq(solicitationDocuments.id, docId));
    expect(row!.s).toBe(false);
  });
});

describe("text and the AI", () => {
  it("a protected document's requirements stay out of the solicitation's merged list", async () => {
    await mergeSolicitationRequirements(solId, org());
    const [sol] = await db.select({ reqs: solicitations.extractedRequirements }).from(solicitations).where(eq(solicitations.id, solId));
    const texts = (sol!.reqs ?? []).map((r) => r.text);
    expect(texts).toContain("Open PWS clause");
    expect(texts).not.toContain("Hidden pricing clause");
  });
});
