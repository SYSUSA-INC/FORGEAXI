import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { solicitations, users } from "@/db/schema";
import { Panel } from "@/components/ui/Panel";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { resolvePolicy } from "@/lib/upload-policy";
import { detailsFrom } from "@/lib/solicitation-details";
import { listOpportunityOwners } from "@/app/(app)/opportunities/actions";
import { OpportunityForm, type InitialOpportunity } from "@/app/(app)/opportunities/OpportunityForm";
import { UploadSolicitationForm } from "@/app/(app)/solicitations/new/UploadSolicitationForm";
import { loadResourceJob, loadResourceJobs } from "@/lib/ai-jobs";
import { ParseWaiter } from "./ParseWaiter";
import { UploadedDocumentRow, type UploadedDocument } from "./UploadedDocumentRow";

/** The newest documents listed; older ones are on Evaluate's "Documents not yet on an opportunity". */
const UPLOADED_LIST_LIMIT = 25;

function day(d: Date | null): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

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
  const owners = await listOpportunityOwners();
  const maxBytes = resolvePolicy("document", process.env).maxBytes;

  // ── Created from a document: read it, then the form filled from it.
  if (from) {
    const [doc] = await db
      .select({
        id: solicitations.id,
        fileName: solicitations.fileName,
        parseStatus: solicitations.parseStatus,
        parseError: solicitations.parseError,
        opportunityId: solicitations.opportunityId,
        title: solicitations.title,
        agency: solicitations.agency,
        office: solicitations.office,
        solicitationNumber: solicitations.solicitationNumber,
        noticeId: solicitations.noticeId,
        naicsCode: solicitations.naicsCode,
        setAside: solicitations.setAside,
        responseDueDate: solicitations.responseDueDate,
        postedDate: solicitations.postedDate,
        extractedDetails: solicitations.extractedDetails,
      })
      .from(solicitations)
      .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.id, from)))
      .limit(1);

    if (!doc) {
      return (
        <Panel title="Document not found" eyebrow="Create">
          <p className="font-body text-[13px] text-muted">
            That document is not in this workspace.{" "}
            <Link href="/pipeline/identify?tab=create" className="font-medium text-cobalt hover:underline">
              Start again
            </Link>
            .
          </p>
        </Panel>
      );
    }
    if (doc.opportunityId) {
      return (
        <Panel title="Already in the pipeline" eyebrow={doc.fileName || "Document"}>
          <p className="font-body text-[13px] text-muted">This document already belongs to an opportunity.</p>
          <Link href={`/opportunities/${doc.opportunityId}`} className="aur-btn aur-btn-primary mt-3 inline-flex">
            Open the opportunity
          </Link>
        </Panel>
      );
    }

    // An upload is read only on Analyze: "uploaded" with no read under way is not being read.
    const readJob = doc.parseStatus === "uploaded" ? await loadResourceJob({ organizationId, userId, kind: "solicitation_read", resourceId: doc.id }) : null;
    const reading = doc.parseStatus === "parsing" || Boolean(readJob?.open);
    if (reading && wait) {
      return (
        <Panel title="Reading the document…" eyebrow={doc.fileName || "Document"}>
          <ParseWaiter />
          <p className="font-body text-[13px] leading-[1.5] text-muted">
            ForgeAXI is reading it for every field of the opportunity (title, agency, numbers, codes, set-aside, value, dates, contract type, place of performance, incumbent and scope), and for its requirements and Sections L and M. The form opens filled in when it is done; a large document can take a few minutes.
          </p>
          <Link href={`/pipeline/identify?tab=create&from=${doc.id}&wait=0`} className="aur-link mt-3">
            Don&apos;t wait: fill in the rest by hand
          </Link>
        </Panel>
      );
    }

    // BL-EXTRACT-FIELDS — every field the document states fills the form.
    const read = detailsFrom(doc.extractedDetails);
    const initial: InitialOpportunity = {
      title: doc.title || doc.fileName.replace(/\.[^.]+$/, ""),
      agency: doc.agency,
      office: doc.office,
      solicitationNumber: doc.solicitationNumber,
      noticeId: doc.noticeId || read.noticeId,
      sourceUrl: read.sourceUrl,
      valueLow: read.valueLow,
      valueHigh: read.valueHigh,
      naicsCode: doc.naicsCode,
      pscCode: read.pscCode,
      setAside: doc.setAside,
      contractType: read.contractType,
      placeOfPerformance: read.placeOfPerformance,
      incumbent: read.incumbent,
      description: read.description,
      responseDueDate: day(doc.responseDueDate),
      releaseDate: day(doc.postedDate) || read.releaseDate,
      awardDate: read.awardDate,
      stage: "identified",
    };
    return (
      <Panel title="Review what ForgeAXI read" eyebrow={doc.fileName || "Document"}>
        <p className="mb-4 font-body text-[13px] leading-[1.5] text-muted">
          {doc.parseStatus === "parsed" && doc.parseError
            ? "Filled in from the document's details, but its requirements could not be read. Check the fields; Move to pipeline adds the opportunity with the document linked, and Re-parse on the document reads the requirements again."
            : doc.parseStatus === "parsed"
            ? "Filled in from the document. Correct anything that is off, then press Move to pipeline: the opportunity is added with the document linked, so its requirements and Sections L and M are already there for Evaluate."
            : doc.parseStatus === "failed"
              ? `ForgeAXI could not read the document${doc.parseError ? ` (${doc.parseError})` : ""}. Fill in the fields; the document is still linked when you save.`
              : reading
                ? "Still reading the document. Fill in what you know; the document is linked when you save, and its reading finishes on the opportunity."
                : "ForgeAXI has not read this document. Fill in the fields by hand (the document is linked when you save), or go back to Uploaded documents and press Analyze."}
        </p>
        <OpportunityForm mode="create" owners={owners} defaultOwnerUserId={userId} afterCreate={afterCreate} initial={initial} solicitationId={doc.id} />
      </Panel>
    );
  }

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
      <div className="mt-6">
        <Panel title="Or fill in by hand" eyebrow="A lead, an RFI, a pre-RFP notice">
          <OpportunityForm mode="create" owners={owners} defaultOwnerUserId={userId} afterCreate={afterCreate} />
        </Panel>
      </div>
    </>
  );
}
