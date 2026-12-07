"use server";

import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  opportunities,
  opportunityActivities,
  solicitationDocuments,
  solicitations,
} from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { recordAudit } from "@/lib/audit-log";
import { getStorageProvider } from "@/lib/storage";
import { stripExt } from "@/lib/solicitation-parse";
import { dayOrNull, detailsFrom } from "@/lib/solicitation-details";
import { hasAnyJob, runDurable } from "@/lib/jobs";
import { claimUpload, finishClaim, inlineBytesForMemoryMode, releaseClaim, releaseOrphanedClaims, releaseStoredFiles } from "@/lib/uploads";
import { log } from "@/lib/log";
import { startAiJob } from "@/lib/ai-jobs";
import type { StartAiJobResult } from "@/lib/ai-jobs-policy";
import { samNoticeUrl } from "@/lib/opportunity-source";

export type UploadResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

/**
 * BL-STAB-2c — file an uploaded document as a new solicitation, or as an
 * amendment of `parentSolicitationId`. The browser has already sent the
 * file straight to storage and the server has checked it (the upload
 * ledger); this claims it once, creates the record with the id the claim
 * allocated (so a retry never creates a second one), and starts the parse,
 * which reads the file from storage. No file bytes pass through here, so
 * no upload is limited by the request size.
 */
export async function createSolicitationFromUploadAction(input: {
  uploadId: string;
  parentSolicitationId?: string | null;
  amendmentNumber?: string;
  /** BL-SCOUT-FILES — file the document on this opportunity (it must be this organization's). */
  opportunityId?: string | null;
  /**
   * BL-CREATE-UPLOAD part 2 — false: store the document only. Create lists
   * it under "Uploaded documents" and reads it when the person presses
   * Analyze. Applies to a new solicitation only.
   */
  read?: boolean;
}): Promise<UploadResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const parentSolicitationId =
    typeof input?.parentSolicitationId === "string" && input.parentSolicitationId.trim() ? input.parentSolicitationId.trim() : null;
  const amendmentNumber = typeof input?.amendmentNumber === "string" ? input.amendmentNumber.trim().slice(0, 64) : "";
  const readLater = input?.read === false && !parentSolicitationId;

  // Verify the parent belongs to this org (before the claim, so a bad
  // parent leaves the upload ready to try again). BL-AIX Phase 0d — an
  // amendment joins its parent's opportunity.
  let parentOpportunityId: string | null = null;
  if (parentSolicitationId) {
    const [parentRow] = await db
      .select({ id: solicitations.id, opportunityId: solicitations.opportunityId })
      .from(solicitations)
      .where(and(eq(solicitations.id, parentSolicitationId), eq(solicitations.organizationId, organizationId)))
      .limit(1);
    if (!parentRow) return { ok: false, error: "Parent solicitation not found in this organization." };
    parentOpportunityId = parentRow.opportunityId;
  }
  if (!parentOpportunityId && typeof input?.opportunityId === "string" && input.opportunityId.trim()) {
    const [opp] = await db
      .select({ id: opportunities.id })
      .from(opportunities)
      .where(and(eq(opportunities.id, input.opportunityId.trim()), eq(opportunities.organizationId, organizationId)))
      .limit(1);
    if (!opp) return { ok: false, error: "Opportunity not found in this organization." };
    parentOpportunityId = opp.id;
  }

  const claim = await claimUpload({ organizationId, userId: user.id, uploadId: String(input?.uploadId ?? ""), resourceType: "solicitation" });
  if (!claim.ok) return { ok: false, error: claim.error };
  if ("alreadyClaimed" in claim) return { ok: true, id: claim.resourceId };
  const file = claim.claim;

  // Whether this request created the record (a retry may find it saved).
  let created = false;
  try {
    const inserted = await db
      .insert(solicitations)
      .values({
        id: file.resourceId,
        organizationId,
        title: stripExt(file.fileName),
        fileName: file.fileName,
        fileSize: file.size,
        contentType: file.contentType,
        storagePath: file.storageKey,
        parseStatus: "uploaded",
        uploadedByUserId: user.id,
        source: "uploaded",
        parentSolicitationId,
        amendmentNumber,
        opportunityId: parentOpportunityId,
      })
      .onConflictDoNothing()
      .returning({ id: solicitations.id });
    created = inserted.length > 0;
  } catch (err) {
    log.error("[createSolicitationFromUploadAction]", "insert failed", { error: err });
    await releaseClaim({ organizationId, uploadId: file.uploadId, claimedAt: file.claimedAt });
    return { ok: false, error: "Could not record the solicitation; try again." };
  }

  // The parse reads the file from storage; in the in-memory mode it gets
  // the bytes in hand. A job already open for this record is reused. It
  // is queued before the claim is finished: a filing that dies in between
  // is finished by the upload sweep, which never sees a finished one. A
  // retry that finds the record already saved parses it only if it never
  // was; a record this request created (even one re-created after a
  // delete) is always parsed.
  const parse = { organizationId, kind: "solicitation_parse" as const, resourceId: file.resourceId, requestedByUserId: user.id };
  if (!readLater && (created || !(await hasAnyJob(parse)))) {
    const bytes = await inlineBytesForMemoryMode({ organizationId, storagePath: file.storageKey });
    await runDurable("[createSolicitationFromUploadAction] parse", parse, bytes ? { bytes } : {});
  }
  await finishClaim({ organizationId, uploadId: file.uploadId, claimedAt: file.claimedAt });

  await recordAudit({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: parentSolicitationId ? "solicitation.amendment.upload" : "solicitation.upload",
    resourceType: "solicitation",
    resourceId: file.resourceId,
    metadata: {
      uploadId: file.uploadId,
      fileName: file.fileName,
      fileSize: file.size,
      contentType: file.contentType,
      ...(parentSolicitationId ? { parentSolicitationId, amendmentNumber } : {}),
      ...(parentOpportunityId ? { opportunityId: parentOpportunityId } : {}),
      ...(readLater ? { readLater: true } : {}),
    },
  });

  revalidatePath("/solicitations");
  if (parentOpportunityId) revalidatePath(`/opportunities/${parentOpportunityId}`);
  return { ok: true, id: file.resourceId };
}

