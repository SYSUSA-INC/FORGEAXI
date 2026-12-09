/**
 * BL-FILE-ACCESS part 1 (docs/design/BL-FILE-ACCESS.md §4; owner,
 * 2026-12-09: "Lead on each opportunity", "Request, lead approves") —
 * "Shared with partners" by role: a lead or an admin shares at once, a
 * writer's tick is a request a lead approves or rejects with a reason, a
 * viewer cannot tick, unticking withdraws; one decision per request,
 * never across companies; every step audited and the leads notified.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, fileShareRequests, memberships, notifications, opportunities, solicitations, users } from "@/db/schema";
import { decideShareRequest, listOpenShareRequests, tickShareWithPartners } from "@/lib/file-share-requests";
import { isOpportunityLead } from "@/lib/opportunity-lead";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const TAG = Date.now().toString(36);
const LEAD = `fsr-lead-${TAG}`;
const WRITER = `fsr-writer-${TAG}`;
const VIEWER = `fsr-viewer-${TAG}`;
const OTHER = `fsr-other-${TAG}`;

let fx: TwoTenantFixture;
let fileId = "";

const org = () => fx.orgA.organizationId;
const opp = () => fx.orgA.opportunityId;
const as = (id: string, role: string) => ({ id, role: role as never, isSuperadmin: false, email: `${id}@a.test`, name: id });

async function member(id: string, role: "author" | "viewer" | "capture" | "admin") {
  await db.insert(users).values({ id, email: `${id}@a.test`, name: id, emailVerified: new Date() });
  await db.insert(memberships).values({ organizationId: org(), userId: id, role, status: "active" });
}

async function shared(): Promise<boolean> {
  const [row] = await db.select({ s: solicitations.sharedWithPartners }).from(solicitations).where(eq(solicitations.id, fileId));
  return row!.s;
}

async function actions(): Promise<string[]> {
  const rows = await db.select({ action: auditLogs.action }).from(auditLogs).where(and(eq(auditLogs.organizationId, org()), eq(auditLogs.resourceId, opp())));
  return rows.map((r) => r.action);
}

beforeEach(async () => {
  fx = await createTwoTenants("file-share-request");
  await member(LEAD, "capture");
  await member(WRITER, "author");
  await member(VIEWER, "viewer");
  await member(OTHER, "author");
  await db.update(opportunities).set({ ownerUserId: LEAD }).where(and(eq(opportunities.id, opp()), eq(opportunities.organizationId, org())));
  const [row] = await db
    .insert(solicitations)
    .values({ organizationId: org(), opportunityId: opp(), title: "Price sheet", fileName: "price.pdf", fileSize: 10, contentType: "application/pdf", storagePath: `org/${org()}/solicitation/x/price.pdf`, source: "upload" })
    .returning({ id: solicitations.id });
  fileId = row!.id;
});

afterEach(async () => {
  await fx.cleanup();
  await db.delete(users).where(inArray(users.id, [LEAD, WRITER, VIEWER, OTHER]));
});

const tick = (user: ReturnType<typeof as>, sharedNext: boolean, organizationId = org(), note = "") =>
  tickShareWithPartners({ organizationId, opportunityId: opp(), kind: "solicitation", fileId, shared: sharedNext, note, user });

describe("who is a team lead", () => {
  it("is the opportunity's owner, or an admin; not a writer", async () => {
    expect(await isOpportunityLead({ organizationId: org(), opportunityId: opp(), user: as(LEAD, "capture") })).toBe(true);
    expect(await isOpportunityLead({ organizationId: org(), opportunityId: opp(), user: as(WRITER, "author") })).toBe(false);
    expect(await isOpportunityLead({ organizationId: org(), opportunityId: opp(), user: as(OTHER, "admin") })).toBe(true);
    expect(await isOpportunityLead({ organizationId: org(), opportunityId: opp(), user: as(LEAD, "partner") })).toBe(false);
  });
});

describe("the tick", () => {
  it("shares at once for a lead and for an admin", async () => {
    expect(await tick(as(LEAD, "capture"), true)).toEqual({ ok: true, outcome: "shared" });
    expect(await shared()).toBe(true);
    expect(await tick(as(LEAD, "capture"), false)).toEqual({ ok: true, outcome: "unshared" });
    expect(await tick(as(fx.orgA.userId, "admin"), true)).toEqual({ ok: true, outcome: "shared" });
    expect(await shared()).toBe(true);
  });

  it("is a request for a writer: nothing shared, the lead notified, audited with the note", async () => {
    expect(await tick(as(WRITER, "author"), true, org(), "Teaming partner prices the CLINs")).toEqual({ ok: true, outcome: "requested" });
    expect(await shared()).toBe(false);
    const open = await listOpenShareRequests({ organizationId: org(), opportunityId: opp() });
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ fileKind: "solicitation", fileId, requestedByUserId: WRITER, note: "Teaming partner prices the CLINs" });
    const notes = await db.select({ to: notifications.recipientUserId, kind: notifications.kind }).from(notifications).where(eq(notifications.organizationId, org()));
    expect(notes).toEqual([{ to: LEAD, kind: "file_share_request" }]);
    expect(await actions()).toContain("opportunity.attachment.share_requested");
    // A second ask on the same file is refused while one waits.
    expect(await tick(as(OTHER, "author"), true)).toMatchObject({ ok: false });
  });

  it("is refused for a viewer", async () => {
    expect(await tick(as(VIEWER, "viewer"), true)).toEqual({ ok: false, error: "Ask a team lead to share this file." });
    expect(await tick(as(VIEWER, "viewer"), false)).toMatchObject({ ok: false });
    expect(await listOpenShareRequests({ organizationId: org(), opportunityId: opp() })).toHaveLength(0);
  });

  it("unticking withdraws the request; unsharing never waits", async () => {
    await tick(as(WRITER, "author"), true);
    expect(await tick(as(WRITER, "author"), false)).toEqual({ ok: true, outcome: "withdrawn" });
    expect(await listOpenShareRequests({ organizationId: org(), opportunityId: opp() })).toHaveLength(0);
    expect(await actions()).toContain("opportunity.attachment.share_withdrawn");
    await tick(as(LEAD, "capture"), true);
    expect(await tick(as(WRITER, "author"), false)).toEqual({ ok: true, outcome: "unshared" });
    expect(await shared()).toBe(false);
  });

  it("cannot reach another company's file", async () => {
    expect(await tick(as(fx.orgB.userId, "admin"), true, fx.orgB.organizationId)).toEqual({ ok: false, error: "File not found." });
    expect(await shared()).toBe(false);
  });
});

describe("the decision", () => {
  async function ask(): Promise<string> {
    await tick(as(WRITER, "author"), true);
    const [r] = await listOpenShareRequests({ organizationId: org(), opportunityId: opp() });
    return r!.id;
  }

  it("a lead's approval shares the file, once, and tells the writer", async () => {
    const requestId = await ask();
    expect(await decideShareRequest({ organizationId: org(), requestId, decision: "approved", user: as(LEAD, "capture") })).toEqual({ ok: true });
    expect(await shared()).toBe(true);
    expect(await decideShareRequest({ organizationId: org(), requestId, decision: "approved", user: as(fx.orgA.userId, "admin") })).toEqual({ ok: false, error: "This request was already decided." });
    expect(await actions()).toEqual(expect.arrayContaining(["opportunity.attachment.share_approved", "opportunity.attachment.share"]));
    const toWriter = await db.select({ subject: notifications.subject }).from(notifications).where(and(eq(notifications.organizationId, org()), eq(notifications.recipientUserId, WRITER)));
    expect(toWriter.map((n) => n.subject)).toEqual(["Shared with partners: price.pdf"]);
  });

  it("a rejection needs a reason, which reaches the audit entry and the writer", async () => {
    const requestId = await ask();
    expect(await decideShareRequest({ organizationId: org(), requestId, decision: "rejected", reason: "", user: as(LEAD, "capture") })).toMatchObject({ ok: false });
    expect(await decideShareRequest({ organizationId: org(), requestId, decision: "rejected", reason: "Has our margins", user: as(LEAD, "capture") })).toEqual({ ok: true });
    expect(await shared()).toBe(false);
    const [entry] = await db.select({ metadata: auditLogs.metadata }).from(auditLogs).where(and(eq(auditLogs.organizationId, org()), eq(auditLogs.action, "opportunity.attachment.share_rejected")));
    expect(entry!.metadata).toMatchObject({ reason: "Has our margins", requestedByUserId: WRITER });
    const [req] = await db.select({ status: fileShareRequests.status, reason: fileShareRequests.decisionReason }).from(fileShareRequests).where(eq(fileShareRequests.id, requestId));
    expect(req).toEqual({ status: "rejected", reason: "Has our margins" });
  });

  it("only a lead of this opportunity decides, and never from another company", async () => {
    const requestId = await ask();
    expect(await decideShareRequest({ organizationId: org(), requestId, decision: "approved", user: as(OTHER, "author") })).toEqual({ ok: false, error: "Only a team lead of this opportunity can decide." });
    expect(await decideShareRequest({ organizationId: fx.orgB.organizationId, requestId, decision: "approved", user: as(fx.orgB.userId, "admin") })).toEqual({ ok: false, error: "Request not found." });
    expect(await shared()).toBe(false);
  });

  it("goes to the admins when no lead is named", async () => {
    await db.update(opportunities).set({ ownerUserId: null }).where(and(eq(opportunities.id, opp()), eq(opportunities.organizationId, org())));
    await tick(as(WRITER, "author"), true);
    const notes = await db.select({ to: notifications.recipientUserId }).from(notifications).where(eq(notifications.organizationId, org()));
    expect(notes.map((n) => n.to)).toEqual([fx.orgA.userId]);
  });
});
