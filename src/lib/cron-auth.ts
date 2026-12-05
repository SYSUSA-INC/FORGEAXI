import "server-only";
import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { log } from "@/lib/log";

/**
 * BL-TENANT-AUDIT part 2a (R-1) — the one check every cron route makes.
 *
 * Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`. The routes used
 * to compare that header with `!==`, which returns at the first differing
 * byte. Both sides are hashed to the same length here and compared with
 * `timingSafeEqual`, so the time taken says nothing about the secret.
 *
 * Returns `null` when the call may run, or the response to send: 500 when
 * CRON_SECRET is not set (the route refuses to run open), 401 otherwise.
 */
export function verifyCronAuth(req: Request, tag: string): NextResponse | null {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET not set. Cron auth is required — refusing to run open-bar." },
      { status: 500 },
    );
  }
  const auth = req.headers.get("authorization") ?? "";
  if (!sameSecret(auth, `Bearer ${secret}`)) {
    log.warn(tag, "unauthorized call", { hasAuth: auth.length > 0 });
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  return null;
}

/** Constant-time string equality (both sides hashed to 32 bytes first). */
export function sameSecret(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

