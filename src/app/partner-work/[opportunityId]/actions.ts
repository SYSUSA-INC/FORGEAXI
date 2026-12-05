"use server";

import { revalidatePath } from "next/cache";
import { requirePartnerOpportunity } from "@/lib/auth-helpers";
import { savePartnerAnswersForPartner } from "@/lib/partner-invite-store";
import { partnerGrantNotifyUser } from "@/lib/partner-workspace";

/**
 * BL-ACCESS-REQUEST phase 3b (design §7.2) — a partner user answers their
 * own company's capability-matrix questions from the Partner workspace.
 * The gate checks the session's environment, the Partner role and an
 * active grant for this opportunity; the grant, not the caller, names the
 * partner company whose answers are written.
 */
export async function savePartnerWorkAnswersAction(input: {
  opportunityId: string;
  answers: unknown;
  certifications: unknown;
  submit: boolean;
}): Promise<{ ok: true; submitted: boolean } | { ok: false; error: string }> {
  const opportunityId = String(input?.opportunityId ?? "");
  const { user, organizationId, partnerId, grantId } = await requirePartnerOpportunity(opportunityId);
  const submit = input?.submit === true;
  const res = await savePartnerAnswersForPartner({
    organizationId,
    opportunityId,
    partnerId,
    answers: input?.answers,
    certifications: input?.certifications,
    submit,
    actor: { userId: user.id, email: user.email ?? null },
    notifyUserId: await partnerGrantNotifyUser({ organizationId, grantId }),
  });
  if (!res.ok) return res;
  revalidatePath(`/partner-work/${opportunityId}`);
  return { ok: true, submitted: submit };
}
