/**
 * BL-ACCESS-REQUEST phase 2c against Postgres (docs/design/BL-ACCESS-REQUEST.md
 * §5.4): the jobs cron's sweep reminds the admins once, 3 days after a
 * request reached them (a new inbox item and one email each); expires it
 * at 14 days, emailing the person and auditing `access_request.expired`
 * in the environment; releases requests that waited for a new day; and
 * deletes unconfirmed or unrouted requests older than 90 days, nothing
 * else.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({
  confirm: [] as { to: string; requestId: string; token: string }[],
  tracked: [] as { to: string; subject: string }[],
  expired: [] as string[],
}));

vi.mock("@/lib/email", () => ({
  sendAccessRequestConfirmEmail: async (o: { to: string; requestId: string; token: string }) => void sent.confirm.push(o),
  sendAccessRequestUnroutedEmail: async () => undefined,
  sendAccessRequestAlreadyMemberEmail: async () => undefined,
  sendAccessRequestRejectedEmail: async () => undefined,
  sendAccessRequestExpiredEmail: async (to: string) => void sent.expired.push(to),
  sendEmailTracked: async (o: { to: string; subject: string }) => {
    sent.tracked.push(o);
    return { stubbed: false, id: "msg" };
  },
  emailShell: (_t: string, body: string) => body,
}));

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { accessRequests, auditLogs, notifications, organizations } from "@/db/schema";
import { sweepAccessRequests } from "@/lib/access-request-admin";
import { validateAccessRequest } from "@/lib/access-request-logic";
import { confirmAccessRequest, submitAccessRequest } from "@/lib/access-requests";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const DAY = 86_400_000;

describe("BL-ACCESS-REQUEST phase 2c — reminders, expiry and pruning", () => {
  let fx: TwoTenantFixture;
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const domain = `sweep-${tag}.example`;

  async function openRequest(local: string): Promise<string> {
    const v = validateAccessRequest({ email: `${local}@${domain}`, name: "Ana Rivera" });
    if (!v.ok) throw new Error(v.error);
    const { requestId } = await submitAccessRequest({ value: v.value, sourceIp: "203.0.113.9" });
    const token = sent.confirm.find((m) => m.requestId === requestId)!.token;
    expect(await confirmAccessRequest({ requestId, token })).toEqual({ ok: true, decision: "open" });
    return requestId;
  }
  async function backdate(requestId: string, days: number) {
    await db.update(accessRequests).set({ routedAt: new Date(Date.now() - days * DAY) }).where(eq(accessRequests.id, requestId));
  }
  async function row(requestId: string) {
    const [r] = await db
      .select({ status: accessRequests.status, remindedAt: accessRequests.remindedAt, routedAt: accessRequests.routedAt })
      .from(accessRequests)
      .where(eq(accessRequests.id, requestId));
    return r;
  }

  beforeEach(async () => {
    fx = await createTwoTenants("access-sweep");
    await db.update(organizations).set({ emailDomains: [domain] }).where(eq(organizations.id, fx.orgA.organizationId));
    for (const k of Object.keys(sent) as (keyof typeof sent)[]) sent[k].length = 0;
  });

  afterEach(async () => {
    await db.delete(accessRequests).where(eq(accessRequests.emailDomain, domain));
    await fx.cleanup();
  });

  it("reminds the admins once, 3 days after the request reached them, with a new inbox item on top", async () => {
    const requestId = await openRequest("ana");
    await backdate(requestId, 2);
    await sweepAccessRequests();
    expect((await row(requestId))!.remindedAt).toBeNull();

    await backdate(requestId, 3.1);
    sent.tracked.length = 0;
    const first = await sweepAccessRequests();
    expect(first.reminded).toBeGreaterThanOrEqual(1);
    expect((await row(requestId))!.remindedAt).not.toBeNull();
    expect(sent.tracked.filter((m) => m.subject === "Reminder: access request from Ana Rivera")).toHaveLength(1);
    const reminders = await db
      .select({ subject: notifications.subject })
      .from(notifications)
      .where(and(eq(notifications.organizationId, fx.orgA.organizationId), eq(notifications.kind, "access_request")));
    expect(reminders.map((n) => n.subject).sort()).toEqual(["Access request: Ana Rivera", "Reminder: access request from Ana Rivera"]);

    sent.tracked.length = 0;
    await sweepAccessRequests();
    expect(sent.tracked.filter((m) => m.subject.startsWith("Reminder"))).toHaveLength(0);
  });

  it("expires an undecided request at 14 days: the person is emailed, the environment's audit records it, they can ask again", async () => {
    const requestId = await openRequest("ben");
    await backdate(requestId, 14.1);
    const res = await sweepAccessRequests();
    expect(res.expired).toBeGreaterThanOrEqual(1);
    expect((await row(requestId))!.status).toBe("expired");
    expect(sent.expired).toEqual([`ben@${domain}`]);
    const audits = await db
      .select({ org: auditLogs.organizationId })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, "access_request.expired"), eq(auditLogs.resourceId, requestId)));
    expect(audits).toEqual([{ org: fx.orgA.organizationId }]);

    // Asking again opens a fresh request (the expired one no longer holds the slot).
    await openRequest("ben");
  });

  it("releases a request that waited for a new day's allowance", async () => {
    const requestId = await openRequest("cara");
    await db.update(accessRequests).set({ routedAt: null }).where(eq(accessRequests.id, requestId));
    const res = await sweepAccessRequests();
    expect(res.released).toBeGreaterThanOrEqual(1);
    expect((await row(requestId))!.routedAt).not.toBeNull();
  });

  it("deletes unconfirmed and unrouted requests after 90 days, and keeps everything else", async () => {
    const old = new Date(Date.now() - 91 * DAY);
    const base = { emailDomain: domain, name: "Old Request" };
    const rows = await db
      .insert(accessRequests)
      .values([
        { ...base, email: `u1@${domain}`, status: "unconfirmed" as const, createdAt: old },
        { ...base, email: `u2@${domain}`, status: "unrouted" as const, createdAt: old },
        { ...base, email: `u3@${domain}`, status: "unconfirmed" as const, createdAt: new Date(Date.now() - 10 * DAY) },
        { ...base, email: `u4@${domain}`, status: "held" as const, createdAt: old },
        { ...base, email: `u5@${domain}`, status: "rejected" as const, createdAt: old, organizationId: fx.orgA.organizationId },
      ])
      .returning({ id: accessRequests.id, email: accessRequests.email });
    await sweepAccessRequests();
    const left = await db
      .select({ email: accessRequests.email })
      .from(accessRequests)
      .where(inArray(accessRequests.id, rows.map((r) => r.id)));
    expect(left.map((r) => r.email).sort()).toEqual([`u3@${domain}`, `u4@${domain}`, `u5@${domain}`]);
  });
});
