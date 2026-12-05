"use server";

import { revalidatePath } from "next/cache";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { setAttachmentShared } from "@/lib/opportunity-attachments";

/**
 * BL-ACCESS-REQUEST phase 3b (design §7.2) — tick or untick "Shared with
 * partners" on one of the opportunity's attachments. A ticked file opens
 * for the opportunity's partner users in the Partner workspace; nothing is
 * shared until someone ticks it. The organization comes from the session;
 * the change is audited.
 */
export async function setAttachmentSharedAction(input: { opportunityId: string; kind: string; fileId: string; shared: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const kind = input?.kind === "solicitation" ? "solicitation" : input?.kind === "document" ? "document" : null;
  if (!kind) return { ok: false, error: "File not found." };
  const opportunityId = String(input?.opportunityId ?? "");
  const res = await setAttachmentShared({ organizationId, opportunityId, kind, id: String(input?.fileId ?? ""), shared: input?.shared === true, actor: { userId: user.id, email: user.email } });
  if (res.ok) revalidatePath(`/opportunities/${opportunityId}`);
  return res;
}
