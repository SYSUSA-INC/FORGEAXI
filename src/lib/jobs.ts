/**
 * BL-AIP-4c — durable background jobs.
 *
 * `runInBackground` (BL-AIP-4) keeps a Vercel instance alive until a
 * fire-and-forget parse or harvest settles, but a deploy, a timeout or
 * a crash mid-run still left the solicitation at "parsing" forever with
 * nothing to retry it, and a harvest that died stayed out of the Brain.
 * Every such run is now a `background_job` row:
 *
 *   request  → runDurable(): insert the row (or reuse an open one for
 *              the same resource), then start it at once in the
 *              background exactly as before — the user waits for
 *              nothing extra.
 *   cron     → runJobsCron() every fifteen minutes: rows still `running`
 *              past the stuck window are presumed dead and re-queued
 *              (or failed once their attempts are spent); due `queued`
 *              rows are claimed and run from the stored file bytes.
 *
 * A claim is a conditional UPDATE (`status = 'queued'`), so two
 * instances can never run the same row. Handler exceptions back off
 * and retry up to `max_attempts`; a `JobPermanentError` (the file bytes
 * are gone, the row was deleted, the parser itself reported a failure)
 * fails the job at once with the reason on the row. Every read and
 * write carries the job's organization_id; the cron's sweep across
 * tenants is by design (same exemption as the other cron libs).
 */
import "server-only";

import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  backgroundJobs,
  knowledgeArtifacts,
  solicitationDocuments,
  solicitations,
  type BackgroundJob,
  type BackgroundJobKind,
} from "@/db/schema";
import { runInBackground } from "@/lib/background";
import { AI_JOB_STUCK_AFTER_MS, aiJobHref, isAiJobKind } from "@/lib/ai-jobs-policy";
import {
  JOB_MAX_ATTEMPTS,
  JobPermanentError,
  JobWaitError,
  JOB_WAIT_MS,
  jobIsStuck,
  nextJobAttempt,
  resolveStuckJob,
} from "@/lib/jobs-policy";
import { log } from "@/lib/log";
import { handleSectionAutoDraft } from "@/lib/auto-draft-job";
import { extractAndIndex } from "@/lib/knowledge-artifact-extract";
import { harvestProposal } from "@/lib/proposal-harvest";
import { parseSolicitationDocumentFromBytes } from "@/lib/solicitation-document-parse";
import { rematchSolicitationQa } from "@/lib/solicitation-qa";
import { parseSolicitationFromBytes } from "@/lib/solicitation-parse";
import { detectFormat } from "@/lib/text-extract";
import { isKeyInOrg, parseBudgetBytes, tooLargeToReadMessage, type UploadResourceType } from "@/lib/upload-policy";
import { sniffFormat } from "@/lib/upload-verify";
import { getVerifiedObject } from "@/lib/uploads";

export { JobPermanentError };

export const BYTES_GONE_ERROR =
  "File bytes are no longer in storage — re-upload the document. (Memory storage doesn't survive redeploys.)";

export type JobSpec = {
  organizationId: string;
  kind: BackgroundJobKind;
  /** The solicitation / companion document / proposal the job acts on. */
  resourceId: string;
  payload?: Record<string, unknown>;
  requestedByUserId?: string | null;
  maxAttempts?: number;
};

export type JobContext = {
  /** First attempt from an upload: the bytes are already in memory. */
  bytes?: Uint8Array;
  viaCron: boolean;
};

export type JobRunResult =
  | { ran: false; reason: "not_claimable" | "waiting" }
  | { ran: true; ok: true }
  | { ran: true; ok: false; error: string; retryScheduled: boolean };

export type JobsCronSummary = {
  /** Stuck `running` rows re-queued for another attempt. */
  recovered: number;
  /** Stuck rows failed because their attempts were spent. */
  abandoned: number;
  ran: number;
  succeeded: number;
  retried: number;
  failed: number;
  /** Due rows left for the next tick (batch cap or time budget). */
  deferred: number;
};

