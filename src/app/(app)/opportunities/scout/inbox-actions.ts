"use server";

import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { requireCurrentOrg, requireOrgAdmin } from "@/lib/auth-helpers";
import { log } from "@/lib/log";

/**
 * BL-SCOUT-INBOX — an org admin reads an email's bids from the Bid inbox:
 * one held because its sender wasn't verified, an account email, or one
 * that failed. Audited `inbound_email.read` (forced).
 * BL-STAB-15 part 4a — the read runs in the background: this returns as
 * soon as the job is queued, so the page stays free.
 */
export async function startReadBidsAction(emailId: string): Promise<StartAiJobResult> {
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  try {
    return await startAiJob({ organizationId, actor: { userId: actor.id, email: actor.email }, kind: "inbound_email_read", resourceId: String(emailId ?? "") });
  } catch (err) {
    log.error("[startReadBidsAction]", "could not start the read", { error: err });
    return { ok: false, error: "The email could not be read just now. Try again in a minute." };
  }
}
