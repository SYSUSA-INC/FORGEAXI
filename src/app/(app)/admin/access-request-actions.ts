"use server";

/**
 * BL-ACCESS-REQUEST phase 2b part 2 — a platform admin acts on an access
 * request held because more than one active environment lists its domain
 * (docs/design/BL-ACCESS-REQUEST.md §4.3, §5.3). "Route again" runs the
 * routing once the domains are fixed; "Close" ends it and emails the
 * person that their address could not be matched. Platform level: the
 * request belongs to no environment, so the audit entry is written where
 * the platform admin's own decisions go (their own environment, as the
 * trial-request decisions are).
 */
import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth-helpers";
import { decideHeldAccessRequest, type HeldDecision } from "@/lib/access-requests";
import { recordAudit } from "@/lib/audit-log";
import { log } from "@/lib/log";

export async function decideHeldAccessRequestAction(input: { requestId: string; action: "route" | "close" }): Promise<HeldDecision> {
  const actor = await requireSuperadmin();
  const action = input.action === "close" ? "close" : "route";
  const res = await decideHeldAccessRequest({ requestId: String(input.requestId ?? ""), action });
  if (!res.ok) return res;
  const metadata = { requestId: input.requestId, outcome: res.decision, superadmin: true, platformLevel: true };
  const auditAction = action === "close" ? "access_request.held_closed" : "access_request.held_rerouted";
  if (actor.organizationId) {
    await recordAudit({
      organizationId: actor.organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: auditAction,
      resourceType: "access_request",
      resourceId: input.requestId,
      metadata,
    });
  } else {
    log.info("[access-requests]", auditAction, { actorUserId: actor.id, ...metadata });
  }
  revalidatePath("/admin");
  return res;
}
