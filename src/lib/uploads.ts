/**
 * BL-STAB-2b — the upload ledger: browser uploads straight to storage.
 *
 *   intent   → a `pending` row and a short-lived presigned PUT for a key
 *              the server built (org + random id; no client input)
 *   PUT      → the browser sends the bytes to storage, never to the app
 *   complete → the server checks what arrived (size, type, first bytes)
 *              and marks the row `stored`, claimable for 24 hours
 *   claim    → a typed action files it on a record: `stored → claiming`
 *              with the record id allocated up front, then `claimed`
 *
 *   sweep    → the jobs cron (`sweepUploads`): uploads that never arrived
 *              or were never filed are failed, filings that died are
 *              finished or failed, and every object due for deletion is
 *              deleted; ledger rows are kept 90 days after that
 *
 * No step uses a transaction: every change is one conditional UPDATE, and
 * a claim that dies halfway is retried with the same record id.
 *
 * Server-only. Every read and write is scoped by organizationId (and by
 * the uploading user for complete / claim / cancel); callers own auth.
 * The sweep crosses organizations by design (it is the cron's), and
 * still writes each row under its own organization.
 */
import "server-only";

import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  fileUploads,
  knowledgeArtifacts,
  proposalTemplates,
  sectionChatAttachments,
  opportunityPlans,
  organizationPortals,
  proposalSubmissions,
  solicitationDocuments,
  solicitations,
  type FileUpload,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { log } from "@/lib/log";
import { enforceRateLimit } from "@/lib/rate-limit";
import { enforceStorageQuota, QuotaExceededError } from "@/lib/subscription-gates";
import { getStorageProvider, memoryStorageRefused, uploadTransport } from "@/lib/storage";
import {
  assertKeyInOrg,
  expirySecondsFor,
  isKeyInOrg,
  PENDING_GRACE_MS,
  PROXY_MAX_BYTES_ON_VERCEL,
  resolvePolicy,
  UPLOAD_POLICIES,
  UPLOAD_PURPOSES,
  uploadKeyFor,
  validateUploadRequest,
  type UploadFormat,
  type UploadPurpose,
  type UploadResourceType,
  type UploadTransport,
  type UploadView,
} from "@/lib/upload-policy";
import {
  describeMismatch,
  describeZipRejection,
  familyMatches,
  inspectZipDirectory,
  locateCentralDirectory,
  readZip64Eocd,
  sniffFormat,
  ZIP_LIMITS,
  ZIP_MAX_DIRECTORY_BYTES,
  ZIP_TAIL_BYTES,
  type ZipRejection,
} from "@/lib/upload-verify";

export type UploadActor = { userId: string; email: string | null };

const MINUTE = 60_000;
const CLAIM_WINDOW_MS = 24 * 60 * MINUTE;
const STALE_CLAIM_MS = 2 * MINUTE;
const MAX_PENDING_PER_USER = 10;
const MAX_STORED_PER_USER = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function dailyIngressBytes(env: Record<string, string | undefined> = process.env): number {
  const gb = Number(env.UPLOAD_DAILY_GB_PER_ORG ?? "50");
  return Number.isFinite(gb) && gb > 0 ? gb * 1024 ** 3 : 0;
}

const FAILURE_MESSAGES: Record<string, string> = {
  expired: "The upload link expired before the file arrived. Upload it again.",
  size_mismatch: "The file that arrived is not the size that was declared. Upload it again.",
  type_mismatch: "The file's contents don't match its type.",
  cancelled: "Upload cancelled.",
  unclaimed: "The upload was not saved within a day and was removed. Upload it again.",
  claim_incomplete: "Saving the file didn't finish within a day, and it was removed. Upload it again.",
  claim_failed: "The file could not be read.",
  deleted: "This file was removed with the record it was saved on. Upload it again.",
  replaced: "This file was replaced by a newer one. Upload it again.",
};

function view(row: FileUpload): UploadView {
  return {
    uploadId: row.id,
    status: row.status,
    fileName: row.fileName,
    size: row.storedSize ?? row.declaredSize,
    format: (row.detectedFormat || row.declaredFormat) as UploadFormat,
    contentType: row.contentType,
    failureReason: row.failureReason,
    message: row.failureDetail || FAILURE_MESSAGES[row.failureReason] || "",
  };
}

async function loadOwn(organizationId: string, userId: string, uploadId: string): Promise<FileUpload | null> {
  if (!UUID.test(uploadId)) return null;
  const [row] = await db
    .select()
    .from(fileUploads)
    .where(and(eq(fileUploads.organizationId, organizationId), eq(fileUploads.id, uploadId), eq(fileUploads.userId, userId)))
    .limit(1);
  return row ?? null;
}

/** Delete an upload's object, as far as storage allows; the sweeper retries what fails. */
async function deleteObject(organizationId: string, key: string): Promise<void> {
  try {
    assertKeyInOrg(organizationId, key);
    await getStorageProvider().delete(key);
  } catch (err) {
    log.warn("[uploads]", "could not delete an upload's object; the sweeper will retry", { organizationId, error: err });
  }
}

export type UploadIntentResult =
  | {
      ok: true;
      uploadId: string;
      transport: UploadTransport;
      put: { url: string; method: "PUT"; headers: Record<string, string> };
      expiresAt: string;
      /** The link's life; the browser stops its PUT this long (plus a grace) after receiving it. */
      expiresInSeconds: number;
      maxBytes: number;
    }
  | { ok: false; code: string; error: string };

/**
 * Ask to upload one file. Checks the environment, the file (name, format,
 * size), the user's rate and caps and the organization's daily volume,
 * then records a `pending` row and signs a link for exactly this key,
 * type and size. Callers have already checked the purpose's own gates
 * (organization admin for templates, platform admin for diagnostics) and
 * refused impersonation.
 */
