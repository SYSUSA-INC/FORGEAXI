import Link from "next/link";
import { notFound } from "next/navigation";
import { PartnerMatrixClient } from "@/app/partner/[token]/PartnerMatrixClient";
import { PARTNER_LINK_LIMITS } from "@/lib/access-request-logic";
import { requirePartnerOpportunity } from "@/lib/auth-helpers";
import { recordRead } from "@/lib/audit-log";
import { listOpportunityAttachments } from "@/lib/opportunity-attachments";
import { loadPartnerMatrixForPartner } from "@/lib/partner-invite-store";
import { countOpenPartnerLinks } from "@/lib/partner-request-links";
import { listPartnerPeople, loadPartnerOpportunity } from "@/lib/partner-workspace";
import { formatBytes } from "@/lib/upload-client-logic";
import { InviteColleague } from "./InviteColleague";

export const dynamic = "force-dynamic";

const OPENS = /\.(pdf|png|jpe?g|gif|webp)$/i;

/**
 * BL-ACCESS-REQUEST phase 3b (design §7.2) — one shared opportunity in the
 * Partner workspace: its title, agency, solicitation number and due date;
 * the partner company's own capability-matrix questions to answer; the
 * files the customer ticked "Shared with partners"; and the company's own
 * people on it. Nothing else of the opportunity, no other partner, and no
 * AI. The grant (not the address bar) names the partner company.
 */
export default async function PartnerOpportunityPage({ params }: { params: { opportunityId: string } }) {
  const { user, organizationId, partnerId } = await requirePartnerOpportunity(params.opportunityId);
  const scope = { organizationId, opportunityId: params.opportunityId, partnerId };
  const [header, matrix, files, people, openLinks] = await Promise.all([
    loadPartnerOpportunity(scope),
    loadPartnerMatrixForPartner(scope),
    listOpportunityAttachments({ organizationId, opportunityId: params.opportunityId, sharedOnly: true }),
    listPartnerPeople(scope),
    countOpenPartnerLinks({ ...scope, userId: user.id }),
  ]);
  if (!header) notFound();
  await recordRead({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "partner.opportunity.view",
    resourceType: "opportunity",
    resourceId: params.opportunityId,
    metadata: { partnerId },
  });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/partner-work" className="font-mono text-[11px] uppercase tracking-label text-accent hover:underline">
          ← All shared opportunities
        </Link>
        <h1 className="mt-3 font-display text-2xl font-semibold tracking-tight text-text">{header.title}</h1>
        <div className="mt-1 font-mono text-[12px] text-muted">
          {[header.agency, header.solicitationNumber, header.responseDueDate ? `Due ${header.responseDueDate.slice(0, 10)}` : "No due date yet"].filter(Boolean).join(" · ")}
        </div>
        <p className="mt-2 font-body text-[14px] text-muted">
          Shared with you by {header.organizationName}, as {header.companyName}.
        </p>
      </div>

      <section>
        <h2 className="font-mono text-[10px] uppercase tracking-label text-muted">Capability matrix</h2>
        {matrix && matrix.questions.length > 0 ? (
          <PartnerMatrixClient
            target={{ kind: "workspace", opportunityId: params.opportunityId }}
            view={{ ...matrix, state: matrix.submitted ? "submitted" : "open", expiresAt: null, contactName: user.name ?? "" }}
          />
        ) : (
          <p className="mt-2 font-body text-[14px] text-muted">{header.organizationName} has not asked any capability questions on this opportunity yet.</p>
        )}
      </section>

      <section>
        <h2 className="font-mono text-[10px] uppercase tracking-label text-muted">Shared documents</h2>
        {files.length === 0 ? (
          <p className="mt-2 font-body text-[14px] text-muted">No documents are shared with you on this opportunity yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-layer/10 border-y border-layer/10">
            {files.map((f) => {
              const opens = OPENS.test(f.fileName);
              return (
                <li key={`${f.kind}-${f.id}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
                  <a
                    href={`/api/partner-work/${params.opportunityId}/files/${f.kind}/${f.id}`}
                    {...(opens ? { target: "_blank", rel: "noopener noreferrer" } : { download: f.fileName })}
                    className="min-w-0 break-words font-body text-[14px] font-medium text-accent hover:underline"
                  >
                    {f.fileName}
                  </a>
                  <span className="font-mono text-[11px] text-subtle">
                    {[f.amendmentNumber ? `Amendment ${f.amendmentNumber}` : null, f.fileSize ? formatBytes(f.fileSize) : null, f.addedAt.toISOString().slice(0, 10), opens ? "Opens in a new tab" : "Downloads"].filter(Boolean).join(" · ")}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="font-mono text-[10px] uppercase tracking-label text-muted">Your people on this opportunity</h2>
        <ul className="mt-2 divide-y divide-layer/10 border-y border-layer/10">
          {people.map((p) => (
            <li key={p.email} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
              <span className="font-body text-[14px] text-text">{p.name || p.email}</span>
              <span className="font-mono text-[11px] text-subtle">{[p.name ? p.email : null, p.since ? `Since ${p.since.slice(0, 10)}` : null].filter(Boolean).join(" · ")}</span>
            </li>
          ))}
        </ul>
        <InviteColleague opportunityId={params.opportunityId} customerName={header.organizationName} open={openLinks} max={PARTNER_LINK_LIMITS.openPerOpportunity} />
      </section>
    </div>
  );
}
