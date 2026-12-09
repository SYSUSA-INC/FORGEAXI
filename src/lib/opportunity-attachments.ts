import "server-only";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { solicitationDocuments, solicitations } from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { getVerifiedObject } from "@/lib/uploads";
import { openableProtectedDocumentIds, type LeadCheckUser } from "@/lib/opportunity-lead";

/**
 * BL-PIPELINE-FLOW part 2 (decision 4) — every document attachment of an
 * opportunity, listed at the top of its page so a person can open and
 * review them: the solicitation files filed on it (uploaded, downloaded
 * from the SAM.gov notice, filed from a GSA email or an emailed reply)
 * and the companion documents stored under each. The caller owns the
 * auth gate; every statement is scoped by organization.
 *
 * BL-ACCESS-REQUEST phase 3b — each file carries "Shared with partners"
 * (off by default). `sharedOnly` limits a list or a read to those files:
 * the Partner workspace never asks for anything else.
 *
 * BL-FILE-ACCESS part 2a — a companion document can be protected (every
 * pricing document is). A protected file never reaches a partner list
 * or read, and opens for the team only when `mayOpenProtected` says so:
 * pass the `viewer`; without one a protected file is locked.
 */

export type AttachmentKind = "solicitation" | "document";

export const PROTECTED_NOT_SHARED = "Protected files are never shared with partners.";

export type OpportunityAttachment = {
  kind: AttachmentKind;
  id: string;
  fileName: string;
  fileSize: number;
  contentType: string;
  /** Where it came from, in words: "SAM.gov", "Email", "Uploaded". */
  origin: string;
  /** An amendment's number ("0001"), or "" for an original. */
  amendmentNumber: string;
  addedAt: Date;
  /** Ticked "Shared with partners": the opportunity's partner users can open it. */
  shared: boolean;
  /** BL-FILE-ACCESS part 2a — a protected companion document. */
  protected: boolean;
  /** Protected, and this viewer may not open it: name, size and a lock, no link. */
  locked: boolean;
  /** A companion document's type ("pricing", "qa", …); "" for a solicitation file. */
  documentType: string;
};

/** A solicitation row's `source`, in words. */
export function attachmentOrigin(source: string): string {
  const s = source.toLowerCase();
  if (s.startsWith("sam")) return "SAM.gov";
  if (s.includes("email") || s.includes("ebuy") || s.includes("gsa")) return "Email";
  return "Uploaded";
}

export async function listOpportunityAttachments(i: { organizationId: string; opportunityId: string; sharedOnly?: boolean; viewer?: LeadCheckUser }): Promise<OpportunityAttachment[]> {
  const { organizationId, opportunityId } = i;
  const solShared = i.sharedOnly ? eq(solicitations.sharedWithPartners, true) : undefined;
  // Protection beats sharing (design §5.4): a partner never sees a protected file.
  const docShared = i.sharedOnly ? and(eq(solicitationDocuments.sharedWithPartners, true), eq(solicitationDocuments.protected, false)) : undefined;
  const [sols, docs] = await Promise.all([
    db
      .select({
        id: solicitations.id,
        fileName: solicitations.fileName,
        fileSize: solicitations.fileSize,
        contentType: solicitations.contentType,
        source: solicitations.source,
        amendmentNumber: solicitations.amendmentNumber,
        parentSolicitationId: solicitations.parentSolicitationId,
        createdAt: solicitations.createdAt,
        shared: solicitations.sharedWithPartners,
      })
      .from(solicitations)
      .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId), ne(solicitations.storagePath, ""), solShared))
      .orderBy(asc(solicitations.createdAt)),
    db
      .select({
        id: solicitationDocuments.id,
        fileName: solicitationDocuments.fileName,
        fileSize: solicitationDocuments.fileSize,
        contentType: solicitationDocuments.contentType,
        source: solicitations.source,
        createdAt: solicitationDocuments.createdAt,
        shared: solicitationDocuments.sharedWithPartners,
        protected: solicitationDocuments.protected,
        documentType: solicitationDocuments.documentType,
      })
      .from(solicitationDocuments)
      .innerJoin(solicitations, and(eq(solicitations.id, solicitationDocuments.solicitationId), eq(solicitations.organizationId, organizationId)))
      .where(and(eq(solicitationDocuments.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId), ne(solicitationDocuments.storagePath, ""), docShared))
      .orderBy(asc(solicitationDocuments.createdAt)),
  ]);
  const protectedIds = docs.filter((d) => d.protected).map((d) => d.id);
  const openable = i.viewer && protectedIds.length ? await openableProtectedDocumentIds({ organizationId, opportunityId, fileIds: protectedIds, user: i.viewer }) : new Set<string>();
  return [
    ...sols.map((s) => ({
      kind: "solicitation" as const,
      id: s.id,
      fileName: s.fileName || "Solicitation file",
      fileSize: s.fileSize,
      contentType: s.contentType,
      origin: attachmentOrigin(s.source),
      amendmentNumber: s.parentSolicitationId ? s.amendmentNumber || "—" : "",
      addedAt: s.createdAt,
      shared: s.shared,
      protected: false,
      locked: false,
      documentType: "",
    })),
    ...docs.map((d) => ({
      kind: "document" as const,
      id: d.id,
      fileName: d.fileName || "Document",
      fileSize: d.fileSize,
      contentType: d.contentType,
      origin: attachmentOrigin(d.source),
      amendmentNumber: "",
      addedAt: d.createdAt,
      shared: d.shared,
      protected: d.protected,
      locked: d.protected && !openable.has(d.id),
      documentType: d.documentType,
    })),
  ].sort((a, b) => a.addedAt.getTime() - b.addedAt.getTime());
}