export async function createUploadIntent(i: {
  organizationId: string;
  actor: UploadActor;
  purpose: UploadPurpose;
  fileName: string;
  size: number;
  origin: string;
}): Promise<UploadIntentResult> {
  const { organizationId, actor } = i;
  if (!(UPLOAD_PURPOSES as readonly string[]).includes(i.purpose)) return { ok: false, code: "bad_purpose", error: "Unknown upload purpose." };
  if (typeof i.fileName !== "string" || i.fileName.length > 1024) return { ok: false, code: "bad_name", error: "That file name is not accepted." };
  if (memoryStorageRefused()) {
    log.error("[uploads]", "upload refused: production or staging is on memory storage", { organizationId });
    return {
      ok: false,
      code: "storage_unconfigured",
      error:
        "File storage isn't set up on this site, so files can't be uploaded yet. A ForgeAXI platform admin connects Cloudflare R2 (four settings on Vercel) and checks it on Operations → Background jobs → File storage.",
    };
  }
  const check = validateUploadRequest({ purpose: i.purpose, fileName: i.fileName, size: i.size, env: process.env });
  if (!check.ok) return check;
  const transport = uploadTransport();
  if (transport === "proxy" && process.env.VERCEL && i.size > PROXY_MAX_BYTES_ON_VERCEL) {
    return { ok: false, code: "proxy_too_large", error: "Uploads on this site are limited to 4 MB until file storage is set up for direct uploads." };
  }

  const rate = await enforceRateLimit({ key: `upload-intent:user:${actor.userId}`, limit: 300, windowSeconds: 3600 });
  if (!rate.ok) return { ok: false, code: "rate_limited", error: `Too many uploads started; try again in ${Math.ceil(rate.retryAfter / 60)} minutes.` };

  const now = new Date();
  const [counts] = await db
    .select({
      pending: sql<number>`count(*) filter (where ${fileUploads.userId} = ${actor.userId} and ${fileUploads.status} = 'pending' and ${fileUploads.urlExpiresAt} > now())`,
      stored: sql<number>`count(*) filter (where ${fileUploads.userId} = ${actor.userId} and ${fileUploads.status} = 'stored')`,
      ingress: sql<number>`coalesce(sum(${fileUploads.declaredSize}) filter (where ${fileUploads.createdAt} > now() - interval '24 hours'), 0)`,
    })
    .from(fileUploads)
    .where(eq(fileUploads.organizationId, organizationId));
  if (Number(counts?.pending ?? 0) >= MAX_PENDING_PER_USER) {
    return { ok: false, code: "too_many_pending", error: "Several uploads are already in progress; let them finish first." };
  }
  if (Number(counts?.stored ?? 0) >= MAX_STORED_PER_USER) {
    return { ok: false, code: "too_many_stored", error: "Too many uploaded files are waiting to be saved; save or remove some first." };
  }
  const dailyCap = dailyIngressBytes();
  if (dailyCap > 0 && Number(counts?.ingress ?? 0) + i.size > dailyCap) {
    return { ok: false, code: "daily_cap", error: "This organization has reached its daily upload volume. Try again tomorrow." };
  }
  // BL-STAB-2e — the plan's storage limit, over every stored file and every
  // upload in progress, before a byte is sent (a file is counted once: here
  // as a reservation, then as its record).
  if (UPLOAD_POLICIES[i.purpose].countsTowardQuota) {
    try {
      await enforceStorageQuota(organizationId, i.size);
    } catch (err) {
      if (err instanceof QuotaExceededError) return { ok: false, code: "storage_quota", error: err.message };
      throw err;
    }
  }

  const policy = resolvePolicy(i.purpose, process.env);
  const uploadId = randomUUID();
  const storageKey = uploadKeyFor(organizationId, uploadId, policy.transient);
  assertKeyInOrg(organizationId, storageKey);
  const expiresSeconds = expirySecondsFor(i.size);
  const urlExpiresAt = new Date(now.getTime() + expiresSeconds * 1000);

  let put: { url: string; method: "PUT"; headers: Record<string, string> };
  if (transport === "direct") {
    const direct = getStorageProvider().presignPut({ key: storageKey, contentType: check.contentType, byteSize: i.size, expiresSeconds });
    if (!direct) return { ok: false, code: "storage_unavailable", error: "File storage can't take direct uploads right now." };
    put = { url: direct.url, method: "PUT", headers: direct.headers };
  } else {
    put = { url: `/api/uploads/${uploadId}`, method: "PUT", headers: { "content-type": check.contentType } };
  }

  await db.insert(fileUploads).values({
    id: uploadId,
    organizationId,
    userId: actor.userId,
    purpose: i.purpose,
    status: "pending",
    transport,
    storageKey,
    fileName: check.displayName,
    declaredFormat: check.format,
    contentType: check.contentType,
    declaredSize: i.size,
    origin: (i.origin || "").slice(0, 256),
    urlExpiresAt,
    purgeAfter: new Date(urlExpiresAt.getTime() + PENDING_GRACE_MS),
  });
  await recordAudit({
    organizationId,
    actor,
    action: "file_upload.intent",
    resourceType: "file_upload",
    resourceId: uploadId,
    metadata: { purpose: i.purpose, size: i.size, format: check.format, transport },
  });
  return { ok: true, uploadId, transport, put, expiresAt: urlExpiresAt.toISOString(), expiresInSeconds: expiresSeconds, maxBytes: check.maxBytes };
}

export type UploadCompleteResult =
  | { ok: true; upload: UploadView }
  | { ok: false; code: "not_found" | "not_uploaded_yet" | "rejected" | "storage_unavailable"; error: string; retryable: boolean };

/** Refuse what arrived: delete it, mark the row failed, and audit why. */
async function reject(row: FileUpload, actor: UploadActor, reason: string, detail: string): Promise<UploadCompleteResult> {
  await deleteObject(row.organizationId, row.storageKey);
  await db
    .update(fileUploads)
    .set({
      status: "failed",
      failureReason: reason,
      failureDetail: detail.slice(0, 500),
      // A second delete after the link can no longer write the key.
      purgeAfter: new Date(row.urlExpiresAt.getTime() + 5 * MINUTE),
      updatedAt: new Date(),
    })
    .where(and(eq(fileUploads.organizationId, row.organizationId), eq(fileUploads.id, row.id), eq(fileUploads.status, "pending")));
  await recordAudit({
    organizationId: row.organizationId,
    actor,
    action: "file_upload.reject",
    resourceType: "file_upload",
    resourceId: row.id,
    metadata: { reason, purpose: row.purpose },
  });
  return { ok: false, code: "rejected", error: detail || FAILURE_MESSAGES[reason] || "The upload was refused.", retryable: false };
}

/**
 * The browser says the file is up: check what storage holds against what
 * was declared and signed (exact size, type, and that the first bytes are
 * that kind of file), then mark it `stored`. Calling it again is safe.
 */
