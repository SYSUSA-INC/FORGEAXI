import Link from "next/link";
import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { opportunities, solicitations } from "@/db/schema";
import { Panel } from "@/components/ui/Panel";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { detailsFrom } from "@/lib/solicitation-details";
import { loadResourceJob } from "@/lib/ai-jobs";
import { listOpportunityOwners } from "@/app/(app)/opportunities/actions";
import { OpportunityForm, type InitialOpportunity } from "@/app/(app)/opportunities/OpportunityForm";
import { ParseWaiter } from "../ParseWaiter";
import { ReadAgainButton } from "./ReadAgainButton";
import { fieldsRead, READABLE_FIELDS } from "./review-logic";

export const dynamic = "force-dynamic";

const BACK = { backHref: "/pipeline/identify?tab=create", backLabel: "Back to uploaded documents" };
const TITLE = "Information Review and Validation";

function day(d: Date | null): string {
  return d ? d.toISOString().slice(0, 10) : "";
}

/**
 * BL-REVIEW-PAGE (owner, 2026-12-04, session 55) — "Information Review and
 * Validation". Review on an uploaded document opens it: the form filled
 * from what was read, "Move to pipeline" at the top and the bottom, the
 * original document, what was read, and a warning when the opportunity
 * may already be in the pipeline. With no document (`?from` absent) it is
 * the empty form for entering an opportunity by hand.
 */