/**
 * One attachment's stored bytes, only when it belongs to this
 * opportunity of this organization. Null when it does not (or no longer)
 * exists there; `ok: false` when the row is there but the file is not;
 * `locked` when it is protected and `viewer` may not open it (BL-FILE-
 * ACCESS part 2a: the caller records the refusal).
 */
export async function readOpportunityAttachment(i: {
  organizationId: string;
  opportunityId: string;
  kind: AttachmentKind;
  id: string;
  /** The Partner workspace: only a file ticked "Shared with partners", never a protected one. */
  sharedOnly?: boolean;
  /** Who is opening it: decides a protected document. Without one, a protected document is locked. */
  viewer?: LeadCheckUser;
}): Promise<null | { fileName: string; ok: false; locked?: true } | { fileName: string; ok: true; bytes: Uint8Array; protected: boolean }> {
  const { organizationId, opportunityId, id } = i;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(opportunityId)) return null;
  const [row] =
    i.kind === "solicitation"
      ? await db
          .select({ fileName: solicitations.fileName, storagePath: solicitations.storagePath, protected: sql<boolean>`false` })
          .from(solicitations)
          .where(and(eq(solicitations.id, id), eq(solicitations.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId), i.sharedOnly ? eq(solicitations.sharedWithPartners, true) : undefined))
          .limit(1)
      : await db
          .select({ fileName: solicitationDocuments.fileName, storagePath: solicitationDocuments.storagePath, protected: solicitationDocuments.protected })
          .from(solicitationDocuments)
          .innerJoin(solicitations, and(eq(solicitations.id, solicitationDocuments.solicitationId), eq(solicitations.organizationId, organizationId)))
          .where(and(eq(solicitationDocuments.id, id), eq(solicitationDocuments.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId), i.sharedOnly ? and(eq(solicitationDocuments.sharedWithPartners, true), eq(solicitationDocuments.protected, false)) : undefined))
          .limit(1);
  if (!row || !row.storagePath) return null;
  const fileName = row.fileName || "attachment";
  if (row.protected) {
    const may = i.viewer && !i.sharedOnly ? (await openableProtectedDocumentIds({ organizationId, opportunityId, fileIds: [id], user: i.viewer })).has(id) : false;
    if (!may) return { fileName, ok: false, locked: true };
  }
  const read = await getVerifiedObject({ organizationId, storagePath: row.storagePath });
  return read.ok ? { fileName, ok: true, bytes: read.bytes, protected: row.protected } : { fileName, ok: false };
}

/**
 * BL-ACCESS-REQUEST phase 3b — tick or untick "Shared with partners" on
 * one attachment of this opportunity. Audited
 * (`opportunity.attachment.share` / `.unshare`). Callers own the gate.
 */
