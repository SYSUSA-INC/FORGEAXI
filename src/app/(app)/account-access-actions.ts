"use server";

/**
 * BL-ACCESS-REQUEST phase 2b part 2 — "Request access to my company" in
 * the signed-in account menu (docs/design/BL-ACCESS-REQUEST.md §4.2).
 * The person's address is already verified, so there is no confirmation
 * step; the request routes as the confirmation link routes it, and the
 * screen shows the same sentence whatever happened (decision 5). Rate
 * limited per network and per address, sharing the public form's daily
 * allowance for the address.
 */
import { headers } from "next/headers";
import { requireAuth } from "@/lib/auth-helpers";
import { ACCESS_REQUEST_CONFIRMED_MESSAGE, ACCESS_REQUEST_LIMITS } from "@/lib/access-request-logic";
import { submitSignedInAccessRequest } from "@/lib/access-requests";
import { log } from "@/lib/log";
import { enforceRateLimit } from "@/lib/rate-limit";

export async function requestCompanyAccessAction(): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";

  const perIp = await enforceRateLimit({
    key: `access-request:ip:${ip}`,
    limit: ACCESS_REQUEST_LIMITS.perIpPerHour,
    windowSeconds: 3600,
    failClosed: true,
  });
  if (!perIp.ok) return { ok: false, error: "Too many requests from this network. Try again in an hour." };
  const perAddress = await enforceRateLimit({
    key: `access-request:email:${(actor.email ?? actor.id).toLowerCase()}`,
    limit: ACCESS_REQUEST_LIMITS.perEmailPerDay,
    windowSeconds: 86_400,
    failClosed: true,
  });
  if (!perAddress.ok) return { ok: false, error: "You have asked several times today. Try again tomorrow." };

  try {
    await submitSignedInAccessRequest({ userId: actor.id, sourceIp: ip });
  } catch (err) {
    log.error("[account-access]", "signed-in access request failed", { error: err });
    return { ok: false, error: "Something went wrong. Try again in a moment." };
  }
  return { ok: true, message: ACCESS_REQUEST_CONFIRMED_MESSAGE };
}
