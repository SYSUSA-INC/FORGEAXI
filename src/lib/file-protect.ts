import "server-only";

import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { fileAccessGrants, fileShareRequests, memberships, solicitationDocuments, solicitations, users } from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { mayBeProtected, mayManageProtection, UNPROTECT_REASON_MAX, UNPROTECT_REASON_MIN } from "@/lib/file-share-logic";
import { isLeadOf, opportunityLeadIds, type LeadCheckUser } from "@/lib/opportunity-lead";
import { mergeSolicitationRequirements } from "@/lib/solicitation-requirements";

/**
 * BL-FILE-ACCESS part 2b (docs/design/BL-FILE-ACCESS.md §5.3, §5.4) —
 * Protect, name the people who may open, and Unprotect (with a reason,
 * convention 16) one companion document of an opportunity. Leads of the
 * opportunity, the pricing role and admins only. Protecting unshares
 * the file and withdraws its open share request in the same step; the
 * solicitation's requirements are merged again either way (a protected
 * document's are left out). The caller owns the auth gate and passes the
 * organization from it; every step is audited.
 */

type Actor = LeadCheckUser & { email?: string | null };
type Result = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f-]{36}$/i;
export const MAX_NAMED = 50;

async function findDocument(organizationId: string, opportunityId: string, fileId: string) {
  if (!UUID.test(opportunityId) || !UUID.test(fileId)) return null;
  const [row] = await db
    .select({
      id: solicitationDocuments.id,
      solicitationId: solicitationDocuments.solicitationId,
      fileName: solicitationDocuments.fileName,
      documentType: solicitationDocuments.documentType,
      protected: solicitationDocuments.protected,
      shared: solicitationDocuments.sharedWithPartners,
    })
    .from(solicitationDocuments)
    .innerJoin(solicitations, and(eq(solicitations.id, solicitationDocuments.solicitationId), eq(solicitations.organizationId, organizationId)))
    .where(and(eq(solicitationDocuments.id, fileId), eq(solicitationDocuments.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId)))
    .limit(1);
  return row ?? null;
}

async function mayManage(organizationId: string, opportunityId: string, user: Actor): Promise<boolean> {
  if (mayManageProtection({ role: user.role, isSuperadmin: user.isSuperadmin, isLead: false })) return true;
  if (user.role === "partner") return false;
  return isLeadOf(user, await opportunityLeadIds({ organizationId, opportunityId }));
}

/** The company's active team for the people list: partners left out, and admins and the pricing role, who always open. */
export async function protectionTeam(organizationId: string): Promise<{ id: string; name: string }[]> {
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.organizationId, organizationId), eq(memberships.status, "active"), ne(memberships.role, "partner")))
    .orderBy(asc(users.name));
  return rows.filter((r) => r.role !== "admin" && r.role !== "pricing").map((r) => ({ id: r.id, name: r.name || r.email || "A teammate" }));
}

/** The people named on these files, by file id. */
export async function namedOnFiles(organizationId: string, fileIds: readonly string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (fileIds.length === 0) return out;
  const rows = await db
    .select({ fileId: fileAccessGrants.fileId, userId: fileAccessGrants.userId })
    .from(fileAccessGrants)
    .where(and(eq(fileAccessGrants.organizationId, organizationId), eq(fileAccessGrants.fileKind, "document"), inArray(fileAccessGrants.fileId, [...fileIds])));
  for (const r of rows) out.set(r.fileId, [...(out.get(r.fileId) ?? []), r.userId]);
  return out;
}

/**
 * Protect a document (if it is not yet) and set who is named on it. The
 * named list replaces the old one; anyone not on the company's active
 * team is dropped.
 */
