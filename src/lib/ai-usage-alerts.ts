/**
 * BL-AI-COST part 3 — warn a company's admins when its monthly AI use
 * reaches 80% or 100% of a limit (owner, 2026-12-02: "Company admins,
 * inbox+email"). The limit is the cap the gateway enforces: the plan's,
 * lowered by the company budget (`effectiveQuotas`), in tokens and in
 * requests, each on its own; an unlimited one is never warned about.
 *
 * Once a month per threshold: an `ai_usage_alert` row is claimed with a
 * unique index before anything is sent, so racing calls send once.
 * Every active company admin gets an inbox notice and an email; the
 * notice records whether its email went. Never throws: a warning that
 * fails must not fail the AI call that triggered it.
 */
import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiUsageAlerts, memberships, notifications, organizations, users } from "@/db/schema";
import {
  usageAlertText,
  usageThresholdsReached,
  type AiUsageMetric,
  type AiUsageThreshold,
} from "@/lib/ai-control";
import { recordAudit } from "@/lib/audit-log";
import { emailShell, sendEmailTracked } from "@/lib/email";
import { escapeHtml } from "@/lib/notification-email";
import { appBaseUrl } from "@/lib/app-url";
import { log } from "@/lib/log";
import { getCurrentUsage, type getCurrentTier } from "@/lib/subscription-gates";

type Tier = Awaited<ReturnType<typeof getCurrentTier>>;

const METRIC_KEY = { tokens: "aiTokensPerMonth", requests: "aiRequestsPerMonth" } as const;

function periodOf(now: Date): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Check both measures and send any warning now due. Never throws. */
export async function alertIfNearAiLimit(organizationId: string, tier: Tier, now = new Date()): Promise<{ sent: { metric: AiUsageMetric; threshold: AiUsageThreshold }[] }> {
  const sent: { metric: AiUsageMetric; threshold: AiUsageThreshold }[] = [];
  if (!tier) return { sent };
  try {
    const period = periodOf(now);
    for (const metric of ["tokens", "requests"] as const) {
      const cap = tier.effectiveQuotas[METRIC_KEY[metric]];
      if (!cap || cap <= 0) continue;
      const used = await getCurrentUsage(organizationId, METRIC_KEY[metric]);
      const due = usageThresholdsReached(used, cap);
      if (due.length === 0) continue;

      const done = await db
        .select({ threshold: aiUsageAlerts.threshold })
        .from(aiUsageAlerts)
        .where(and(eq(aiUsageAlerts.organizationId, organizationId), eq(aiUsageAlerts.period, period), eq(aiUsageAlerts.metric, metric)));
      const already = new Set(done.map((d) => d.threshold));
      const pending = due.filter((t) => !already.has(t));
      if (pending.length === 0) continue;

      // Claim every pending threshold; send only the highest (a jump past
      // both says "reached", not "approaching" as well).
      const claimed: AiUsageThreshold[] = [];
      for (const threshold of pending) {
        const [row] = await db
          .insert(aiUsageAlerts)
          .values({ organizationId, period, metric, threshold, used, cap })
          .onConflictDoNothing()
          .returning({ id: aiUsageAlerts.id });
        if (row) claimed.push(threshold);
      }
      if (claimed.length === 0) continue;
      const threshold = claimed.includes(100) ? 100 : 80;
      const recipients = await sendUsageAlert({ organizationId, metric, threshold, used, cap, now });
      await db
        .update(aiUsageAlerts)
        .set({ recipients })
        .where(and(eq(aiUsageAlerts.organizationId, organizationId), eq(aiUsageAlerts.period, period), eq(aiUsageAlerts.metric, metric), eq(aiUsageAlerts.threshold, threshold)));
      await recordAudit({
        organizationId,
        actor: { userId: null },
        action: "ai_engine.usage_alert.sent",
        resourceType: "tenant_subscription",
        resourceId: organizationId,
        metadata: { metric, threshold, used, cap, recipients, period },
      });
      sent.push({ metric, threshold });
    }
  } catch (err) {
    log.warn("[ai-usage-alerts]", "usage warning failed", { organizationId, error: err instanceof Error ? err.message : String(err) });
  }
  return { sent };
}

/** One inbox notice and one email per active company admin; returns how many admins. */
async function sendUsageAlert(input: {
  organizationId: string;
  metric: AiUsageMetric;
  threshold: AiUsageThreshold;
  used: number;
  cap: number;
  now: Date;
}): Promise<number> {
  const { organizationId } = input;
  const admins = await db
    .select({ userId: users.id, email: users.email, name: users.name })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.organizationId, organizationId), eq(memberships.role, "admin"), eq(memberships.status, "active")));
  if (admins.length === 0) return 0;
  const [org] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId)).limit(1);
  const text = usageAlertText({ ...input, orgName: org?.name || "Your company" });
  const link = `${appBaseUrl()}/settings/ai-engine`;

  for (const admin of admins) {
    const [notice] = await db
      .insert(notifications)
      .values({ organizationId, recipientUserId: admin.userId, kind: "ai_usage_threshold", subject: text.subject, body: text.body, linkPath: "/settings/ai-engine" })
      .returning({ id: notifications.id });
    if (!admin.email) continue;
    try {
      const sent = await sendEmailTracked({
        to: admin.email,
        subject: text.subject,
        html: emailShell(
          text.subject,
          `<p style="margin:0 0 16px 0;">${escapeHtml(text.body)}</p><p style="margin:0;"><a href="${escapeHtml(link)}">Open Settings → AI Engine</a></p>`,
        ),
        text: `${text.body}\n\n${link}`,
      });
      // In stub mode (no email key) nothing left: the notice stays unmarked.
      if (notice && !sent.stubbed) await db.update(notifications).set({ emailSentAt: new Date() }).where(and(eq(notifications.id, notice.id), eq(notifications.organizationId, organizationId)));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (notice) await db.update(notifications).set({ emailError: message.slice(0, 500) }).where(and(eq(notifications.id, notice.id), eq(notifications.organizationId, organizationId)));
      log.warn("[ai-usage-alerts]", "email failed", { organizationId, error: message });
    }
  }
  return admins.length;
}