export async function completeUpload(i: { organizationId: string; actor: UploadActor; uploadId: string }): Promise<UploadCompleteResult> {
  const row = await loadOwn(i.organizationId, i.actor.userId, i.uploadId);
  if (!row) return { ok: false, code: "not_found", error: "Upload not found.", retryable: false };
  if (row.status === "stored" || row.status === "claiming" || row.status === "claimed") return { ok: true, upload: view(row) };
  if (row.status !== "pending") {
    return { ok: false, code: "rejected", error: view(row).message || "This upload can no longer be used.", retryable: false };
  }
  assertKeyInOrg(row.organizationId, row.storageKey);
  const storage = getStorageProvider();
  let head: Awaited<ReturnType<typeof storage.head>>;
  try {
    head = await storage.head(row.storageKey);
  } catch (err) {
    log.warn("[uploads]", "storage check failed", { organizationId: row.organizationId, uploadId: row.id, error: err });
    return { ok: false, code: "storage_unavailable", error: "Storage could not be checked; try again.", retryable: true };
  }
  if (!head) {
    if (row.urlExpiresAt.getTime() > Date.now()) {
      return { ok: false, code: "not_uploaded_yet", error: "The file has not reached storage yet.", retryable: true };
    }
    return reject(row, i.actor, "expired", "");
  }
  const policy = resolvePolicy(row.purpose, process.env);
  if (head.byteSize !== row.declaredSize || head.byteSize > policy.maxBytes) {
    return reject(row, i.actor, "size_mismatch", `Storage holds ${head.byteSize} bytes, but ${row.declaredSize} were declared.`);
  }
  const storedType = head.contentType.split(";")[0]!.trim().toLowerCase();
  if (storedType !== row.contentType.toLowerCase()) {
    return reject(row, i.actor, "type_mismatch", "The file was stored with a different type than its upload link allowed.");
  }
  const first = (await storage.getRange(row.storageKey, 0, 8191)) ?? new Uint8Array(0);
  const sniff = sniffFormat(first);
  if (!familyMatches(row.declaredFormat, sniff)) {
    return reject(row, i.actor, "type_mismatch", describeMismatch(row.declaredFormat, sniff, first));
  }
  if (row.declaredFormat === "docx" || row.declaredFormat === "xlsx" || row.declaredFormat === "pptx") {
    const zip = await checkOfficeZip(row.storageKey, head.byteSize, row.declaredFormat);
    if (zip === "unavailable") return { ok: false, code: "storage_unavailable", error: "Storage could not be checked; try again.", retryable: true };
    if (!zip.ok) return reject(row, i.actor, "zip_rejected", zip.detail);
  }

  const now = new Date();
  const updated = await db
    .update(fileUploads)
    .set({
      status: "stored",
      storedSize: head.byteSize,
      etag: head.etag,
      detectedFormat: row.declaredFormat,
      ...(sniff.contentType ? { contentType: sniff.contentType } : {}),
      storedAt: now,
      purgeAfter: new Date(now.getTime() + CLAIM_WINDOW_MS),
      updatedAt: now,
    })
    .where(and(eq(fileUploads.organizationId, row.organizationId), eq(fileUploads.id, row.id), eq(fileUploads.status, "pending")))
    .returning();
  const stored = updated[0] ?? (await loadOwn(i.organizationId, i.actor.userId, i.uploadId));
  if (!stored || stored.status === "failed") return { ok: false, code: "rejected", error: "This upload can no longer be used.", retryable: false };
  if (updated[0]) {
    await recordAudit({
      organizationId: row.organizationId,
      actor: i.actor,
      action: "file_upload.verified",
      resourceType: "file_upload",
      resourceId: row.id,
      metadata: { purpose: row.purpose, size: head.byteSize, format: row.declaredFormat },
    });
  }
  return { ok: true, upload: view(stored) };
}

/**
 * BL-STAB-2e — an Office file's table of contents (its zip central
 * directory), read with two ranged reads and never the whole file: within
 * the zip limits, not password-protected, and the Office file it is named.
 */
async function checkOfficeZip(
  key: string,
  size: number,
  format: "docx" | "xlsx" | "pptx",
): Promise<{ ok: true } | { ok: false; detail: string } | "unavailable"> {
  const refuse = (reason: ZipRejection | "unreadable") => ({ ok: false as const, detail: describeZipRejection(reason, format) });
  const storage = getStorageProvider();
  try {
    const tailLength = Math.min(size, ZIP_TAIL_BYTES);
    const tail = await storage.getRange(key, size - tailLength, size - 1);
    if (!tail || tail.length !== tailLength) return refuse("unreadable");
    let loc = locateCentralDirectory(tail, size);
    if ("zip64RecordOffset" in loc) {
      const rec = await storage.getRange(key, loc.zip64RecordOffset, loc.zip64RecordOffset + 55);
      loc = rec ? readZip64Eocd(rec) : { error: "unreadable" };
    }
    if ("error" in loc) return refuse("unreadable");
    if (loc.entries > ZIP_LIMITS.maxEntries || loc.size > ZIP_MAX_DIRECTORY_BYTES) return refuse("too_many_entries");
    if (loc.offset + loc.size > size) return refuse("unreadable");
    const cd = loc.size === 0 ? new Uint8Array(0) : await storage.getRange(key, loc.offset, loc.offset + loc.size - 1);
    if (!cd || cd.length !== loc.size) return refuse("unreadable");
    const inspected = inspectZipDirectory(cd, format, loc.entries);
    return inspected.ok ? { ok: true } : refuse(inspected.reason);
  } catch (err) {
    log.warn("[uploads]", "storage read for the Office file check failed", { error: err });
    return "unavailable";
  }
}

export type ClaimedUpload = {
  uploadId: string;
  resourceId: string;
  storageKey: string;
  fileName: string;
  size: number;
  contentType: string;
  format: UploadFormat;
  transient: boolean;
  /** This claim's own stamp: finishing or releasing it is a no-op once a retry has taken it over. */
  claimedAt: Date;
};

function claimed(row: FileUpload): ClaimedUpload {
  return {
    uploadId: row.id,
    resourceId: row.resourceId!,
    storageKey: row.storageKey,
    fileName: row.fileName,
    size: row.storedSize ?? row.declaredSize,
    contentType: row.contentType,
    format: (row.detectedFormat || row.declaredFormat) as UploadFormat,
    transient: UPLOAD_POLICIES[row.purpose].transient,
    claimedAt: row.claimedAt!,
  };
}

/** The claim this request holds: its row, still `claiming`, and (when the caller knows it) still its stamp. */
function heldClaim(i: { organizationId: string; uploadId: string; claimedAt?: Date }) {
  return and(
    eq(fileUploads.organizationId, i.organizationId),
    eq(fileUploads.id, i.uploadId),
    eq(fileUploads.status, "claiming"),
    i.claimedAt ? eq(fileUploads.claimedAt, i.claimedAt) : undefined,
  );
}

function purposesClaimableAs(resourceType: UploadResourceType): UploadPurpose[] {
  return UPLOAD_PURPOSES.filter((p) => UPLOAD_POLICIES[p].claimableAs.includes(resourceType));
}

/**
 * File a stored upload on a record. One conditional UPDATE moves it to
 * `claiming` and fixes the record id (the caller's, or a new one kept for
 * retries). The caller inserts its record with that id (on conflict, do
 * nothing), then calls `finishClaim`, or `releaseClaim` / `failClaim`.
 * `rerun` says a record with this id may already exist from an earlier
 * attempt; `alreadyClaimed` means the work is done.
 */
export async function claimUpload(i: {
  organizationId: string;
  userId: string;
  uploadId: string;
  resourceType: UploadResourceType;
  resourceId?: string;
}): Promise<
  | { ok: true; claim: ClaimedUpload; rerun: boolean }
  | { ok: true; alreadyClaimed: true; resourceId: string }
  | { ok: false; error: string; busy?: true }
