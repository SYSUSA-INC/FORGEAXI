import { NextResponse } from "next/server";
import { HONEYPOT_FIELD, signupBotSignal } from "@/lib/account-hygiene-logic";
import { ACCESS_REQUEST_LIMITS, validateAccessRequest } from "@/lib/access-request-logic";
import { submitAccessRequest } from "@/lib/access-requests";
import { domainRefusesMail, UNDELIVERABLE_MESSAGE } from "@/lib/email-deliverability";
import { log } from "@/lib/log";
import { enforceRateLimit, ipFromRequest } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * BL-ACCESS-REQUEST phase 2a — the public Request access endpoint
 * (docs/design/BL-ACCESS-REQUEST.md §4.1, §4.4). Writes an unconfirmed
 * request and emails a confirmation link; it looks up no company, so the
 * answer is the same for every address (decision 5). Errors speak only
 * of what was typed. Bot checks answer with a fake success; an address
 * past its daily limit gets the same success and no email.
 */
export async function POST(req: Request) {
  try {
    const ip = ipFromRequest(req);
    const limit = await enforceRateLimit({
      key: `access-request:ip:${ip}`,
      limit: ACCESS_REQUEST_LIMITS.perIpPerHour,
      windowSeconds: 3600,
      failClosed: true,
    });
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
      log.warn("[access-request]", "request dropped as automated", { signal: bot, ip });
      return NextResponse.json({ ok: true });
    }

    const checked = validateAccessRequest(payload);
    if (!checked.ok) {
      return NextResponse.json({ ok: false, field: checked.field, error: checked.error }, { status: 400 });
    }

    // The confirmation has to be able to arrive (a fact about the
    // domain's mail servers, not about ForgeAXI's customers).
    if (await domainRefusesMail(checked.value.email)) {
      return NextResponse.json({ ok: false, field: "email", error: UNDELIVERABLE_MESSAGE }, { status: 400 });
    }

    const perEmail = await enforceRateLimit({
      key: `access-request:email:${checked.value.email}`,
      limit: ACCESS_REQUEST_LIMITS.perEmailPerDay,
      windowSeconds: 86_400,
      failClosed: true,
    });
    if (!perEmail.ok) {
      log.warn("[access-request]", "address over its daily limit", { ip });
      return NextResponse.json({ ok: true });
    }

    await submitAccessRequest({ value: checked.value, sourceIp: ip });
    return NextResponse.json({ ok: true });
  } catch (err) {
    log.error("[access-request]", "unhandled error", { error: err });
    return NextResponse.json({ ok: false, error: "Unexpected server error. Please try again." }, { status: 500 });
  }
}
