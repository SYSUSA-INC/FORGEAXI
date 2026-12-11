"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import { SamKeyNotice } from "@/components/ui/SamKeyNotice";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { UploadQueue } from "@/components/uploads/UploadQueue";
import { useUploadQueue } from "@/components/uploads/useUploadQueue";
import { acceptFor, validateUploadRequest } from "@/lib/upload-policy";
import type { samKeyNotice } from "@/lib/samgov-key-logic";
import { PASTE_MAX_CHARS, pasteRefusal } from "@/lib/action-body";
import { describeQa } from "@/lib/solicitation-qa-logic";
import { addManualQaAction, pollSolicitationQaAction, startQaSuggestAction, type SolicitationQaView } from "./qa-actions";
import { addSolicitationDocumentFromUploadAction } from "./document-actions";

/**
 * BL-FB-SOL-QA — the contracting officer's answers on this solicitation:
 * read from the SAM.gov notice's Q&A attachments on request (and daily),
 * or pasted in. Each answer names the requirements it refines.
 */
export function QaPanel({
  solicitationId,
  noticeId,
  qaCheckedAt,
  sam,
  initial,
  opportunityId = null,
  maxBytes,
  suggestJob = null,
}: {
  /** BL-STAB-5b — the last "Suggest changes" run, if any. */
  suggestJob?: AiJobView | null;
  /** BL-STAB-5 — the document upload limit, for "Upload a Q&A file". */
  maxBytes: number;
  solicitationId: string;
  /** BL-STAB-14b renames: named as on the opportunity's Questionnaire tab, which shows the same answers. */
  opportunityId?: string | null;
  noticeId: string;
  qaCheckedAt: string | null;
  /** BL-STAB-7d — whether a key is usable, and what holds SAM.gov up for this company. */
  sam: { usable: boolean; notice: ReturnType<typeof samKeyNotice> };
  initial: SolicitationQaView[];
}) {
  const hasSamKey = sam.usable;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [pasteOpen, setPasteOpen] = useState(false);
  const [text, setText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refs = new Set(initial.flatMap((q) => q.affectedRefs));
  const fileRef = useRef<HTMLInputElement>(null);
  // BL-STAB-5b — runs in the background; the page refreshes when it is done.
  const suggestRun = useAiJob({ kind: "qa_suggest", resourceId: solicitationId, initial: suggestJob });
  const suggesting = suggestRun.starting || suggestRun.open;
  const waitingForSuggestion = initial.filter((q) => q.suggestion === null).length;

  // BL-STAB-5 — a Q&A file in the format it was released (Word, Excel, CSV,
  // PDF, text) goes to storage and is filed as a Q&A companion document,
  // which is read in the background; its answers appear here once read.
  const queue = useUploadQueue<string, Record<string, never>>({
    purpose: "document",
    concurrency: 2,
    maxBytes,
    claim: async ({ uploadId }) => {
      const res = await addSolicitationDocumentFromUploadAction(solicitationId, { uploadId, documentType: "qa" });
      return res.ok ? { ok: true, result: res.id } : { ok: false, error: res.error };
    },
    onItemDone: (item) => {
      if (item.phase !== "done") return;
      setNotice(`${item.file.name} is filed as a Q&A document and is being read; its answers appear here when it is done (refresh in a minute).`);
      router.refresh();
    },
  });

  function pickFiles(files: FileList | null) {
    setError(null);
    setNotice(null);
    const picked = Array.from(files ?? []);
    if (fileRef.current) fileRef.current.value = "";
    const refused = picked
      .map((file) => ({ file, check: validateUploadRequest({ purpose: "document", fileName: file.name, size: file.size, maxBytes }) }))
      .filter((x) => !x.check.ok);
    if (refused.length > 0) {
      const first = refused[0]!;
      setError(`${first.file.name}: ${first.check.ok ? "" : first.check.error}`);
    }
    const ok = picked.filter((f) => !refused.some((r) => r.file === f));
    if (ok.length > 0) queue.add(ok.map((file) => ({ file, meta: {} })));
  }

  function poll() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await pollSolicitationQaAction(solicitationId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const notRead =
        res.skipped.length > 0
          ? ` ${res.skipped.length} attachment${res.skipped.length === 1 ? "" : "s"} not read${res.retrying > 0 ? ` (${res.retrying} will be retried)` : ""}: ${res.skipped[0]}`
          : "";
      setNotice(
        (res.added > 0
          ? `Checked SAM.gov: ${res.newDocuments} new document${res.newDocuments === 1 ? "" : "s"}, ${res.added} answer${res.added === 1 ? "" : "s"} added${res.flagged > 0 ? `, ${res.flagged} compliance row${res.flagged === 1 ? "" : "s"} flagged` : ""}.`
          : `Checked SAM.gov: nothing new${res.newDocuments > 0 ? ` (${res.newDocuments} new document${res.newDocuments === 1 ? "" : "s"}, none with Q&A)` : ""}.`) + notRead,
      );
      router.refresh();
    });
  }

  function addPasted() {
    if (!text.trim()) return;
    setError(null);
    setNotice(null);
    const refusal = pasteRefusal(text, PASTE_MAX_CHARS, "Paste the questions and answers in parts.");
    if (refusal) return setError(refusal);
    startTransition(async () => {
      let res: Awaited<ReturnType<typeof addManualQaAction>>;
      try {
        res = await addManualQaAction(solicitationId, text);
      } catch {
        setError("ForgeAXI didn't answer. Check the Q&A list before pasting again.");
        return;
      }
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNotice(`${res.added} answer${res.added === 1 ? "" : "s"} added${res.duplicates > 0 ? `, ${res.duplicates} already known` : ""}${res.flagged > 0 ? `, ${res.flagged} compliance row${res.flagged === 1 ? "" : "s"} flagged` : ""}.`);
      setText("");
      setPasteOpen(false);
      router.refresh();
    });
  }

  const pollTitle = !noticeId
    ? "This solicitation has no SAM.gov notice ID"
    : !hasSamKey
      ? "SAM.gov isn't connected for your company. A company admin can add the SAM.gov API key under Settings → Integrations."
      : "Read the notice's new attachments and description for Q&A";

  return (
    <Panel
      title="Answers the agency released"
      eyebrow={`${describeQa(initial.length, refs.size)}${qaCheckedAt ? ` · SAM.gov checked ${qaCheckedAt.slice(0, 10)}` : noticeId ? " · not checked yet" : ""}`}
      actions={
        <div className="flex items-center gap-2">
          {opportunityId ? (
            <Link href={`/opportunities/${opportunityId}/questionnaire`} className="aur-btn aur-btn-ghost">
              Open the Questionnaire tab
            </Link>
          ) : null}
          <button
            type="button"
            onClick={poll}
            disabled={pending || !noticeId || !hasSamKey}
            title={pollTitle}
            className="aur-btn aur-btn-ghost disabled:opacity-50"
          >
            {pending ? "Checking…" : "Check SAM.gov now"}
          </button>
          <button
            type="button"
            onClick={() => void suggestRun.start(() => startQaSuggestAction(solicitationId))}
            disabled={suggesting || waitingForSuggestion === 0}
            title={
              waitingForSuggestion === 0
                ? initial.length === 0
                  ? "No answers yet"
                  : "Every answer has a suggestion"
                : `What your response should change because of the ${waitingForSuggestion} answer${waitingForSuggestion === 1 ? "" : "s"} without a suggestion (one AI request)`
            }
            className="aur-btn aur-btn-ghost disabled:opacity-50"
          >
            {suggesting ? "Suggesting…" : "Suggest changes"}
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="aur-btn aur-btn-ghost" title="Word, Excel, CSV, PDF or text, as the contracting officer released it">
            Upload a Q&amp;A file
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            accept={acceptFor("document")}
            onChange={(e) => pickFiles(e.target.files)}
          />
          <button type="button" onClick={() => setPasteOpen((v) => !v)} className="aur-btn aur-btn-ghost">
            {pasteOpen ? "Cancel" : "Paste Q&A"}
          </button>
        </div>
      }
    >
      {noticeId ? <SamKeyNotice notice={sam.notice} className="mb-3" /> : null}
      <AiJobStatus job={suggestRun.job} error={suggestRun.error} align="left" />
      <UploadQueue items={queue.items} onRetry={queue.retry} onCancel={queue.cancel} onRemove={queue.remove} detail={() => "Q&A"} />
      {pasteOpen ? (
        <div className="mb-3 rounded-md border border-teal/30 bg-teal/[0.04] p-3">
          <p className="font-body text-[12px] text-muted">
            Paste the Q&A as received (email, portal, PDF text). Lines such as <span className="font-mono">Q1:</span> / <span className="font-mono">A1:</span>,{" "}
            <span className="font-mono">Question:</span> / <span className="font-mono">Answer:</span> or <span className="font-mono">Government Response:</span> are recognised, and so is a table copied from a spreadsheet with a Question column and an Answer column; answers
            are matched to the requirements they refine.
          </p>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            className="aur-input mt-2 w-full resize-y font-mono text-[12px]"
            placeholder={"Q1: Does Section L.5.2.1 require resumes for all key personnel?\nA1: Only the program manager and technical lead."}
          />
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={addPasted} disabled={pending || !text.trim()} className="aur-btn aur-btn-primary disabled:opacity-50">
              {pending ? "Adding…" : "Add answers"}
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="mb-2 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">{error}</div>
      ) : null}
      {notice ? (
        <div className="mb-2 rounded-md border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[11px] text-emerald">{notice}</div>
      ) : null}

      {initial.length === 0 ? (
        <p className="font-mono text-[11px] text-muted">
          {noticeId
            ? "No answers yet. ForgeAXI checks the notice daily; Check SAM.gov now reads it on demand. You can also upload the Q&A file or paste it."
            : "No answers yet. Upload the Q&A file as it was released (Word, Excel, CSV, PDF or text), paste it, or add a SAM.gov notice ID to poll the notice."}
        </p>
      ) : (
        <ul className="flex max-h-[480px] flex-col divide-y divide-layer/10 overflow-y-auto">
          {initial.map((q) => (
            <li key={q.id} className="px-1 py-3 transition-colors hover:bg-cobalt-400/[0.06]">
              {q.question ? (
                <p className="font-body text-[12px] leading-relaxed text-muted">
                  <span className="mr-1.5 font-mono text-[10px] uppercase tracking-widest text-subtle">Q{q.ordinal}</span>
                  {q.question}
                </p>
              ) : null}
              <p className="mt-0.5 whitespace-pre-wrap font-body text-[13px] leading-relaxed text-text">{q.answer}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-subtle">
                <span>
                  {q.source === "attachment" ? `${q.uploaded ? "Uploaded file" : "SAM.gov"} · ${q.sourceRef}` : q.source === "description" ? "SAM.gov · notice description" : `pasted${q.addedByName ? ` by ${q.addedByName}` : ""}`}
                </span>
                {q.postedAt ? <span>· {q.postedAt.slice(0, 10)}</span> : null}
                {q.readByAi ? (
                  <span className="rounded border border-brass/40 bg-brass/10 px-1 py-0.5 text-brass" title="ForgeAXI's AI read this pair from a layout the rules could not read: check it against the file">
                    read by ForgeAXI
                  </span>
                ) : null}
                {q.affectedRefs.map((r) => (
                  <span key={r} className="rounded border border-amber-400/40 bg-amber-400/10 px-1 py-0.5 text-amber-200" title="This answer refines the requirement">
                    refines {r}
                  </span>
                ))}
              </div>
              {q.suggestion ? (
                <p className="mt-1.5 border-l-2 border-cobalt pl-2 font-body text-[12px] leading-relaxed text-text">
                  <span className="mr-1.5 font-mono text-[10px] uppercase tracking-widest text-cobalt">Suggested change</span>
                  {q.suggestion}
                </p>
              ) : q.suggestion === "" ? (
                <p className="mt-1.5 font-mono text-[10px] uppercase tracking-widest text-subtle">No change to the response suggested</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
