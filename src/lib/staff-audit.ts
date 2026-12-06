import "server-only";
import { db } from "@/db";
import { staffAuditLogs } from "@/db/schema";
import { log } from "@/lib/log";
import { readRequestContext, recordAudit } from "@/lib/audit-log";

/**
 * BL-TENANT-AUDIT part 2c-2 (C-14, C-15) — the staff audit log.
 *
 * Every platform-wide action and every cross-company read by a ForgeAXI
 * super admin writes a `staff_audit_log` row, whether or not the staff
 * account has a company of its own. Before this, a staff member with no
 * company left no database record (C-14), and reads of other companies'
 * data were not recorded (C-15).
 *
 * `organizationId` keeps the existing behaviour: when given (the staff
 * member's own company, or the company acted on), the same entry also
 * goes into that company's Audit Log. `targetOrganizationId` names the
 * company the action was about, kept in the staff row without a foreign
 * key, so the record outlives the company.
 *
 * Best-effort, like `recordAudit`: a failed write is logged, never thrown.
 */
export type StaffAuditInput = {
  /** Also write this entry to this company's Audit Log (null: staff log only). */
  organizationId: string | null;
  actor: { userId: string | null; email?: string | null };
  action: string;
  resourceType?: string;
  resourceId?: string;
  /** The company the action or read was about, when there is one. */
  targetOrganizationId?: string | null;
  metadata?: Record<string, unknown>;
};

export async function recordStaffAudit(input: StaffAuditInput): Promise<void> {
  const metadata = { ...(input.metadata ?? {}), superadmin: true };
  try {
    const { ip, userAgent } = await readRequestContext();
    await db.insert(staffAuditLogs).values({
      actorUserId: input.actor.userId,
      actorEmailSnapshot: (input.actor.email ?? "").slice(0, 256),
      action: input.action.slice(0, 128),
      resourceType: (input.resourceType ?? "").slice(0, 64),
      resourceId: (input.resourceId ?? "").slice(0, 128),
      targetOrganizationId: input.targetOrganizationId ?? null,
      metadata,
      ip: ip.slice(0, 64),
      userAgent: userAgent.slice(0, 512),
    });
  } catch (err) {
    log.error("[recordStaffAudit]", "failed to write staff audit row", { error: err, action: input.action });
  }
  if (input.organizationId) {
    await recordAudit({
      organizationId: input.organizationId,
      actor: input.actor,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      metadata,
    });
  }
}

/** A staff read of data across companies, or of one other company: `category: "read"`, as `recordRead`. */
export async function recordStaffRead(input: StaffAuditInput): Promise<void> {
  return recordStaffAudit({ ...input, metadata: { ...(input.metadata ?? {}), category: "read" } });
}