export async function saveProtection(i: { organizationId: string; opportunityId: string; fileId: string; userIds: readonly string[]; user: Actor }): Promise<Result> {
  const { organizationId, opportunityId, fileId, user } = i;
  const doc = await findDocument(organizationId, opportunityId, fileId);
  if (!doc) return { ok: false, error: "File not found." };
  if (!(await mayManage(organizationId, opportunityId, user))) return { ok: false, error: "Only a team lead, the pricing role or an admin can protect a file." };
  if (!doc.protected && !mayBeProtected(doc.documentType)) return { ok: false, error: "Q&A documents are not protected: their answers go to every bidder." };
  const actor = { userId: user.id, email: user.email };
  const now = new Date();

  // Only this company's active team can be named.
  const wanted = [...new Set(i.userIds.filter((id) => typeof id === "string" && id.length > 0))].slice(0, MAX_NAMED);
  const team = wanted.length
    ? (
        await db
          .select({ userId: memberships.userId })
          .from(memberships)
          .where(and(eq(memberships.organizationId, organizationId), inArray(memberships.userId, wanted), eq(memberships.status, "active"), ne(memberships.role, "partner")))
      ).map((m) => m.userId)
    : [];

  if (!doc.protected) {
    // Protection beats sharing (§5.4): unshared in the same statement.
    await db
      .update(solicitationDocuments)
      .set({ protected: true, protectedAt: now, protectedByUserId: user.id, sharedWithPartners: false, updatedAt: now })
      .where(and(eq(solicitationDocuments.id, doc.id), eq(solicitationDocuments.organizationId, organizationId)));
    const withdrawn = await db
      .update(fileShareRequests)
      .set({ status: "withdrawn", decidedByUserId: user.id, decidedAt: now, decisionReason: "The file was protected.", updatedAt: now })
      .where(and(eq(fileShareRequests.organizationId, organizationId), eq(fileShareRequests.fileKind, "document"), eq(fileShareRequests.fileId, doc.id), eq(fileShareRequests.status, "open")))
      .returning({ id: fileShareRequests.id });
    await recordAudit({
      organizationId,
      actor,
      action: "opportunity.attachment.protect",
      resourceType: "opportunity",
      resourceId: opportunityId,
      metadata: { kind: "document", fileId: doc.id, fileName: doc.fileName, automatic: false, unshared: doc.shared, ...(withdrawn[0] ? { withdrawnRequestId: withdrawn[0].id } : {}) },
    });
    await mergeSolicitationRequirements(doc.solicitationId, organizationId);
  }

  const before = (await namedOnFiles(organizationId, [doc.id])).get(doc.id) ?? [];
  const added = team.filter((id) => !before.includes(id));
  const removed = before.filter((id) => !team.includes(id));
  if (removed.length) {
    await db
      .delete(fileAccessGrants)
      .where(and(eq(fileAccessGrants.organizationId, organizationId), eq(fileAccessGrants.fileKind, "document"), eq(fileAccessGrants.fileId, doc.id), inArray(fileAccessGrants.userId, removed)));
  }
  if (added.length) {
    await db
      .insert(fileAccessGrants)
      .values(added.map((userId) => ({ organizationId, fileKind: "document" as const, fileId: doc.id, userId, grantedByUserId: user.id })))
      .onConflictDoNothing();
  }
  for (const [action, ids] of [["opportunity.attachment.access_granted", added], ["opportunity.attachment.access_removed", removed]] as const) {
    for (const userId of ids) {
      await recordAudit({ organizationId, actor, action, resourceType: "opportunity", resourceId: opportunityId, metadata: { kind: "document", fileId: doc.id, fileName: doc.fileName, userId } });
    }
  }
  return { ok: true };
}

/** Unprotect a document: a reason is required and audited (convention 16). The named list is cleared. */
export async function unprotectDocument(i: { organizationId: string; opportunityId: string; fileId: string; reason: string; user: Actor }): Promise<Result> {
  const { organizationId, opportunityId, fileId, user } = i;
  const reason = (i.reason ?? "").trim().slice(0, UNPROTECT_REASON_MAX);
  if (reason.length < UNPROTECT_REASON_MIN) return { ok: false, error: "Say why this file no longer needs protecting." };
  const doc = await findDocument(organizationId, opportunityId, fileId);
  if (!doc) return { ok: false, error: "File not found." };
  if (!(await mayManage(organizationId, opportunityId, user))) return { ok: false, error: "Only a team lead, the pricing role or an admin can unprotect a file." };
  if (!doc.protected) return { ok: true };
  const now = new Date();
  await db
    .update(solicitationDocuments)
    .set({ protected: false, protectedAt: null, protectedByUserId: null, updatedAt: now })
    .where(and(eq(solicitationDocuments.id, doc.id), eq(solicitationDocuments.organizationId, organizationId)));
  await db.delete(fileAccessGrants).where(and(eq(fileAccessGrants.organizationId, organizationId), eq(fileAccessGrants.fileKind, "document"), eq(fileAccessGrants.fileId, doc.id)));
  await recordAudit({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "opportunity.attachment.unprotect",
    resourceType: "opportunity",
    resourceId: opportunityId,
    metadata: { kind: "document", fileId: doc.id, fileName: doc.fileName, documentType: doc.documentType, reason },
  });
  await mergeSolicitationRequirements(doc.solicitationId, organizationId);
  return { ok: true };
}
