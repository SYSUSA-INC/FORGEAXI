import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { organizationPortals, users, type BackgroundJob } from "@/db/schema";
import { loadResourceJob, revalidate, startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { aiJobHref } from "@/lib/ai-jobs-policy";
import { recordAudit } from "@/lib/audit-log";
import { JobPermanentError } from "@/lib/jobs";
import { log } from "@/lib/log";
import { PortalBrowserTimeout, portalBrowserConfigured, runPortalSignIn } from "@/lib/portal-browser";
import {
  decodeCookies,
  parseBrowserReport,
  PORTAL_SIGN_INS_PER_DAY,
  signInEffect,
  signInRefusal,
  type BrowserReport,
  type PortalCookie,
} from "@/lib/portal-read-logic";
import type { PortalStatus } from "@/lib/portals-logic";
import { enforceRateLimit } from "@/lib/rate-limit";
import { canDecryptKeyId, decryptSecret, encryptSecret, keyringStatus } from "@/lib/secret-box";

/**
 * BL-SCOUT-PORTAL-LOGIN part 2a — a portal's sign-in, as the background
 * job `portal_read` (`docs/design/BL-SCOUT-PORTAL-LOGIN.md` §5, §6, §8,
 * §9). This is the only code that decrypts a portal's username and
 * password, and it does so only inside the job, right before the browser
 * needs them. They go to Browserless and nowhere else: not to a log line,
 * an audit entry, the portal's words or the ribbon (the browser's answer
 * is scrubbed of both before anything is kept).
 *
 * The rules: one sign-in a run and the job is never retried (one run
 * only; a failure is final); a refused sign-in, a one-time code or a page
 * without a sign-in form stops the portal until an admin acts; a "not a
 * robot" check marks it Manual; a portal that did not answer in 3 minutes
 * keeps its state. Every use of the password writes `portal.credential_used`.
 *
 * Part 2a runs the sign-in only (Test sign-in); part 2b adds finding and
 * reading the list (mode `read`) and the nightly read.
 */

const PURPOSE = "portal_credential" as const;
const NEEDS_PASSWORD = "Enter the password again.";

type Actor = { userId: string; email?: string | null };

function scoped(organizationId: string, portalId: string) {
  return and(eq(organizationPortals.organizationId, organizationId), eq(organizationPortals.id, portalId), isNull(organizationPortals.removedAt));
}

async function loadPortal(organizationId: string, portalId: string) {
  const [row] = await db
    .select({
      id: organizationPortals.id,
      name: organizationPortals.name,
      status: organizationPortals.status,
      signInUrl: organizationPortals.signInUrl,
      usernameCiphertext: organizationPortals.usernameCiphertext,
      passwordCiphertext: organizationPortals.passwordCiphertext,
      cookiesCiphertext: organizationPortals.cookiesCiphertext,
      keyId: organizationPortals.keyId,
    })
    .from(organizationPortals)
    .where(and(eq(organizationPortals.organizationId, organizationId), eq(organizationPortals.id, portalId), isNull(organizationPortals.removedAt)))
    .limit(1);
  return row ?? null;
}

function hasReadablePassword(p: { usernameCiphertext: string | null; passwordCiphertext: string | null; keyId: string | null }): boolean {
  return !!p.usernameCiphertext && !!p.passwordCiphertext && !!p.keyId && canDecryptKeyId(p.keyId);
}

/**
 * The checks a click makes before anything is queued, so a refusal shows
 * at once: the portal is this company's and live, its state allows a
 * person's sign-in, the browser is set up, its password is readable, and
 * fewer than 4 sign-ins were started on it today.
 */
export async function startPortalSignIn(input: { organizationId: string; actor: Actor; portalId: string }): Promise<StartAiJobResult> {
  const { organizationId, actor, portalId } = input;
  if (!/^[0-9a-f-]{36}$/i.test(portalId)) return { ok: false, error: "That portal was not found." };
  const portal = await loadPortal(organizationId, portalId);
  if (!portal) return { ok: false, error: "That portal was not found." };
  const open = await loadResourceJob({ organizationId, userId: actor.userId, kind: "portal_read", resourceId: portalId });
  if (open?.open) return { ok: true, job: open, reused: true };
  const refused = signInRefusal(portal.status as PortalStatus, "person");
  if (refused) return { ok: false, error: refused };
  if (!portalBrowserConfigured()) return { ok: false, error: "Signing in to portals is not switched on on this server yet. ForgeAXI's team has been told." };
  if (!keyringStatus().available || !hasReadablePassword(portal)) return { ok: false, error: `${NEEDS_PASSWORD} Use Change password.` };
  const limit = await enforceRateLimit({ key: `portal-sign-in:${organizationId}:${portalId}`, limit: PORTAL_SIGN_INS_PER_DAY, windowSeconds: 86_400 });
  if (!limit.ok) return { ok: false, error: `This portal was signed in to ${PORTAL_SIGN_INS_PER_DAY} times today, the most a day. Try again tomorrow.` };
  return startAiJob({ organizationId, actor, kind: "portal_read", resourceId: portalId, options: { mode: "test" } });
}

async function actorOf(job: BackgroundJob): Promise<{ userId: string | null; email: string | null }> {
  if (!job.requestedByUserId) return { userId: null, email: "system" };
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, job.requestedByUserId)).limit(1);
  return { userId: u ? job.requestedByUserId : null, email: u?.email ?? "system" };
}

