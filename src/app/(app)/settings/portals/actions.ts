"use server";

import { requireAuth, requireCurrentOrg, requireOrgAdmin } from "@/lib/auth-helpers";
import { createPortal, recheckPortalRobots, removePortal, setPortalCredential, setPortalPaused, updatePortal, type PortalResult } from "@/lib/portals";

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

// The Settings → Portals screen (part 1b) revalidates its own path here.
function done(res: PortalResult): PortalResult {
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
