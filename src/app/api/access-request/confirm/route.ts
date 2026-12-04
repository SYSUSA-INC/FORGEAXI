import { NextResponse } from "next/server";
import { confirmAccessRequest } from "@/lib/access-requests";
import { log } from "@/lib/log";
import { enforceRateLimit, ipFromRequest } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * BL-ACCESS-REQUEST phase 2a — the confirmation link's button
 * (docs/design/BL-ACCESS-REQUEST.md §4.1). A POST, not the link itself,
 * so a mail scanner that opens links cannot confirm for the person. The
 * answer is `ok` for every routing outcome (decision 5); only an
 * unknown, used or expired link is refused.
 */
export async function POST(req: Request) {
  try {
    const ip = ipFromRequest(req);
    const limit = await enforceRateLimit({ key: `access-request-confirm:ip:${ip}`, limit: 20, windowSeconds: 3600, failClosed: true });
    if (!limit.ok) {
      return NextResponse.json({ ok: false, error: "Too many attempts. Try again in an hour." }, { status: 429 });
    }
    let payload: Record<string, unknown>;
    try {
      payload = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
    }
    const requestId = typeof payload.id === "string" ? payload.id : "";
    const token = typeof payload.token === "string" ? payload.token : "";
    const result = await confirmAccessRequest({ requestId, token });
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: "This link has expired or was already used. You can ask for access again." },
        { status: 410 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    log.error("[access-request]", "confirm failed", { error: err });
    return NextResponse.json({ ok: false, error: "Unexpected server error. Please try again." }, { status: 500 });
  }
}
