import { NextResponse, type NextRequest } from "next/server";
import { dispatchAmendmentWatch } from "@/lib/amendment-watch";
import { log } from "@/lib/log";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * BL-SCOUT-AMEND — Vercel Cron handler for the amendment watch.
 *
 * Wired in vercel.json at "/api/cron/amendment-watch", 09:45 UTC daily,
 * after the 09:00 scout (which puts opportunities whose solicitation has a
 * new notice at the front). Checks every open opportunity with a SAM.gov
 * notice for new notices and attachments, files them and tells the team
 * (see `dispatchAmendmentWatch` for the budget and how a failing key is
 * contained).
 *
 * Auth: Bearer ${CRON_SECRET} — same pattern as all other cron routes.
 */
export async function GET(req: NextRequest) {
  const denied = verifyCronAuth(req, "[amendment-watch-cron]");
  if (denied) return denied;

  try {
    const result = await dispatchAmendmentWatch();
    log.info("[amendment-watch-cron]", "run complete", result);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    log.error("[amendment-watch-cron]", "cron run failed", { error: err });
    return NextResponse.json({ ok: false, error: "Cron run failed; see logs." }, { status: 500 });
  }
}