/** The job. Whatever happens, it is not run again on its own. */
export async function handlePortalRead(job: BackgroundJob): Promise<{ message: string; href: string }> {
  try {
    return await signIn(job);
  } catch (err) {
    if (err instanceof JobPermanentError) throw err;
    log.error("[portal-read]", "sign-in job failed", { jobId: job.id, organizationId: job.organizationId, error: err instanceof Error ? err.name : "unknown" });
    throw new JobPermanentError("The sign-in could not be run just now. Try again later.");
  }
}

async function signIn(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const organizationId = job.organizationId;
  const portalId = job.resourceId;
  const mode: "test" | "read" = job.payload?.mode === "read" ? "read" : "test";
  const by = job.requestedByUserId ? "person" : "schedule";
  const href = aiJobHref("portal_read", portalId);

  const portal = await loadPortal(organizationId, portalId);
  if (!portal) throw new JobPermanentError("That portal was removed.");
  const refused = signInRefusal(portal.status as PortalStatus, by);
  if (refused) throw new JobPermanentError(refused);
  if (!portalBrowserConfigured()) throw new JobPermanentError("Signing in to portals is not switched on on this server yet.");

  const ctx = { purpose: PURPOSE, organizationId, subject: portalId };
  let username: string;
  let password: string;
  let kept: PortalCookie[] = [];
  try {
    if (!hasReadablePassword(portal)) throw new Error("unreadable");
    username = decryptSecret(portal.usernameCiphertext!, ctx);
    password = decryptSecret(portal.passwordCiphertext!, ctx);
  } catch {
    await db
      .update(organizationPortals)
      .set({ status: "needs_attention", statusDetail: NEEDS_PASSWORD, updatedAt: new Date() })
      .where(scoped(organizationId, portalId));
    revalidate(["/settings/portals"]);
    throw new JobPermanentError(`${portal.name}: ${NEEDS_PASSWORD}`);
  }
  if (portal.cookiesCiphertext) {
    try {
      kept = decodeCookies(decryptSecret(portal.cookiesCiphertext, ctx));
    } catch {
      kept = [];
    }
  }

  let report: BrowserReport;
  try {
    const raw = await runPortalSignIn({ signInUrl: portal.signInUrl, username, password, cookies: kept, mode });
    report = parseBrowserReport(raw, [username, password]);
  } catch (err) {
    report =
      err instanceof PortalBrowserTimeout
        ? { outcome: "timeout", message: "", cookies: [], usedCookies: false }
        : { outcome: "error", message: "", cookies: [], usedCookies: false };
  }

  const effect = signInEffect(report.outcome, report.message, portal.name);
  const now = new Date();
  const cookies =
    effect.cookies === "replace"
      ? report.cookies.length
        ? { cookiesCiphertext: encryptSecret(JSON.stringify(report.cookies), ctx).ciphertext, cookiesSavedAt: now }
        : // Signed in on the kept cookies, or the portal set none: keep what there is.
          {}
      : effect.cookies === "drop"
        ? { cookiesCiphertext: null, cookiesSavedAt: null }
        : {};
  // A password changed while the browser ran is the admin's newer word: leave its state alone.
  await db
    .update(organizationPortals)
    .set({
      lastSignInAt: now,
      lastSignInOutcome: report.outcome,
      ...(effect.status ? { status: effect.status } : {}),
      ...(effect.statusDetail !== null ? { statusDetail: effect.statusDetail } : {}),
      ...cookies,
      updatedAt: now,
    })
    .where(and(scoped(organizationId, portalId), eq(organizationPortals.passwordCiphertext, portal.passwordCiphertext!)));

  await recordAudit({
    organizationId,
    actor: await actorOf(job),
    action: "portal.credential_used",
    resourceType: "organization_portal",
    resourceId: portalId,
    metadata: { jobId: job.id, mode, by, outcome: report.outcome, onKeptCookies: report.usedCookies, cookiesKept: effect.cookies === "replace" ? report.cookies.length : 0 },
  });
  revalidate(["/settings/portals"]);
  if (effect.failed) throw new JobPermanentError(effect.ribbon);
  return { message: effect.ribbon, href };
}
