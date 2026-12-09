import "server-only";

import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { fileShareRequests, memberships, notifications, opportunities, users } from "@/db/schema";
import { appBaseUrl } from "@/lib/app-url";
import { recordAudit } from "@/lib/audit-log";
import { emailShell, sendEmailTracked } from "@/lib/email";
import { log } from "@/lib/log";
import { escapeHtml } from "@/lib/notification-email";
import { listOpportunityAttachments, PROTECTED_NOT_SHARED, setAttachmentShared, type AttachmentKind } from "@/lib/opportunity-attachments";
import { isLeadOf, opportunityLeadIds, type LeadCheckUser } from "@/lib/opportunity-lead";
import { SHARE_NOTE_MAX, SHARE_REASON_MAX, SHARE_REASON_MIN, shareTickOutcome } from "@/lib/file-share-logic";

/**
 * BL-FILE-ACCESS part 1 (docs/design/BL-FILE-ACCESS.md §4; owner,
 * 2026-12-09: "Request, lead approves") — "Shared with partners" by role.
 * A team lead of the opportunity (or an admin) shares at once. Any other
 * team member's tick is a request the leads approve, or reject with a
 * reason. A viewer cannot tick. Unticking never waits. Every step is
 * audited; the caller owns the auth gate and passes the organization
 * from it.
 */

type Actor = LeadCheckUser & { email?: string | null; name?: string | null };
type Result = { ok: true; outcome: "shared" | "unshared" | "requested" | "withdrawn" | "unchanged" } | { ok: false; error: string };

const UUID = /^[0-9a-f-]{36}$/i;

async function findFile(organizationId: string, opportunityId: string, kind: AttachmentKind, fileId: string) {
  if (!UUID.test(opportunityId) || !UUID.test(fileId)) return null;
  const files = await listOpportunityAttachments({ organizationId, opportunityId });
  return files.find((f) => f.kind === kind && f.id === fileId) ?? null;
}

async function openRequestFor(organizationId: string, kind: AttachmentKind, fileId: string) {
  const [row] = await db
    .select({ id: fileShareRequests.id, requestedByUserId: fileShareRequests.requestedByUserId })
    .from(fileShareRequests)
    .where(and(eq(fileShareRequests.organizationId, organizationId), eq(fileShareRequests.fileKind, kind), eq(fileShareRequests.fileId, fileId), eq(fileShareRequests.status, "open")))
    .limit(1);
  return row ?? null;
}

/** The tick box: share, unshare, ask, or withdraw, by who is ticking. */
export async function tickShareWithPartners(i: {
  organizationId: string;
  opportunityId: string;
  kind: AttachmentKind;
  fileId: string;
  shared: boolean;
  note?: string;
  user: Actor;
}): Promise<Result> {
  const { organizationId, opportunityId, kind, fileId, user } = i;
  const file = await findFile(organizationId, opportunityId, kind, fileId);
  if (!file) return { ok: false, error: "File not found." };
  // BL-FILE-ACCESS part 2a (design §5.4) — protection beats sharing: no share, no request.
  if (file.protected && i.shared) return { ok: false, error: PROTECTED_NOT_SHARED };
  const lead = isLeadOf(user, user.isSuperadmin || user.role === "admin" ? [] : await opportunityLeadIds({ organizationId, opportunityId }));
  const outcome = shareTickOutcome({ role: user.role, lead, wantShared: i.shared, isShared: file.shared });
  const actor = { userId: user.id, email: user.email };

  switch (outcome) {
    case "refused":
      return { ok: false, error: "Ask a team lead to share this file." };
    case "unchanged":
      return { ok: true, outcome: "unchanged" };
    case "share": {
      const res = await setAttachmentShared({ organizationId, opportunityId, kind, id: fileId, shared: true, actor, via: "lead" });
      if (!res.ok) return res;
      // A lead's own share settles any request waiting on this file.
      const open = await openRequestFor(organizationId, kind, fileId);
      if (open) await decideClaim({ organizationId, requestId: open.id, decision: "approved", userId: user.id, reason: "" });
      return { ok: true, outcome: "shared" };
    }
    case "unshare": {
      const res = await setAttachmentShared({ organizationId, opportunityId, kind, id: fileId, shared: false, actor, via: lead ? "lead" : "writer" });
      return res.ok ? { ok: true, outcome: "unshared" } : res;
    }
    case "withdraw": {
      const open = await openRequestFor(organizationId, kind, fileId);
      if (!open) return { ok: true, outcome: "unchanged" };
      const [row] = await db
        .update(fileShareRequests)
        .set({ status: "withdrawn", decidedByUserId: user.id, decidedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(fileShareRequests.id, open.id), eq(fileShareRequests.organizationId, organizationId), eq(fileShareRequests.status, "open")))
        .returning({ id: fileShareRequests.id });
      if (!row) return { ok: true, outcome: "unchanged" };
      await recordAudit({
        organizationId,
        actor,
        action: "opportunity.attachment.share_withdrawn",
        resourceType: "opportunity",
        resourceId: opportunityId,
        metadata: { kind, fileId, fileName: file.fileName, requestId: row.id },
      });
      return { ok: true, outcome: "withdrawn" };
    }
    case "request": {
      const existing = await openRequestFor(organizationId, kind, fileId);
      if (existing) return { ok: false, error: "This file is already waiting for a team lead's approval." };
      const note = (i.note ?? "").trim().slice(0, SHARE_NOTE_MAX);
      let requestId: string;
      try {
        const [row] = await db
          .insert(fileShareRequests)
          .values({ organizationId, opportunityId, fileKind: kind, fileId, requestedByUserId: user.id, note })
          .returning({ id: fileShareRequests.id });
        requestId = row!.id;
      } catch {
        // The partial unique index: someone asked a moment ago.
        return { ok: false, error: "This file is already waiting for a team lead's approval." };
      }
      await recordAudit({
        organizationId,
        actor,
        action: "opportunity.attachment.share_requested",
        resourceType: "opportunity",
        resourceId: opportunityId,
        metadata: { kind, fileId, fileName: file.fileName, requestId, note },
      });
      await notifyLeads({ organizationId, opportunityId, requesterId: user.id, requesterName: user.name || user.email || "A teammate", fileName: file.fileName });
      return { ok: true, outcome: "requested" };
    }
  }
}

