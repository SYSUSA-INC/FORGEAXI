import "server-only";
import { and, eq, isNotNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { organizationPortals } from "@/db/schema";
import { aiPrecheck, revalidate, startAiJob } from "@/lib/ai-jobs";
import { recordAudit } from "@/lib/audit-log";
import { log } from "@/lib/log";
import { closePortalBrowser, PortalBrowserTimeout, runPortalCode, type PortalBrowserHandle } from "@/lib/portal-browser";
import {
  CODE_EXPIRED_DETAIL,
  codeEffect,
  decodeBrowserHandle,
  normalizeCode,
  parseCodeReport,
  PORTAL_CODE_TRIES,
  PORTAL_READ_TIMEOUT_MS,
  type CodeReport,
} from "@/lib/portal-read-logic";
import { enforceRateLimit } from "@/lib/rate-limit";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";

/**
 * BL-SCOUT-PORTAL-LOGIN part 3b — a company admin types the one-time code
 * a portal asked for (`docs/design/BL-SCOUT-PORTAL-LOGIN.md` §7, decision
 * 7: "Any company admin"). The sign-in job (`lib/portal-read.ts`) left the
 * portal's page open on Browserless and the portal Waiting for a code;
 * this types the code into that page once, and:
 * - signed in: keeps the cookies; a test ends there and the browser is
 *   stopped; a read goes on in the background job (`portal_read`, payload
 *   `resume`) in the same browser, so no password is typed again;
 * - the portal did not take the code: the page keeps waiting, and the
 *   code may be typed again (3 tries in 15 minutes, within the 10 minutes);
 * - anything else: the browser is stopped and the portal takes the state
 *   `codeEffect` gives it.
 * The code goes to the browser and nowhere else: not to the database, a
 * job, a log line or the audit (`portal.code_entered` says who and how it
 * went). Called through a plain request, never a server action that waits.
 *
 * `sweepPortalCodeWaits` (the jobs cron) stops a page no one typed a code
 * into within 10 minutes; the portal then waits for its next read.
 */

const PURPOSE = "portal_credential" as const;

type Actor = { userId: string; email?: string | null };
export type EnterCodeResult = { ok: true; message: string } | { ok: false; error: string };

export async function enterPortalCode(input: { organizationId: string; actor: Actor; portalId: string; code: unknown }): Promise<EnterCodeResult> {
  const { organizationId, actor, portalId } = input;
  if (!/^[0-9a-f-]{36}$/i.test(portalId)) return { ok: false, error: "That portal was not found." };
  const code = normalizeCode(input.code);
  if (!code) return { ok: false, error: "Type the code as the portal sent it: 4 to 12 letters or digits." };

  const [portal] = await db
    .select({
      id: organizationPortals.id,
      name: organizationPortals.name,
      status: organizationPortals.status,
      codeBrowserCiphertext: organizationPortals.codeBrowserCiphertext,
      codeExpiresAt: organizationPortals.codeExpiresAt,
      codeMode: organizationPortals.codeMode,
      usernameCiphertext: organizationPortals.usernameCiphertext,
      removedAt: organizationPortals.removedAt,
    })
    .from(organizationPortals)
    .where(and(eq(organizationPortals.organizationId, organizationId), eq(organizationPortals.id, portalId)))
    .limit(1);
  if (!portal || portal.removedAt) return { ok: false, error: "That portal was not found." };
  const typing = `Another admin is typing the code for ${portal.name}.`;
  // While a code is being typed, the page is taken (its address cleared) but the wait goes on.
  if (portal.status === "waiting_code" && !portal.codeBrowserCiphertext && portal.codeExpiresAt && portal.codeExpiresAt.getTime() > Date.now()) {
    return { ok: false, error: typing };
  }
  if (portal.status !== "waiting_code" || !portal.codeBrowserCiphertext || !portal.codeExpiresAt) {
    return { ok: false, error: `${portal.name} is not waiting for a code now.` };
  }
  if (portal.codeExpiresAt.getTime() <= Date.now()) {
    return { ok: false, error: `The 10 minutes to type the code for ${portal.name} are over. It waits for its next read.` };
  }
  const limit = await enforceRateLimit({ key: `portal-code:${organizationId}:${portalId}`, limit: PORTAL_CODE_TRIES, windowSeconds: 15 * 60 });
  if (!limit.ok) return { ok: false, error: `A code was typed for ${portal.name} ${PORTAL_CODE_TRIES} times. Wait for its next read.` };

  // Take the page: one admin types at a time; a second sees it taken.
  const taken = await db
    .update(organizationPortals)
    .set({ codeBrowserCiphertext: null, updatedAt: new Date() })
    .where(
      and(
        eq(organizationPortals.organizationId, organizationId),
        eq(organizationPortals.id, portalId),
        eq(organizationPortals.status, "waiting_code"),
        eq(organizationPortals.codeBrowserCiphertext, portal.codeBrowserCiphertext),
      ),
    )
    .returning({ id: organizationPortals.id });
  if (!taken.length) return { ok: false, error: typing };

  const ctx = { purpose: PURPOSE, organizationId, subject: portalId };
  let handle: PortalBrowserHandle | null = null;
  try {
    handle = decodeBrowserHandle(decryptSecret(portal.codeBrowserCiphertext, ctx));
  } catch {
    handle = null;
  }
  const mode: "test" | "read" = portal.codeMode === "read" ? "read" : "test";
  const secrets = [code];
  try {
    if (portal.usernameCiphertext) secrets.push(decryptSecret(portal.usernameCiphertext, ctx));
  } catch {
    // The portal's words are scrubbed of the code alone.
  }

  let report: CodeReport;
  if (!handle) {
    report = { outcome: "code_gone", message: "", cookies: [], usedCookies: false };
  } else {
    try {
      report = parseCodeReport(await runPortalCode(handle, code), secrets);
    } catch (err) {
      report = { outcome: err instanceof PortalBrowserTimeout ? "timeout" : "error", message: "", cookies: [], usedCookies: false };
    }
  }

  const effect = codeEffect(report.outcome, report.message, portal.name);
  const now = new Date();
  let readQueued = false;
  let answer = effect.answer;
  const set: Partial<typeof organizationPortals.$inferInsert> = { status: effect.status, statusDetail: effect.statusDetail, updatedAt: now };
  if (effect.keepWaiting && handle) {
    set.codeBrowserCiphertext = encryptSecret(JSON.stringify(handle), ctx).ciphertext;
  } else {
    set.codeAskedAt = null;
    set.codeExpiresAt = null;
    set.codeMode = null;
    set.lastSignInAt = now;
    set.lastSignInOutcome = effect.ok ? "signed_in" : effect.status === "manual" ? "captcha" : effect.status === "needs_attention" ? "failed" : "error";
  }
  if (effect.cookies === "replace" && report.cookies.length) {
    set.cookiesCiphertext = encryptSecret(JSON.stringify(report.cookies), ctx).ciphertext;
    set.cookiesSavedAt = now;
  } else if (effect.cookies === "drop") {
    set.cookiesCiphertext = null;
    set.cookiesSavedAt = null;
  }

  if (effect.continue && mode === "read" && handle) {
    const refused = await aiPrecheck({ organizationId, userId: actor.userId, feature: "portal_read" });
    if (refused) {
      answer = `${effect.answer} The read can't run: ${refused}`;
    } else {
      // The signed-in page goes to the read, which stops the browser (a read's 3 minutes, and 2 to start).
      set.codeBrowserCiphertext = encryptSecret(JSON.stringify(handle), ctx).ciphertext;
      set.codeExpiresAt = new Date(now.getTime() + PORTAL_READ_TIMEOUT_MS + 2 * 60_000);
      set.statusDetail = "Signed in with the code. Reading the list now.";
      readQueued = true;
    }
  }
  await db
    .update(organizationPortals)
    .set(set)
    .where(and(eq(organizationPortals.organizationId, organizationId), eq(organizationPortals.id, portalId)));
  // The page goes on waiting, or to the read; otherwise it is stopped now.
  if (handle && !effect.keepWaiting && !readQueued) await closePortalBrowser(handle);

  await recordAudit({
    organizationId,
    actor: { userId: actor.userId, email: actor.email ?? null },
    action: "portal.code_entered",
    resourceType: "organization_portal",
    resourceId: portalId,
    // Who typed it and how it went; never the code.
    metadata: { mode, outcome: report.outcome, readQueued, cookiesKept: effect.cookies === "replace" ? report.cookies.length : 0 },
  });

  if (readQueued) {
    const started = await startAiJob({ organizationId, actor, kind: "portal_read", resourceId: portalId, options: { mode: "read", resume: true } });
    if (!started.ok) {
      log.error("[portal-code]", "could not queue the read after a code", { organizationId, portalId });
      answer = `${effect.answer} The read could not be started: ${started.error}`;
    } else {
      answer = `${effect.answer} Reading the list now; the finds appear in Scout.`;
    }
  }
  revalidate(["/settings/portals"]);
  return effect.ok ? { ok: true, message: answer } : { ok: false, error: answer };
}

/**
 * The jobs cron: every page kept for a code whose time is up is stopped.
 * A portal still Waiting for a code goes back to Ready (it waits for its
 * next read, nothing is retried); a read that never took its signed-in
 * page just loses it.
 */
export async function sweepPortalCodeWaits(now: Date = new Date()): Promise<{ closed: number }> {
  // isolation: the jobs cron sweeps every company's kept pages; each update below is scoped to the row's own organization.
  const rows = await db
    .select({
      id: organizationPortals.id,
      organizationId: organizationPortals.organizationId,
      status: organizationPortals.status,
      codeBrowserCiphertext: organizationPortals.codeBrowserCiphertext,
      codeExpiresAt: organizationPortals.codeExpiresAt,
    })
    .from(organizationPortals)
    // A page still kept, or a portal left waiting by a code typing that never finished.
    .where(and(lt(organizationPortals.codeExpiresAt, now), or(isNotNull(organizationPortals.codeBrowserCiphertext), eq(organizationPortals.status, "waiting_code"))))
    .limit(200);
  let closed = 0;
  for (const r of rows) {
    const waiting = r.status === "waiting_code";
    const taken = await db
      .update(organizationPortals)
      .set({
        codeBrowserCiphertext: null,
        codeAskedAt: null,
        codeExpiresAt: null,
        codeMode: null,
        ...(waiting ? { status: "ready" as const, statusDetail: CODE_EXPIRED_DETAIL } : {}),
        updatedAt: now,
      })
      // Taken only as it was read: an admin typing a code meanwhile changes it.
      .where(and(eq(organizationPortals.organizationId, r.organizationId), eq(organizationPortals.id, r.id), eq(organizationPortals.codeExpiresAt, r.codeExpiresAt!)))
      .returning({ id: organizationPortals.id });
    if (!taken.length) continue;
    let handle: PortalBrowserHandle | null = null;
    try {
      if (r.codeBrowserCiphertext) handle = decodeBrowserHandle(decryptSecret(r.codeBrowserCiphertext, { purpose: PURPOSE, organizationId: r.organizationId, subject: r.id }));
    } catch {
      handle = null;
    }
    if (handle) await closePortalBrowser(handle);
    closed += 1;
    if (waiting) {
      await recordAudit({
        organizationId: r.organizationId,
        actor: { userId: null, email: "system" },
        action: "portal.code_expired",
        resourceType: "organization_portal",
        resourceId: r.id,
        metadata: { waitedMinutes: 10 },
      });
    }
  }
  if (closed) revalidate(["/settings/portals"]);
  return { closed };
}
