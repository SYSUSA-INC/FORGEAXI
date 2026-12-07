import Link from "next/link";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requirePartnerUser } from "@/lib/auth-helpers";
import { listPartnerWork } from "@/lib/partner-users";

export const dynamic = "force-dynamic";

/**
 * BL-ACCESS-REQUEST phase 3a (design §7.2) — what a partner user sees: the
 * opportunities they were given, with title, agency, solicitation number
 * and due date only. Phase 3b: each opens its own page with their own
 * company's capability questions, the documents marked shared, and their
 * people (`/partner-work/[opportunityId]`).
 */
export default async function PartnerWorkPage() {
  const { user, organizationId, email } = await requirePartnerUser();
  const [org] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId)).limit(1);
  const work = await listPartnerWork(organizationId, { userId: user.id, email });
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-text">Your work with {org?.name ?? "this company"}</h1>
        <p className="mt-1 font-body text-[14px] text-muted">
          {org?.name ?? "The company"} shared these opportunities with you as a partner. You see only what they share; nothing about your own company reaches them from here.
        </p>
      </div>
      {work.length === 0 ? (
        <p className="font-body text-[14px] text-muted">Nothing is shared with you right now. If you expected an opportunity here, ask your contact at {org?.name ?? "the company"}.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-layer/10 border-y border-layer/10">
          {work.map((w) => (
            <li key={w.opportunityId} className="flex flex-col gap-1 py-3 md:flex-row md:items-baseline md:gap-4">
              <div className="flex-1">
                <Link href={`/partner-work/${w.opportunityId}`} className="font-body text-[15px] font-medium text-accent hover:underline">
                  {w.title}
                </Link>
                <div className="font-mono text-[11px] text-muted">
                  {[w.agency, w.solicitationNumber, `as ${w.partnerName}`].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div className="font-mono text-[12px] text-muted">{w.responseDueDate ? `Due ${w.responseDueDate.slice(0, 10)}` : "No due date yet"}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