/**
 * Insert a job row, or return the open (queued / running) row that
 * already exists for the same resource so a double click or a re-parse
 * during a parse never runs the same work twice. BL-STAB-2d — the
 * database keeps one open job per resource (0132), so two callers at the
 * same moment get the same row rather than two.
 */
export async function enqueueJob(
  spec: JobSpec,
): Promise<{ job: BackgroundJob; reused: boolean }> {
  const { organizationId } = spec;
  // Read, then insert. An insert that loses a race (the index keeps one
  // open job per resource) reads the winner back on the next pass; if that
  // job already finished in between, the next insert goes through.
  for (let pass = 0; pass < 3; pass++) {
    const [open] = await db
      .select()
      .from(backgroundJobs)
      .where(
        and(
          eq(backgroundJobs.organizationId, organizationId),
          eq(backgroundJobs.kind, spec.kind),
          eq(backgroundJobs.resourceId, spec.resourceId),
          inArray(backgroundJobs.status, ["queued", "running"]),
        ),
      )
      .limit(1);
    if (open) return { job: open, reused: true };

    const [job] = await db
      .insert(backgroundJobs)
      .values({
        organizationId,
        kind: spec.kind,
        resourceId: spec.resourceId,
        payload: spec.payload ?? {},
        requestedByUserId: spec.requestedByUserId ?? null,
        maxAttempts: spec.maxAttempts ?? JOB_MAX_ATTEMPTS,
        // The app's clock, not the column's `now()` default: every reader
        // asks "due by `new Date()`?" at millisecond precision, and a
        // microsecond database stamp from the same millisecond reads as
        // not yet due, so a pump started right after the enqueue (the
        // auto-draft kick) would skip its own fresh job until the cron.
        nextAttemptAt: new Date(),
      })
      .onConflictDoNothing()
      .returning();
    if (job) return { job, reused: false };
  }
  throw new Error("Could not create background job.");
}

/**
 * The durable replacement for `runInBackground(label, work)` on parses
 * and harvests: record the row, then run it now without blocking the
 * response. Returns the row so callers can surface its id.
 */
export async function runDurable(
  label: string,
  spec: JobSpec,
  ctx: { bytes?: Uint8Array } = {},
): Promise<{ jobId: string; reused: boolean }> {
  const { organizationId } = spec;
  const { job, reused } = await enqueueJob(spec);
  if (job.status === "queued") {
    runInBackground(label, () =>
      executeJob(job.id, organizationId, { bytes: ctx.bytes, viaCron: false }),
    );
  }
  return { jobId: job.id, reused };
}

/**
 * BL-STAB-2d — run jobs a request has already recorded (a GSA email's
 * attachments) one after another, in one background run, so a batch of
 * large files never parses side by side in one instance. A job is started
 * only within `budgetMs` of the first, so none is begun just before the
 * instance's time runs out (it would sit `running` until the stuck window
 * and lose an attempt); whatever isn't started stays queued for the jobs
 * cron.
 */
export function runDurableBatch(
  label: string,
  queued: { jobId: string; organizationId: string; bytes?: Uint8Array }[],
  opts: { budgetMs?: number; now?: () => number } = {},
): void {
  if (queued.length === 0) return;
  const budgetMs = opts.budgetMs ?? 120_000;
  const now = opts.now ?? Date.now;
  runInBackground(label, async () => {
    const startedAt = now();
    for (const [i, q] of queued.entries()) {
      if (now() - startedAt > budgetMs) {
        log.info(label, "left the rest of the batch to the jobs cron", { organizationId: q.organizationId, left: queued.length - i });
        return;
      }
      // One job's database error doesn't stop the rest; the cron retries it.
      await executeJob(q.jobId, q.organizationId, { bytes: q.bytes, viaCron: false }).catch((err) =>
        log.error(label, "batch job could not run", { jobId: q.jobId, organizationId: q.organizationId, error: err }),
      );
    }
  });
}

