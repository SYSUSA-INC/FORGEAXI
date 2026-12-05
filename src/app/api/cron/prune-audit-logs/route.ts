import { NextResponse, type NextRequest } from "next/server";
import { pruneAuditLogsAcrossTenants } from "@/lib/audit-log";
import { pruneAiCallLogs } from "@/lib/ai-telemetry";
import { log } from "@/lib/log";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * BL-12c — Vercel Cron handler for the daily audit-log prune.
 *
 * Wired in vercel.json:
 *   { "path": "/api/cron/prune-audit-logs", "schedule": "30 3 * * *" }
 *
 * Fires at 03:30 UTC daily — half an hour after the cert refresh
 * cron's monthly run so the two never overlap on the first of the
 * month. The route deletes any audit_log row older than the owning
 * tenant's `organization.audit_retention_days` window. Tenants
 * default to 365 days; admins adjust under /settings.
 *
 * Auth: requires `Authorization: Bearer <CRON_SECRET>` (Vercel Cron
 * sends this automatically). Same posture as the cert cron.
 */
export async function GET(req: NextRequest) {
  const denied = verifyCronAuth(req, "[audit-prune-cron]");
  if (denied) return denied;

  try {
    const result = await pruneAuditLogsAcrossTenants();
    log.info("[audit-prune-cron]", "prune complete", result);

    // BL-AI-TELEMETRY — the AI call ledger rides this cron rather than
    // adding another schedule. Its failure must not mask a successful
    // audit prune, so it gets its own try/catch and its own log line.
    let aiCallLog: { rowsDeleted: number; retentionDays: number } | { error: string };
    try {
      aiCallLog = await pruneAiCallLogs();
      log.info("[audit-prune-cron]", "ai_call_log prune complete", aiCallLog);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log.error("[audit-prune-cron]", "ai_call_log prune failed", { error: message });
      aiCallLog = { error: "ai_call_log prune failed; see logs." };
    }

    return NextResponse.json({ ok: true, ...result, aiCallLog });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.error("[audit-prune-cron]", "cron run failed", { error: message });
    return NextResponse.json(
      { ok: false, error: "Cron run failed; see logs." },
      { status: 500 },
    );
  }
}
