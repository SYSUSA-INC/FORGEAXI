import "server-only";

/**
 * BL-STAB-3c — the AI check of a file label the rules left unsure (pure
 * parts in `file-label-ai-logic.ts`).
 *
 * New Solicitation's review asks for it with a plain request, one file
 * at a time, when the rules mark a label "Not sure". The stored upload is
 * read again here (its text never goes through the browser), the rules
 * run again, and only a label still unsure is sent: one AI request on
 * the fast model, with the file's name and the start of its text.
 *
 * Free (owner, 2026-12-11, decision 19): no monthly AI request is charged
 * and it does not count toward a person's cap (`UNCOUNTED_AI_FEATURES`).
 * The plan must include AI, and the token cap still applies. Nothing is
 * stored: the person still confirms every label before anything is
 * filed, and the call is in the AI call log.
 */
import { completeStructuredForTenant } from "@/lib/ai";
import {
  buildFileLabelPrompt,
  fileLabelCheckSchema,
  needsLabelCheck,
  validateFileLabelCheck,
} from "@/lib/file-label-ai-logic";
import { log } from "@/lib/log";
import { readStoredUploadText, type ClassifiedUpload } from "@/lib/solicitation-batch";
import { classifySolicitationFile } from "@/lib/solicitation-file-classify";
import { ensureFeature, FeatureGateError, QuotaExceededError } from "@/lib/subscription-gates";
import { peekStoredUploads } from "@/lib/uploads";

export type LabelCheckResult =
  | { ok: true; file: ClassifiedUpload; checked: boolean }
  /** `off`: AI is not available to this company, so the label stays rule-based without a complaint. */
  | { ok: false; error: string; off?: boolean };

export async function checkFileLabelWithAi(input: { organizationId: string; userId: string; uploadId: string }): Promise<LabelCheckResult> {
  const { organizationId } = input;
  const { ready, bad } = await peekStoredUploads({ organizationId, userId: input.userId, uploadIds: [input.uploadId], resourceType: "solicitation" });
  const upload = ready[0];
  if (!upload) return { ok: false, error: bad[0]?.reason ?? "Upload not found." };

  const { text, note } = await readStoredUploadText(organizationId, upload);
  const rules = classifySolicitationFile({ fileName: upload.fileName, text, format: upload.format });
  const base = { uploadId: upload.uploadId, fileName: upload.fileName, size: upload.size, note };
  if (!needsLabelCheck({ ...rules, note, format: upload.format })) return { ok: true, file: { ...base, ...rules }, checked: false };

  try {
    await ensureFeature(organizationId, "aiAutoDraft");
  } catch (err) {
    if (err instanceof FeatureGateError) return { ok: false, error: "AI is not part of your plan, so the label is rule-based.", off: true };
    throw err;
  }
  try {
    const prompt = buildFileLabelPrompt({ fileName: upload.fileName, text, ruleLabel: rules.label });
    const res = await completeStructuredForTenant({
      organizationId,
      feature: "file_label_check",
      schema: fileLabelCheckSchema,
      toolName: "record_file_label",
      toolDescription: "Record what the file is, how sure, and one line from it that shows so.",
      system: prompt.system,
      messages: prompt.messages,
      maxTokens: 600,
      temperature: 0,
    });
    if (res.stubbed) return { ok: false, error: "No AI provider is set up, so the label is rule-based.", off: true };
    const checked = res.data ? validateFileLabelCheck(res.data, text, rules) : null;
    if (!checked) {
      if (!res.data) log.warn("[file-label-ai]", "structured parse failed", { parseError: res.parseError });
      return { ok: false, error: "The AI check did not settle it: the rule-based label stands." };
    }
    return { ok: true, file: { ...base, ...checked }, checked: true };
  } catch (err) {
    if (err instanceof QuotaExceededError) return { ok: false, error: "Your company has used its AI for this month, so the label is rule-based." };
    log.error("[file-label-ai]", "check failed", { organizationId, error: err });
    return { ok: false, error: "The AI check could not run just now: the rule-based label stands." };
  }
}