const PARSE_KIND: Partial<Record<UploadResourceType, BackgroundJobKind>> = {
  solicitation: "solicitation_parse",
  solicitation_document: "solicitation_document_parse",
  knowledge_artifact: "knowledge_artifact_extract",
};

/** Whether this resource has ever had a job of this kind, whatever became of it. */
export async function hasAnyJob(r: { organizationId: string; kind: BackgroundJobKind; resourceId: string }): Promise<boolean> {
  const [any] = await db
    .select({ id: backgroundJobs.id })
    .from(backgroundJobs)
    .where(and(eq(backgroundJobs.organizationId, r.organizationId), eq(backgroundJobs.kind, r.kind), eq(backgroundJobs.resourceId, r.resourceId)))
    .limit(1);
  return Boolean(any);
}

/**
 * BL-STAB-2d — a record the upload sweep found holding its file, whose
 * filing died before it queued the parse: queue it, unless one was ever
 * queued (a parsed or failed record keeps its result; Re-parse is the way
 * to run it again). Returns whether a job was queued.
 */
export async function queueMissingParse(r: { organizationId: string; resourceType: UploadResourceType; resourceId: string }): Promise<boolean> {
  const kind = PARSE_KIND[r.resourceType];
  if (!kind) return false;
  if (await hasAnyJob({ organizationId: r.organizationId, kind, resourceId: r.resourceId })) return false;
  await enqueueJob({ organizationId: r.organizationId, kind, resourceId: r.resourceId });
  return true;
}

/**
 * Claim a queued row and run its handler. Safe to call from two places
 * at once: only the caller whose conditional UPDATE lands runs it.
 */
export async function executeJob(
  jobId: string,
  organizationId: string,
  ctx: JobContext,
): Promise<JobRunResult> {
  const now = new Date();
  const [claimed] = await db
    .update(backgroundJobs)
    .set({
      status: "running",
      attempts: sql`${backgroundJobs.attempts} + 1`,
      startedAt: now,
      finishedAt: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(backgroundJobs.id, jobId),
        eq(backgroundJobs.organizationId, organizationId),
        eq(backgroundJobs.status, "queued"),
      ),
    )
    .returning();
  if (!claimed) return { ran: false, reason: "not_claimable" };

  const label = `[jobs:${claimed.kind}]`;
  try {
    const result = await HANDLERS[claimed.kind](claimed, ctx);
    const done = new Date();
    await db
      .update(backgroundJobs)
      .set({ status: "done", error: "", finishedAt: done, updatedAt: done, ...(result ? { result } : {}) })
      .where(and(eq(backgroundJobs.id, jobId), eq(backgroundJobs.organizationId, organizationId)));
    await settleAiJob(claimed.kind, jobId, organizationId);
    return { ran: true, ok: true };
  } catch (err) {
    // Waiting on another job is not a failure: back to the queue, attempt not counted.
    if (err instanceof JobWaitError) {
      const at = new Date();
      await db
        .update(backgroundJobs)
        .set({
          status: "queued",
          attempts: sql`greatest(${backgroundJobs.attempts} - 1, 0)`,
          nextAttemptAt: new Date(at.getTime() + JOB_WAIT_MS),
          startedAt: null,
          updatedAt: at,
        })
        .where(and(eq(backgroundJobs.id, jobId), eq(backgroundJobs.organizationId, organizationId)));
      return { ran: false, reason: "waiting" };
    }
    const permanent = err instanceof JobPermanentError;
    const message = (err instanceof Error ? err.message : String(err)).slice(0, 2000);
    const failedAt = new Date();
    const next = permanent
      ? { giveUp: true as const, nextAttemptAt: null }
      : nextJobAttempt(claimed.attempts, claimed.maxAttempts, failedAt);
    await db
      .update(backgroundJobs)
      .set({
        status: next.giveUp ? "failed" : "queued",
        error: message,
        nextAttemptAt: next.nextAttemptAt ?? failedAt,
        finishedAt: next.giveUp ? failedAt : null,
        updatedAt: failedAt,
      })
      .where(and(eq(backgroundJobs.id, jobId), eq(backgroundJobs.organizationId, organizationId)));
    if (next.giveUp) await settleAiJob(claimed.kind, jobId, organizationId);
    (next.giveUp ? log.error : log.warn)(label, "job failed", {
      jobId,
      organizationId,
      resourceId: claimed.resourceId,
      attempt: claimed.attempts,
      permanent,
      retryScheduled: !next.giveUp,
      error: message,
    });
    return { ran: true, ok: false, error: message, retryScheduled: !next.giveUp };
  }
}

