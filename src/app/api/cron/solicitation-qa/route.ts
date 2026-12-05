import { NextResponse, type NextRequest } from "next/server";
import { dispatchSolicitationQaPolls } from "@/lib/solicitation-qa";
import { log } from "@/lib/log";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * BL-STAB-7d — Vercel Cron handler for the daily Q&A check.
 *
 * Wired in vercel.json at "/api/cron/solicitation-qa", 08:15 UTC daily.
 * Polls the SAM.gov notices of live solicitations for new Q&A, each on
 * its company's key (see `dispatchSolicitationQaPolls` for the budget and
 * how a failing key is contained). It used to share the 60 s key-date
 * tick, where a few slow SAM.gov answers ran out its time.
 *
 * Auth: Bearer ${CRON_SECRET} — same pattern as all other cron routes.
 */
export async function GET(req: NextRequest) {
  const denied = verifyCronAuth(req, "[solicitation-qa-cron]");
  if (denied) return denied;

  try {
    const result = await dispatchSolicitationQaPolls();
    log.info("[solicitation-qa-cron]", "run complete", result);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    log.error("[solicitation-qa-cron]", "cron run failed", { error: err });
    return NextResponse.json({ ok: false, error: "Cron run failed; see logs." }, { status: 500 });
  }
}
