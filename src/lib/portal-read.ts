import "server-only";
import { and, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { organizationPortals, users, type BackgroundJob } from "@/db/schema";
import { aiPrecheck, loadResourceJob, revalidate, startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { aiJobHref } from "@/lib/ai-jobs-policy";
import { recordAudit } from "@/lib/audit-log";
import { enqueueJob, JobPermanentError } from "@/lib/jobs";
import { ensureFeature } from "@/lib/subscription-gates";
import { log } from "@/lib/log";
import {
  closePortalBrowser,
  PortalBrowserTimeout,
  portalBrowserConfigured,
  runPortalGather,
  runPortalSignIn,
  type PortalBrowserHandle,
} from "@/lib/portal-browser";
import { notifyAdminsOfCode } from "@/lib/portal-code-notify";
import { parseGathered } from "@/lib/portal-list-logic";
import { readPortalList } from "@/lib/portal-list-read";
import { runAsAiUser } from "@/lib/ai";
import {
  codeWaitEffect,
  decodeBrowserHandle,
  decodeCookies,
  parseBrowserReport,
  PORTAL_CODE_WAIT_MS,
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
 * Mode `test` (Test sign-in, part 2a) signs in and out. Mode `read` (Read
 * now and the nightly read, part 2b) then hands what the browser gathered,
 * scrubbed, to `lib/portal-list-read.ts`.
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
      listUrl: organizationPortals.listUrl,
      codeBrowserCiphertext: organizationPortals.codeBrowserCiphertext,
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
export async function startPortalSignIn(input: { organizationId: string; actor: Actor; portalId: string; mode?: "test" | "read" }): Promise<StartAiJobResult> {
  const { organizationId, actor, portalId } = input;
  const mode = input.mode ?? "test";
  if (!/^[0-9a-f-]{36}$/i.test(portalId)) return { ok: false, error: "That portal was not found." };
  const portal = await loadPortal(organizationId, portalId);
  if (!portal) return { ok: false, error: "That portal was not found." };
  const open = await loadResourceJob({ organizationId, userId: actor.userId, kind: "portal_read", resourceId: portalId });
  if (open?.open) return { ok: true, job: open, reused: true };
  const refused = signInRefusal(portal.status as PortalStatus, "person");
  if (refused) return { ok: false, error: refused };
  if (!portalBrowserConfigured()) return { ok: false, error: "Signing in to portals is not switched on on this server yet. ForgeAXI's team has been told." };
  if (!keyringStatus().available || !hasReadablePassword(portal)) return { ok: false, error: `${NEEDS_PASSWORD} Use Change password.` };
  if (mode === "read") {
    // A read asks the AI: the plan and the company's AI limits refuse it at once.
    const aiRefused = await aiPrecheck({ organizationId, userId: actor.userId, feature: "portal_read" });
    if (aiRefused) return { ok: false, error: aiRefused };
  }
  const limit = await enforceRateLimit({ key: `portal-sign-in:${organizationId}:${portalId}`, limit: PORTAL_SIGN_INS_PER_DAY, windowSeconds: 86_400 });
  if (!limit.ok) return { ok: false, error: `This portal was signed in to ${PORTAL_SIGN_INS_PER_DAY} times today, the most a day. Try again tomorrow.` };
  return startAiJob({ organizationId, actor, kind: "portal_read", resourceId: portalId, options: { mode } });
}

/**
 * The nightly read (design §8), queued by the nightly Scout's cron once the
 * Scout has run: one `portal_read` job (mode `read`, no person) for every
 * Ready portal with a password, not read in the last 20 hours, of a
 * company whose plan has AI. The jobs cron runs them; each signs in once
 * and is never retried; a portal already being read is joined, not doubled.
 */
export async function queueNightlyPortalReads(now: Date = new Date()): Promise<{ queued: number; skipped: number }> {
  if (!portalBrowserConfigured()) return { queued: 0, skipped: 0 };
  const since = new Date(now.getTime() - 20 * 60 * 60_000);
  // isolation: the nightly cron reads every company's Ready portals; each job is queued under its own organization.
  const rows = await db
    .select({ id: organizationPortals.id, organizationId: organizationPortals.organizationId, name: organizationPortals.name })
    .from(organizationPortals)
    .where(
      and(
        isNull(organizationPortals.removedAt),
        eq(organizationPortals.status, "ready"),
        isNotNull(organizationPortals.passwordCiphertext),
        or(isNull(organizationPortals.lastReadAt), lt(organizationPortals.lastReadAt, since)),
      ),
    )
    .limit(2000);
  const allowed = new Map<string, boolean>();
  let queued = 0;
  let skipped = 0;
  for (const r of rows) {
    if (!allowed.has(r.organizationId)) {
      allowed.set(r.organizationId, await ensureFeature(r.organizationId, "aiAutoDraft").then(() => true, () => false));
    }
    if (!allowed.get(r.organizationId)) {
      skipped += 1;
      continue;
    }
    const { reused } = await enqueueJob({ organizationId: r.organizationId, kind: "portal_read", resourceId: r.id, payload: { mode: "read", subject: r.name }, requestedByUserId: null, maxAttempts: 1 });
    if (!reused) queued += 1;
  }
  return { queued, skipped };
}

async function actorOf(job: BackgroundJob): Promise<{ userId: string | null; email: string | null }> {
  if (!job.requestedByUserId) return { userId: null, email: "system" };
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, job.requestedByUserId)).limit(1);
  return { userId: u ? job.requestedByUserId : null, email: u?.email ?? "system" };
}

/** The job. Whatever happens, it is not run again on its own. */
export async function handlePortalRead(job: BackgroundJob): Promise<{ message: string; href: string }> {
  try {
    return job.payload?.resume === true ? await resumeRead(job) : await signIn(job);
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
  let raw: unknown = null;
  const startedAt = new Date();
  try {
    raw = await runPortalSignIn({ signInUrl: portal.signInUrl, username, password, cookies: kept, mode, ...(mode === "read" ? { listUrl: portal.listUrl, maxPages: 20 } : {}) });
    report = parseBrowserReport(raw, [username, password]);
  } catch (err) {
    report =
      err instanceof PortalBrowserTimeout
        ? { outcome: "timeout", message: "", cookies: [], usedCookies: false }
        : { outcome: "error", message: "", cookies: [], usedCookies: false };
  }

  const keptBrowser = (raw as { keptBrowser?: PortalBrowserHandle } | null)?.keptBrowser ?? null;
  if (report.outcome === "code_asked" && keptBrowser) {
    return pauseForCode({ job, portal, mode, by, keptBrowser, usedCookies: report.usedCookies, ctx });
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
  if (effect.failed) {
    revalidate(["/settings/portals"]);
    throw new JobPermanentError(effect.ribbon);
  }
  if (mode === "read") return finishRead({ job, portal, raw, secrets: [username, password], by, startedAt });
  revalidate(["/settings/portals"]);
  return { message: effect.ribbon, href };
}

/** A read's last step: what the browser gathered, scrubbed, read into Scout by `lib/portal-list-read.ts`. */
async function finishRead(input: {
  job: BackgroundJob;
  portal: { id: string; name: string; listUrl: string | null };
  raw: unknown;
  secrets: string[];
  by: "person" | "schedule";
  startedAt: Date;
}): Promise<{ message: string; href: string }> {
  const { job, portal, by, startedAt } = input;
  const gathered = parseGathered(input.raw, input.secrets);
  const actor = await actorOf(job);
  const res = await runAsAiUser(actor.userId, () =>
    readPortalList({ organizationId: job.organizationId, portal: { id: portal.id, name: portal.name, listUrl: portal.listUrl }, gathered, jobId: job.id, actor, by, startedAt }),
  );
  revalidate(["/settings/portals", "/pipeline/identify", "/opportunities/scout"]);
  return { message: res.message, href: res.created > 0 ? "/pipeline/identify?tab=scout" : aiJobHref("portal_read", portal.id) };
}

/**
 * Part 3b — the portal asked for a one-time code and its page has a box
 * for it: the browser stays open at that page (its handle kept encrypted
 * on the portal), the portal waits 10 minutes for an admin to type the
 * code (`lib/portal-code.ts`), and every company admin is told in the
 * inbox. The job ends here; nothing is retried.
 */
async function pauseForCode(input: {
  job: BackgroundJob;
  portal: { id: string; name: string; passwordCiphertext: string | null };
  mode: "test" | "read";
  by: "person" | "schedule";
  keptBrowser: PortalBrowserHandle;
  usedCookies: boolean;
  ctx: { purpose: typeof PURPOSE; organizationId: string; subject: string };
}): Promise<{ message: string; href: string }> {
  const { job, portal, mode, by, keptBrowser, ctx } = input;
  const organizationId = job.organizationId;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PORTAL_CODE_WAIT_MS);
  const wait = codeWaitEffect(portal.name);
  // A password changed while the browser ran is the admin's newer word: then the page is not kept.
  const saved = await db
    .update(organizationPortals)
    .set({
      status: "waiting_code",
      statusDetail: wait.statusDetail,
      lastSignInAt: now,
      lastSignInOutcome: "code_asked",
      codeBrowserCiphertext: encryptSecret(JSON.stringify(keptBrowser), ctx).ciphertext,
      codeAskedAt: now,
      codeExpiresAt: expiresAt,
      codeMode: mode,
      updatedAt: now,
    })
    .where(and(eq(organizationPortals.organizationId, organizationId), eq(organizationPortals.id, portal.id), isNull(organizationPortals.removedAt), eq(organizationPortals.passwordCiphertext, portal.passwordCiphertext!)))
    .returning({ id: organizationPortals.id });
  await recordAudit({
    organizationId,
    actor: await actorOf(job),
    action: "portal.credential_used",
    resourceType: "organization_portal",
    resourceId: portal.id,
    metadata: { jobId: job.id, mode, by, outcome: "code_asked", onKeptCookies: input.usedCookies, cookiesKept: 0, waitingForCode: saved.length > 0 },
  });
  if (!saved.length) {
    await closePortalBrowser(keptBrowser);
    throw new JobPermanentError(`${portal.name}: its password was changed during the sign-in. Try again.`);
  }
  await notifyAdminsOfCode({ organizationId, portalId: portal.id, subject: wait.subject, body: wait.body });
  revalidate(["/settings/portals"]);
  return { message: wait.ribbon, href: "/settings/portals" };
}

/**
 * Part 3b — a read that goes on after an admin typed the code
 * (`lib/portal-code.ts` queues it, payload `resume`): it takes the kept
 * browser, already signed in, gathers the list there, stops the browser,
 * and reads the list as any read does. No password is typed.
 */
async function resumeRead(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const organizationId = job.organizationId;
  const portalId = job.resourceId;
  const by = job.requestedByUserId ? "person" : "schedule";
  const portal = await loadPortal(organizationId, portalId);
  if (!portal) throw new JobPermanentError("That portal was removed.");
  const closed = `${portal.name}: its page closed before the read. Click Read now to sign in again.`;
  if (!portal.codeBrowserCiphertext) throw new JobPermanentError(closed);
  const claimed = await db
    .update(organizationPortals)
    .set({ codeBrowserCiphertext: null, codeAskedAt: null, codeExpiresAt: null, codeMode: null, updatedAt: new Date() })
    .where(and(eq(organizationPortals.organizationId, organizationId), eq(organizationPortals.id, portalId), eq(organizationPortals.codeBrowserCiphertext, portal.codeBrowserCiphertext)))
    .returning({ id: organizationPortals.id });
  if (!claimed.length) throw new JobPermanentError(closed);
  const ctx = { purpose: PURPOSE, organizationId, subject: portalId };
  let handle: PortalBrowserHandle | null = null;
  try {
    handle = decodeBrowserHandle(decryptSecret(portal.codeBrowserCiphertext, ctx));
  } catch {
    handle = null;
  }
  if (!handle) throw new JobPermanentError(closed);
  // The username and password are read only to take them out of what the pages show.
  const secrets: string[] = [];
  try {
    if (hasReadablePassword(portal)) secrets.push(decryptSecret(portal.usernameCiphertext!, ctx), decryptSecret(portal.passwordCiphertext!, ctx));
  } catch {
    // Nothing to take out.
  }
  const startedAt = new Date();
  let raw: unknown;
  try {
    raw = await runPortalGather(handle, { listUrl: portal.listUrl, maxPages: 20 });
  } catch (err) {
    const timeout = err instanceof PortalBrowserTimeout;
    await db
      .update(organizationPortals)
      .set({ statusDetail: timeout ? "The portal did not answer within 3 minutes. It is not tried again at once." : "The read after the code could not be run just now.", updatedAt: new Date() })
      .where(scoped(organizationId, portalId));
    revalidate(["/settings/portals"]);
    throw new JobPermanentError(timeout ? `${portal.name} did not answer within 3 minutes.` : `The read of ${portal.name} could not be run just now.`);
  } finally {
    await closePortalBrowser(handle);
  }
  return finishRead({ job, portal, raw, secrets, by, startedAt });
}