/**
 * The cron tick: recover stuck rows, then run due rows oldest-first
 * inside a time budget so one long parse cannot push the function past
 * its limit and become the next stuck row.
 *
 * `organizationIds` limits both steps to those organizations (an empty
 * list touches nothing). The real cron leaves it out and sweeps every
 * tenant; tests pass their own fixture organizations so a tick cannot
 * take another test's queued job.
 */
export async function runJobsCron(opts: {
  maxJobs?: number;
  budgetMs?: number;
  now?: Date;
  organizationIds?: string[];
} = {}): Promise<JobsCronSummary> {
  const maxJobs = opts.maxJobs ?? 3;
  const budgetMs = opts.budgetMs ?? 200_000;
  const now = opts.now ?? new Date();
  const startedAt = Date.now();
  const summary: JobsCronSummary = {
    recovered: 0,
    abandoned: 0,
    ran: 0,
    succeeded: 0,
    retried: 0,
    failed: 0,
    deferred: 0,
  };
  if (opts.organizationIds && opts.organizationIds.length === 0) return summary;
  const inOrgs = opts.organizationIds ? inArray(backgroundJobs.organizationId, opts.organizationIds) : undefined;

  // 1. Stuck rows: still `running` past the window → presumed dead.
  const running = await db
    .select({
      id: backgroundJobs.id,
      organizationId: backgroundJobs.organizationId,
      kind: backgroundJobs.kind,
      attempts: backgroundJobs.attempts,
      maxAttempts: backgroundJobs.maxAttempts,
      startedAt: backgroundJobs.startedAt,
      error: backgroundJobs.error,
    })
    .from(backgroundJobs)
    .where(and(eq(backgroundJobs.status, "running"), inOrgs))
    .limit(100);
  for (const row of running) {
    // BL-STAB-15 — AI work a person waits for is presumed dead sooner.
    if (!jobIsStuck(row.startedAt, now, isAiJobKind(row.kind) ? AI_JOB_STUCK_AFTER_MS : undefined)) continue;
    const resolution = resolveStuckJob(row.attempts, row.maxAttempts);
    const note = `Run died with its instance after attempt ${row.attempts} (recovered by the jobs cron).`;
    await db
      .update(backgroundJobs)
      .set({
        status: resolution,
        error: note,
        nextAttemptAt: now,
        finishedAt: resolution === "failed" ? now : null,
        updatedAt: now,
      })
      .where(
        and(
          eq(backgroundJobs.id, row.id),
          eq(backgroundJobs.organizationId, row.organizationId),
          eq(backgroundJobs.status, "running"),
        ),
      );
    if (resolution === "queued") summary.recovered += 1;
    else {
      summary.abandoned += 1;
      await settleAiJob(row.kind, row.id, row.organizationId);
    }
  }

  // 2. Due rows, oldest first.
  const due = await db
    .select({ id: backgroundJobs.id, organizationId: backgroundJobs.organizationId })
    .from(backgroundJobs)
    .where(and(eq(backgroundJobs.status, "queued"), lte(backgroundJobs.nextAttemptAt, now), inOrgs))
    .orderBy(asc(backgroundJobs.nextAttemptAt), asc(backgroundJobs.createdAt))
    .limit(maxJobs + 1);
  for (let i = 0; i < due.length; i++) {
    const row = due[i]!;
    if (i >= maxJobs || Date.now() - startedAt > budgetMs) {
      summary.deferred += due.length - i;
      break;
    }
    const res = await executeJob(row.id, row.organizationId, { viaCron: true });
    if (!res.ran) continue;
    summary.ran += 1;
    if (res.ok) summary.succeeded += 1;
    else if (res.retryScheduled) summary.retried += 1;
    else summary.failed += 1;
  }

  return summary;
}

