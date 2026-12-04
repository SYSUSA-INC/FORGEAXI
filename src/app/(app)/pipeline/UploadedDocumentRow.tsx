"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { deleteSolicitationAction, startSolicitationReadAction } from "@/app/(app)/solicitations/actions";

export type UploadedDocument = {
  id: string;
  name: string;
  fileName: string;
  parseStatus: "uploaded" | "parsing" | "parsed" | "failed";
  parseError: string;
  uploadedAt: string;
  uploadedBy: string;
};

/**
 * BL-CREATE-UPLOAD part 2 (owner, 2026-12-04) — one uploaded document on
 * Create, not yet on an opportunity. Nothing is read until "Analyze"; the
 * read runs in the background (the person may leave), then the row says
 * Ready to review and "Review" opens the form filled from it, whose
 * button is "Move to pipeline" (owner, 2026-12-04, session 55: the labels
 * were "Analyze / Add to pipeline" and "Check and add to pipeline").
 */
export function UploadedDocumentRow({ doc, initialJob }: { doc: UploadedDocument; initialJob: AiJobView | null }) {
  const router = useRouter();
  const job = useAiJob({ kind: "solicitation_read", resourceId: doc.id, initial: initialJob });
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const reading = job.starting || job.open || doc.parseStatus === "parsing";
  const check = `/pipeline/identify?tab=create&from=${doc.id}&wait=0`;
  const status = reading
    ? "Reading…"
    : doc.parseStatus === "parsed"
      ? doc.parseError
        ? "Ready to review · details read, requirements not"
        : "Ready to review"
      : doc.parseStatus === "failed"
        ? "Could not be read"
        : "Not read yet";
  const tone = reading ? "text-cobalt" : doc.parseStatus === "parsed" ? "text-green" : doc.parseStatus === "failed" ? "text-red" : "text-muted";

  function analyze() {
    void job.start(() => startSolicitationReadAction(doc.id));
  }

  async function remove() {
    setRemoving(true);
    setRemoveError(null);
    try {
      const res = await deleteSolicitationAction(doc.id);
      if (!res.ok) {
        setRemoveError(res.error);
        setRemoving(false);
        return;
      }
      router.refresh();
    } catch {
      setRemoveError("It could not be removed just now. Try again.");
      setRemoving(false);
    }
  }

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="truncate font-body text-[14px] font-medium text-text" title={doc.fileName}>
            {doc.name}
          </div>
          <div className="font-mono text-[11px] text-muted">
            <span className={tone}>{status}</span>
            {" · "}
            {doc.uploadedBy ? `${doc.uploadedBy} · ` : ""}
            {doc.uploadedAt}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reading ? (
            <button type="button" className="aur-btn" disabled>
              Reading…
            </button>
          ) : doc.parseStatus === "parsed" ? (
            <Link href={check} className="aur-btn aur-btn-primary">
              Review
            </Link>
          ) : doc.parseStatus === "failed" ? (
            <>
              <button type="button" className="aur-btn aur-btn-primary" onClick={analyze}>
                Re-try
              </button>
              <Link href={check} className="aur-link">
                Fill in by hand
              </Link>
            </>
          ) : (
            <button type="button" className="aur-btn aur-btn-primary" onClick={analyze}>
              Analyze
            </button>
          )}
          {!reading && !confirming ? (
            <button type="button" className="aur-link" onClick={() => setConfirming(true)}>
              Remove
            </button>
          ) : null}
        </div>
      </div>
      {doc.parseStatus === "failed" && doc.parseError && !reading ? <p className="font-body text-[12px] text-muted">{doc.parseError}</p> : null}
      <AiJobStatus job={job.open || job.job?.status === "failed" ? job.job : null} error={job.error} align="left" />
      {confirming ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-layer/10 pt-2">
          <span className="font-body text-[13px] text-text">Remove this document? Its file is deleted.</span>
          <button type="button" className="aur-btn aur-btn-danger" disabled={removing} onClick={() => void remove()}>
            {removing ? "Removing…" : "Remove"}
          </button>
          <button type="button" className="aur-link" disabled={removing} onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      ) : null}
      {removeError ? <p className="font-body text-[12px] text-red">{removeError}</p> : null}
    </li>
  );
}
