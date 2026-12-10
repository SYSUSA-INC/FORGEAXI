"use server";

import { revalidatePath } from "next/cache";
import { requireAuth, requireCurrentOrg, requireOrgAdmin } from "@/lib/auth-helpers";
import { log } from "@/lib/log";
import type { StartAiJobResult } from "@/lib/ai-jobs-policy";
import { startPortalSignIn } from "@/lib/portal-read";
import { enterPortalCode } from "@/lib/portal-code";
import { claimUpload, finishClaim, releaseClaim, releaseStoredFile } from "@/lib/uploads";
import {
  createPortal,
  filePortalPermission,
  portalExists,
  recheckPortalRobots,
  removePortal,
  setPortalCredential,
  setPortalListUrl,
  setPortalPaused,
  updatePortal,
  type PortalResult,
} from "@/lib/portals";

/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 — Settings → Portals. Company admins only;
 * read-only while a super admin impersonates. The organization always
 * comes from the session. Adding a portal and checking its robots.txt
 * read a site, so the screen calls those two through plain requests
 * (/api/settings/portals), which run these same gated functions.
 */

const READ_ONLY = "Read-only while impersonating.";

async function adminGate(): Promise<{ ok: true; organizationId: string; actor: { userId: string; email: string | null } } | { ok: false; error: string }> {
  await requireAuth();
  const ctx = await requireCurrentOrg();
  if (ctx.isImpersonating) return { ok: false, error: READ_ONLY };
  const actor = await requireOrgAdmin(ctx.organizationId);
  return { ok: true, organizationId: ctx.organizationId, actor: { userId: actor.id, email: actor.email ?? null } };
}

function done(res: PortalResult): PortalResult {
  revalidatePath("/settings/portals");
  return res;
}

const id = (v: unknown) => (typeof v === "string" ? v : "");

export async function createPortalAction(input: {
  signInUrl?: unknown;
  kind?: unknown;
  name?: unknown;
  username?: unknown;
  password?: unknown;
  confirmed?: unknown;
}): Promise<PortalResult> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  return done(await createPortal({ organizationId: gate.organizationId, actor: gate.actor, raw: input ?? {} }));
}

export async function updatePortalAction(input: { portalId: string; name: string; kind: string }): Promise<PortalResult> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  return done(await updatePortal({ organizationId: gate.organizationId, actor: gate.actor, portalId: id(input?.portalId), name: input?.name, kind: input?.kind }));
}

export async function setPortalCredentialAction(input: { portalId: string; username: string; password: string }): Promise<PortalResult> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  return done(
    await setPortalCredential({ organizationId: gate.organizationId, actor: gate.actor, portalId: id(input?.portalId), username: input?.username, password: input?.password }),
  );
}

export async function setPortalPausedAction(input: { portalId: string; paused: boolean }): Promise<PortalResult> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  return done(await setPortalPaused({ organizationId: gate.organizationId, actor: gate.actor, portalId: id(input?.portalId), paused: input?.paused === true }));
}

export async function removePortalAction(input: { portalId: string }): Promise<PortalResult> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  return done(await removePortal({ organizationId: gate.organizationId, actor: gate.actor, portalId: id(input?.portalId) }));
}

export async function recheckPortalRobotsAction(input: { portalId: string }): Promise<PortalResult> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  return done(await recheckPortalRobots({ organizationId: gate.organizationId, actor: gate.actor, portalId: id(input?.portalId) }));
}

/**
 * BL-SCOUT-PORTAL-LOGIN part 2a — Test sign-in: queues the portal's
 * sign-in as a background job (it can take minutes) and returns at once.
 * The job alone decrypts the password; nothing of it comes back here.
 */
export async function startPortalSignInAction(input: { portalId: string; read?: boolean }): Promise<StartAiJobResult> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    // Read now (part 2b) is the same job reading the list after the sign-in.
    return await startPortalSignIn({ organizationId: gate.organizationId, actor: gate.actor, portalId: id(input?.portalId), mode: input?.read === true ? "read" : "test" });
  } catch (err) {
    log.error("[startPortalSignInAction]", "could not start", { error: err instanceof Error ? err.name : "unknown" });
    return { ok: false, error: "It could not be started just now. Try again." };
  }
}

/**
 * Part 3b — an admin types the one-time code a portal asked for. Posted
 * through a plain request (`/api/settings/portals/[id]/code`): typing it
 * waits on the portal's page for up to 90 seconds, never on the AI (a read
 * after it is a background job). The code is not kept anywhere.
 */
export async function enterPortalCodeAction(input: { portalId: string; code: string }): Promise<PortalResult> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    return await enterPortalCode({ organizationId: gate.organizationId, actor: gate.actor, portalId: id(input?.portalId), code: input?.code });
  } catch (err) {
    log.error("[enterPortalCodeAction]", "could not type the code", { error: err instanceof Error ? err.name : "unknown" });
    return { ok: false, error: "The code could not be typed just now." };
  }
}

/** Part 2b — the page that lists the portal's open opportunities, pasted once by an admin. */
export async function setPortalListUrlAction(input: { portalId: string; listUrl: string }): Promise<PortalResult> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  return done(await setPortalListUrl({ organizationId: gate.organizationId, actor: gate.actor, portalId: id(input?.portalId), listUrl: input?.listUrl }));
}

/** The portal's written permission, uploaded straight to storage with uploadFile() and filed here by its upload id (convention 11). */
export async function filePortalPermissionAction(input: { portalId: string; uploadId: string }): Promise<PortalResult> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  const { organizationId, actor } = gate;
  const portalId = id(input?.portalId);
  if (!(await portalExists(organizationId, portalId))) return { ok: false, error: "That portal was not found." };
  const claim = await claimUpload({ organizationId, userId: actor.userId, uploadId: id(input?.uploadId), resourceType: "organization_portal", resourceId: portalId });
  if (!claim.ok) return { ok: false, error: claim.error };
  if ("alreadyClaimed" in claim) return done({ ok: true, message: "Written permission filed." });
  const file = claim.claim;
  try {
    const res = await filePortalPermission({ organizationId, actor, portalId, uploadId: file.uploadId, fileName: file.fileName, storageKey: file.storageKey });
    if (!res.ok) {
      await releaseClaim({ organizationId, uploadId: file.uploadId, claimedAt: file.claimedAt });
      return res;
    }
    await finishClaim({ organizationId, uploadId: file.uploadId, claimedAt: file.claimedAt });
    if (res.replacedKey && res.replacedKey !== file.storageKey) await releaseStoredFile({ organizationId, storagePath: res.replacedKey, reason: "replaced" });
    return done({ ok: true, message: res.message });
  } catch (err) {
    log.error("[filePortalPermissionAction]", "filing failed", { error: err instanceof Error ? err.message : "unknown" });
    await releaseClaim({ organizationId, uploadId: file.uploadId, claimedAt: file.claimedAt });
    return { ok: false, error: "Could not record the file; try again." };
  }
}