/** The newest job for a resource, for the tenant-facing status line. */
export async function latestJobForResource(input: {
  organizationId: string;
  kind: BackgroundJobKind;
  resourceId: string;
}): Promise<BackgroundJob | null> {
  const { organizationId } = input;
  const [row] = await db
    .select()
    .from(backgroundJobs)
    .where(
      and(
        eq(backgroundJobs.organizationId, organizationId),
        eq(backgroundJobs.kind, input.kind),
        eq(backgroundJobs.resourceId, input.resourceId),
      ),
    )
    .orderBy(desc(backgroundJobs.createdAt))
    .limit(1);
  return row ?? null;
}

// ── handlers ──────────────────────────────────────────────────────────

/** What a handler may leave for the ribbon (BL-STAB-15); most leave nothing. */
type Handler = (job: BackgroundJob, ctx: JobContext) => Promise<void | { message: string; href: string }>;

/** BL-STAB-15 — the person who started AI work hears it settled (inbox). Never throws. */
async function settleAiJob(kind: BackgroundJobKind, jobId: string, organizationId: string): Promise<void> {
  if (!isAiJobKind(kind)) return;
  try {
    // Loaded when needed: ai-jobs starts its jobs through this module.
    await (await import("@/lib/ai-jobs")).notifyAiJobSettled(jobId, organizationId);
  } catch (err) {
    log.warn("[jobs]", "could not tell the person their AI work settled", { jobId, organizationId, error: err });
  }
}

