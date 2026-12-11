import "server-only";

import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { inboundEmailReads, inboundEmails, notificationRules, opportunities, opportunityActivities, proposalSubmissions, proposals, solicitations } from "@/db/schema";
import { completeStructuredForTenant, getAIProviderStatus } from "@/lib/ai";
import { recordAudit } from "@/lib/audit-log";
import {
  buildReplyPrompt,
  cleanReplyRead,
  headerReplyType,
  isReplyLocalPart,
  needsSenderCheck,
  pickSubmission,
  REPLY_TEXT_MAX,
  replyReadSchema,
  replySummary,
  replyTypeLabel,
  senderIsRecipient,
  type ReplyType,
} from "@/lib/correspondence-logic";
import { fileInboundAttachments } from "@/lib/inbound-bids";
import { companyLocalPart, emailText, inboundMessageSchema, type InboundMessage } from "@/lib/inbound-email-logic";
import { runDurable } from "@/lib/jobs";
import { log } from "@/lib/log";
import { dispatchTriggerEvent } from "@/lib/notification-dispatcher";
import { getStorageProvider } from "@/lib/storage";
import { isKeyInOrg } from "@/lib/upload-policy";
import { enforceQuota, ensureFeature, FeatureGateError, QuotaExceededError, refundQuota } from "@/lib/subscription-gates";

/**
 * BL-NAV-LIFECYCLE 6c (FORGE II S-4) — replies to a submission, server
 * side. `routeReply` finds the opportunity a message was sent to by its
 * own address; `receiveInboundMessage` (src/lib/inbound-email.ts) keeps
 * the message as an inbound email of kind proposal_reply; the
 * `submission_reply_parse` job reads what it is and files it once: the
 * type and summary on the row, a `correspondence` activity, the audit
 * row and the `submission_reply_received` event. The message is
 * untrusted text: nothing here changes a stage or a proposal. The
 * readers below serve the Deliver tab's Correspondence list; callers
 * own the auth gate. Design:
 * docs/design/BL-NAV-LIFECYCLE_PHASE6_DELIVER.md §2.5, §2.7.
 */

export type ReplyRoute = { organizationId: string; opportunityId: string; submissionId: string | null; to: string };

/**
 * The opportunity a message was sent to, from its recipients. The
 * address lookup is the one read across tenants: a `sub-…` local part is
 * a random, unique string, and the row it names gives its own tenant and
 * nothing else (design §2.7). Everything after it is read inside that
 * tenant. Null when no recipient is an opportunity's address.
 */
export async function routeReply(i: { recipients: string[]; from: string; domain: string; mailbox: string | null }): Promise<ReplyRoute | null> {
  for (const r of i.recipients) {
    const local = companyLocalPart(r, { domain: i.domain, mailbox: i.mailbox });
    if (!isReplyLocalPart(local)) continue;
    const [opp] = await db
      .select({ id: opportunities.id, organizationId: opportunities.organizationId })
      .from(opportunities)
      .where(eq(opportunities.deliveryLocalPart, local))
      .limit(1);
    if (!opp) continue;
    const organizationId = opp.organizationId;
    const submissions = await db
      .select({ id: proposalSubmissions.id, status: proposalSubmissions.status, to: proposalSubmissions.recipientsTo, cc: proposalSubmissions.recipientsCc })
      .from(proposalSubmissions)
      .where(and(eq(proposalSubmissions.organizationId, organizationId), eq(proposalSubmissions.opportunityId, opp.id)))
      .orderBy(desc(proposalSubmissions.createdAt))
      .limit(50);
    const submissionId = pickSubmission(submissions.map((s) => ({ id: s.id, status: s.status, to: s.to ?? [], cc: s.cc ?? [] })), i.from);
    return { organizationId, opportunityId: opp.id, submissionId, to: `${local}@${i.domain}` };
  }
  return null;
}