export async function setAttachmentShared(i: {
  organizationId: string;
  opportunityId: string;
  kind: AttachmentKind;
  id: string;
  shared: boolean;
  actor: { userId: string; email?: string | null };
  /** BL-FILE-ACCESS part 1 — how the change came: a lead's own tick, an approved request, a writer's untick. */
  via?: "lead" | "request" | "writer";
  requestId?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { organizationId, opportunityId, id, shared } = i;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(opportunityId)) return { ok: false, error: "File not found." };
  const now = new Date();
  let fileName: string | undefined;
  if (i.kind === "solicitation") {
    const [row] = await db
      .update(solicitations)
      .set({ sharedWithPartners: shared, updatedAt: now })
      .where(and(eq(solicitations.id, id), eq(solicitations.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId)))
      .returning({ fileName: solicitations.fileName });
    fileName = row?.fileName;
  } else {
    const [owner] = await db
      .select({ id: solicitationDocuments.id, protected: solicitationDocuments.protected })
      .from(solicitationDocuments)
      .innerJoin(solicitations, and(eq(solicitations.id, solicitationDocuments.solicitationId), eq(solicitations.organizationId, organizationId)))
      .where(and(eq(solicitationDocuments.id, id), eq(solicitationDocuments.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId)))
      .limit(1);
    // Protection beats sharing (BL-FILE-ACCESS §5.4): the statement itself refuses it.
    if (owner?.protected && shared) return { ok: false, error: PROTECTED_NOT_SHARED };
    if (owner) {
      const [row] = await db
        .update(solicitationDocuments)
        .set({ sharedWithPartners: shared, updatedAt: now })
        .where(and(eq(solicitationDocuments.id, owner.id), eq(solicitationDocuments.organizationId, organizationId), shared ? eq(solicitationDocuments.protected, false) : undefined))
        .returning({ fileName: solicitationDocuments.fileName });
      fileName = row?.fileName;
    }
  }
  if (fileName === undefined) return { ok: false, error: "File not found." };
  await recordAudit({
    organizationId,
    actor: i.actor,
    action: shared ? "opportunity.attachment.share" : "opportunity.attachment.unshare",
    resourceType: "opportunity",
    resourceId: opportunityId,
    metadata: { kind: i.kind, fileId: id, fileName, ...(i.via ? { via: i.via } : {}), ...(i.requestId ? { requestId: i.requestId } : {}) },
  });
  return { ok: true };
}

/**
 * BL-REVIEW-PAGE — the file of one solicitation in this tenant, on an
 * opportunity or not yet (the review page opens the original before it
 * is moved to the pipeline). Null when there is no such file.
 */
export async function readSolicitationFile(i: {
  organizationId: string;
  id: string;
}): Promise<null | { fileName: string; ok: false } | { fileName: string; ok: true; bytes: Uint8Array }> {
  const { organizationId, id } = i;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db
    .select({ fileName: solicitations.fileName, storagePath: solicitations.storagePath })
    .from(solicitations)
    .where(and(eq(solicitations.id, id), eq(solicitations.organizationId, organizationId)))
    .limit(1);
  if (!row || !row.storagePath) return null;
  const fileName = row.fileName || "document";
  const read = await getVerifiedObject({ organizationId, storagePath: row.storagePath });
  return read.ok ? { fileName, ok: true, bytes: read.bytes } : { fileName, ok: false };
}

const INLINE: { ext: RegExp; type: string; magic: (b: Uint8Array) => boolean }[] = [
  { ext: /\.pdf$/i, type: "application/pdf", magic: (b) => starts(b, [0x25, 0x50, 0x44, 0x46, 0x2d]) },
  { ext: /\.png$/i, type: "image/png", magic: (b) => starts(b, [0x89, 0x50, 0x4e, 0x47]) },
  { ext: /\.jpe?g$/i, type: "image/jpeg", magic: (b) => starts(b, [0xff, 0xd8, 0xff]) },
  { ext: /\.gif$/i, type: "image/gif", magic: (b) => starts(b, [0x47, 0x49, 0x46, 0x38]) },
  { ext: /\.webp$/i, type: "image/webp", magic: (b) => starts(b, [0x52, 0x49, 0x46, 0x46]) && starts(b.subarray(8), [0x57, 0x45, 0x42, 0x50]) },
];

function starts(b: Uint8Array, sig: number[]): boolean {
  return b.length >= sig.length && sig.every((v, k) => b[k] === v);
}

/**
 * How the browser gets a file: a PDF or a picture opens in the browser
 * (by name and by its first bytes, so a renamed file is not rendered);
 * every other file, SVG included, is downloaded as plain bytes and never
 * rendered on FORGE's origin.
 */
export function attachmentDisposition(fileName: string, bytes: Uint8Array): { inline: boolean; contentType: string } {
  const hit = INLINE.find((t) => t.ext.test(fileName) && t.magic(bytes));
  return hit ? { inline: true, contentType: hit.type } : { inline: false, contentType: "application/octet-stream" };
}

/** A file name safe for the Content-Disposition header. */
export function headerFileName(fileName: string): string {
  return fileName.replace(/[^A-Za-z0-9 ._()-]/g, "-").slice(0, 180) || "attachment";
}