const HANDLERS: Record<BackgroundJobKind, Handler> = {
  solicitation_parse: handleSolicitationParse,
  solicitation_document_parse: handleSolicitationDocumentParse,
  proposal_harvest: handleProposalHarvest,
  section_auto_draft: handleSectionAutoDraft,
  // BL-NAV-LIFECYCLE 5b — loaded when run: the research step imports the AI gateway.
  proposal_research: async (job) => (await import("@/lib/research-job")).handleProposalResearch(job),
  knowledge_artifact_extract: handleKnowledgeArtifactExtract,
  // BL-SCOUT-INBOX — loaded when run: inbound-bids queues its own jobs through this module.
  inbound_email_parse: async (job) => (await import("@/lib/inbound-bids")).handleInboundEmailParse(job),
  // BL-SCOUT-FILES — loaded when run: the amendment watch imports this module's callers.
  sam_notice_files: async (job) => (await import("@/lib/sam-notice-files")).handleSamNoticeFiles(job),
  // BL-NAV-LIFECYCLE 6b — loaded when run: deliver-send queues its own job through this module.
  submission_send: async (job) => (await import("@/lib/deliver-send")).handleSubmissionSend(job),
  // BL-NAV-LIFECYCLE 6c — loaded when run: correspondence queues its own job through this module.
  submission_reply_parse: async (job) => (await import("@/lib/correspondence")).handleSubmissionReply(job),
  // BL-STAB-15 — loaded when run: ai-jobs starts its jobs through this module.
  opportunity_analysis: async (job) => (await import("@/lib/ai-jobs")).handleOpportunityAnalysis(job),
  capability_matrix_build: async (job) => (await import("@/lib/ai-jobs")).handleCapabilityMatrixBuild(job),
  opportunity_brief: async (job) => (await import("@/lib/ai-jobs")).handleOpportunityBrief(job),
  capability_suggest: async (job) => (await import("@/lib/ai-jobs")).handleCapabilitySuggest(job),
  solicitation_review: async (job) => (await import("@/lib/ai-jobs")).handleSolicitationReview(job),
  solicitation_questions: async (job) => (await import("@/lib/ai-jobs")).handleSolicitationQuestions(job),
  charter_draft: async (job) => (await import("@/lib/ai-jobs")).handleCharterDraft(job),
  pipeline_brief: async (job) => (await import("@/lib/ai-jobs")).handlePipelineBrief(job),
  proposal_outline: async (job) => (await import("@/lib/ai-jobs-develop")).handleProposalOutline(job),
  proposal_scan: async (job) => (await import("@/lib/ai-jobs-develop")).handleProposalScan(job),
  proposal_mine: async (job) => (await import("@/lib/ai-jobs-develop")).handleProposalMine(job),
  review_summary: async (job) => (await import("@/lib/ai-jobs-develop")).handleReviewSummary(job),
  proposal_pdf: async (job) => (await import("@/lib/ai-jobs-export")).handleProposalPdf(job),
  proposal_docx: async (job) => (await import("@/lib/ai-jobs-export")).handleProposalDocx(job),
  proposal_crosswalk: async (job) => (await import("@/lib/ai-jobs-export")).handleProposalCrosswalk(job),
  proposal_protest: async (job) => (await import("@/lib/ai-jobs-measure")).handleProposalProtest(job),
  proposal_winner: async (job) => (await import("@/lib/ai-jobs-measure")).handleProposalWinner(job),
  proposal_lessons: async (job) => (await import("@/lib/ai-jobs-measure")).handleProposalLessons(job),
  proposal_preflight: async (job) => (await import("@/lib/ai-jobs-compliance")).handleProposalPreflight(job),
  scout_run: async (job) => (await import("@/lib/ai-jobs-scout")).handleScoutRun(job),
  inbound_email_read: async (job) => (await import("@/lib/ai-jobs-scout")).handleInboundEmailRead(job),
  solicitation_read: handleSolicitationRead,
  knowledge_extraction: async (job) => (await import("@/lib/ai-jobs-knowledge")).handleKnowledgeJob(job),
  knowledge_embed: async (job) => (await import("@/lib/ai-jobs-knowledge")).handleKnowledgeJob(job),
  knowledge_reclassify: async (job) => (await import("@/lib/ai-jobs-knowledge")).handleKnowledgeJob(job),
  knowledge_embed_entries: async (job) => (await import("@/lib/ai-jobs-knowledge")).handleKnowledgeJob(job),
  knowledge_embed_artifacts: async (job) => (await import("@/lib/ai-jobs-knowledge")).handleKnowledgeJob(job),
  knowledge_approve_all: async (job) => (await import("@/lib/ai-jobs-knowledge")).handleKnowledgeJob(job),
  company_model_build: async (job) => (await import("@/lib/ai-jobs-settings")).handleSettingsJob(job),
  golden_eval: async (job) => (await import("@/lib/ai-jobs-settings")).handleSettingsJob(job),
  // BL-SCOUT-PORTAL-LOGIN part 2a — loaded when run: portal-read starts its jobs through ai-jobs.
  portal_read: async (job) => (await import("@/lib/portal-read")).handlePortalRead(job),
  qa_suggest: async (job) => (await import("@/lib/qa-ai")).handleQaSuggest(job),
};

/**
 * BL-STAB-2c — the bytes a parse job reads. The key must be this
 * organization's; a file over its format's read budget is refused before
 * any download (kept, but the person is told to split it); a file that
 * changed after its upload was checked is refused; an older binary Office
 * file inside a new name gets a clear message.
 */
