import { Panel } from "@/components/ui/Panel";
import { requireCurrentOrg } from "@/lib/auth-helpers";
import { listOpportunityAttachments, type OpportunityAttachment } from "@/lib/opportunity-attachments";
import { safeQuery } from "@/lib/schema-resilience";
import { formatBytes } from "@/lib/upload-client-logic";
import { listOpenShareRequests, type OpenShareRequest } from "@/lib/file-share-requests";
import { mayBeProtected, mayManageProtection, mayTickShare } from "@/lib/file-share-logic";
import { namedOnFiles, protectionTeam } from "@/lib/file-protect";
import { AttachmentProtectMenu, type TeamPerson } from "./AttachmentProtectMenu";
import { isOpportunityLead, leadNameForAccess } from "@/lib/opportunity-lead";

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
 * Part 2a: a protected file (every pricing document) shows a lock and
 * no link to those who may not open it, and is never shared. Part 2b:
 * leads, the pricing role and admins Protect a companion document, name
 * who else opens it, and Unprotect it with a reason.
 */
export async function OpportunityAttachmentsPanel({ opportunityId }: { opportunityId: string }) {
  // The tenant comes from the gate, not a prop (BL-TENANT-AUDIT).
  const { organizationId, user } = await requireCurrentOrg();
  const [files, requests, isLead] = await Promise.all([
    safeQuery(() => listOpportunityAttachments({ organizationId, opportunityId, viewer: user }), [], { tag: "opportunity.attachments" }),
    safeQuery(() => listOpenShareRequests({ organizationId, opportunityId }), [] as OpenShareRequest[], { tag: "opportunity.share-requests" }),
    safeQuery(() => isOpportunityLead({ organizationId, opportunityId, user }), false, { tag: "opportunity.lead" }),
  ]);
  const pendingFor = (f: OpportunityAttachment): PendingShareRequest | null => {
    const r = requests.find((q) => q.fileKind === f.kind && q.fileId === f.id);
    return r ? { id: r.id, requestedByName: r.requestedByName, note: r.note, mine: r.requestedByUserId === user.id } : null;
  };
  const askName = files.some((f) => f.locked) ? await safeQuery(() => leadNameForAccess({ organizationId, opportunityId }), "", { tag: "opportunity.lead-name" }) : "";
  const manages = mayManageProtection({ role: user.role, isSuperadmin: user.isSuperadmin, isLead });
  const protectable = manages ? files.filter((f) => f.kind === "document" && (f.protected || mayBeProtected(f.documentType))) : [];
  const [team, named] = protectable.length
    ? await Promise.all([
        safeQuery(() => protectionTeam(organizationId), [] as TeamPerson[], { tag: "opportunity.protect-team" }),
        safeQuery(() => namedOnFiles(organizationId, protectable.filter((f) => f.protected).map((f) => f.id)), new Map<string, string[]>(), { tag: "opportunity.protect-named" }),
      ])
    : [[] as TeamPerson[], new Map<string, string[]>()];
  const protectFor = (f: OpportunityAttachment): ProtectProps | null =>
    protectable.includes(f) ? { team, named: named.get(f.id) ?? [] } : null;
  const access = { canTick: isLead || mayTickShare(user.role), isLead, askName };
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
              <AttachmentRow key={`${f.kind}-${f.id}`} opportunityId={opportunityId} file={f} pending={pendingFor(f)} protect={protectFor(f)} {...access} />
            ))}
          </ul>
          {rest.length ? (
            <details className="mt-1">
              <summary className="cursor-pointer py-2 font-mono text-[11px] uppercase tracking-widest text-accent">Show {rest.length} more</summary>
              <ul className="divide-y divide-layer/10">
                {rest.map((f) => (
                  <AttachmentRow key={`${f.kind}-${f.id}`} opportunityId={opportunityId} file={f} pending={pendingFor(f)} protect={protectFor(f)} {...access} />
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </Panel>
  );
}

type ProtectProps = { team: TeamPerson[]; named: string[] };

function AttachmentRow({
  opportunityId,
  file,
  pending,
  protect,
  canTick,
  isLead,
  askName,
}: {
  opportunityId: string;
  file: OpportunityAttachment;
  pending: PendingShareRequest | null;
  protect: ProtectProps | null;
  canTick: boolean;
  isLead: boolean;
  askName: string;
}) {
  const href = `/api/opportunities/${opportunityId}/attachments/${file.kind}/${file.id}`;
  const opens = OPENS.test(file.fileName);
  const detail = [file.amendmentNumber ? `Amendment ${file.amendmentNumber}` : null, file.kind === "document" ? "Companion file" : null, file.origin, file.fileSize ? formatBytes(file.fileSize) : null, file.addedAt.toISOString().slice(0, 10)]
    .filter(Boolean)
    .join(" · ");
  if (file.locked) {
    // BL-FILE-ACCESS part 2a — name, size and a lock; no link.
    return (
      <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 first:pt-0">
        <span className="min-w-0 break-words font-body text-[13px] font-medium text-muted">
          <LockIcon /> {file.fileName}
        </span>
        <span className="flex flex-wrap items-baseline gap-x-3 font-mono text-[11px] text-subtle">
          <span>{detail}</span>
          <span className="text-brass">Protected. Ask {askName || "a team lead"} for access</span>
        </span>
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 first:pt-0">
      <a
        href={href}
        {...(opens ? { target: "_blank", rel: "noopener noreferrer" } : { download: file.fileName })}
        className="min-w-0 break-words font-body text-[13px] font-medium text-text underline decoration-layer/30 underline-offset-2 hover:text-accent hover:decoration-accent"
      >
        {file.protected ? (
          <>
            <LockIcon />{" "}
          </>
        ) : null}
        {file.fileName}
      </a>
      <span className="flex flex-wrap items-baseline gap-x-3 font-mono text-[11px] text-subtle">
        <span>
          {detail} · {opens ? "Opens in a new tab" : "Downloads"}
        </span>
        {file.protected ? (
          <span title="Protected files are never shared with partners">Protected · not shared with partners</span>
        ) : (
          <AttachmentShareToggle opportunityId={opportunityId} kind={file.kind} fileId={file.id} shared={file.shared} canTick={canTick} isLead={isLead} pending={pending} />
        )}
        {protect ? <AttachmentProtectMenu opportunityId={opportunityId} fileId={file.id} fileName={file.fileName} isProtected={file.protected} named={protect.named} team={protect.team} /> : null}
      </span>
    </li>
  );
}

function LockIcon() {
  return (
    <svg aria-label="Protected" role="img" viewBox="0 0 16 16" className="inline-block h-3 w-3 align-[-1px]" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="7" width="10" height="7" rx="1" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}
