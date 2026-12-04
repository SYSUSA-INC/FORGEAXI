import { NextResponse } from "next/server";
import { HONEYPOT_FIELD, signupBotSignal } from "@/lib/account-hygiene-logic";
import { log } from "@/lib/log";
import { enforceRateLimit, ipFromRequest } from "@/lib/rate-limit";
import { domainRefusesMail, UNDELIVERABLE_MESSAGE } from "@/lib/email-deliverability";
import { submitTrialRequest } from "@/lib/trial-requests";
import { validateTrialRequest } from "@/lib/trial-request-logic";

export const runtime = "nodejs";

/**
 * BL-AUTH-ABUSE Slice 2b — the public Request-a-trial endpoint. Queues a
 * request for a platform admin; never creates an account or a workspace.
 * Company email only; same bot checks as self-service sign-up (honeypot
 * and fill time answered with a fake success); 3 requests per IP per hour
 * and 3 per address per day.
 *
 * BL-TRIAL-SAME-REPLY (owner, 2026-12-04, "Same reply always"): the
 * answer never says whether a company already uses ForgeAXI. An address
 * at an existing customer gets the same thank-you as everyone, and an
 * email (to that address only) naming its company and how to request
 * access.
 */
export async function POST(req: Request) {
  try {
    const ip = ipFromRequest(req);
    const limit = await enforceRateLimit({ key: `trial-request:ip:${ip}`, limit: 3, windowSeconds: 3600 });
    if (!limit.ok) {
      return NextResponse.json(
        { ok: false, error: "Too many requests from this network. Try again in an hour." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
      );
    }

    let payload: Record<string, unknown>;
    try {
      payload = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
    }

    const bot = signupBotSignal({ honeypot: payload[HONEYPOT_FIELD], elapsedMs: payload.elapsedMs });
    if (bot) {
      log.warn("[trial-request]", "request dropped as automated", { signal: bot, ip });
      return NextResponse.json({ ok: true });
    }

    const checked = validateTrialRequest(payload);
    if (!checked.ok) {
      return NextResponse.json({ ok: false, field: checked.field, error: checked.error }, { status: 400 });
    }

    // BL-STAB-8b-2 — the approval invite has to be able to arrive.
    if (await domainRefusesMail(checked.value.email)) {
      return NextResponse.json({ ok: false, field: "email", error: UNDELIVERABLE_MESSAGE }, { status: 400 });
    }

    // The email this may send goes to the typed address: at most 3 a day,
    // so the form cannot be used to flood someone's inbox.
    const perEmail = await enforceRateLimit({ key: `trial-request:email:${checked.value.email}`, limit: 3, windowSeconds: 86_400 });
    if (!perEmail.ok) {
      log.warn("[trial-request]", "address over its daily limit", { ip });
      return NextResponse.json({ ok: true });
    }

    // Queued, already waiting, or a company already on ForgeAXI (that
    // person is emailed): the same answer every time.
    await submitTrialRequest({ value: checked.value, sourceIp: ip });
    return NextResponse.json({ ok: true });
  } catch (err) {
    log.error("[trial-request]", "unhandled error", { error: err });
    return NextResponse.json({ ok: false, error: "Unexpected server error. Please try again." }, { status: 500 });
  }
}
