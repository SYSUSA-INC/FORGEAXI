"use server";

import { and, count, desc, eq, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  notificationDeliveries,
  notifications,
  users,
  type NotificationKind,
} from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { recordAudit } from "@/lib/audit-log";
import { ackCutoff } from "@/lib/notification-ack";
import { log } from "@/lib/log";

/**
 * BL-AIP-3 — reading the inbox acknowledges this recipient's in-app
 * deliveries sent up to `cutoff` (or all sent deliveries when null).
 * `acked_at` drives the SLA cron; it was never written before, so every
 * rule with an SLA breached and escalated regardless of what the user
 * had read. Best-effort: never fails the mark-read.
 */
async function ackDeliveries(input: {
  organizationId: string;
  userId: string;
  cutoff: Date | null;
}): Promise<void> {
  try {
    await db
      .update(notificationDeliveries)
      .set({ ackedAt: new Date() })
      .where(
        and(
          eq(notificationDeliveries.organizationId, input.organizationId),
          eq(notificationDeliveries.recipientUserId, input.userId),
          eq(notificationDeliveries.channel, "in_app"),
          isNull(notificationDeliveries.ackedAt),
          isNotNull(notificationDeliveries.sentAt),
          input.cutoff
            ? lte(notificationDeliveries.sentAt, input.cutoff)
            : undefined,
        ),
      );
  } catch (err) {
    log.warn("[notifications]", "delivery ack failed", { error: err });
  }
}

export type NotificationRow = {
  id: string;
  kind: NotificationKind;
  subject: string;
  body: string;
  linkPath: string;
  proposalId: string | null;
  reviewId: string | null;
  commentId: string | null;
  emailSentAt: string | null;
  emailError: string;
  readAt: string | null;
  createdAt: string;
  actorName: string | null;
  actorEmail: string | null;
};

export async function listMyNotificationsAction(
  options: { limit?: number; unreadOnly?: boolean } = {},
): Promise<NotificationRow[]> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const limit = Math.min(options.limit ?? 50, 200);

  const filters = [
    eq(notifications.recipientUserId, user.id),
    eq(notifications.organizationId, organizationId),
  ];
  if (options.unreadOnly) filters.push(isNull(notifications.readAt));

  const rows = await db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      subject: notifications.subject,
      body: notifications.body,
      linkPath: notifications.linkPath,
      proposalId: notifications.proposalId,
      reviewId: notifications.reviewId,
      commentId: notifications.commentId,
      emailSentAt: notifications.emailSentAt,
      emailError: notifications.emailError,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
      actorName: users.name,
      actorEmail: users.email,
    })
    // isolation: `filters` holds notifications.organizationId and the recipient
    .from(notifications)
    .leftJoin(users, eq(users.id, notifications.actorUserId))
    .where(and(...filters))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    subject: r.subject,
    body: r.body,
    linkPath: r.linkPath,
    proposalId: r.proposalId,
    reviewId: r.reviewId,
    commentId: r.commentId,
    emailSentAt: r.emailSentAt ? r.emailSentAt.toISOString() : null,
    emailError: r.emailError,
    readAt: r.readAt ? r.readAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    actorName: r.actorName,
    actorEmail: r.actorEmail,
  }));
}

export async function getMyUnreadCount(): Promise<number> {
  const user = await requireAuth();
  // The session's organizationId can lag the active org (impersonation,
  // org switch); resolve it the same way the bell list does. No org yet
  // (onboarding) means nothing to count (BL-TENANT-AUDIT 2026-09).
  let organizationId: string;
  try {
    ({ organizationId } = await requireCurrentOrg());
  } catch {
    return 0;
  }
  const [row] = await db
    .select({ n: count() })
    .from(notifications)
    .where(
      and(
        eq(notifications.recipientUserId, user.id),
        eq(notifications.organizationId, organizationId),
        isNull(notifications.readAt),
      ),
    );
  return Number(row?.n ?? 0);
}

export async function markNotificationsReadAction(
  ids: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (ids.length === 0) return { ok: true };
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  try {
    const marked = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.recipientUserId, user.id),
          eq(notifications.organizationId, organizationId),
          inArray(notifications.id, ids),
          isNull(notifications.readAt),
        ),
      )
      .returning({ createdAt: notifications.createdAt });
    if (marked.length > 0) {
      await ackDeliveries({
        organizationId,
        userId: user.id,
        cutoff: ackCutoff(marked.map((m) => m.createdAt)),
      });
    }
    await recordAudit({
      organizationId,
      actor: { userId: user.id, email: user.email },
      action: "notification.mark_read",
      resourceType: "notification",
      resourceId: ids[0] ?? "",
      metadata: { count: ids.length, ids: ids.slice(0, 25) },
    });
    revalidatePath("/notifications");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    log.error("[markNotificationsReadAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to mark read.",
    };
  }
}

export async function markAllNotificationsReadAction(): Promise<
  { ok: true; count: number } | { ok: false; error: string }
> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  try {
    const updated = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.recipientUserId, user.id),
          eq(notifications.organizationId, organizationId),
          isNull(notifications.readAt),
        ),
      )
      .returning({ id: notifications.id });
    await ackDeliveries({ organizationId, userId: user.id, cutoff: null });
    await recordAudit({
      organizationId,
      actor: { userId: user.id, email: user.email },
      action: "notification.mark_all_read",
      resourceType: "notification",
      metadata: { count: updated.length },
    });
    revalidatePath("/notifications");
    revalidatePath("/", "layout");
    return { ok: true, count: updated.length };
  } catch (err) {
    log.error("[markAllNotificationsReadAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to mark all read.",
    };
  }
}