/** Read and file a reply in the background. */
export async function queueReplyRead(organizationId: string, emailId: string): Promise<void> {
  await runDurable("[correspondence] read", { organizationId, kind: "submission_reply_parse", resourceId: emailId });
}

/** A stored reply, from the company's storage. */
async function loadReply(organizationId: string, storagePath: string): Promise<InboundMessage | null> {
  // BL-TENANT-AUDIT part 2a-2 (R-5): `isKeyInOrg` also refuses empty and ".." segments.
  if (!isKeyInOrg(organizationId, storagePath) || !storagePath.startsWith(`org/${organizationId}/inbound/`)) return null;
  const obj = await getStorageProvider().get(storagePath);
  if (!obj) return null;
  const parsed = inboundMessageSchema.safeParse(JSON.parse(new TextDecoder().decode(obj.bytes)));
  return parsed.success ? parsed.data : null;
}

/** A tenant gets the default rule the first time a reply of its arrives: the people named in the event, in the inbox and by email. */
async function ensureReplyDefaultRule(organizationId: string): Promise<void> {
  const [any] = await db
    .select({ id: notificationRules.id })
    .from(notificationRules)
    .where(and(eq(notificationRules.organizationId, organizationId), eq(notificationRules.triggerEventKind, "submission_reply_received")))
    .limit(1);
  if (any) return;
  await db.insert(notificationRules).values({
    organizationId,
    name: "Default: Reply to a submission received",
    description: "When a reply arrives at an opportunity's own address, the proposal manager, the capture manager and the person who sent the submission are told in the inbox and by email.",
    triggerEventKind: "submission_reply_received",
    recipientStrategy: "mentioned_in_payload",
    channels: ["in_app", "email"],
    frequency: "immediate",
  });
}

/**
 * FORGE AI's reading of a reply (feature `delivery_reply`, metered as
 * one AI request): its type, a two-line summary and a date it names.
 * Null when there is no reading to use: no AI on this deployment, the
 * plan does not include it or its quota is spent, or the call failed.
 * A reply is always filed, so none of these stops the job.
 */
async function aiReplyRead(i: { organizationId: string; emailId: string; from: string; subject: string; text: string; sentSubject: string }) {
  const { organizationId } = i;
  if (i.text.trim() === "" || getAIProviderStatus().active.name === "stub") return null;
  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    await enforceQuota(organizationId, "aiRequestsPerMonth");
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) return null;
    throw err;
  }
  try {
    const prompt = buildReplyPrompt(i);
    const ai = await completeStructuredForTenant({
      organizationId,
      feature: "delivery_reply",
      schema: replyReadSchema,
      toolName: "record_reply",
      toolDescription: "Record what the email is, a short summary and a date it names.",
      system: prompt.system,
      messages: prompt.messages,
      maxTokens: 600,
      temperature: 0,
      cacheSystem: true,
    });
    if (ai.data) return cleanReplyRead(ai.data);
    log.warn("[correspondence]", "the AI's reading could not be used", { organizationId, emailId: i.emailId, error: String(ai.parseError ?? "no data").slice(0, 300) });
  } catch (err) {
    log.warn("[correspondence]", "the AI's reading failed", { organizationId, emailId: i.emailId, error: err });
  }
  await refundQuota(organizationId, "aiRequestsPerMonth").catch(() => undefined);
  return null;
}

/**
 * The `submission_reply_parse` job: read one reply and file it, once.
 * A delivery failure or an automatic reply is known from the headers
 * and never sent to the model; anything else is read by FORGE AI, and
 * without a reading it is a plain reply summarised by its own first two
 * lines. The row moves from received to parsed in one conditional
 * update, so a second run of the job files nothing twice.
 */
