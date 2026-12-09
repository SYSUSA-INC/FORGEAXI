import "server-only";
import { and, asc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { solicitationDocuments, solicitations } from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { getVerifiedObject } from "@/lib/uploads";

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
 */

export type AttachmentKind = "solicitation" | "document";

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
};

/** A solicitation row's `source`, in words. */
export function attachmentOrigin(source: string): string {
  const s = source.toLowerCase();
  if (s.startsWith("sam")) return "SAM.gov";
  if (s.includes("email") || s.includes("ebuy") || s.includes("gsa")) return "Email";
  return "Uploaded";
}

export async function listOpportunityAttachments(i: { organizationId: string; opportunityId: string; sharedOnly?: boolean }): Promise<OpportunityAttachment[]> {
  const { organizationId, opportunityId } = i;
  const solShared = i.sharedOnly ? eq(solicitations.sharedWithPartners, true) : undefined;
  const docShared = i.sharedOnly ? eq(solicitationDocuments.sharedWithPartners, true) : undefined;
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
      })
      .from(solicitationDocuments)
      .innerJoin(solicitations, and(eq(solicitations.id, solicitationDocuments.solicitationId), eq(solicitations.organizationId, organizationId)))
      .where(and(eq(solicitationDocuments.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId), ne(solicitationDocuments.storagePath, ""), docShared))
      .orderBy(asc(solicitationDocuments.createdAt)),
  ]);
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
    })),
  ].sort((a, b) => a.addedAt.getTime() - b.addedAt.getTime());
}

/**
 * One attachment's stored bytes, only when it belongs to this
 * opportunity of this organization. Null when it does not (or no longer)
 * exists there; `gone` when the row is there but the file is not.
 */
export async function readOpportunityAttachment(i: {
  organizationId: string;
  opportunityId: string;
  kind: AttachmentKind;
  id: string;
  /** The Partner workspace: only a file ticked "Shared with partners". */
  sharedOnly?: boolean;
}): Promise<null | { fileName: string; ok: false } | { fileName: string; ok: true; bytes: Uint8Array }> {
  const { organizationId, opportunityId, id } = i;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(opportunityId)) return null;
  const [row] =
    i.kind === "solicitation"
      ? await db
          .select({ fileName: solicitations.fileName, storagePath: solicitations.storagePath })
          .from(solicitations)
          .where(and(eq(solicitations.id, id), eq(solicitations.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId), i.sharedOnly ? eq(solicitations.sharedWithPartners, true) : undefined))
          .limit(1)
      : await db
          .select({ fileName: solicitationDocuments.fileName, storagePath: solicitationDocuments.storagePath })
          .from(solicitationDocuments)
          .innerJoin(solicitations, and(eq(solicitations.id, solicitationDocuments.solicitationId), eq(solicitations.organizationId, organizationId)))
          .where(and(eq(solicitationDocuments.id, id), eq(solicitationDocuments.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId), i.sharedOnly ? eq(solicitationDocuments.sharedWithPartners, true) : undefined))
          .limit(1);
  if (!row || !row.storagePath) return null;
  const fileName = row.fileName || "attachment";
  const read = await getVerifiedObject({ organizationId, storagePath: row.storagePath });
  return read.ok ? { fileName, ok: true, bytes: read.bytes } : { fileName, ok: false };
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
      .select({ id: solicitationDocuments.id })
      .from(solicitationDocuments)
      .innerJoin(solicitations, and(eq(solicitations.id, solicitationDocuments.solicitationId), eq(solicitations.organizationId, organizationId)))
      .where(and(eq(solicitationDocuments.id, id), eq(solicitationDocuments.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId)))
      .limit(1);
    if (owner) {
      const [row] = await db
        .update(solicitationDocuments)
        .set({ sharedWithPartners: shared, updatedAt: now })
        .where(and(eq(solicitationDocuments.id, owner.id), eq(solicitationDocuments.organizationId, organizationId)))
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