async function loadUploadBytes(
  job: BackgroundJob,
  row: { storagePath: string; fileSize: number; fileName: string; contentType: string },
  inline: Uint8Array | undefined,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; message: string }> {
  if (!row.storagePath) return inline ? { ok: true, bytes: inline } : { ok: false, message: BYTES_GONE_ERROR };
  if (!isKeyInOrg(job.organizationId, row.storagePath)) {
    log.error("[jobs]", "stored file key is outside the job's organization", { jobId: job.id, organizationId: job.organizationId });
    return { ok: false, message: "The stored file could not be read." };
  }
  const format = detectFormat(row.contentType, row.fileName);
  if (format) {
    const budget = parseBudgetBytes(format, process.env);
    if (row.fileSize > budget) return { ok: false, message: tooLargeToReadMessage(row.fileSize, budget, format) };
  }
  let bytes = inline;
  if (!bytes) {
    const got = await getVerifiedObject({ organizationId: job.organizationId, storagePath: row.storagePath });
    if (!got.ok) {
      return {
        ok: false,
        message: got.reason === "changed" ? "The stored file changed after it was uploaded; upload it again." : BYTES_GONE_ERROR,
      };
    }
    bytes = got.bytes;
  }
  if (sniffFormat(bytes.subarray(0, 8192)).family === "ole2") {
    return { ok: false, message: "This is an older Office format inside. Save it as .docx, .xlsx or .pptx and upload that." };
  }
  return { ok: true, bytes };
}

async function handleSolicitationParse(job: BackgroundJob, ctx: JobContext): Promise<void> {
  const organizationId = job.organizationId;
  const [row] = await db
    .select({
      id: solicitations.id,
      storagePath: solicitations.storagePath,
      fileSize: solicitations.fileSize,
      fileName: solicitations.fileName,
      contentType: solicitations.contentType,
    })
    .from(solicitations)
    .where(and(eq(solicitations.id, job.resourceId), eq(solicitations.organizationId, organizationId)))
    .limit(1);
  if (!row) throw new JobPermanentError("Solicitation no longer exists.");

  const loaded = await loadUploadBytes(job, row, ctx.bytes);
  if (!loaded.ok) {
    await db
      .update(solicitations)
      .set({ parseStatus: "failed", parseError: loaded.message, updatedAt: new Date() })
      .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.id, row.id)));
    throw new JobPermanentError(loaded.message);
  }

  await parseSolicitationFromBytes(row.id, organizationId, loaded.bytes);
  // BL-STAB-3 — Q&A filed in the same batch was read before these
  // requirements existed: match it now. Never fails the parse.
  await rematchSolicitationQa({ organizationId, solicitationId: row.id }).catch((err) =>
    log.warn("[jobs]", "Q&A re-match after the parse failed", { jobId: job.id, error: err }),
  );

  // The parser records its own outcome on the row; a reported failure
  // (unreadable file, AI refusal) is final for this job — the row shows
  // the reason and Re-parse enqueues a fresh one.
  const [after] = await db
    .select({ parseStatus: solicitations.parseStatus, parseError: solicitations.parseError })
    .from(solicitations)
    .where(and(eq(solicitations.id, row.id), eq(solicitations.organizationId, organizationId)))
    .limit(1);
  if (after?.parseStatus === "failed") {
    throw new JobPermanentError(after.parseError || "Parse failed.");
  }
}

/**
 * BL-CREATE-UPLOAD part 2 — Create's "Analyze": the same
 * read as a parse, started by a person, so it is AI work with the ribbon
 * and the inbox (BL-STAB-15). Its link opens Create's check form.
 */
async function handleSolicitationRead(job: BackgroundJob, ctx: JobContext): Promise<{ message: string; href: string }> {
  await handleSolicitationParse(job, ctx);
  const [after] = await db
    .select({ parseError: solicitations.parseError })
    .from(solicitations)
    .where(and(eq(solicitations.id, job.resourceId), eq(solicitations.organizationId, job.organizationId)))
    .limit(1);
  return {
    message: after?.parseError
      ? "Its details were read but not its requirements. Check the fields, then Move to pipeline."
      : "Ready to review: correct anything that is off, then Move to pipeline.",
    href: aiJobHref("solicitation_read", job.resourceId),
  };
}