> {
  if (!UUID.test(i.uploadId)) return { ok: false, error: "Upload not found." };
  const purposes = purposesClaimableAs(i.resourceType);
  if (purposes.length === 0) return { ok: false, error: "This file can't be saved here." };
  const fresh = i.resourceId ?? randomUUID();
  const now = new Date();
  const [row] = await db
    .update(fileUploads)
    .set({
      status: "claiming",
      resourceType: i.resourceType,
      resourceId: i.resourceId ? i.resourceId : sql`coalesce(${fileUploads.resourceId}, ${fresh}::uuid)`,
      claimedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(fileUploads.organizationId, i.organizationId),
        eq(fileUploads.id, i.uploadId),
        eq(fileUploads.userId, i.userId),
        inArray(fileUploads.purpose, purposes),
        eq(fileUploads.status, "stored"),
        gt(fileUploads.purgeAfter, now),
      ),
    )
    .returning();
  if (row) return { ok: true, claim: claimed(row), rerun: row.resourceId !== fresh };

  const current = await loadOwn(i.organizationId, i.userId, i.uploadId);
  if (!current) return { ok: false, error: "Upload not found." };
  if (!purposes.includes(current.purpose)) return { ok: false, error: "This file was uploaded for something else." };
  // A caller that names its record (a template's file) only continues a claim made for that record.
  const sameRecord = !i.resourceId || current.resourceId === i.resourceId;
  if (current.status === "claimed" && current.resourceType === i.resourceType && current.resourceId && sameRecord) {
    return { ok: true, alreadyClaimed: true, resourceId: current.resourceId };
  }
  if (current.status === "claimed" || (current.status === "claiming" && !sameRecord)) {
    return { ok: false, error: "This file was already saved on another record." };
  }
  if (current.status === "claiming" && current.resourceType === i.resourceType && current.claimedAt && now.getTime() - current.claimedAt.getTime() > STALE_CLAIM_MS) {
    // An earlier attempt died mid-claim: take it over, keeping its record id.
    const [taken] = await db
      .update(fileUploads)
      .set({ claimedAt: now, updatedAt: now })
      .where(
        and(
          eq(fileUploads.organizationId, i.organizationId),
          eq(fileUploads.id, i.uploadId),
          eq(fileUploads.status, "claiming"),
          eq(fileUploads.claimedAt, current.claimedAt),
        ),
      )
      .returning();
    if (taken) return { ok: true, claim: claimed(taken), rerun: true };
  }
  // Another request holds a fresh claim: asking again later finds the result.
  if (current.status === "claiming") return { ok: false, error: "This file is already being saved.", busy: true };
  if (current.status === "stored") return { ok: false, error: FAILURE_MESSAGES.unclaimed! };
  if (current.status === "pending") return { ok: false, error: "The file has not finished uploading." };
  return { ok: false, error: view(current).message || "This upload can no longer be used." };
}

const TRANSIENT_PURPOSES = UPLOAD_PURPOSES.filter((p) => UPLOAD_POLICIES[p].transient);

/**
 * `purge_after` for a claimed upload, in the same statement that claims it:
 * a kept file never sits `claimed` with a deletion date the sweeper could
 * act on; a transient one is deleted again once its upload link is dead.
 */
const claimedPurgeAfter = sql`case when ${inArray(fileUploads.purpose, TRANSIENT_PURPOSES)} then ${fileUploads.urlExpiresAt} + interval '5 minutes' else null end`;

/**
 * The record is saved: the upload is claimed. A transient file's object is
 * deleted now. Callers pass their claim's `claimedAt`, so a request that
 * outlived its claim (a retry took it over) changes nothing.
 */
export async function finishClaim(i: { organizationId: string; uploadId: string; claimedAt?: Date }): Promise<void> {
  const [row] = await db
    .update(fileUploads)
    .set({ status: "claimed", purgeAfter: claimedPurgeAfter, updatedAt: new Date() })
    .where(and(eq(fileUploads.organizationId, i.organizationId), heldClaim(i)))
    .returning();
  if (!row) return;
  if (UPLOAD_POLICIES[row.purpose].transient) await deleteObject(row.organizationId, row.storageKey);
  else await releaseIfUnheld(row);
}

/**
 * BL-STAB-2f — a kept upload just marked `claimed` whose record no longer
 * holds it (the record was deleted, cleared or replaced while the filing
 * was finishing: its own release skipped the row mid-claim) is released
 * now, so it is deleted rather than kept for good. Either order of the two
 * requests ends with the file released.
 */
async function releaseIfUnheld(row: Pick<FileUpload, "id" | "organizationId" | "resourceType" | "resourceId" | "storageKey">): Promise<boolean> {
  if (!row.resourceId || (await recordHoldsUpload(row))) return false;
  const released = await db
    .update(fileUploads)
    .set({ status: "released", failureReason: "deleted", purgeAfter: new Date(), updatedAt: new Date() })
    .where(and(eq(fileUploads.organizationId, row.organizationId), eq(fileUploads.id, row.id), eq(fileUploads.status, "claimed")))
    .returning({ id: fileUploads.id });
  return released.length > 0;
}

/**
 * The record could not be saved (a refusal, not the file's fault): back to
 * `stored`, record id kept for a retry. With the claim's `claimedAt`, a
 * slow request never undoes a retry that took its claim over (and may
 * have saved the record).
 */
export async function releaseClaim(i: { organizationId: string; uploadId: string; claimedAt?: Date }): Promise<void> {
  await db
    .update(fileUploads)
    .set({ status: "stored", updatedAt: new Date() })
    .where(and(eq(fileUploads.organizationId, i.organizationId), heldClaim(i)));
}

/** The file itself is unusable (it could not be read): fail the upload and delete the object. */
export async function failClaim(i: { organizationId: string; uploadId: string; claimedAt?: Date; reason: string; detail: string }): Promise<void> {
  const [row] = await db
    .update(fileUploads)
    .set({ status: "failed", failureReason: i.reason || "claim_failed", failureDetail: i.detail.slice(0, 500), updatedAt: new Date() })
    .where(and(eq(fileUploads.organizationId, i.organizationId), heldClaim(i)))
    .returning();
  if (!row) return;
  await deleteObject(row.organizationId, row.storageKey);
  await db
    .update(fileUploads)
    .set({ purgeAfter: new Date(Math.max(Date.now(), row.urlExpiresAt.getTime() + 5 * MINUTE)) })
    .where(and(eq(fileUploads.organizationId, i.organizationId), eq(fileUploads.id, i.uploadId)));
}

export type StoredUploadPreview = { uploadId: string; fileName: string; size: number; format: UploadFormat; contentType: string; /** Server-side only: never return it to the browser. */ storageKey: string };

/**
 * Which of these uploads this user could file as `resourceType` right now,
 * and why the others can't, without claiming any. For a batch action that
 * checks every file before it creates anything.
 */
