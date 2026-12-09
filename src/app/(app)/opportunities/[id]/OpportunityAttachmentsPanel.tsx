import { Panel } from "@/components/ui/Panel";
import { requireCurrentOrg } from "@/lib/auth-helpers";
import { listOpportunityAttachments, type OpportunityAttachment } from "@/lib/opportunity-attachments";
import { safeQuery } from "@/lib/schema-resilience";
import { formatBytes } from "@/lib/upload-client-logic";
import { listOpenShareRequests, type OpenShareRequest } from "@/lib/file-share-requests";
import { mayTickShare } from "@/lib/file-share-logic";
import { isOpportunityLead } from "@/lib/opportunity-lead";
import { AttachmentShareToggle, type PendingShareRequest } from "./AttachmentShareToggle";

const SHOWN = 8;
const OPENS = /\.(pdf|png|jpe?g|gif|webp)$/i;

/**
 * BL-PIPELINE-FLOW part 2 (decision 4) — the opportunity's document
 * attachments, at the top of its page: the files downloaded with it
 * (SAM.gov notice, GSA email) and the ones added to it. A PDF or a
 * picture opens in a new tab; any other file downloads. Each open is
 * audited by the route. BL-ACCESS-REQUEST phase 3b: each file has a
 * "Shared with partners" tick box (off by default) that opens it to the
 * opportunity's partner users. BL-FILE-ACCESS part 1: a team lead or an
 * admin shares at once; anyone else's tick waits for a lead's approval.
 */
export async function OpportunityAttachmentsPanel({ opportunityId }: { opportunityId: string }) {
  // The tenant comes from the gate, not a prop (BL-TENANT-AUDIT).
  const { organizationId, user } = await requireCurrentOrg();
  const [files, requests, isLead] = await Promise.all([
    safeQuery(() => listOpportunityAttachments({ organizationId, opportunityId }), [], { tag: "opportunity.attachments" }),
    safeQuery(() => listOpenShareRequests({ organizationId, opportunityId }), [] as OpenShareRequest[], { tag: "opportunity.share-requests" }),
    safeQuery(() => isOpportunityLead({ organizationId, opportunityId, user }), false, { tag: "opportunity.lead" }),
  ]);
  const pendingFor = (f: OpportunityAttachment): PendingShareRequest | null => {
    const r = requests.find((q) => q.fileKind === f.kind && q.fileId === f.id);
    return r ? { id: r.id, requestedByName: r.requestedByName, note: r.note, mine: r.requestedByUserId === user.id } : null;
  };
  const access = { canTick: isLead || mayTickShare(user.role), isLead };
  const first = files.slice(0, SHOWN);
  const rest = files.slice(SHOWN);

  return (
    <Panel title="Attachments" eyebrow={files.length ? `${files.length} ${files.length === 1 ? "file" : "files"}` : undefined}>
      {files.length === 0 ? (
        <p className="font-body text-[13px] text-muted">
          No documents yet. Files from the SAM.gov notice arrive here once they are downloaded; add one under Documents &amp; AI review below.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-layer/10">
            {first.map((f) => (
              <AttachmentRow key={`${f.kind}-${f.id}`} opportunityId={opportunityId} file={f} pending={pendingFor(f)} {...access} />
            ))}
          </ul>
          {rest.length ? (
            <details className="mt-1">
              <summary className="cursor-pointer py-2 font-mono text-[11px] uppercase tracking-widest text-accent">Show {rest.length} more</summary>
              <ul className="divide-y divide-layer/10">
                {rest.map((f) => (
                  <AttachmentRow key={`${f.kind}-${f.id}`} opportunityId={opportunityId} file={f} pending={pendingFor(f)} {...access} />
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </Panel>
  );
}

function AttachmentRow({ opportunityId, file, pending, canTick, isLead }: { opportunityId: string; file: OpportunityAttachment; pending: PendingShareRequest | null; canTick: boolean; isLead: boolean }) {
  const href = `/api/opportunities/${opportunityId}/attachments/${file.kind}/${file.id}`;
  const opens = OPENS.test(file.fileName);
  const detail = [file.amendmentNumber ? `Amendment ${file.amendmentNumber}` : null, file.kind === "document" ? "Companion file" : null, file.origin, file.fileSize ? formatBytes(file.fileSize) : null, file.addedAt.toISOString().slice(0, 10)]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 first:pt-0">
      <a
        href={href}
        {...(opens ? { target: "_blank", rel: "noopener noreferrer" } : { download: file.fileName })}
        className="min-w-0 break-words font-body text-[13px] font-medium text-text underline decoration-layer/30 underline-offset-2 hover:text-accent hover:decoration-accent"
      >
        {file.fileName}
      </a>
      <span className="flex flex-wrap items-baseline gap-x-3 font-mono text-[11px] text-subtle">
        <span>
          {detail} · {opens ? "Opens in a new tab" : "Downloads"}
        </span>
        <AttachmentShareToggle opportunityId={opportunityId} kind={file.kind} fileId={file.id} shared={file.shared} canTick={canTick} isLead={isLead} pending={pending} />
      </span>
    </li>
  );
}