export default async function ReviewPage({ searchParams }: { searchParams: { from?: string; wait?: string; afterCreate?: string } }) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const owners = await listOpportunityOwners();
  const afterCreate = searchParams.afterCreate === "proposal" ? "proposal" : undefined;
  const from = searchParams.from && /^[0-9a-f-]{36}$/i.test(searchParams.from) ? searchParams.from : undefined;

  if (!from) {
    return (
      <div>
        <PageHeader eyebrow="Pipeline · Identify" title={TITLE} subtitle="No document: enter what you know about the opportunity, then move it to the pipeline. You can add documents to it later." />
        <Panel title="Enter the opportunity by hand" eyebrow="A lead, an RFI, a pre-RFP notice">
          <OpportunityForm mode="create" owners={owners} defaultOwnerUserId={user.id} afterCreate={afterCreate} review={BACK} />
        </Panel>
      </div>
    );
  }

  const [doc] = await db
    .select()
    .from(solicitations)
    .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.id, from)))
    .limit(1);

  if (!doc) {
    return (
      <div>
        <PageHeader eyebrow="Pipeline · Identify" title={TITLE} />
        <Panel title="Document not found" eyebrow="Review">
          <p className="font-body text-[13px] text-muted">
            That document is not in this workspace.{" "}
            <Link href={BACK.backHref} className="aur-link">
              {BACK.backLabel}
            </Link>
          </p>
        </Panel>
      </div>
    );
  }
  if (doc.opportunityId) {
    return (
      <div>
        <PageHeader eyebrow="Pipeline · Identify" title={TITLE} />
        <Panel title="Already in the pipeline" eyebrow={doc.fileName || "Document"}>
          <p className="font-body text-[13px] text-muted">This document already belongs to an opportunity.</p>
          <Link href={`/opportunities/${doc.opportunityId}`} className="aur-btn aur-btn-primary mt-3 inline-flex">
            Open the opportunity
          </Link>
        </Panel>
      </div>
    );
  }

  // A document is read only on Analyze: "uploaded" with no read under way is not being read.
  const readJob = doc.parseStatus === "uploaded" || doc.parseStatus === "parsed" ? await loadResourceJob({ organizationId, userId: user.id, kind: "solicitation_read", resourceId: doc.id }) : null;
  const reading = doc.parseStatus === "parsing" || Boolean(readJob?.open);
  if (reading && searchParams.wait !== "0") {
    return (
      <div>
        <PageHeader eyebrow="Pipeline · Identify" title={TITLE} />
        <Panel title="Reading the document…" eyebrow={doc.fileName || "Document"}>
          <ParseWaiter />
          <p className="font-body text-[13px] leading-[1.5] text-muted">
            ForgeAXI is reading it for every field of the opportunity and for its requirements and Sections L and M. This page fills in when it is done; a large document can take a few minutes, and you can leave and come back.
          </p>
          <Link href={`/pipeline/review?from=${doc.id}&wait=0`} className="aur-link mt-3">
            Don&apos;t wait: fill in the rest by hand
          </Link>
        </Panel>
      </div>
    );
  }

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

  // Already in the pipeline? The same solicitation number or SAM.gov notice id.
  const number = doc.solicitationNumber.trim();
  const notice = initial.noticeId?.trim() ?? "";
  const matches =
    number || notice
      ? await db
          .select({ id: opportunities.id, title: opportunities.title, solicitationNumber: opportunities.solicitationNumber })
          .from(opportunities)
          .where(
            and(
              eq(opportunities.organizationId, organizationId),
              or(...[number ? eq(opportunities.solicitationNumber, number) : undefined, notice ? eq(opportunities.noticeId, notice) : undefined].filter((c) => c !== undefined)),
            ),
          )
          .limit(3)
      : [];

  const parsed = doc.parseStatus === "parsed";
  // The title shown falls back on the file name; only a title read from the document counts.
  const found = fieldsRead({ ...initial, title: doc.title });
  const requirements = doc.extractedRequirements.length;
  const lm = doc.lmStructure;
  const hasL = Boolean(lm.sectionL) || doc.sectionLSummary.trim().length > 0;
  const hasM = Boolean(lm.sectionM) || doc.sectionMSummary.trim().length > 0;
  const keyDates = doc.keyDates.filter((k) => k.isoDate).slice(0, 8);

  return (
    <div>
      <PageHeader
        eyebrow="Pipeline · Identify"
        title={TITLE}
        subtitle="Check what ForgeAXI read from the document against the original, correct anything that is off, then move it to the pipeline."
      />

      {matches.length > 0 ? (
        <div role="status" className="mb-4 border-l-2 border-brass bg-brass/10 px-4 py-3 font-body text-[13px] text-text">
          <span className="font-semibold">This may already be in the pipeline.</span>{" "}
          {matches.map((m, i) => (
            <span key={m.id}>
              {i > 0 ? ", " : ""}
              <Link href={`/opportunities/${m.id}`} className="aur-link">
                {m.title || m.solicitationNumber || "an opportunity"}
              </Link>
            </span>
          ))}{" "}
          has the same {number ? "solicitation number" : "notice id"}. Open it to add this document there, or move this one anyway.
        </div>
      ) : null}

      <Panel title="What was read" eyebrow={doc.fileName || "Document"}>
        <div className="flex flex-col gap-3 font-body text-[13px] leading-[1.5] text-muted">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {doc.storagePath ? (
              <a href={`/api/solicitations/${doc.id}/file`} target="_blank" rel="noreferrer" className="aur-link">
                Open the original
              </a>
            ) : (
              <span>The original file is not stored.</span>
            )}
            {parsed ? (
              <span className="text-text">
                <span className="font-mono">
                  {found} of {READABLE_FIELDS}
                </span>{" "}
                fields read from the document; an empty field says <em>Not found in the document</em>.
              </span>
            ) : null}
          </div>
          {parsed ? (
            <>
              <p>
                {doc.parseError ? (
                  <span className="text-red">The requirements could not be read ({doc.parseError}).</span>
                ) : (
                  <>
                    <span className="font-mono text-text">{requirements}</span> requirements read; Section L (instructions) {hasL ? "found" : "not found"}, Section M (evaluation) {hasM ? "found" : "not found"}. They come with the document when it moves to the pipeline.
                  </>
                )}
              </p>
              {keyDates.length > 0 ? (
                <ul className="flex flex-wrap gap-x-5 gap-y-1">
                  {keyDates.map((k, i) => (
                    <li key={i}>
                      {k.label} <span className="font-mono text-text">{k.isoDate}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : (
            <p>
              {doc.parseStatus === "failed"
                ? `ForgeAXI could not read the document${doc.parseError ? ` (${doc.parseError})` : ""}. Read it again, or fill in the fields yourself; the document moves with the opportunity.`
                : reading
                  ? "Still reading the document. Fill in what you know; the document moves with the opportunity, and its reading finishes there."
                  : "ForgeAXI has not read this document yet. Read it, or fill in the fields yourself; the document moves with the opportunity."}
            </p>
          )}
          {!reading && (doc.parseStatus !== "parsed" || doc.parseError) ? (
            <div>
              <ReadAgainButton id={doc.id} label={doc.parseStatus === "uploaded" ? "Analyze" : "Read again"} />
            </div>
          ) : null}
        </div>
      </Panel>

      <div className="mt-6">
        <Panel title="The opportunity" eyebrow="Check every field">
          <OpportunityForm mode="create" owners={owners} defaultOwnerUserId={user.id} afterCreate={afterCreate} initial={initial} solicitationId={doc.id} review={BACK} />
        </Panel>
      </div>
    </div>
  );
}
