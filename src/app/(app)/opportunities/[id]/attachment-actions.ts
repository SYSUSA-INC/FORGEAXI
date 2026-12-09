"use server";

import { revalidatePath } from "next/cache";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { decideShareRequest, tickShareWithPartners } from "@/lib/file-share-requests";
import { saveProtection, unprotectDocument } from "@/lib/file-protect";

/**
 * BL-ACCESS-REQUEST phase 3b (design §7.2), BL-FILE-ACCESS part 1
 * (docs/design/BL-FILE-ACCESS.md §4) — tick or untick "Shared with
 * partners" on one of the opportunity's attachments. A team lead of the
 * opportunity or an admin shares at once; any other team member's tick
 * asks the leads; a viewer cannot tick. The organization comes from the
 * session; every step is audited.
 */
export async function setAttachmentSharedAction(input: {
  opportunityId: string;
  kind: string;
  fileId: string;
  shared: boolean;
  note?: string;
}): Promise<{ ok: true; outcome: "shared" | "unshared" | "requested" | "withdrawn" | "unchanged" } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const kind = input?.kind === "solicitation" ? "solicitation" : input?.kind === "document" ? "document" : null;
  if (!kind) return { ok: false, error: "File not found." };
  const opportunityId = String(input?.opportunityId ?? "");
  const res = await tickShareWithPartners({
    organizationId,
    opportunityId,
    kind,
    fileId: String(input?.fileId ?? ""),
    shared: input?.shared === true,
    note: typeof input?.note === "string" ? input.note : "",
    user,
  });
  if (res.ok) revalidatePath(`/opportunities/${opportunityId}`);
  return res;
}

/** BL-FILE-ACCESS part 1 — a team lead approves or rejects (with a reason) a request to share. */
export async function decideShareRequestAction(input: {
  opportunityId: string;
  requestId: string;
  decision: string;
  reason?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const decision = input?.decision === "approved" ? "approved" : input?.decision === "rejected" ? "rejected" : null;
  if (!decision) return { ok: false, error: "Choose Approve or Reject." };
  const res = await decideShareRequest({
    organizationId,
    requestId: String(input?.requestId ?? ""),
    decision,
    reason: typeof input?.reason === "string" ? input.reason : "",
    user,
  });
  if (res.ok) revalidatePath(`/opportunities/${String(input?.opportunityId ?? "")}`);
  return res;
}

/**
 * BL-FILE-ACCESS part 2b — protect a companion document and set who may
 * open it besides admins, the pricing role and the opportunity's leads.
 * Leads, the pricing role and admins only; audited.
 */
export async function saveProtectionAction(input: { opportunityId: string; fileId: string; userIds: string[] }): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const opportunityId = String(input?.opportunityId ?? "");
  const res = await saveProtection({
    organizationId,
    opportunityId,
    fileId: String(input?.fileId ?? ""),
    userIds: Array.isArray(input?.userIds) ? input.userIds.map(String) : [],
    user,
  });
  if (res.ok) revalidatePath(`/opportunities/${opportunityId}`);
  return res;
}

/** BL-FILE-ACCESS part 2b — unprotect a companion document; the reason goes into the audit entry (convention 16). */
export async function unprotectAction(input: { opportunityId: string; fileId: string; reason: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const opportunityId = String(input?.opportunityId ?? "");
  const res = await unprotectDocument({
    organizationId,
    opportunityId,
    fileId: String(input?.fileId ?? ""),
    reason: typeof input?.reason === "string" ? input.reason : "",
    user,
  });
  if (res.ok) revalidatePath(`/opportunities/${opportunityId}`);
  return res;
}