async function handleSolicitationDocumentParse(job: BackgroundJob, ctx: JobContext): Promise<void> {
  const organizationId = job.organizationId;
  const [row] = await db
    .select({
      id: solicitationDocuments.id,
      solicitationId: solicitationDocuments.solicitationId,
      storagePath: solicitationDocuments.storagePath,
      fileName: solicitationDocuments.fileName,
      fileSize: solicitationDocuments.fileSize,
      contentType: solicitationDocuments.contentType,
    })
    .from(solicitationDocuments)
    .where(
      and(
        eq(solicitationDocuments.id, job.resourceId),
        eq(solicitationDocuments.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!row) throw new JobPermanentError("Document no longer exists.");

  const loaded = await loadUploadBytes(job, row, ctx.bytes);
  if (!loaded.ok) {
    await db
      .update(solicitationDocuments)
      .set({ parseStatus: "failed", parseError: loaded.message, updatedAt: new Date() })
      .where(and(eq(solicitationDocuments.organizationId, organizationId), eq(solicitationDocuments.id, row.id)));
    throw new JobPermanentError(loaded.message);
  }

  await parseSolicitationDocumentFromBytes(
    row.id,
    row.solicitationId,
    organizationId,
    loaded.bytes,
    row.fileName,
    row.contentType,
  );

  const [after] = await db
    .select({ parseStatus: solicitationDocuments.parseStatus, parseError: solicitationDocuments.parseError })
    .from(solicitationDocuments)
    .where(and(eq(solicitationDocuments.id, row.id), eq(solicitationDocuments.organizationId, organizationId)))
    .limit(1);
  if (after?.parseStatus === "failed") {
    throw new JobPermanentError(after.parseError || "Parse failed.");
  }
}

/**
 * BL-STAB-2e — read a knowledge-base file's text (and, for an
 * auto-detected kind, classify it). The read is budgeted and verified like
 * a solicitation parse; extraction records its outcome on the artifact,
 * and a reported failure is final for this job (Re-extract queues a new one).
 */
async function handleKnowledgeArtifactExtract(job: BackgroundJob, ctx: JobContext): Promise<void> {
  const organizationId = job.organizationId;
  const [row] = await db
    .select({
      id: knowledgeArtifacts.id,
      storagePath: knowledgeArtifacts.storagePath,
      fileSize: knowledgeArtifacts.fileSize,
      fileName: knowledgeArtifacts.fileName,
      contentType: knowledgeArtifacts.contentType,
    })
    .from(knowledgeArtifacts)
    .where(and(eq(knowledgeArtifacts.id, job.resourceId), eq(knowledgeArtifacts.organizationId, organizationId)))
    .limit(1);
  if (!row) throw new JobPermanentError("Knowledge artifact no longer exists.");

  const failed = async (message: string) => {
    await db
      .update(knowledgeArtifacts)
      .set({ status: "failed", statusError: message, updatedAt: new Date() })
      .where(and(eq(knowledgeArtifacts.organizationId, organizationId), eq(knowledgeArtifacts.id, row.id)));
    throw new JobPermanentError(message);
  };
  const format = detectFormat(row.contentType, row.fileName);
  if (!format) return failed("Unrecognized file format; it can't be read.");
  const loaded = await loadUploadBytes(job, row, ctx.bytes);
  if (!loaded.ok) return failed(loaded.message);

  // A read the upload sweep queued doesn't know the batch's choice: classify, but only suggest.
  const auto = (job.payload as { wasAutoKind?: unknown } | null)?.wasAutoKind;
  const wasAutoKind = auto === true ? true : auto === false ? false : "suggest";
  await extractAndIndex(row.id, loaded.bytes, format, row.contentType, row.fileName, organizationId, wasAutoKind);

  const [after] = await db
    .select({ status: knowledgeArtifacts.status, statusError: knowledgeArtifacts.statusError })
    .from(knowledgeArtifacts)
    .where(and(eq(knowledgeArtifacts.id, row.id), eq(knowledgeArtifacts.organizationId, organizationId)))
    .limit(1);
  if (after?.status === "failed") throw new JobPermanentError(after.statusError || "Text extraction failed.");
}

async function handleProposalHarvest(job: BackgroundJob): Promise<void> {
  const organizationId = job.organizationId;
  const res = await harvestProposal({
    organizationId,
    proposalId: job.resourceId,
    actor: { userId: job.requestedByUserId },
  });
  if (!res.ok) throw new JobPermanentError(res.error);
}