export async function handleSubmissionReply(job: { organizationId: string; resourceId: string }): Promise<void> {
  const { organizationId } = job;
  const [email] = await db
    .select()
    .from(inboundEmails)
    .where(and(eq(inboundEmails.id, job.resourceId), eq(inboundEmails.organizationId, organizationId), eq(inboundEmails.kind, "proposal_reply")))
    .limit(1);
  if (!email || email.status !== "received" || !email.opportunityId) return;
  const opportunityId = email.opportunityId;
  const [submission] = email.submissionId
    ? await db
        .select({ id: proposalSubmissions.id, proposalId: proposalSubmissions.proposalId, subject: proposalSubmissions.subject, to: proposalSubmissions.recipientsTo, cc: proposalSubmissions.recipientsCc, sentByUserId: proposalSubmissions.sentByUserId })
        .from(proposalSubmissions)
        .where(and(eq(proposalSubmissions.id, email.submissionId), eq(proposalSubmissions.organizationId, organizationId)))
        .limit(1)
    : [];
  const payload = await loadReply(organizationId, email.storagePath);
  const text = payload ? emailText(payload) : email.textPreview;
  const fromHeaders = headerReplyType({ headers: payload?.headers ?? [], from: email.fromAddress, subject: email.subject });
  const ai = fromHeaders ? null : await aiReplyRead({ organizationId, emailId: email.id, from: email.fromAddress, subject: email.subject, text, sentSubject: submission?.subject ?? "" });
  const type: ReplyType = fromHeaders ?? ai?.type ?? "other";
  const summary = ai?.summary || replySummary(text);
  const date = ai?.date ?? "";
  const knownSender = senderIsRecipient(email.fromAddress, submission ? { to: submission.to ?? [], cc: submission.cc ?? [] } : null);
  const checkSender = needsSenderCheck({ authenticated: email.authenticated, knownSender, type });

  const claimed = await db
    .update(inboundEmails)
    .set({ status: "parsed", replyType: type, replySummary: summary, replyDate: date, checkSender, error: "" })
    .where(and(eq(inboundEmails.id, email.id), eq(inboundEmails.organizationId, organizationId), eq(inboundEmails.status, "received")))
    .returning({ id: inboundEmails.id });
  if (claimed.length === 0) return;

  const sender = email.fromName ? `${email.fromName} <${email.fromAddress}>` : email.fromAddress;
  const label = replyTypeLabel(type);
  const subject = email.subject || "(no subject)";
  await db.insert(opportunityActivities).values({
    organizationId,
    opportunityId,
    userId: null,
    kind: "correspondence",
    title: `${label}: ${subject}`.slice(0, 300),
    body: [`From ${sender}${checkSender ? " (check the sender)" : ""}`, summary].filter(Boolean).join("\n"),
    metadata: { emailId: email.id, submissionId: submission?.id ?? null, type, date, from: email.fromAddress, checkSender, readByAi: !!ai, attachments: (email.attachments ?? []).length },
  });
  await recordAudit({
    organizationId,
    actor: { userId: null },
    action: "opportunity.correspondence.received",
    resourceType: "opportunity",
    resourceId: opportunityId,
    metadata: { emailId: email.id, submissionId: submission?.id ?? null, type, date, readByAi: !!ai, from: email.fromAddress, authenticated: email.authenticated, knownSender, checkSender },
  }).catch((err) => log.warn("[correspondence]", "audit failed", { organizationId, error: err }));

  try {
    const [opp] = await db
      .select({ title: opportunities.title })
      .from(opportunities)
      .where(and(eq(opportunities.id, opportunityId), eq(opportunities.organizationId, organizationId)))
      .limit(1);
    const [proposal] = submission
      ? await db
          .select({ id: proposals.id, pm: proposals.proposalManagerUserId, capture: proposals.captureManagerUserId })
          .from(proposals)
          .where(and(eq(proposals.id, submission.proposalId), eq(proposals.organizationId, organizationId)))
          .limit(1)
      : [];
    const mentionedUserIds = [...new Set([proposal?.pm, proposal?.capture, submission?.sentByUserId].filter((u): u is string => !!u))];
    await ensureReplyDefaultRule(organizationId);
    await dispatchTriggerEvent({
      organizationId,
      kind: "submission_reply_received",
      payload: { opportunityId, submissionId: submission?.id ?? null, proposalId: proposal?.id ?? null, emailId: email.id, replyType: type, checkSender, mentionedUserIds },
      subject: `${label} on ${opp?.title ?? "an opportunity"}: ${subject}`.slice(0, 300),
      body: [`From ${sender}${checkSender ? ". Check the sender before acting on it." : ""}`, summary].filter(Boolean).join("\n"),
      linkPath: `/opportunities/${opportunityId}/deliver`,
      proposalId: proposal?.id,
    });
  } catch (err) {
    log.warn("[correspondence]", "submission_reply_received dispatch failed", { organizationId, emailId: email.id, error: err });
  }
}