/**
 * BL-CREATE-UPLOAD part 2 — Create's "Analyze" (and Re-try):
 * read an uploaded document in the background. Returns as soon as the job
 * is queued; the row says Reading…, then Ready to review, and the ribbon
 * tells the person wherever they are. Audited `ai_job.started`.
 */
export async function startSolicitationReadAction(id: string): Promise<StartAiJobResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  try {
    const res = await startAiJob({ organizationId, actor: { userId: user.id, email: user.email }, kind: "solicitation_read", resourceId: String(id ?? "") });
    if (res.ok) revalidatePath("/pipeline/identify");
    return res;
  } catch (err) {
    log.error("[startSolicitationReadAction]", "could not start the read", { error: err });
    return { ok: false, error: "The document could not be read just now. Try again in a minute." };
  }
}

/**
 * Re-run extraction on demand (idempotent). Useful after flipping
 * AI from stub to live mode.
 */
export async function reparseSolicitationAction(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const [row] = await db
    .select({
      id: solicitations.id,
      storagePath: solicitations.storagePath,
    })
    .from(solicitations)
    .where(
      and(
        eq(solicitations.id, id),
        eq(solicitations.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!row) return { ok: false, error: "Solicitation not found." };
  if (!row.storagePath)
    return { ok: false, error: "No file stored for this solicitation." };

  // BL-STAB-2c — check the file is there without downloading it; the job
  // reads it (within its read budget, verified) from storage.
  // A storage error is not a missing file: say which it was.
  let head: Awaited<ReturnType<ReturnType<typeof getStorageProvider>["head"]>>;
  try {
    head = await getStorageProvider().head(row.storagePath);
  } catch (err) {
    log.warn("[reparseSolicitationAction]", "storage check failed", { error: err });
    return { ok: false, error: "File storage could not be reached just now. Try Re-parse again in a minute." };
  }
  if (!head)
    return {
      ok: false,
      error:
        getStorageProvider().name === "memory"
          ? "File bytes are no longer in storage — re-upload the document. (Memory storage doesn't survive redeploys.)"
          : "The stored file is no longer in storage — re-upload the document.",
    };
  const bytes = await inlineBytesForMemoryMode({ organizationId, storagePath: row.storagePath });

  await runDurable(
    "[reparseSolicitationAction] parse",
    { organizationId, kind: "solicitation_parse", resourceId: id, requestedByUserId: user.id },
    bytes ? { bytes } : {},
  );
  return { ok: true };
}

/**
 * Delete a solicitation with its amendments (to any depth) and companion
 * documents, which the database removes with it. BL-STAB-2f — their
 * stored files are released (the jobs cron deletes them), and the delete
 * is audited.
 */
export async function deleteSolicitationAction(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const [root] = await db
    .select({ id: solicitations.id, fileName: solicitations.fileName, opportunityId: solicitations.opportunityId })
    .from(solicitations)
    .where(and(eq(solicitations.id, id), eq(solicitations.organizationId, organizationId)))
    .limit(1);
  if (!root) return { ok: false, error: "Solicitation not found." };

  // The tree the delete removes: amendments of amendments too.
  const treeIds = [root.id];
  for (let frontier = [root.id]; frontier.length > 0; ) {
    const children = await db
      .select({ id: solicitations.id })
      .from(solicitations)
      .where(and(eq(solicitations.organizationId, organizationId), inArray(solicitations.parentSolicitationId, frontier)));
    frontier = children.map((c) => c.id).filter((c) => !treeIds.includes(c));
    treeIds.push(...frontier);
  }
  const [ownFiles, documentFiles] = await Promise.all([
    db
      .select({ storagePath: solicitations.storagePath })
      .from(solicitations)
      .where(and(eq(solicitations.organizationId, organizationId), inArray(solicitations.id, treeIds))),
    db
      .select({ storagePath: solicitationDocuments.storagePath })
      .from(solicitationDocuments)
      .where(and(eq(solicitationDocuments.organizationId, organizationId), inArray(solicitationDocuments.solicitationId, treeIds))),
  ]);

  await db.delete(solicitations).where(and(eq(solicitations.id, id), eq(solicitations.organizationId, organizationId)));
  const files = await releaseStoredFiles(
    organizationId,
    [...ownFiles, ...documentFiles].map((f) => f.storagePath),
    "deleted",
  );
  // Anything filed into the tree after the look above went with it too.
  await releaseOrphanedClaims(organizationId, "solicitation");
  await releaseOrphanedClaims(organizationId, "solicitation_document");

  await recordAudit({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "solicitation.delete",
    resourceType: "solicitation",
    resourceId: id,
    metadata: {
      fileName: root.fileName,
      amendments: treeIds.length - 1,
      documents: documentFiles.length,
      filesReleased: files.released + files.deleted,
      opportunityId: root.opportunityId,
    },
  });
  revalidatePath("/solicitations");
  if (root.opportunityId) revalidatePath(`/opportunities/${root.opportunityId}`);
  return { ok: true };
}

/**
 * Convert a parsed solicitation into a real Opportunity, copying the
 * extracted metadata over. Returns the opportunity id so the caller
 * can redirect.
 */
export async function convertToOpportunityAction(
  solicitationId: string,
): Promise<
  { ok: true; opportunityId: string } | { ok: false; error: string }
> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const [row] = await db
    .select()
    .from(solicitations)
    .where(
      and(
        eq(solicitations.id, solicitationId),
        eq(solicitations.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!row) return { ok: false, error: "Solicitation not found." };

  // If already linked, just return that opportunity.
  if (row.opportunityId) {
    return { ok: true, opportunityId: row.opportunityId };
  }

  // BL-EXTRACT-FIELDS — the rest of the fields the document states.
  const read = detailsFrom(row.extractedDetails);
  try {
    const [opp] = await db
      .insert(opportunities)
      .values({
        organizationId,
        title: row.title || row.fileName || "Untitled solicitation",
        agency: row.agency,
        office: row.office,
        solicitationNumber: row.solicitationNumber,
        noticeId: row.noticeId || read.noticeId,
        source: "document",
        sourceUrl: samNoticeUrl(row.noticeId) || read.sourceUrl || samNoticeUrl(read.noticeId),
        naicsCode: row.naicsCode,
        pscCode: read.pscCode,
        setAside: row.setAside,
        contractType: read.contractType,
        placeOfPerformance: read.placeOfPerformance,
        incumbent: read.incumbent,
        description: read.description,
        valueLow: read.valueLow,
        valueHigh: read.valueHigh,
        releaseDate: row.postedDate ?? dayOrNull(read.releaseDate),
        awardDate: dayOrNull(read.awardDate),
        responseDueDate: row.responseDueDate,
        ownerUserId: user.id,
        createdByUserId: user.id,
      })
      .returning({ id: opportunities.id });
    if (!opp)
      return { ok: false, error: "Could not create opportunity." };

    await db
      .update(solicitations)
      .set({ opportunityId: opp.id, updatedAt: new Date() })
      .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.id, solicitationId)));
    // BL-AIX Phase 0d — amendments already uploaded follow their parent.
    await db
      .update(solicitations)
      .set({ opportunityId: opp.id, updatedAt: new Date() })
      .where(
        and(
          eq(solicitations.organizationId, organizationId),
          eq(solicitations.parentSolicitationId, solicitationId),
          isNull(solicitations.opportunityId),
        ),
      );

    // Drop a system activity entry on the opportunity so the trail is
    // explicit about where the metadata came from.
    await db.insert(opportunityActivities).values({
      organizationId,
      opportunityId: opp.id,
      userId: user.id,
      kind: "note",
      title: "Created from solicitation intake",
      body: row.fileName
        ? `Imported metadata from uploaded solicitation file ${row.fileName}.`
        : "Imported metadata from solicitation intake.",
    });

    // C-16 (BL-TENANT-AUDIT part 2c): the new opportunity is audited.
    await recordAudit({
      organizationId,
      actor: { userId: user.id, email: user.email },
      action: "opportunity.create_from_solicitation",
      resourceType: "opportunity",
      resourceId: opp.id,
      metadata: { solicitationId, title: row.title || row.fileName || null },
    });

    revalidatePath("/solicitations");
    revalidatePath(`/solicitations/${solicitationId}`);
    revalidatePath(`/opportunities/${opp.id}`);
    revalidatePath("/");
    return { ok: true, opportunityId: opp.id };
  } catch (err) {
    log.error("[convertToOpportunityAction]", "error", { error: err });
    return {
      ok: false,
      error: "Could not create the opportunity. Try again.",
    };
  }
}

