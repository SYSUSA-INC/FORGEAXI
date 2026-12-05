import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { allowlist, organizations } from "@/db/schema";
import { inviteAwaitsApproval } from "@/lib/email-domain";
import { peekToken } from "@/lib/tokens";

export type InviteLanding = {
  id: string;
  email: string;
  role: string;
  organizationName: string;
  expired?: boolean;
  consumed?: boolean;
  /** BL-AUTH-DOMAIN — held for platform approval; no details shown. */
  awaitingApproval?: boolean;
};

/**
 * What the public sign-up page may show for an invite link (`?invite=…&id=…`).
 *
 * BL-TENANT-AUDIT 2026-09: the page is public and the row is looked up by
 * invite id, so nothing about the invitee or the org is shown until the
 * token in the link matches a live invite token. BL-TENANT-AUDIT part 2a-2
 * (R-8): the token is checked before any state is shown, the "used" and
 * "held" states included; a used link (its token is spent) gets null, the
 * generic message, which tells the person to sign in.
 */
export async function inviteLanding(inviteId: string, inviteToken: string): Promise<InviteLanding | null> {
  const [row] = await db
    .select({
      id: allowlist.id,
      email: allowlist.email,
      role: allowlist.role,
      consumedAt: allowlist.consumedAt,
      revoked: allowlist.revoked,
      crossDomain: allowlist.crossDomain,
      platformApprovedAt: allowlist.platformApprovedAt,
      orgName: organizations.name,
    })
    .from(allowlist)
    .innerJoin(organizations, eq(organizations.id, allowlist.organizationId))
    .where(eq(allowlist.id, inviteId))
    .limit(1);
  if (!row || row.revoked || !(await peekToken("invite", row.id, inviteToken))) return null;
  if (row.consumedAt) return { id: row.id, email: "", role: "", organizationName: "", consumed: true };
  // No token is ever issued for a held invite, but an old link from before
  // the tenant's domains changed could still carry one.
  if (inviteAwaitsApproval(row)) return { id: row.id, email: "", role: "", organizationName: "", awaitingApproval: true };
  return { id: row.id, email: row.email, role: row.role, organizationName: row.orgName, consumed: false };
}