export type DeliverReply = {
  id: string;
  submissionId: string | null;
  fromAddress: string;
  fromName: string;
  subject: string;
  receivedAt: string;
  /** False while the job has not read it yet. */
  read: boolean;
  /** Decision 3: the person viewing has not opened it yet (per person, like an inbox). */
  unread: boolean;
  type: string;
  summary: string;
  /** A date the reply names (YYYY-MM-DD), or "". */
  date: string;
  checkSender: boolean;
  attachments: { name: string; size: number }[];
};

/** The replies filed to an opportunity, oldest first; `unread` is for the person `userId`. */
export async function listReplies(organizationId: string, opportunityId: string, userId: string): Promise<DeliverReply[]> {
  const rows = await db
    .select({
      id: inboundEmails.id,
      submissionId: inboundEmails.submissionId,
      fromAddress: inboundEmails.fromAddress,
      fromName: inboundEmails.fromName,
      subject: inboundEmails.subject,
      receivedAt: inboundEmails.receivedAt,
      status: inboundEmails.status,
      replyType: inboundEmails.replyType,
      replySummary: inboundEmails.replySummary,
      replyDate: inboundEmails.replyDate,
      checkSender: inboundEmails.checkSender,
      attachments: inboundEmails.attachments,
    })
    .from(inboundEmails)
    .where(and(eq(inboundEmails.organizationId, organizationId), eq(inboundEmails.opportunityId, opportunityId), eq(inboundEmails.kind, "proposal_reply")))
    .orderBy(inboundEmails.receivedAt)
    .limit(200);
  const opened = await openedBy(organizationId, userId, rows.map((r) => r.id));
  return rows.map((r) => ({
    id: r.id,
    submissionId: r.submissionId,
    fromAddress: r.fromAddress,
    fromName: r.fromName,
    subject: r.subject,
    receivedAt: r.receivedAt.toISOString(),
    read: r.status === "parsed",
    unread: !opened.has(r.id),
    type: r.replyType,
    summary: r.replySummary,
    date: r.replyDate,
    checkSender: r.checkSender,
    attachments: (r.attachments ?? []).map((a) => ({ name: a.name, size: a.size })),
  }));
}

/** Decision 3 — of these replies, the ones `userId` has opened. One query; another tenant's rows never match. */
export async function openedBy(organizationId: string, userId: string, emailIds: string[]): Promise<Set<string>> {
  if (emailIds.length === 0) return new Set();
  const rows = await db
    .select({ id: inboundEmailReads.inboundEmailId })
    .from(inboundEmailReads)
    .where(and(eq(inboundEmailReads.organizationId, organizationId), eq(inboundEmailReads.userId, userId), inArray(inboundEmailReads.inboundEmailId, emailIds)));
  return new Set(rows.map((r) => r.id));
}

/**
 * Decision 3 — the person opened a reply (its full text, on the Deliver
 * tab): it is no longer unread for them. The caller has found the reply
 * in this tenant and records the read in the audit log.
 */
