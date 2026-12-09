/**
 * BL-FILE-ACCESS part 2b (docs/design/BL-FILE-ACCESS.md §5.3, §5.4) —
 * leads, the pricing role and admins protect a companion document, name
 * who else opens it, and unprotect it with a reason. Protecting unshares
 * it and withdraws its open share request; its requirements leave the
 * merged list and come back on unprotect. A writer cannot, a Q&A
 * document cannot be protected, only the company's own team can be
 * named, and another company finds nothing. Every step is audited.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, fileAccessGrants, fileShareRequests, memberships, opportunities, solicitationDocuments, solicitations, users } from "@/db/schema";
import { namedOnFiles, protectionTeam, saveProtection, unprotectDocument } from "@/lib/file-protect";
import { listOpportunityAttachments } from "@/lib/opportunity-attachments";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const TAG = Date.now().toString(36);
const LEAD = `fpm-lead-${TAG}`;
const WRITER = `fpm-writer-${TAG}`;
const PRICER = `fpm-pricer-${TAG}`;
const PARTNER = `fpm-partner-${TAG}`;
const OUTSIDER = `fpm-outsider-${TAG}`;

let fx: TwoTenantFixture;
let solId = "";
let docId = "";
let qaId = "";

const org = () => fx.orgA.organizationId;
const opp = () => fx.orgA.opportunityId;
const as = (id: string, role: string) => ({ id, role: role as never, isSuperadmin: false, email: `${id}@a.test` });

async function person(id: string, organizationId: string, role: "author" | "capture" | "pricing" | "partner") {
  await db.insert(users).values({ id, email: `${id}@a.test`, name: id, emailVerified: new Date() });
  await db.insert(memberships).values({ organizationId, userId: id, role, status: "active" });
}

async function doc() {
  const [row] = await db
    .select({ protected: solicitationDocuments.protected, shared: solicitationDocuments.sharedWithPartners, by: solicitationDocuments.protectedByUserId })
    .from(solicitationDocuments)
    .where(eq(solicitationDocuments.id, docId));
  return row!;
}

async function mergedTexts(): Promise<string[]> {
  const [sol] = await db.select({ reqs: solicitations.extractedRequirements }).from(solicitations).where(eq(solicitations.id, solId));
  return (sol!.reqs ?? []).map((r) => r.text);
}

async function audits() {
  return db.select({ action: auditLogs.action, metadata: auditLogs.metadata }).from(auditLogs).where(and(eq(auditLogs.organizationId, org()), eq(auditLogs.resourceId, opp())));
}

beforeEach(async () => {
  fx = await createTwoTenants("file-protect-menu");
  await person(LEAD, org(), "capture");
  await person(WRITER, org(), "author");
  await person(PRICER, org(), "pricing");
  await person(PARTNER, org(), "partner");
  await person(OUTSIDER, fx.orgB.organizationId, "author");
  await db.update(opportunities).set({ ownerUserId: LEAD }).where(and(eq(opportunities.id, opp()), eq(opportunities.organizationId, org())));
  const [sol] = await db
    .insert(solicitations)
    .values({ organizationId: org(), opportunityId: opp(), title: "RFP", fileName: "rfp.pdf", fileSize: 10, contentType: "application/pdf", storagePath: `org/${org()}/solicitation/x/rfp.pdf`, source: "upload" })
    .returning({ id: solicitations.id });
  solId = sol!.id;
  const [d] = await db
    .insert(solicitationDocuments)
    .values({
      organizationId: org(),
      solicitationId: solId,
      documentType: "pws",
      fileName: "pws.pdf",
      fileSize: 10,
      storagePath: `org/${org()}/solicitation_document/x/pws.pdf`,
      parseStatus: "parsed",
      extractedRequirements: [{ kind: "shall", text: "Sensitive PWS clause", ref: "C.1" }],
      sharedWithPartners: true,
    })
    .returning({ id: solicitationDocuments.id });
  docId = d!.id;
  const [q] = await db
    .insert(solicitationDocuments)
    .values({ organizationId: org(), solicitationId: solId, documentType: "qa", fileName: "qa.pdf", fileSize: 10, storagePath: `org/${org()}/solicitation_document/x/qa.pdf`, parseStatus: "parsed" })
    .returning({ id: solicitationDocuments.id });
  qaId = q!.id;
  await db.insert(fileShareRequests).values({ organizationId: org(), opportunityId: opp(), fileKind: "document", fileId: docId, requestedByUserId: WRITER });
});

afterEach(async () => {
  await fx.cleanup();
  await db.delete(users).where(inArray(users.id, [LEAD, WRITER, PRICER, PARTNER, OUTSIDER]));
});

const protect = (user: ReturnType<typeof as>, userIds: string[] = [], organizationId = org(), fileId = docId) =>
  saveProtection({ organizationId, opportunityId: opp(), fileId, userIds, user });

describe("protect", () => {
  it("a writer cannot; a lead protects, which unshares the file, withdraws its request and drops its requirements", async () => {
    expect((await protect(as(WRITER, "author"))).ok).toBe(false);
    expect((await doc()).protected).toBe(false);

    expect(await protect(as(LEAD, "capture"))).toEqual({ ok: true });
    const after = await doc();
    expect(after).toEqual({ protected: true, shared: false, by: LEAD });
    const [req] = await db.select({ status: fileShareRequests.status }).from(fileShareRequests).where(eq(fileShareRequests.fileId, docId));
    expect(req!.status).toBe("withdrawn");
    expect(await mergedTexts()).not.toContain("Sensitive PWS clause");
    const entry = (await audits()).find((a) => a.action === "opportunity.attachment.protect");
    expect(entry?.metadata).toMatchObject({ fileId: docId, automatic: false, unshared: true });
  });

  it("a Q&A document cannot be protected", async () => {
    const res = await protect(as(LEAD, "capture"), [], org(), qaId);
    expect(res.ok).toBe(false);
  });

  it("another company finds nothing", async () => {
    expect(await protect(as(OUTSIDER, "admin"), [], fx.orgB.organizationId)).toEqual({ ok: false, error: "File not found." });
    expect((await doc()).protected).toBe(false);
  });
});

describe("the people named", () => {
  it("names only this company's active team, opens the file to them, and audits each change", async () => {
    await protect(as(PRICER, "pricing"), [WRITER, PARTNER, OUTSIDER]);
    expect((await namedOnFiles(org(), [docId])).get(docId)).toEqual([WRITER]);
    const files = await listOpportunityAttachments({ organizationId: org(), opportunityId: opp(), viewer: as(WRITER, "author") });
    expect(files.find((f) => f.id === docId)!.locked).toBe(false);

    await protect(as(LEAD, "capture"), []);
    expect((await namedOnFiles(org(), [docId])).get(docId)).toBeUndefined();
    const actions = (await audits()).map((a) => a.action);
    expect(actions).toContain("opportunity.attachment.access_granted");
    expect(actions).toContain("opportunity.attachment.access_removed");
  });

  it("the list leaves out partners, admins and the pricing role", async () => {
    const ids = (await protectionTeam(org())).map((p) => p.id);
    expect(ids).toContain(WRITER);
    expect(ids).toContain(LEAD);
    expect(ids).not.toContain(PARTNER);
    expect(ids).not.toContain(PRICER);
  });
});

describe("unprotect", () => {
  it("needs a reason, kept in the audit entry; clears the names and brings the requirements back", async () => {
    await protect(as(LEAD, "capture"), [WRITER]);
    const un = (reason: string, user = as(LEAD, "capture")) => unprotectDocument({ organizationId: org(), opportunityId: opp(), fileId: docId, reason, user });
    expect((await un("")).ok).toBe(false);
    expect((await un("No longer sensitive", as(WRITER, "author"))).ok).toBe(false);
    expect((await doc()).protected).toBe(true);

    expect(await un("No longer sensitive")).toEqual({ ok: true });
    expect((await doc()).protected).toBe(false);
    expect(await db.select().from(fileAccessGrants).where(eq(fileAccessGrants.fileId, docId))).toHaveLength(0);
    expect(await mergedTexts()).toContain("Sensitive PWS clause");
    const entry = (await audits()).find((a) => a.action === "opportunity.attachment.unprotect");
    expect(entry?.metadata).toMatchObject({ fileId: docId, reason: "No longer sensitive" });
  });
});