async function decideClaim(i: { organizationId: string; requestId: string; decision: "approved" | "rejected"; userId: string; reason: string }) {
  const now = new Date();
  const [row] = await db
    .update(fileShareRequests)
    .set({ status: i.decision, decidedByUserId: i.userId, decidedAt: now, decisionReason: i.reason, updatedAt: now })
    .where(and(eq(fileShareRequests.id, i.requestId), eq(fileShareRequests.organizationId, i.organizationId), eq(fileShareRequests.status, "open")))
    .returning({
      id: fileShareRequests.id,
      opportunityId: fileShareRequests.opportunityId,
      fileKind: fileShareRequests.fileKind,
      fileId: fileShareRequests.fileId,
      requestedByUserId: fileShareRequests.requestedByUserId,
    });
  return row ?? null;
}

/** A lead approves or rejects one open request. A rejection needs a reason. */
export async function decideShareRequest(i: {
  organizationId: string;
  requestId: string;
  decision: "approved" | "rejected";
  reason?: string;
  user: Actor;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { organizationId, user } = i;
  if (!UUID.test(i.requestId)) return { ok: false, error: "Request not found." };
  const reason = (i.reason ?? "").trim().slice(0, SHARE_REASON_MAX);
  if (i.decision === "rejected" && reason.length < SHARE_REASON_MIN) return { ok: false, error: "Say why, so the writer knows." };
  const [req] = await db
    .select({ opportunityId: fileShareRequests.opportunityId, status: fileShareRequests.status, fileKind: fileShareRequests.fileKind, fileId: fileShareRequests.fileId })
    .from(fileShareRequests)
    .where(and(eq(fileShareRequests.id, i.requestId), eq(fileShareRequests.organizationId, organizationId)))
    .limit(1);
  if (!req) return { ok: false, error: "Request not found." };
  const lead = isLeadOf(user, user.isSuperadmin || user.role === "admin" ? [] : await opportunityLeadIds({ organizationId, opportunityId: req.opportunityId }));
  if (!lead) return { ok: false, error: "Only a team lead of this opportunity can decide." };
  if (i.decision === "approved" && (await findFile(organizationId, req.opportunityId, req.fileKind, req.fileId))?.protected) return { ok: false, error: PROTECTED_NOT_SHARED };

  const claimed = await decideClaim({ organizationId, requestId: i.requestId, decision: i.decision, userId: user.id, reason });
  if (!claimed) return { ok: false, error: "This request was already decided." };
  const file = await findFile(organizationId, claimed.opportunityId, claimed.fileKind, claimed.fileId);
  const actor = { userId: user.id, email: user.email };
  if (i.decision === "approved") {
    if (!file) return { ok: false, error: "File not found." };
    const res = await setAttachmentShared({ organizationId, opportunityId: claimed.opportunityId, kind: claimed.fileKind, id: claimed.fileId, shared: true, actor, via: "request", requestId: claimed.id });
    if (!res.ok) return res;
  }
  await recordAudit({
    organizationId,
    actor,
    action: i.decision === "approved" ? "opportunity.attachment.share_approved" : "opportunity.attachment.share_rejected",
    resourceType: "opportunity",
    resourceId: claimed.opportunityId,
    metadata: { kind: claimed.fileKind, fileId: claimed.fileId, fileName: file?.fileName ?? "", requestId: claimed.id, requestedByUserId: claimed.requestedByUserId, ...(i.decision === "rejected" ? { reason } : {}) },
  });
  if (claimed.requestedByUserId && claimed.requestedByUserId !== user.id) {
    const who = user.name || user.email || "A team lead";
    const fileName = file?.fileName ?? "a file";
    await notify({
      organizationId,
      recipients: [claimed.requestedByUserId],
      actorUserId: user.id,
      subject: i.decision === "approved" ? `Shared with partners: ${fileName}` : `Not shared: ${fileName}`,
      body: i.decision === "approved" ? `${who} approved sharing ${fileName} with partners.` : `${who} did not share ${fileName} with partners: ${reason}`,
      linkPath: `/opportunities/${claimed.opportunityId}`,
    });
  }
  return { ok: true };
}

export type OpenShareRequest = { id: string; fileKind: AttachmentKind; fileId: string; requestedByName: string; requestedByUserId: string | null; note: string; createdAt: Date };

/** The opportunity's open requests, for its Attachments panel. */
export async function listOpenShareRequests(i: { organizationId: string; opportunityId: string }): Promise<OpenShareRequest[]> {
  const rows = await db
    .select({
      id: fileShareRequests.id,
      fileKind: fileShareRequests.fileKind,
      fileId: fileShareRequests.fileId,
      requestedByUserId: fileShareRequests.requestedByUserId,
      name: users.name,
      email: users.email,
      note: fileShareRequests.note,
      createdAt: fileShareRequests.createdAt,
    })
    .from(fileShareRequests)
    // isolation: `user` is global (no organization_id); the request row is scoped below.
    .leftJoin(users, eq(users.id, fileShareRequests.requestedByUserId))
    .where(and(eq(fileShareRequests.organizationId, i.organizationId), eq(fileShareRequests.opportunityId, i.opportunityId), eq(fileShareRequests.status, "open")));
  return rows.map((r) => ({ id: r.id, fileKind: r.fileKind, fileId: r.fileId, requestedByUserId: r.requestedByUserId, requestedByName: r.name || r.email || "A former teammate", note: r.note, createdAt: r.createdAt }));
}

async function notifyLeads(i: { organizationId: string; opportunityId: string; requesterId: string; requesterName: string; fileName: string }) {
  try {
    let recipients = (await opportunityLeadIds(i)).filter((id) => id !== i.requesterId);
    if (recipients.length === 0) {
      // No lead named yet: the admins decide (design §3).
      const admins = await db
        .select({ userId: memberships.userId })
        .from(memberships)
        .where(and(eq(memberships.organizationId, i.organizationId), eq(memberships.role, "admin"), eq(memberships.status, "active"), ne(memberships.userId, i.requesterId)));
      recipients = admins.map((a) => a.userId);
    }
    const [opp] = await db
      .select({ title: opportunities.title })
      .from(opportunities)
      .where(and(eq(opportunities.id, i.opportunityId), eq(opportunities.organizationId, i.organizationId)))
      .limit(1);
    await notify({
      organizationId: i.organizationId,
      recipients,
      actorUserId: i.requesterId,
      subject: `Share request: ${i.fileName}`,
      body: `${i.requesterName} asks to share ${i.fileName} with partners on ${opp?.title ?? "an opportunity"}. Approve or reject it under Attachments.`,
      linkPath: `/opportunities/${i.opportunityId}`,
    });
  } catch (err) {
    // The request is saved either way; the Attachments panel shows it.
    log.warn("[file-share-requests]", "notify leads failed", { organizationId: i.organizationId, error: err instanceof Error ? err.message : String(err) });
  }
}

/** One inbox item and one email per recipient (the access-request pattern). */
async function notify(i: { organizationId: string; recipients: string[]; actorUserId: string; subject: string; body: string; linkPath: string }) {
  if (i.recipients.length === 0) return;
  const people = await db
    .select({ userId: memberships.userId, email: users.email })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.organizationId, i.organizationId), inArray(memberships.userId, i.recipients), eq(memberships.status, "active"), ne(memberships.role, "partner")));
  const link = `${appBaseUrl()}${i.linkPath}`;
  for (const p of people) {
    const [notice] = await db
      .insert(notifications)
      .values({ organizationId: i.organizationId, recipientUserId: p.userId, actorUserId: i.actorUserId, kind: "file_share_request", subject: i.subject, body: i.body, linkPath: i.linkPath })
      .returning({ id: notifications.id });
    if (!p.email || !notice) continue;
    try {
      // The email carries no decision: approving happens in ForgeAXI.
      const sent = await sendEmailTracked({
        to: p.email,
        subject: i.subject,
        html: emailShell(i.subject, `<p style="margin:0 0 16px 0;">${escapeHtml(i.body)}</p><p style="margin:0;"><a href="${escapeHtml(link)}">Open in ForgeAXI</a></p>`),
        text: `${i.body}\n\nOpen in ForgeAXI: ${link}`,
      });
      if (!sent.stubbed) {
        await db.update(notifications).set({ emailSentAt: new Date() }).where(and(eq(notifications.id, notice.id), eq(notifications.organizationId, i.organizationId)));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await db.update(notifications).set({ emailError: message.slice(0, 500) }).where(and(eq(notifications.id, notice.id), eq(notifications.organizationId, i.organizationId)));
    }
  }
}
