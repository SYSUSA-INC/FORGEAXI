import Link from "next/link";
import { requireCurrentOrg } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/ui/PageHeader";
import { loadResourceJobs } from "@/lib/ai-jobs";
import { listPortals, portalAllowance } from "@/lib/portals";
import { termsSentence } from "@/lib/portals-logic";
import { keyringStatus } from "@/lib/secret-box";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PortalsClient } from "./PortalsClient";

export const dynamic = "force-dynamic";

/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 — Settings → Portals: the procurement
 * portals the company holds accounts on. Admins add, edit, change the
 * password of, pause and remove them; members see the list and when each
 * was last read, never a username. Admins can test a portal's sign-in
 * (part 2a); reading its opportunities comes in part 2b.
 */
export default async function PortalsPage() {
  const { user, organizationId, isImpersonating } = await requireCurrentOrg();
  const isAdmin = user.role === "admin" || user.isSuperadmin;
  const canEdit = isAdmin && !isImpersonating;
  const [portals, allowance, org] = await Promise.all([
    listPortals(organizationId, { admin: isAdmin }),
    portalAllowance(organizationId),
    db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId)).limit(1),
  ]);
  // Each portal's Test sign-in, for the admins who can start one (part 2a).
  const jobs = canEdit && portals.length > 0 ? await loadResourceJobs({ organizationId, userId: user.id, kind: "portal_read", resourceIds: portals.map((p) => p.id) }) : {};

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Portals"
        subtitle="The procurement portals your company has accounts on: state, OSDBU, local, university or any other. ForgeAXI will sign in with the account you save here and bring their opportunities into Scout."
        actions={
          <Link href="/settings" className="aur-link">
            ← Settings
          </Link>
        }
      />
      <PortalsClient
        portals={portals}
        jobs={jobs}
        canEdit={canEdit}
        isImpersonating={isImpersonating}
        allowance={allowance}
        keyringReady={keyringStatus().available}
        sentence={termsSentence(org[0]?.name ?? "")}
      />
    </>
  );
}
