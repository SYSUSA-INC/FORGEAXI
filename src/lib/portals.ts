import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { organizationPortals, organizations } from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { log } from "@/lib/log";
import { checkPortalRobots, type RobotsCheck } from "@/lib/portal-robots";
import {
  portalAllowanceMessage,
  portalAllowanceOpen,
  termsSentence,
  usernameHint,
  validateCredential,
  validateKind,
  validateName,
  validateNewPortal,
  type PortalStatus,
  type PortalView,
} from "@/lib/portals-logic";
import { validateListUrl } from "@/lib/portal-list-logic";
import { isSchemaSyncError } from "@/lib/schema-resilience";
import { canDecryptKeyId, encryptSecret, keyringStatus } from "@/lib/secret-box";
import { getCurrentTier } from "@/lib/subscription-gates";

/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 — Settings → Portals
 * (docs/design/BL-SCOUT-PORTAL-LOGIN.md §4, §5, §8, §9). Every function
 * takes the organization from its caller's gate (`requireCurrentOrg`,
 * then `requireOrgAdmin` for changes) and scopes every statement by it.
 *
 * The username and password are encrypted with secret-box (purpose
 * `portal_credential`, bound to the company and the portal's id) and
 * never leave this module: no function here decrypts them, and no
 * returned value, audit entry or log line carries them. Phase 2's reader
 * will be the only code that decrypts.
 */

const PURPOSE = "portal_credential" as const;

type Actor = { userId: string; email?: string | null };
export type PortalResult = { ok: true; message: string; portalId?: string } | { ok: false; error: string };

export const KEYRING_MESSAGE = "Portal passwords can't be saved on this server yet. ForgeAXI's team has been told; try again later.";
export const DATABASE_MESSAGE = "Portals are not ready on this server yet (its database is being updated). Try again in a few minutes.";
const NOT_FOUND = "That portal was not found.";

function sealed(organizationId: string, portalId: string, username: string, password: string) {
  const ctx = { purpose: PURPOSE, organizationId, subject: portalId };
  const u = encryptSecret(username, ctx);
  const p = encryptSecret(password, ctx);
  return { usernameCiphertext: u.ciphertext, passwordCiphertext: p.ciphertext, keyId: p.keyId };
}

/** The live portals of one company, oldest first. */
export async function listPortals(organizationId: string, opts: { admin: boolean }): Promise<PortalView[]> {
  const rows = await db
    .select()
    .from(organizationPortals)
    .where(and(eq(organizationPortals.organizationId, organizationId), isNull(organizationPortals.removedAt)))
    .orderBy(asc(organizationPortals.createdAt));
  return rows.map((r) => {
    // A password this server can no longer read (its key left the ring) needs typing again.
    const unreadable = !!r.keyId && !!r.passwordCiphertext && !canDecryptKeyId(r.keyId);
    return {
      id: r.id,
      name: r.name,
      kind: r.kind,
      signInUrl: r.signInUrl,
      host: r.host,
      status: unreadable ? "needs_attention" : r.status,
      statusDetail: unreadable ? "Enter the password again." : r.statusDetail,
      robotsFinding: r.robotsFinding,
      robotsDetail: r.robotsDetail,
      usernameHint: opts.admin ? r.usernameHint : null,
      credentialSetAt: opts.admin ? (r.credentialSetAt?.toISOString() ?? null) : null,
      lastReadAt: r.lastReadAt?.toISOString() ?? null,
      lastReadFinds: r.lastReadFinds,
      lastSignInAt: r.lastSignInAt?.toISOString() ?? null,
      lastSignInOutcome: r.lastSignInOutcome ?? null,
      listUrl: r.listUrl ?? null,
      listUrlSource: r.listUrlSource ?? null,
      codeExpiresAt: r.status === "waiting_code" && r.codeExpiresAt ? r.codeExpiresAt.toISOString() : null,
      permissionFileName: r.permissionFileName,
      permissionUploadedAt: r.permissionUploadedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

export async function portalsUsed(organizationId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(organizationPortals)
    .where(and(eq(organizationPortals.organizationId, organizationId), isNull(organizationPortals.removedAt)));
  return Number(row?.n ?? 0);
}

/** The plan's portals (with add-ons) and how many are in use. */
export async function portalAllowance(organizationId: string): Promise<{ used: number; limit: number; open: boolean; message: string }> {
  const tier = await getCurrentTier(organizationId);
  const limit = tier?.effectiveQuotas.portalsIncluded ?? 0;
  const used = await portalsUsed(organizationId);
  return { used, limit, open: portalAllowanceOpen(used, limit), message: portalAllowanceMessage(used, limit) };
}

async function companyName(organizationId: string): Promise<string> {
  const [row] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId)).limit(1);
  return row?.name ?? "";
}

function statusFor(robots: RobotsCheck, permissionOnFile = false): { status: PortalStatus; statusDetail: string } {
  return robots.finding === "forbidden" && !permissionOnFile
    ? { status: "refused", statusDetail: `${robots.detail} It will not be read unless your company has the portal's written permission.` }
    : { status: "ready", statusDetail: "" };
}

/**
 * Add a portal (decision 1: the confirmation is required and recorded
 * word for word). Its robots.txt is read first: a site that forbids
 * automated reading is saved as Refused. Run from a plain request.
 */
export async function createPortal(input: {
  organizationId: string;
  actor: Actor;
  raw: { signInUrl?: unknown; kind?: unknown; name?: unknown; username?: unknown; password?: unknown; confirmed?: unknown };
}): Promise<PortalResult> {
  const { organizationId, actor } = input;
  const valid = validateNewPortal(input.raw);
  if (!valid.ok) return valid;
  if (!keyringStatus().available) return { ok: false, error: KEYRING_MESSAGE };
  let allowance: Awaited<ReturnType<typeof portalAllowance>>;
  try {
    allowance = await portalAllowance(organizationId);
  } catch (err) {
    if (isSchemaSyncError(err)) return { ok: false, error: DATABASE_MESSAGE };
    throw err;
  }
  if (!allowance.open) return { ok: false, error: allowance.message };

  const robots = await checkPortalRobots(valid.value.address.url);
  const sentence = termsSentence(await companyName(organizationId));
  const id = randomUUID();
  const now = new Date();
  const { status, statusDetail } = statusFor(robots);
  try {
    const inserted = await db
      .insert(organizationPortals)
      .values({
        id,
        organizationId,
        name: valid.value.name,
        kind: valid.value.kind,
        signInUrl: valid.value.address.url,
        host: valid.value.address.host,
        status,
        statusDetail,
        robotsFinding: robots.finding,
        robotsDetail: robots.detail,
        robotsCheckedAt: now,
        ...sealed(organizationId, id, valid.value.username, valid.value.password),
        usernameHint: usernameHint(valid.value.username),
        credentialSetAt: now,
        credentialSetByUserId: actor.userId,
        termsConfirmedAt: now,
        termsConfirmedByUserId: actor.userId,
        termsSentence: sentence,
        createdByUserId: actor.userId,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: organizationPortals.id });
    if (inserted.length === 0) return { ok: false, error: "This portal is already on your list." };
  } catch (err) {
    log.error("[portals]", "saving a portal failed", { organizationId, error: err instanceof Error ? err.message : "unknown" });
    return { ok: false, error: isSchemaSyncError(err) ? DATABASE_MESSAGE : "The portal could not be saved. Try again." };
  }
  const where = { name: valid.value.name, kind: valid.value.kind, address: valid.value.address.url };
  await recordAudit({ organizationId, actor, action: "portal.create", resourceType: "organization_portal", resourceId: id, metadata: { ...where, status } });
  // Convention 16: what the admin confirmed, word for word, with what the site's pages said.
  await recordAudit({
    organizationId,
    actor,
    action: "portal.terms_confirmed",
    resourceType: "organization_portal",
    resourceId: id,
    metadata: { step: "add portal", sentence, confirmedBy: actor.email ?? actor.userId, robots: robots.finding, robotsDetail: robots.detail },
  });
  await recordAudit({ organizationId, actor, action: "portal.credential_set", resourceType: "organization_portal", resourceId: id, metadata: { changed: true, first: true } });
  return {
    ok: true,
    portalId: id,
    message:
      status === "refused"
        ? `Saved as Refused: ${robots.detail} ForgeAXI will not read it without the portal's written permission.`
        : `Saved. ${robots.finding === "unknown" ? `${robots.detail} ` : ""}ForgeAXI will start reading portals once portal reading is switched on.`,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function loadLive(organizationId: string, portalId: string) {
  if (!UUID.test(portalId)) return null;
  const [row] = await db
    .select({
      id: organizationPortals.id,
      name: organizationPortals.name,
      status: organizationPortals.status,
      statusDetail: organizationPortals.statusDetail,
      robotsFinding: organizationPortals.robotsFinding,
      signInUrl: organizationPortals.signInUrl,
      permissionStorageKey: organizationPortals.permissionStorageKey,
    })
    .from(organizationPortals)
    .where(and(eq(organizationPortals.organizationId, organizationId), eq(organizationPortals.id, portalId), isNull(organizationPortals.removedAt)))
    .limit(1);
  return row ?? null;
}

const scoped = (organizationId: string, portalId: string) =>
  and(eq(organizationPortals.organizationId, organizationId), eq(organizationPortals.id, portalId), isNull(organizationPortals.removedAt));

/** Rename a portal or change its kind. The address stays: a different portal is removed and added. */
export async function updatePortal(input: { organizationId: string; actor: Actor; portalId: string; name: unknown; kind: unknown }): Promise<PortalResult> {
  const current = await loadLive(input.organizationId, input.portalId);
  if (!current) return { ok: false, error: NOT_FOUND };
  const kind = validateKind(input.kind);
  if (!kind.ok) return kind;
  const name = validateName(input.name, new URL(current.signInUrl).hostname);
  if (!name.ok) return name;
  await db.update(organizationPortals).set({ name: name.value, kind: kind.value, updatedAt: new Date() }).where(scoped(input.organizationId, input.portalId));
  await recordAudit({
    organizationId: input.organizationId,
    actor: input.actor,
    action: "portal.update",
    resourceType: "organization_portal",
    resourceId: input.portalId,
    metadata: { name: name.value, kind: kind.value, previousName: current.name },
  });
  return { ok: true, message: "Saved." };
}

/** Change password (and username). The old ones are never shown; the kept sign-in cookies go with them. */
export async function setPortalCredential(input: { organizationId: string; actor: Actor; portalId: string; username: unknown; password: unknown }): Promise<PortalResult> {
  const cred = validateCredential({ username: input.username, password: input.password });
  if (!cred.ok) return cred;
  if (!keyringStatus().available) return { ok: false, error: KEYRING_MESSAGE };
  const current = await loadLive(input.organizationId, input.portalId);
  if (!current) return { ok: false, error: NOT_FOUND };
  const now = new Date();
  // A portal stopped by a failed sign-in may run again with the new password.
  const status: PortalStatus = current.status === "needs_attention" ? "ready" : current.status;
  await db
    .update(organizationPortals)
    .set({
      ...sealed(input.organizationId, input.portalId, cred.value.username, cred.value.password),
      cookiesCiphertext: null,
      usernameHint: usernameHint(cred.value.username),
      credentialSetAt: now,
      credentialSetByUserId: input.actor.userId,
      status,
      statusDetail: status === current.status ? undefined : "",
      updatedAt: now,
    })
    .where(scoped(input.organizationId, input.portalId));
  await recordAudit({
    organizationId: input.organizationId,
    actor: input.actor,
    action: "portal.credential_set",
    resourceType: "organization_portal",
    resourceId: input.portalId,
    metadata: { changed: true, first: false },
  });
  return { ok: true, message: "Saved. The old password is gone." };
}

/** Pause stops reads; Resume makes it ready again (or Refused, when its site forbids automated reading). */
export async function setPortalPaused(input: { organizationId: string; actor: Actor; portalId: string; paused: boolean }): Promise<PortalResult> {
  const current = await loadLive(input.organizationId, input.portalId);
  if (!current) return { ok: false, error: NOT_FOUND };
  const now = new Date();
  if (input.paused) {
    if (current.status === "paused") return { ok: true, message: "Already paused." };
    await db.update(organizationPortals).set({ status: "paused", statusDetail: "", pausedAt: now, updatedAt: now }).where(scoped(input.organizationId, input.portalId));
  } else {
    if (current.status !== "paused") return { ok: true, message: "It is not paused." };
    const status: PortalStatus = current.robotsFinding === "forbidden" && !current.permissionStorageKey ? "refused" : "ready";
    await db.update(organizationPortals).set({ status, statusDetail: "", pausedAt: null, updatedAt: now }).where(scoped(input.organizationId, input.portalId));
  }
  await recordAudit({
    organizationId: input.organizationId,
    actor: input.actor,
    action: "portal.update",
    resourceType: "organization_portal",
    resourceId: input.portalId,
    metadata: { name: current.name, paused: input.paused },
  });
  return { ok: true, message: input.paused ? "Paused. It will not be read until you resume it." : "Resumed." };
}

/**
 * Remove a portal (the admin asked): its username, password and cookies
 * are deleted at once and it is never read again. The row stays, marked
 * removed, so finds from it can still say where they came from.
 */
export async function removePortal(input: { organizationId: string; actor: Actor; portalId: string }): Promise<PortalResult> {
  const current = await loadLive(input.organizationId, input.portalId);
  if (!current) return { ok: false, error: NOT_FOUND };
  const now = new Date();
  await db
    .update(organizationPortals)
    .set({
      usernameCiphertext: null,
      passwordCiphertext: null,
      cookiesCiphertext: null,
      keyId: null,
      usernameHint: "",
      status: "paused",
      removedAt: now,
      removedByUserId: input.actor.userId,
      updatedAt: now,
    })
    .where(scoped(input.organizationId, input.portalId));
  await recordAudit({
    organizationId: input.organizationId,
    actor: input.actor,
    action: "portal.remove",
    resourceType: "organization_portal",
    resourceId: input.portalId,
    metadata: { name: current.name, address: current.signInUrl, credentialsDeleted: true },
  });
  return { ok: true, message: "Removed. Its username and password are deleted." };
}

/** Read the site's robots.txt again (a site may change its rules). Run from a plain request. */
export async function recheckPortalRobots(input: { organizationId: string; actor: Actor; portalId: string }): Promise<PortalResult> {
  const current = await loadLive(input.organizationId, input.portalId);
  if (!current) return { ok: false, error: NOT_FOUND };
  const robots = await checkPortalRobots(current.signInUrl);
  const now = new Date();
  // A paused portal stays paused; otherwise the finding decides between Ready and Refused.
  const permission = !!current.permissionStorageKey;
  const next =
    current.status === "paused"
      ? {}
      : current.status === "refused" || current.status === "ready"
        ? statusFor(robots, permission)
        : robots.finding === "forbidden" && !permission
          ? statusFor(robots)
          : {};
  await db
    .update(organizationPortals)
    .set({ robotsFinding: robots.finding, robotsDetail: robots.detail, robotsCheckedAt: now, ...next, updatedAt: now })
    .where(scoped(input.organizationId, input.portalId));
  await recordAudit({
    organizationId: input.organizationId,
    actor: input.actor,
    action: "portal.update",
    resourceType: "organization_portal",
    resourceId: input.portalId,
    metadata: { name: current.name, robots: robots.finding, robotsDetail: robots.detail },
  });
  return { ok: true, message: robots.detail };
}

/**
 * File the portal's written permission (decision 1), uploaded to storage
 * with uploadFile() and claimed by the caller: a Refused portal becomes
 * Ready. ForgeAXI does not judge the letter; the admin's confirmation
 * covers it. Returns the file it replaced, for the caller to release.
 */
export async function filePortalPermission(input: {
  organizationId: string;
  actor: Actor;
  portalId: string;
  uploadId: string;
  fileName: string;
  storageKey: string;
}): Promise<{ ok: true; message: string; replacedKey: string | null } | { ok: false; error: string }> {
  const current = await loadLive(input.organizationId, input.portalId);
  if (!current) return { ok: false, error: NOT_FOUND };
  const now = new Date();
  const status: PortalStatus = current.status === "refused" ? "ready" : current.status;
  await db
    .update(organizationPortals)
    .set({
      permissionStorageKey: input.storageKey,
      permissionFileName: input.fileName.slice(0, 255),
      permissionUploadId: input.uploadId,
      permissionUploadedAt: now,
      permissionUploadedByUserId: input.actor.userId,
      status,
      statusDetail: status === current.status ? undefined : "",
      updatedAt: now,
    })
    .where(scoped(input.organizationId, input.portalId));
  await recordAudit({
    organizationId: input.organizationId,
    actor: input.actor,
    action: "portal.permission_uploaded",
    resourceType: "organization_portal",
    resourceId: input.portalId,
    metadata: { name: current.name, uploadId: input.uploadId, fileName: input.fileName, replaced: !!current.permissionStorageKey, status },
  });
  return {
    ok: true,
    replacedKey: current.permissionStorageKey,
    message: current.status === "refused" ? "Written permission filed. The portal is Ready." : "Written permission filed.",
  };
}

/** Whether this company has this live portal (checked before an upload is claimed onto it). */
/**
 * BL-SCOUT-PORTAL-LOGIN part 2b — "Set list address": the admin pastes the
 * page that lists the portal's open opportunities, once (design §6: when
 * ForgeAXI could not find it). On the portal's own site only. A portal
 * waiting to be shown its list is Ready again.
 */
export async function setPortalListUrl(input: { organizationId: string; actor: Actor; portalId: string; listUrl: unknown }): Promise<PortalResult> {
  const current = await loadLive(input.organizationId, input.portalId);
  if (!current) return { ok: false, error: NOT_FOUND };
  const url = validateListUrl(input.listUrl, new URL(current.signInUrl).hostname);
  if (!url.ok) return url;
  const now = new Date();
  const showUs = current.status === "needs_attention" && current.statusDetail.startsWith("Show us the list");
  await db
    .update(organizationPortals)
    .set({ listUrl: url.value, listUrlSource: "admin", listUrlSetAt: now, ...(showUs ? { status: "ready" as const, statusDetail: "" } : {}), updatedAt: now })
    .where(scoped(input.organizationId, input.portalId));
  await recordAudit({
    organizationId: input.organizationId,
    actor: input.actor,
    action: "portal.update",
    resourceType: "organization_portal",
    resourceId: input.portalId,
    metadata: { name: current.name, listUrl: url.value },
  });
  return { ok: true, message: "Saved. The next read follows this page." };
}

export async function portalExists(organizationId: string, portalId: string): Promise<boolean> {
  return (await loadLive(organizationId, portalId)) !== null;
}