export async function peekStoredUploads(i: {
  organizationId: string;
  userId: string;
  uploadIds: string[];
  resourceType: UploadResourceType;
}): Promise<{ ready: StoredUploadPreview[]; bad: { uploadId: string; fileName: string; reason: string }[] }> {
  const ids = Array.from(new Set(i.uploadIds)).slice(0, 50);
  const valid = ids.filter((id) => UUID.test(id));
  const rows = valid.length
    ? await db
        .select()
        .from(fileUploads)
        .where(and(eq(fileUploads.organizationId, i.organizationId), eq(fileUploads.userId, i.userId), inArray(fileUploads.id, valid)))
    : [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const purposes = purposesClaimableAs(i.resourceType);
  const now = Date.now();
  const ready: StoredUploadPreview[] = [];
  const bad: { uploadId: string; fileName: string; reason: string }[] = [];
  for (const id of ids) {
    const row = byId.get(id);
    if (!row) bad.push({ uploadId: id, fileName: "", reason: "Upload not found." });
    else if (!purposes.includes(row.purpose)) bad.push({ uploadId: id, fileName: row.fileName, reason: "This file was uploaded for something else." });
    else if (row.status === "claimed") bad.push({ uploadId: id, fileName: row.fileName, reason: "This file was already saved." });
    else if (row.status !== "stored") bad.push({ uploadId: id, fileName: row.fileName, reason: view(row).message || "This file is not ready to save." });
    else if (!row.purgeAfter || row.purgeAfter.getTime() <= now) bad.push({ uploadId: id, fileName: row.fileName, reason: FAILURE_MESSAGES.unclaimed! });
    else ready.push({ uploadId: id, fileName: row.fileName, size: row.storedSize ?? row.declaredSize, format: (row.detectedFormat || row.declaredFormat) as UploadFormat, contentType: row.contentType, storageKey: row.storageKey });
  }
  return { ready, bad };
}

/**
 * Stop an upload the user no longer wants: delete what arrived and fail
 * the row. Never a file a record holds: a claim put back after its record
 * was saved (the save landed but reported an error) keeps its file, and
 * the upload sweep finishes that filing and queues its parse.
 */
export async function cancelUpload(i: { organizationId: string; actor: UploadActor; uploadId: string }): Promise<{ ok: true }> {
  const row = await loadOwn(i.organizationId, i.actor.userId, i.uploadId);
  if (!row || (row.status !== "pending" && row.status !== "stored")) return { ok: true };
  if (row.resourceId && (await recordHoldsUpload(row))) return { ok: true };
  const [cancelled] = await db
    .update(fileUploads)
    .set({
      status: "failed",
      failureReason: "cancelled",
      // The link may still write the key until it expires: delete again after.
      purgeAfter: new Date(Math.max(Date.now(), row.urlExpiresAt.getTime() + 5 * MINUTE)),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(fileUploads.organizationId, i.organizationId),
        eq(fileUploads.id, row.id),
        inArray(fileUploads.status, ["pending", "stored"]),
        // Not claimed and put back meanwhile (a claim fixes the record id).
        row.resourceId ? eq(fileUploads.resourceId, row.resourceId) : isNull(fileUploads.resourceId),
      ),
    )
    .returning();
  if (!cancelled) return { ok: true };
  await deleteObject(row.organizationId, row.storageKey);
  await recordAudit({
    organizationId: i.organizationId,
    actor: i.actor,
    action: "file_upload.cancel",
    resourceType: "file_upload",
    resourceId: row.id,
    metadata: { purpose: row.purpose, status: row.status },
  });
  return { ok: true };
}

// The storage meter's reservations live with the meter (BL-STAB-2e).
export { getReservedUploadBytes } from "@/lib/subscription-gates";

export type ReleaseOutcome = "released" | "deleted" | "skipped";

/**
 * BL-STAB-2f — a record that held a file was deleted, or its file was
 * replaced: let the file go. An upload-ledger file is marked `released`
 * and the jobs cron's sweep deletes it within minutes (after checking no
 * record holds it); a file stored before the ledger has no row and is
 * deleted now, best-effort, unless another record still names it. A row
 * mid-claim is left alone (a live request holds it). Never throws: it runs
 * after the record's own change. Logs never carry the key (a pre-ledger
 * key ends with the file's name).
 */
export async function releaseStoredFile(i: { organizationId: string; storagePath: string; reason: "deleted" | "replaced" }): Promise<ReleaseOutcome> {
  const { organizationId, storagePath } = i;
  if (!storagePath) return "skipped";
  if (!isKeyInOrg(organizationId, storagePath)) {
    log.error("[uploads]", "refused to release a storage key outside the organization", { organizationId });
    return "skipped";
  }
  try {
    const [row] = await db
      .select({ id: fileUploads.id, status: fileUploads.status })
      .from(fileUploads)
      .where(and(eq(fileUploads.organizationId, organizationId), eq(fileUploads.storageKey, storagePath)))
      .limit(1);
    if (row) {
      const released = await db
        .update(fileUploads)
        .set({ status: "released", failureReason: i.reason, purgeAfter: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(fileUploads.organizationId, organizationId),
            eq(fileUploads.id, row.id),
            inArray(fileUploads.status, ["claimed", "stored"]),
            isNull(fileUploads.purgedAt),
          ),
        )
        .returning({ id: fileUploads.id });
      return released.length > 0 ? "released" : "skipped";
    }
    // Stored before the upload ledger: delete it now, unless another record still names it.
    if (await anyRecordNamesKey(organizationId, storagePath)) return "skipped";
    await getStorageProvider().delete(storagePath);
    return "deleted";
  } catch (err) {
    log.error("[uploads]", "could not release a stored file", {
      organizationId,
      reason: i.reason,
      error: new Error(`release failed (${err instanceof Error ? err.name : "error"})`),
    });
    return "skipped";
  }
}

/**
 * BL-STAB-2f — after a delete: release every kept upload of this kind
 * whose record no longer exists in this organization. It catches what a
 * delete's own list missed (an amendment or document filed between the
 * delete's look and the delete itself) and files left behind by deletes
 * made before files were released.
 */
export async function releaseOrphanedClaims(
  organizationId: string,
  resourceType: "solicitation" | "solicitation_document" | "knowledge_artifact",
): Promise<number> {
  const record =
    resourceType === "solicitation"
      ? sql`select 1 from ${solicitations} where ${solicitations.organizationId} = ${organizationId} and ${solicitations.id} = ${fileUploads.resourceId}`
      : resourceType === "solicitation_document"
        ? sql`select 1 from ${solicitationDocuments} where ${solicitationDocuments.organizationId} = ${organizationId} and ${solicitationDocuments.id} = ${fileUploads.resourceId}`
        : sql`select 1 from ${knowledgeArtifacts} where ${knowledgeArtifacts.organizationId} = ${organizationId} and ${knowledgeArtifacts.id} = ${fileUploads.resourceId}`;
  try {
    const released = await db
      .update(fileUploads)
      .set({ status: "released", failureReason: "deleted", purgeAfter: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(fileUploads.organizationId, organizationId),
          eq(fileUploads.resourceType, resourceType),
          eq(fileUploads.status, "claimed"),
          isNotNull(fileUploads.resourceId),
          sql`not exists (${record})`,
        ),
      )
      .returning({ id: fileUploads.id });
    return released.length;
  } catch (err) {
    log.error("[uploads]", "could not release uploads whose records are gone", { organizationId, resourceType, error: err });
    return 0;
  }
}

/**
 * BL-STAB-2f — release every file filed for this template that it no
 * longer holds: what a replace or clear just superseded, and anything an
 * earlier attempt that died left behind. A file mid-claim is untouched.
 */
export async function releaseSupersededTemplateFiles(organizationId: string, templateId: string): Promise<number> {
  const holds = sql`coalesce((select ${proposalTemplates.docxStoragePath} from ${proposalTemplates} where ${proposalTemplates.organizationId} = ${organizationId} and ${proposalTemplates.id} = ${templateId}), '')`;
  try {
    const released = await db
      .update(fileUploads)
      .set({ status: "released", failureReason: "replaced", purgeAfter: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(fileUploads.organizationId, organizationId),
          eq(fileUploads.resourceType, "proposal_template"),
          eq(fileUploads.resourceId, templateId),
          eq(fileUploads.status, "claimed"),
          sql`${fileUploads.storageKey} <> ${holds}`,
        ),
      )
      .returning({ id: fileUploads.id });
    return released.length;
  } catch (err) {
    log.error("[uploads]", "could not release a template's superseded files", { organizationId, error: err });
    return 0;
  }
}

/** Release every file in `storagePaths` (a deleted solicitation's whole tree); counts by outcome. */
export async function releaseStoredFiles(organizationId: string, storagePaths: string[], reason: "deleted" | "replaced"): Promise<Record<ReleaseOutcome, number>> {
  const counts: Record<ReleaseOutcome, number> = { released: 0, deleted: 0, skipped: 0 };
  for (const storagePath of Array.from(new Set(storagePaths.filter(Boolean)))) {
    counts[await releaseStoredFile({ organizationId, storagePath, reason })] += 1;
  }
  return counts;
}

/** Whether any record of this organization still names this storage key. */
async function anyRecordNamesKey(organizationId: string, key: string): Promise<boolean> {
  const hits = await Promise.all([
    db.select({ id: solicitations.id }).from(solicitations).where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.storagePath, key))).limit(1),
    db
      .select({ id: solicitationDocuments.id })
      .from(solicitationDocuments)
      .where(and(eq(solicitationDocuments.organizationId, organizationId), eq(solicitationDocuments.storagePath, key)))
      .limit(1),
    db.select({ id: knowledgeArtifacts.id }).from(knowledgeArtifacts).where(and(eq(knowledgeArtifacts.organizationId, organizationId), eq(knowledgeArtifacts.storagePath, key))).limit(1),
    db.select({ id: proposalTemplates.id }).from(proposalTemplates).where(and(eq(proposalTemplates.organizationId, organizationId), eq(proposalTemplates.docxStoragePath, key))).limit(1),
  ]);
  return hits.some((h) => h.length > 0);
}