export async function markReplyOpened(i: { organizationId: string; emailId: string; userId: string }): Promise<void> {
  await db
    .insert(inboundEmailReads)
    .values({ organizationId: i.organizationId, inboundEmailId: i.emailId, userId: i.userId })
    .onConflictDoNothing({ target: [inboundEmailReads.inboundEmailId, inboundEmailReads.userId] });
}

/** One reply's stored message; null when it is not this tenant's, not this opportunity's, or gone from storage. */
async function replyMessage(i: { organizationId: string; opportunityId: string; emailId: string }) {
  const [row] = await db
    .select({ id: inboundEmails.id, storagePath: inboundEmails.storagePath, fromAddress: inboundEmails.fromAddress })
    .from(inboundEmails)
    .where(and(eq(inboundEmails.id, i.emailId), eq(inboundEmails.organizationId, i.organizationId), eq(inboundEmails.opportunityId, i.opportunityId), eq(inboundEmails.kind, "proposal_reply")))
    .limit(1);
  if (!row) return null;
  const message = await loadReply(i.organizationId, row.storagePath);
  return message ? { row, message } : null;
}

/** A reply's full text, for reading on the Deliver tab. The caller records the read. */
export async function readReplyText(i: { organizationId: string; opportunityId: string; emailId: string }): Promise<{ text: string; truncated: boolean; from: string } | null> {
  const found = await replyMessage(i);
  if (!found) return null;
  const text = emailText(found.message);
  return { text: text.slice(0, REPLY_TEXT_MAX), truncated: text.length > REPLY_TEXT_MAX, from: found.row.fromAddress };
}

/** One attachment of a reply, by its position, for the download route. */
export async function readReplyAttachment(i: { organizationId: string; opportunityId: string; emailId: string; index: number }) {
  const found = await replyMessage(i);
  const file = found?.message.attachments[i.index];
  if (!file || !isKeyInOrg(i.organizationId, file.storagePath) || !file.storagePath.startsWith(`org/${i.organizationId}/inbound/${i.emailId}/`)) return null;
  return { file, object: await getStorageProvider().get(file.storagePath) };
}

export type FileReplyResult = { ok: true; fileName: string } | { ok: false; error: string };

/**
 * File as a document: one attachment of a reply becomes a solicitation
 * file on the opportunity and is read like an upload (an amendment PDF
 * is parsed as any solicitation file is). The bid inbox's
 * `fileInboundAttachments` does the copy, under the plan's storage
 * limit. The same file is not filed twice. The caller owns the auth
 * gate.
 */
export async function fileReplyAttachment(i: { organizationId: string; opportunityId: string; emailId: string; index: number; actor: { userId: string; email?: string | null } }): Promise<FileReplyResult> {
  const { organizationId } = i;
  const found = await replyMessage(i);
  const file = found?.message.attachments[i.index];
  if (!found || !file) return { ok: false, error: "This attachment is no longer available." };
  const fileName = file.name || "attachment";
  const [already] = await db
    .select({ id: solicitations.id })
    .from(solicitations)
    .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.opportunityId, i.opportunityId), eq(solicitations.source, "portal-email"), eq(solicitations.fileName, fileName), eq(solicitations.fileSize, file.size)))
    .limit(1);
  if (already) return { ok: false, error: `${fileName} is already among this opportunity's documents.` };
  const filed = await fileInboundAttachments({ organizationId, emailId: i.emailId, opportunityId: i.opportunityId, userId: i.actor.userId, index: i.index });
  if (filed === 0) return { ok: false, error: `${fileName} could not be filed. The file may be empty, or the plan's storage may be full.` };
  await recordAudit({
    organizationId,
    actor: i.actor,
    action: "opportunity.correspondence.filed",
    resourceType: "opportunity",
    resourceId: i.opportunityId,
    metadata: { emailId: i.emailId, fileName, byteSize: file.size, from: found.row.fromAddress },
  });
  return { ok: true, fileName };
}
