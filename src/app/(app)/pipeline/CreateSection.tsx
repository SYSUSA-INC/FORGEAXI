import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { solicitations, users } from "@/db/schema";
import { Panel } from "@/components/ui/Panel";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { resolvePolicy } from "@/lib/upload-policy";
import { UploadSolicitationForm } from "@/app/(app)/solicitations/new/UploadSolicitationForm";
import { loadResourceJobs } from "@/lib/ai-jobs";
import { ParseWaiter } from "./ParseWaiter";
import { UploadedDocumentRow, type UploadedDocument } from "./UploadedDocumentRow";

/** The newest documents listed; older ones are on Evaluate's "Documents not yet on an opportunity". */
const UPLOADED_LIST_LIMIT = 25;

/**
 * BL-NAV-LIFECYCLE 1a (FORGE II, footnote 4) — Create: New opportunity and
 * New solicitation on one page. Start from a document (it is read, the
 * form is filled from it, and saving creates the opportunity with the
 * document linked) or fill in by hand. Either way it lands in the
 * pipeline.
 *
 * BL-CREATE-UPLOAD part 2 (owner, 2026-12-04) — an upload is stored, not
 * read: it is listed under "Uploaded documents" with "Analyze", which
 * reads it in the background (the person may leave); the row then says
 * Ready to review and "Review" opens the form filled from it.
 *
 * BL-REVIEW-PAGE (owner, 2026-12-04: "On this page, there should be no
 * form") — the form is the review page, `/pipeline/review`: from a
 * document, or empty from "No document? Enter the opportunity by hand".
 */
export async function CreateSection({
  from,
  wait,
  afterCreate,
}: {
  from?: string;
  wait: boolean;
  afterCreate?: "proposal";
}) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const userId = user.id;
  const maxBytes = resolvePolicy("document", process.env).maxBytes;

  // BL-REVIEW-PAGE — a document's form is its own page now; older links
  // (a ribbon or inbox note from before) land there.
  if (from) redirect(`/pipeline/review?from=${encodeURIComponent(from)}${wait ? "" : "&wait=0"}${afterCreate ? "&afterCreate=proposal" : ""}`);

  // ── The documents uploaded here and not yet on an opportunity.
  const rows = await db
    .select({
      id: solicitations.id,
      title: solicitations.title,
      fileName: solicitations.fileName,
      parseStatus: solicitations.parseStatus,
      parseError: solicitations.parseError,
      createdAt: solicitations.createdAt,
      uploadedByUserId: solicitations.uploadedByUserId,
      uploaderName: users.name,
      uploaderEmail: users.email,
    })
    .from(solicitations)
    .leftJoin(users, eq(users.id, solicitations.uploadedByUserId))
    .where(and(eq(solicitations.organizationId, organizationId), isNull(solicitations.opportunityId), isNull(solicitations.parentSolicitationId)))
    .orderBy(desc(solicitations.createdAt))
    .limit(UPLOADED_LIST_LIMIT);
  const jobs = await loadResourceJobs({ organizationId, userId, kind: "solicitation_read", resourceIds: rows.map((r) => r.id) });
  const uploaded: UploadedDocument[] = rows.map((r) => ({
    id: r.id,
    name: r.title || r.fileName.replace(/\.[^.]+$/, "") || "Untitled document",
    fileName: r.fileName,
    parseStatus: r.parseStatus,
    parseError: r.parseError,
    uploadedAt: r.createdAt.toISOString().slice(0, 10),
    uploadedBy: r.uploadedByUserId === userId ? "You" : r.uploaderName || r.uploaderEmail || "",
  }));
  // A read started elsewhere (Re-parse on the document) refreshes the list too.
  const parsingElsewhere = rows.some((r) => r.parseStatus === "parsing" && !jobs[r.id]?.open);

  // ── The two ways in.
  return (
    <>
      <Panel title="Start from a document" eyebrow="RFP · RFI · RFQ · Sources Sought">
        <p className="mb-3 font-body text-[13px] leading-[1.5] text-muted">
          Drop the solicitation. It is stored and listed below; nothing is read until you press Analyze. ForgeAXI then reads it in the background (you can leave the page), fills in the opportunity for you to check, and keeps the document on it, with its requirements and Sections L and M.
        </p>
        <UploadSolicitationForm maxBytes={maxBytes} then="create" />
        <div className="mt-5 border-t border-layer/10 pt-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-display text-[15px] font-semibold text-text">Uploaded documents</h3>
            <span className="font-mono text-[10px] uppercase tracking-label text-subtle">
              {uploaded.length} not yet on an opportunity
            </span>
          </div>
          {parsingElsewhere ? <ParseWaiter everyMs={6000} /> : null}
          {uploaded.length === 0 ? (
            <p className="mt-2 font-body text-[13px] text-muted">Nothing waiting. A document you upload here is listed until it is added to the pipeline or removed.</p>
          ) : (
            <ul className="mt-1 flex flex-col divide-y divide-layer/10">
              {uploaded.map((d) => (
                <UploadedDocumentRow key={d.id} doc={d} initialJob={jobs[d.id] ?? null} />
              ))}
            </ul>
          )}
        </div>
      </Panel>
      <p className="mt-4 font-body text-[13px] text-muted">
        No document?{" "}
        <Link href={`/pipeline/review${afterCreate ? "?afterCreate=proposal" : ""}`} className="aur-link">
          Enter the opportunity by hand
        </Link>{" "}
        (a lead, an RFI, a pre-RFP notice).
      </p>
    </>
  );
}
