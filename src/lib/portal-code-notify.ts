import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, notifications } from "@/db/schema";
import { log } from "@/lib/log";

/**
 * BL-SCOUT-PORTAL-LOGIN part 3b — when a portal asks for a one-time code,
 * every active admin of the company gets an inbox item (design §7,
 * decision 7: "Any company admin"); the person who clicked also sees it on
 * the ribbon, as the job's result. In the app only, as the design says:
 * the page waits 10 minutes. The item carries the portal's name and where
 * to type the code, never a code.
 */
export const PORTAL_CODE_LINK = "/settings/portals";

export async function notifyAdminsOfCode(input: { organizationId: string; portalId: string; subject: string; body: string }): Promise<number> {
  const { organizationId } = input;
  try {
    const admins = await db
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(and(eq(memberships.organizationId, organizationId), eq(memberships.role, "admin"), eq(memberships.status, "active")));
    if (admins.length === 0) return 0;
    await db.insert(notifications).values(
      admins.map((a) => ({ organizationId, recipientUserId: a.userId, kind: "portal_code" as const, subject: input.subject, body: input.body, linkPath: PORTAL_CODE_LINK })),
    );
    return admins.length;
  } catch (err) {
    // The portal still waits, and the screen shows it; a lost inbox item is logged, not fatal.
    log.error("[portal-code]", "could not tell the admins", { organizationId, portalId: input.portalId, error: err instanceof Error ? err.name : "unknown" });
    return 0;
  }
}