/**
 * Read a stored file for parsing, refusing anything that is not this
 * organization's or that changed after the upload was checked: the size
 * and entity tag must match what `completeUpload` recorded. (The upload
 * link stays valid for a while after the check, so the uploader could
 * otherwise swap the file.) Files stored before the ledger have no row
 * and are read as they are.
 */
export async function getVerifiedObject(i: {
  organizationId: string;
  storagePath: string;
}): Promise<{ ok: true; bytes: Uint8Array; contentType: string } | { ok: false; reason: "gone" | "changed" | "foreign_key" }> {
  if (!isKeyInOrg(i.organizationId, i.storagePath)) {
    log.error("[uploads]", "refused to read a storage key outside the organization", { organizationId: i.organizationId });
    return { ok: false, reason: "foreign_key" };
  }
  const [ledger] = await db
    .select({ storedSize: fileUploads.storedSize, etag: fileUploads.etag })
    .from(fileUploads)
    .where(and(eq(fileUploads.organizationId, i.organizationId), eq(fileUploads.storageKey, i.storagePath)))
    .limit(1);
  const changed = (size: number, etag: string) =>
    Boolean(ledger && ((ledger.storedSize !== null && size !== ledger.storedSize) || (ledger.etag && etag && ledger.etag !== etag)));
  // Compare before downloading, so a replaced (perhaps much larger) object
  // is never read into memory; then again on what was read.
  const head = await getStorageProvider().head(i.storagePath);
  if (!head) return { ok: false, reason: "gone" };
  if (changed(head.byteSize, head.etag)) return { ok: false, reason: "changed" };
  const obj = await getStorageProvider().get(i.storagePath);
  if (!obj) return { ok: false, reason: "gone" };
  if (changed(obj.bytes.byteLength, obj.etag)) return { ok: false, reason: "changed" };
  return { ok: true, bytes: obj.bytes, contentType: obj.contentType };
}

/**
 * In the in-memory storage mode (development, previews without R2) the
 * parse runs from the bytes in hand: another server instance would not
 * find them. Undefined with real storage, where the job reads storage.
 */
export async function inlineBytesForMemoryMode(i: { organizationId: string; storagePath: string }): Promise<Uint8Array | undefined> {
  if (getStorageProvider().name !== "memory" || !isKeyInOrg(i.organizationId, i.storagePath)) return undefined;
  return (await getStorageProvider().get(i.storagePath))?.bytes;
}

/** Longer than any request runs (300 s): a filing still `claiming` after this died with its instance. */
const ABANDONED_CLAIM_MS = 30 * MINUTE;
const PURGED_ROW_KEEP_MS = 90 * 24 * 60 * MINUTE;
/** A delete that has failed this often is logged as an error, not a warning. */
const PURGE_ALERT_ATTEMPTS = 5;

export type UploadSweep = {
  /** Uploads whose link expired before the file arrived. */
  expired: number;
  /** Checked uploads nobody filed within a day. */
  unclaimed: number;
  /** Filings whose record was saved but whose claim never finished (the instance died, or the save was reported failed after it landed), now finished. */
  promoted: number;
  /** Filings that died before their record was saved, failed once the day to retry had passed. */
  abandoned: number;
  /** Objects deleted. */
  purged: number;
  /** Deletes that failed (retried later) or were refused (a key not built for that upload). */
  purgeErrors: number;
  /** Ledger rows removed 90 days after their object. */
  pruned: number;
  /** More was due than this tick took (row cap or time budget); the next tick continues. */
  deferred: boolean;
};

/** A record a sweep found holding its upload: the caller makes sure its parse was ever queued. */
export type PromotedUpload = { organizationId: string; resourceType: UploadResourceType; resourceId: string };

/** Rows grouped by organization, so every write names one. */
function byOrganization(rows: { id: string; organizationId: string }[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.organizationId, [...(out.get(r.organizationId) ?? []), r.id]);
  return out;
}

/** Whether the record a claim names exists and holds this upload's file (a chat attachment keeps only its text). */
async function recordHoldsUpload(row: Pick<FileUpload, "organizationId" | "resourceType" | "resourceId" | "storageKey">): Promise<boolean> {
  const { organizationId, resourceId, storageKey } = row;
  if (!resourceId) return false;
  const found = async (q: Promise<unknown[]>) => (await q).length > 0;
  switch (row.resourceType) {
    case "solicitation":
      return found(
        db
          .select({ id: solicitations.id })
          .from(solicitations)
          .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.id, resourceId), eq(solicitations.storagePath, storageKey)))
          .limit(1),
      );
    case "plan_agreement":
      return found(
        db
          .select({ id: opportunityPlans.id })
          .from(opportunityPlans)
          .where(and(eq(opportunityPlans.organizationId, organizationId), eq(opportunityPlans.agreementStorageKey, storageKey)))
          .limit(1),
      );
    case "submission_file":
      return found(
        db
          .select({ id: proposalSubmissions.id })
          .from(proposalSubmissions)
          .where(and(eq(proposalSubmissions.organizationId, organizationId), sql`${proposalSubmissions.files} @> ${JSON.stringify([{ storagePath: storageKey }])}::jsonb`))
          .limit(1),
      );
    case "solicitation_document":
      return found(
        db
          .select({ id: solicitationDocuments.id })
          .from(solicitationDocuments)
          .where(
            and(
              eq(solicitationDocuments.organizationId, organizationId),
              eq(solicitationDocuments.id, resourceId),
              eq(solicitationDocuments.storagePath, storageKey),
            ),
          )
          .limit(1),
      );
    case "knowledge_artifact":
      return found(
        db
          .select({ id: knowledgeArtifacts.id })
          .from(knowledgeArtifacts)
          .where(and(eq(knowledgeArtifacts.organizationId, organizationId), eq(knowledgeArtifacts.id, resourceId), eq(knowledgeArtifacts.storagePath, storageKey)))
          .limit(1),
      );
    case "proposal_template":
      return found(
        db
          .select({ id: proposalTemplates.id })
          .from(proposalTemplates)
          .where(and(eq(proposalTemplates.organizationId, organizationId), eq(proposalTemplates.id, resourceId), eq(proposalTemplates.docxStoragePath, storageKey)))
          .limit(1),
      );
    case "organization_portal":
      return found(
        db
          .select({ id: organizationPortals.id })
          .from(organizationPortals)
          .where(and(eq(organizationPortals.organizationId, organizationId), eq(organizationPortals.id, resourceId), eq(organizationPortals.permissionStorageKey, storageKey)))
          .limit(1),
      );
    case "section_chat_attachment":
      return found(
        db
          .select({ id: sectionChatAttachments.id })
          .from(sectionChatAttachments)
          .where(and(eq(sectionChatAttachments.organizationId, organizationId), eq(sectionChatAttachments.id, resourceId)))
          .limit(1),
      );
    default:
      return false;
  }
}

