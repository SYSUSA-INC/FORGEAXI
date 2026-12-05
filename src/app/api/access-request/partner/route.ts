import { NextResponse } from "next/server";
import { HONEYPOT_FIELD, signupBotSignal } from "@/lib/account-hygiene-logic";
import { ACCESS_REQUEST_LIMITS, PARTNER_LINK_REFUSAL_TEXT, validateAccessRequest } from "@/lib/access-request-logic";
import { domainRefusesMail, UNDELIVERABLE_MESSAGE } from "@/lib/email-deliverability";
import { log } from "@/lib/log";
import { submitPartnerLinkRequest } from "@/lib/partner-request-links";
import { enforceRateLimit, ipFromRequest } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * BL-ACCESS-REQUEST phase 4 (docs/design/BL-ACCESS-REQUEST.md §7.4) — a
 * partner colleague's form, sent with the request link. The same limits
 * and bot checks as the company form (§4.4). The link is used once; a used,
 * expired or no-longer-valid link is refused with the reason, which tells
 * the holder nothing they were not already sent.
 */
export async function POST(req: Request) {
  try {
    const ip = ipFromRequest(req);
    const limit = await enforceRateLimit({ key: `access-request:ip:${ip}`, limit: ACCESS_REQUEST_LIMITS.perIpPerHour, windowSeconds: 3600, failClosed: true });
    if (!limit.ok) {
      return NextResponse.json({ ok: false, error: "Too many requests from this network. Try again in an hour." }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
    }
    let payload: Record<string, unknown>;
    try {
      payload = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
    }
    const token = typeof payload.token === "string" ? payload.token : "";
    if (!token) return NextResponse.json({ ok: false, error: "This link is not valid." }, { status: 400 });

    const bot = signupBotSignal({ honeypot: payload[HONEYPOT_FIELD], elapsedMs: payload.elapsedMs });
    if (bot) {
      log.warn("[access-request/partner]", "request dropped as automated", { signal: bot, ip });
      return NextResponse.json({ ok: true });
    }

    const checked = validateAccessRequest(payload, { allowPublicMailbox: true });
    if (!checked.ok) return NextResponse.json({ ok: false, field: checked.field, error: checked.error }, { status: 400 });
    if (await domainRefusesMail(checked.value.email)) {
      return NextResponse.json({ ok: false, field: "email", error: UNDELIVERABLE_MESSAGE }, { status: 400 });
    }
    const perEmail = await enforceRateLimit({
      key: `access-request:email:${checked.value.email}`,
      limit: ACCESS_REQUEST_LIMITS.perEmailPerDay,
      windowSeconds: 86_400,
      failClosed: true,
    });
    if (!perEmail.ok) return NextResponse.json({ ok: false, error: "This address has asked too many times today. Try again tomorrow." }, { status: 429 });

    const result = await submitPartnerLinkRequest({ token, value: checked.value, sourceIp: ip });
    if (!result.ok) {
      const error = result.refusal === "unknown" ? "This link is not valid. Ask the colleague who sent it for a new one." : PARTNER_LINK_REFUSAL_TEXT[result.refusal];
      return NextResponse.json({ ok: false, error }, { status: 410 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    log.error("[access-request/partner]", "unhandled error", { error: err });
    return NextResponse.json({ ok: false, error: "Unexpected server error. Please try again." }, { status: 500 });
  }
}
