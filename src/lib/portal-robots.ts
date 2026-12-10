import "server-only";
import { lookup } from "node:dns/promises";
import {
  PORTAL_AGENT,
  ROBOTS_NONE_DETAIL,
  ROBOTS_UNKNOWN_DETAIL,
  isPublicAddress,
  parsePortalAddress,
  robotsFinding,
  type RobotsFinding,
} from "@/lib/portals-logic";

/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 — what a portal's public robots.txt says
 * about automated reading (design §4 step 1, decision 1). One GET of
 * https://<host>/robots.txt, never with the company's password: every
 * hop's host must resolve to public addresses only, at most 3 redirects
 * (each one re-checked), 5 seconds and 256 KB. A 404 means no rules; any
 * other failure is "could not tell". The caller runs it from a plain
 * request (a route), never from a server action, since a site can be slow.
 */
const TIMEOUT_MS = 5000;
const MAX_BYTES = 256 * 1024;
const MAX_REDIRECTS = 3;

export type RobotsCheck = { finding: RobotsFinding; detail: string };

async function hostIsPublic(host: string): Promise<boolean> {
  try {
    const addresses = await lookup(host, { all: true, verbatim: true });
    return addresses.length > 0 && addresses.every((a) => isPublicAddress(a.address));
  } catch {
    return false;
  }
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
    if (total >= MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      break;
    }
  }
  return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, MAX_BYTES));
}

export async function checkPortalRobots(signInUrl: string): Promise<RobotsCheck> {
  const parsed = parsePortalAddress(signInUrl);
  if (!parsed.ok) return { finding: "unknown", detail: ROBOTS_UNKNOWN_DETAIL };
  let target = new URL("/robots.txt", parsed.value.url);
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (target.protocol !== "https:" || !(await hostIsPublic(target.hostname))) return { finding: "unknown", detail: ROBOTS_UNKNOWN_DETAIL };
      const res = await fetch(target, { redirect: "manual", signal: deadline, cache: "no-store", headers: { "User-Agent": `${PORTAL_AGENT} (robots check)` } });
      if (res.status >= 300 && res.status < 400) {
        const next = res.headers.get("location");
        await res.body?.cancel().catch(() => undefined);
        if (!next) break;
        target = new URL(next, target);
        continue;
      }
      if (res.status === 404 || res.status === 410) {
        await res.body?.cancel().catch(() => undefined);
        return { finding: "allowed", detail: ROBOTS_NONE_DETAIL };
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        return { finding: "unknown", detail: ROBOTS_UNKNOWN_DETAIL };
      }
      return robotsFinding(await readCapped(res), parsed.value.path);
    }
  } catch {
    // A timeout, a refused connection or a bad certificate: no answer either way.
  }
  return { finding: "unknown", detail: ROBOTS_UNKNOWN_DETAIL };
}