/**
 * BL-STAB-2d — the jobs cron's pass over the ledger, inside a time budget:
 *
 *   1. `pending` past its window (the link's life + 15 min) → `failed` (`expired`)
 *   2. `stored` and not filed within a day → `failed` (`unclaimed`), unless
 *      a record holds the file (a save reported failed after it landed put
 *      the claim back): then `claimed`
 *   3. `claiming` for over 30 minutes: `claimed` when its record holds the
 *      file; once the day to retry has passed without one, `failed`
 *      (`claim_incomplete`). Each change holds only if no retry took the
 *      claim over meanwhile.
 *   Every record found this way goes to `onPromoted` first, so a parse its
 *   filing never queued is queued before the filing is finished (the jobs
 *   cron passes `queueMissingParse`); if that fails, the row waits for the
 *   next tick.
 *   4. every object due is deleted (failed, released, transient claimed);
 *      a failed delete is retried with backoff, and a key that isn't the
 *      one the server built for that upload is never deleted
 *   5. rows whose object was deleted over 90 days ago are removed
 *
 * A file a record keeps (`claimed`, not transient) is never deleted here.
 */
export async function sweepUploads(
  o: { now?: Date; budgetMs?: number; limit?: number; onPromoted?: (r: PromotedUpload) => Promise<unknown> } = {},
): Promise<UploadSweep> {
  const now = o.now ?? new Date();
  const limit = o.limit ?? 200;
  const deadline = Date.now() + (o.budgetMs ?? 15_000);
  const out: UploadSweep = { expired: 0, unclaimed: 0, promoted: 0, abandoned: 0, purged: 0, purgeErrors: 0, pruned: 0, deferred: false };
  const capped = (n: number) => {
    if (n >= limit) out.deferred = true;
  };
  const outOfTime = () => {
    if (Date.now() <= deadline) return false;
    out.deferred = true;
    return true;
  };
  /**
   * Before a filing is finished, its record's parse is queued: a row is
   * marked `claimed` only once that is done, so a failure here leaves it
   * for the next tick rather than finished and never parsed.
   */
  const parseQueued = async (row: { organizationId: string; resourceType: UploadResourceType | ""; resourceId: string | null }) => {
    if (!o.onPromoted || !row.resourceType || !row.resourceId) return true;
    try {
      await o.onPromoted({ organizationId: row.organizationId, resourceType: row.resourceType, resourceId: row.resourceId });
      return true;
    } catch (err) {
      log.error("[uploads]", "could not queue the parse of a record the sweep found; left for the next tick", {
        organizationId: row.organizationId,
        resourceId: row.resourceId,
        error: err,
      });
      return false;
    }
  };

  // 1–2. Never arrived, or never filed: failed now, deleted in step 4.
  for (const [from, reason] of [
    ["pending", "expired"],
    ["stored", "unclaimed"],
  ] as const) {
    const due = await db
      .select({
        id: fileUploads.id,
        organizationId: fileUploads.organizationId,
        resourceType: fileUploads.resourceType,
        resourceId: fileUploads.resourceId,
        storageKey: fileUploads.storageKey,
      })
      .from(fileUploads)
      .where(and(eq(fileUploads.status, from), lte(fileUploads.purgeAfter, now), isNull(fileUploads.purgedAt)))
      .orderBy(asc(fileUploads.purgeAfter))
      .limit(limit);
    capped(due.length);
    const unfiled: typeof due = [];
    for (const row of due) {
      // A claim was put back, but its record was saved: keep the file.
      if (!row.resourceId || !(await recordHoldsUpload(row))) {
        unfiled.push(row);
        continue;
      }
      if (!(await parseQueued(row))) continue;
      const [moved] = await db
        .update(fileUploads)
        .set({ status: "claimed", purgeAfter: claimedPurgeAfter, updatedAt: new Date() })
        .where(and(eq(fileUploads.organizationId, row.organizationId), eq(fileUploads.id, row.id), eq(fileUploads.status, from), lte(fileUploads.purgeAfter, now)))
        .returning({ id: fileUploads.id });
      if (moved) {
        out.promoted += 1;
        await releaseIfUnheld(row);
      }
    }
    for (const [organizationId, ids] of byOrganization(unfiled)) {
      const failed = await db
        .update(fileUploads)
        .set({ status: "failed", failureReason: reason, updatedAt: new Date() })
        .where(and(eq(fileUploads.organizationId, organizationId), inArray(fileUploads.id, ids), eq(fileUploads.status, from), lte(fileUploads.purgeAfter, now)))
        .returning({ id: fileUploads.id });
      out[reason] += failed.length;
    }
  }

  // 3. Filings that died with their instance.
  const stale = await db
    .select({
      id: fileUploads.id,
      organizationId: fileUploads.organizationId,
      resourceType: fileUploads.resourceType,
      resourceId: fileUploads.resourceId,
      storageKey: fileUploads.storageKey,
      claimedAt: fileUploads.claimedAt,
      purgeAfter: fileUploads.purgeAfter,
    })
    .from(fileUploads)
    .where(
      and(
        eq(fileUploads.status, "claiming"),
        lte(fileUploads.claimedAt, new Date(now.getTime() - ABANDONED_CLAIM_MS)),
        // Always true of a claim (it needs an open window); lets the purge index serve the query.
        isNotNull(fileUploads.purgeAfter),
        isNull(fileUploads.purgedAt),
      ),
    )
    .orderBy(asc(fileUploads.purgeAfter))
    .limit(limit);
  capped(stale.length);
  for (const row of stale) {
    if (outOfTime()) break;
    const held = await recordHoldsUpload(row);
    // No record yet, but the uploader can still retry the filing.
    if (!held && row.purgeAfter && row.purgeAfter.getTime() > now.getTime()) continue;
    if (held && !(await parseQueued(row))) continue;
    // Holds only if no retry took the claim over meanwhile.
    const moved = await db
      .update(fileUploads)
      .set(
        held
          ? { status: "claimed", purgeAfter: claimedPurgeAfter, updatedAt: new Date() }
          : { status: "failed", failureReason: "claim_incomplete", purgeAfter: now, updatedAt: new Date() },
      )
      .where(
        and(
          eq(fileUploads.organizationId, row.organizationId),
          eq(fileUploads.id, row.id),
          eq(fileUploads.status, "claiming"),
          eq(fileUploads.claimedAt, row.claimedAt!),
        ),
      )
      .returning({ id: fileUploads.id });
    if (moved.length > 0) out[held ? "promoted" : "abandoned"] += 1;
    // Its record may have been deleted between the check and the promotion.
    if (moved.length > 0 && held) await releaseIfUnheld(row);
  }

  // 4. Delete what is due.
  if (!outOfTime()) {
    const purgeable = await db
      .select({
        id: fileUploads.id,
        organizationId: fileUploads.organizationId,
        purpose: fileUploads.purpose,
        status: fileUploads.status,
        resourceType: fileUploads.resourceType,
        resourceId: fileUploads.resourceId,
        storageKey: fileUploads.storageKey,
        purgeAttempts: fileUploads.purgeAttempts,
      })
      .from(fileUploads)
      .where(
        and(
          lte(fileUploads.purgeAfter, now),
          isNull(fileUploads.purgedAt),
          or(inArray(fileUploads.status, ["failed", "released"]), and(eq(fileUploads.status, "claimed"), inArray(fileUploads.purpose, TRANSIENT_PURPOSES))),
        ),
      )
      .orderBy(asc(fileUploads.purgeAfter))
      .limit(limit);
    capped(purgeable.length);
    const storage = getStorageProvider();
    for (const row of purgeable) {
      if (outOfTime()) break;
      if (row.storageKey !== uploadKeyFor(row.organizationId, row.id, UPLOAD_POLICIES[row.purpose]?.transient ?? false)) {
        // The server builds every ledger key; this row was changed by hand or by a bug. Leave the object.
        log.error("[uploads]", "an upload's storage key is not the one built for it; its object was not deleted", { organizationId: row.organizationId, uploadId: row.id });
        await db.update(fileUploads).set({ purgeAfter: null, updatedAt: new Date() }).where(and(eq(fileUploads.organizationId, row.organizationId), eq(fileUploads.id, row.id), isNull(fileUploads.purgedAt)));
        out.purgeErrors += 1;
        continue;
      }
      // BL-STAB-2f — a released file a record still holds (a release that raced a save) is kept.
      if (row.status === "released" && row.resourceId && (await recordHoldsUpload(row))) {
        log.error("[uploads]", "a released upload's record still holds its file; kept", { organizationId: row.organizationId, uploadId: row.id });
        await db
          .update(fileUploads)
          .set({ status: "claimed", purgeAfter: null, failureReason: "", updatedAt: new Date() })
          .where(and(eq(fileUploads.organizationId, row.organizationId), eq(fileUploads.id, row.id), eq(fileUploads.status, "released")));
        continue;
      }
      try {
        await storage.delete(row.storageKey);
        await db.update(fileUploads).set({ purgedAt: new Date(), updatedAt: new Date() }).where(and(eq(fileUploads.organizationId, row.organizationId), eq(fileUploads.id, row.id), isNull(fileUploads.purgedAt)));
        out.purged += 1;
      } catch (err) {
        const attempts = row.purgeAttempts + 1;
        await db
          .update(fileUploads)
          .set({ purgeAttempts: attempts, purgeAfter: new Date(now.getTime() + Math.min(2 ** attempts, 360) * MINUTE), updatedAt: new Date() })
          .where(and(eq(fileUploads.organizationId, row.organizationId), eq(fileUploads.id, row.id), isNull(fileUploads.purgedAt)));
        (attempts >= PURGE_ALERT_ATTEMPTS ? log.error : log.warn)("[uploads]", "could not delete an upload's object; retrying later", {
          organizationId: row.organizationId,
          uploadId: row.id,
          attempts,
          error: err,
        });
        out.purgeErrors += 1;
      }
    }
  }

  // 5. Forget rows long after their object is gone.
  if (!outOfTime()) {
    const cutoff = new Date(now.getTime() - PURGED_ROW_KEEP_MS);
    const old = await db
      .select({ id: fileUploads.id, organizationId: fileUploads.organizationId })
      .from(fileUploads)
      .where(lte(fileUploads.purgedAt, cutoff))
      .limit(limit);
    capped(old.length);
    for (const [organizationId, ids] of byOrganization(old)) {
      const gone = await db
        .delete(fileUploads)
        .where(and(eq(fileUploads.organizationId, organizationId), inArray(fileUploads.id, ids), lte(fileUploads.purgedAt, cutoff)))
        .returning({ id: fileUploads.id });
      out.pruned += gone.length;
    }
  }
  return out;
}

