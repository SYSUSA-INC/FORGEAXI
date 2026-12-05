import { NextResponse, type NextRequest } from "next/server";
import { pollInboundMailbox } from "@/lib/inbound-graph";
import { log } from "@/lib/log";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * BL-SCOUT-INBOX — Vercel Cron handler that reads FORGE's shared Exchange
 * mailbox (Microsoft Graph) for the emails portals send to companies' bid
 * addresses. Wired in vercel.json at "/api/cron/inbound-mail", every 15
 * minutes (it was two until 2026-11: see docs/ADMIN_MANUAL.md §8, "Why
 * the frequent jobs share one quarter-hour"). Does nothing until the Graph settings are set (ADMIN_MANUAL §3.7).
 *
 * Auth: Bearer ${CRON_SECRET} — same pattern as all other cron routes.
 */
export async function GET(req: NextRequest) {
  const denied = verifyCronAuth(req, "[inbound-mail-cron]");
  if (denied) return denied;

  try {
    const result = await pollInboundMailbox();
    log.info("[inbound-mail-cron]", "run complete", result);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    log.error("[inbound-mail-cron]", "cron run failed", { error: err });
    return NextResponse.json({ ok: false, error: "Cron run failed; see logs." }, { status: 500 });
  }
}
