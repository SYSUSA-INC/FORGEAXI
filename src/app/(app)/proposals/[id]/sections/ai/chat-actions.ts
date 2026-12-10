"use server";

import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit-log";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";

import {
  attachChatUpload,
  listChatAttachments,
  removeChatAttachment,
  saveChatAttachmentToKnowledge,
  type ChatAttachmentView,
} from "@/lib/section-chat-attachments";
import { appendSectionChatNote, clearSectionChat, findSectionForOrg, loadSectionChatThread, markSectionChatRead, notifySectionChatMentions, setSectionChatNotesToModel, type SectionChatReplyTarget, type SectionChatTurn } from "@/lib/section-chat";

import { log } from "@/lib/log";

export type ChatMessage = {
  /** BL-FB-CHAT-MULTI — "note" is a teammate's message that called no model. */
  role: "user" | "assistant" | "note";
  content: string;
  /** BL-FB-CHAT-PERSIST — author of a user turn when it is not the viewer. */
  authorName?: string;
  isMine?: boolean;
  /** BL-FB-CHAT-MULTI Slice 2 — persisted id and time (absent on an optimistic turn), and the message this one answers. */
  id?: string;
  createdAt?: string;
  replyToMessageId?: string | null;
  replyTo?: SectionChatReplyTarget | null;
};

export type { ChatAttachmentView } from "@/lib/section-chat-attachments";

/**
 * BL-FB-CHAT-UPLOAD — attach a document to this section's conversation.
 * Any member who can chat may attach; the text stays with the thread.
 * BL-STAB-2f — the browser uploads the file straight to storage first;
 * this files that upload (no file passes through a server action).
 */
export async function attachChatDocumentAction(input: {
  sectionId: string;
  uploadId: string;
}): Promise<{ ok: true; attachment: ChatAttachmentView } | { ok: false; error: string; busy?: true }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  try {
    const res = await attachChatUpload({
      organizationId,
      sectionId: String(input?.sectionId ?? ""),
      uploadId: String(input?.uploadId ?? ""),
      actor: { userId: user.id, email: user.email },
    });
    // `busy`: another request is still reading this upload; asking again later returns what it saved.
    return res.ok ? res : res.code === "busy" ? { ok: false, error: res.error, busy: true } : { ok: false, error: res.error };
  } catch (err) {
    log.error("[attachChatDocumentAction]", "error", { error: err });
    return { ok: false, error: "Could not attach the file; try again." };
  }
}

export async function listChatAttachmentsAction(
  sectionId: string,
): Promise<{ ok: true; attachments: ChatAttachmentView[] } | { ok: false; error: string }> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return { ok: true, attachments: await listChatAttachments({ organizationId, sectionId: String(sectionId ?? "") }) };
}

export async function removeChatAttachmentAction(
  attachmentId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return removeChatAttachment({
    organizationId,
    attachmentId: String(attachmentId ?? ""),
    actor: { userId: user.id, email: user.email },
  });
}

export async function saveChatAttachmentToKnowledgeAction(
  attachmentId: string,
): Promise<{ ok: true; artifactId: string; embedded: boolean } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const res = await saveChatAttachmentToKnowledge({
    organizationId,
    attachmentId: String(attachmentId ?? ""),
    actor: { userId: user.id, email: user.email },
  });
  if (res.ok) revalidatePath("/knowledge-base/import");
  return res;
}

export type ChatWithSectionResult =
  | { ok: true; reply: string; stubbed: boolean }
  | { ok: false; error: string };

export type PostNoteResult = { ok: true; message: SectionChatTurn } | { ok: false; error: string };

/**
 * BL-FB-CHAT-MULTI — post a note to the team on this section's thread
 * without asking the AI; anyone it @mentions is notified.
 */
export async function postSectionChatNoteAction(input: { sectionId: string; content: string; replyToMessageId?: string | null }): Promise<PostNoteResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const res = await appendSectionChatNote({
    organizationId,
    sectionId: String(input.sectionId ?? ""),
    userId: user.id,
    content: String(input.content ?? ""),
    replyToMessageId: typeof input.replyToMessageId === "string" ? input.replyToMessageId : null,
    actor: { userId: user.id, email: user.email },
  });
  if (!res.ok) return res;
  try {
    await notifySectionChatMentions({
      organizationId,
      proposalId: res.proposalId,
      sectionId: input.sectionId,
      messageId: res.message.id,
      actorUserId: user.id,
      body: res.message.content,
    });
  } catch (err) {
    log.warn("[postSectionChatNoteAction]", "mention notify failed", { error: err });
  }
  return { ok: true, message: res.message };
}

export type SectionChatHistoryResult =
  | { ok: true; messages: SectionChatTurn[]; lastReadAt: string | null; notesToModel: boolean }
  | { ok: false; error: string };

/**
 * BL-FB-CHAT-PERSIST — the section's thread for display, oldest first;
 * Slice 2 adds when the viewer last looked and whether the model reads
 * the team's notes here.
 */
export async function getSectionChatHistoryAction(
  sectionId: string,
): Promise<SectionChatHistoryResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const thread = await loadSectionChatThread({
    organizationId,
    sectionId,
    viewerUserId: user.id,
  });
  if (!thread) return { ok: false, error: "Section not found." };
  return { ok: true, ...thread };
}

/** BL-FB-CHAT-MULTI Slice 2 — the viewer has looked at this thread now. */
export async function markSectionChatReadAction(
  sectionId: string,
): Promise<{ ok: true; lastReadAt: string } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return markSectionChatRead({ organizationId, sectionId: String(sectionId ?? ""), userId: user.id });
}

/** BL-FB-CHAT-MULTI Slice 2 — let the chat model read (or stop reading) this section's team notes. */
export async function setSectionChatNotesToModelAction(
  sectionId: string,
  enabled: boolean,
): Promise<{ ok: true; enabled: boolean } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return setSectionChatNotesToModel({
    organizationId,
    sectionId: String(sectionId ?? ""),
    enabled: enabled === true,
    actor: { userId: user.id, email: user.email },
  });
}

export type ClearSectionChatResult =
  | { ok: true; deleted: number }
  | { ok: false; error: string };

/** BL-FB-CHAT-PERSIST — delete the section's thread. Audited. */
export async function clearSectionChatAction(
  sectionId: string,
): Promise<ClearSectionChatResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const owned = await findSectionForOrg({ organizationId, sectionId });
  if (!owned) return { ok: false, error: "Section not found." };

  const deleted = await clearSectionChat({ organizationId, sectionId });

  await recordAudit({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "section_chat.clear",
    resourceType: "proposal_section",
    resourceId: sectionId,
    metadata: { proposalId: owned.proposalId, deleted },
  });

  return { ok: true, deleted };
}
