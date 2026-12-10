import { NextResponse, type NextRequest } from "next/server";
import { runScoutCron } from "@/lib/scout";
import { queueNightlyPortalReads } from "@/lib/portal-read";
import { log } from "@/lib/log";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * BL-AIP-7b — Vercel Cron handler for the nightly scout.
 *
 * Wired in vercel.json at "/api/cron/scout", 09:00 UTC daily (before
 * the US working day). For every enabled tenant not scouted in the last
 * twenty hours: re-run its NAICS codes and keywords against SAM.gov,
 * turn watchlisted awards ending within six months into recompete
 * candidates, score each find against the tenant's history and triage
 * the best ten with the model. See `runScoutCron` for budgets. Then the
 * companies' procurement portals' nightly reads are queued (BL-SCOUT-
 * PORTAL-LOGIN part 2b), one background job each.
 *
 * Auth: Bearer ${CRON_SECRET} — same pattern as all other cron routes.
 */
export async function GET(req: NextRequest) {
  const denied = verifyCronAuth(req, "[scout-cron]");
  if (denied) return denied;

  try {
    const result = await runScoutCron();
    log.info("[scout-cron]", "run complete", result);
    // BL-SCOUT-PORTAL-LOGIN part 2b — after the Scout, each Ready portal's nightly read is queued for the jobs cron.
    const portals = await queueNightlyPortalReads().catch((err) => {
      log.error("[scout-cron]", "could not queue portal reads", { error: err instanceof Error ? err.message : "unknown" });
      return { queued: 0, skipped: 0 };
    });
    return NextResponse.json({ ok: true, ...result, portalReads: portals });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.error("[scout-cron]", "cron run failed", { error: message });
    return NextResponse.json({ ok: false, error: "Cron run failed; see logs." }, { status: 500 });
  }
}