// ────────────────────────────────────────────────────────────────────
// BL-FB-SOL-AMEND-DIFF — amendment list + diff actions
// ────────────────────────────────────────────────────────────────────

export type AmendmentListRow = {
  id: string;
  amendmentNumber: string;
  title: string;
  fileName: string;
  parseStatus: string;
  responseDueDate: string | null;
  createdAt: string;
};

export async function listAmendmentsAction(
  parentSolicitationId: string,
): Promise<AmendmentListRow[]> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  // Verify the parent belongs to this org first.
  const [parentRow] = await db
    .select({ id: solicitations.id })
    .from(solicitations)
    .where(
      and(
        eq(solicitations.id, parentSolicitationId),
        eq(solicitations.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!parentRow) return [];

  const rows = await db
    .select({
      id: solicitations.id,
      amendmentNumber: solicitations.amendmentNumber,
      title: solicitations.title,
      fileName: solicitations.fileName,
      parseStatus: solicitations.parseStatus,
      responseDueDate: solicitations.responseDueDate,
      createdAt: solicitations.createdAt,
    })
    .from(solicitations)
    .where(
      and(
        eq(solicitations.parentSolicitationId, parentSolicitationId),
        eq(solicitations.organizationId, organizationId),
      ),
    )
    .orderBy(asc(solicitations.createdAt));

  return rows.map((r) => ({
    id: r.id,
    amendmentNumber: r.amendmentNumber,
    title: r.title,
    fileName: r.fileName,
    parseStatus: r.parseStatus,
    responseDueDate: r.responseDueDate
      ? r.responseDueDate.toISOString().slice(0, 10)
      : null,
    createdAt: r.createdAt.toISOString(),
  }));
}

export type AmendmentDiffResult =
  | {
      ok: true;
      base: { id: string; label: string };
      amendment: { id: string; label: string };
      diff: import("@/lib/solicitation-amendment-diff").AmendmentDiff;
    }
  | { ok: false; error: string };

/**
 * Compute the diff between an amendment and a comparison base.
 * When `baseSolicitationId` is omitted, diffs against the amendment's
 * parent.
 */
export async function getAmendmentDiffAction(
  amendmentId: string,
  baseSolicitationId?: string,
): Promise<AmendmentDiffResult> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const { computeAmendmentDiff } = await import(
    "@/lib/solicitation-amendment-diff"
  );

  const [amendment] = await db
    .select()
    .from(solicitations)
    .where(
      and(
        eq(solicitations.id, amendmentId),
        eq(solicitations.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!amendment) return { ok: false, error: "Amendment not found." };

  const baseId = baseSolicitationId ?? amendment.parentSolicitationId;
  if (!baseId) {
    return {
      ok: false,
      error:
        "This solicitation is not linked to a parent. Mark it as an amendment first.",
    };
  }

  const [base] = await db
    .select()
    .from(solicitations)
    .where(
      and(
        eq(solicitations.id, baseId),
        eq(solicitations.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!base) {
    return { ok: false, error: "Base solicitation not found." };
  }

  if (base.parseStatus !== "parsed") {
    return {
      ok: false,
      error: "Base solicitation hasn't finished parsing — wait for it, then re-try.",
    };
  }
  if (amendment.parseStatus !== "parsed") {
    return {
      ok: false,
      error: "Amendment hasn't finished parsing — wait for it, then re-try.",
    };
  }

  const diff = computeAmendmentDiff(base, amendment);

  return {
    ok: true,
    base: {
      id: base.id,
      label:
        base.amendmentNumber
          ? `Amendment ${base.amendmentNumber}`
          : base.title || base.fileName || "Base solicitation",
    },
    amendment: {
      id: amendment.id,
      label:
        amendment.amendmentNumber
          ? `Amendment ${amendment.amendmentNumber}`
          : amendment.title || amendment.fileName || "Amendment",
    },
    diff,
  };
}