export type ProxyUploadResult = { status: number; body: UploadCompleteResult | { ok: false; error: string } };

/**
 * The browser's PUT when uploads go through the app (`proxy` transport:
 * memory storage, or the operator's `UPLOAD_TRANSPORT=proxy` lever). The
 * row must be this user's, pending, proxy and unexpired; the type and the
 * declared length must match before the body is read; then the bytes are
 * stored and checked exactly as a direct upload is.
 */
export async function receiveProxyUpload(i: {
  organizationId: string;
  actor: UploadActor;
  uploadId: string;
  contentType: string;
  contentLength: number | null;
  readBody: () => Promise<Uint8Array>;
}): Promise<ProxyUploadResult> {
  const row = await loadOwn(i.organizationId, i.actor.userId, i.uploadId);
  if (!row) return { status: 404, body: { ok: false, error: "Upload not found." } };
  if (row.status !== "pending" || row.transport !== "proxy" || row.urlExpiresAt.getTime() <= Date.now()) {
    return { status: 409, body: { ok: false, error: "This upload link can no longer be used." } };
  }
  if (i.contentType.split(";")[0]!.trim().toLowerCase() !== row.contentType.toLowerCase()) {
    return { status: 415, body: { ok: false, error: "The file's type doesn't match its upload link." } };
  }
  if (i.contentLength === null) return { status: 411, body: { ok: false, error: "The upload has no length." } };
  if (i.contentLength !== row.declaredSize) return { status: 413, body: { ok: false, error: "The file's size doesn't match its upload link." } };
  const bytes = await i.readBody();
  if (bytes.byteLength !== row.declaredSize) return { status: 400, body: { ok: false, error: "The file arrived incomplete." } };
  assertKeyInOrg(row.organizationId, row.storageKey);
  await getStorageProvider().put({ key: row.storageKey, bytes, contentType: row.contentType });
  await db
    .update(fileUploads)
    .set({ putAttempts: sql`${fileUploads.putAttempts} + 1`, updatedAt: new Date() })
    .where(and(eq(fileUploads.organizationId, i.organizationId), eq(fileUploads.id, row.id)));
  const done = await completeUpload({ organizationId: i.organizationId, actor: i.actor, uploadId: row.id });
  return { status: done.ok ? 200 : 422, body: done };
}
