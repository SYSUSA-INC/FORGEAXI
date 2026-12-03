/**
 * BL-STAB-15 part 3b — a proposal's exports run as background jobs
 * (`docs/design/BL-STAB-15_BACKGROUND_AI.md` §5 group 1: "Your PDF is
 * ready — Download"). The click checked the compliance gate and audited
 * any override (`src/app/(app)/proposals/[id]/pdf/export-actions.ts`);
 * each handler renders, stores and records the file as the button did
 * (`src/lib/proposal-export.ts`) and links the ribbon to its download.
 */
import "server-only";

import type { BackgroundJob } from "@/db/schema";
import { jobActor, revalidate } from "@/lib/ai-jobs";
import { JobPermanentError } from "@/lib/jobs";
import { renderComplianceCrosswalk, renderProposalDocx, renderProposalDocxAsPdf, renderProposalPdf } from "@/lib/proposal-export";

type Settled = { message: string; href: string };

const kb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

async function who(job: BackgroundJob) {
  const actor = await jobActor(job);
  return { id: actor.userId, email: actor.email };
}

/** "Generate" / "Download as PDF": through the Word template when the click found one. */
export async function handleProposalPdf(job: BackgroundJob): Promise<Settled> {
  const user = await who(job);
  const proposalId = job.resourceId;
  if (job.payload?.viaDocx === true) {
    const res = await renderProposalDocxAsPdf(job.organizationId, user, proposalId);
    if (!res.ok) throw new JobPermanentError(res.error);
    revalidate([`/proposals/${proposalId}`]);
    return {
      message: res.stubbed
        ? `The PDF conversion is in stub mode (no CLOUDCONVERT_API_KEY), so this is the Word file — ${kb(res.byteSize)}.`
        : `${kb(res.byteSize)}, from your Word template.`,
      href: res.downloadUrl,
    };
  }
  const res = await renderProposalPdf(job.organizationId, user, proposalId);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate([`/proposals/${proposalId}`]);
  return {
    message: res.contentType === "application/pdf" ? `${kb(res.byteSize)}.` : `Stub mode: an HTML file, not a real PDF — ${kb(res.byteSize)}.`,
    href: res.downloadUrl,
  };
}

/** "Download as Word". */
export async function handleProposalDocx(job: BackgroundJob): Promise<Settled> {
  const res = await renderProposalDocx(job.organizationId, await who(job), job.resourceId);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate([`/proposals/${job.resourceId}`]);
  return { message: `${kb(res.byteSize)}.`, href: res.downloadUrl };
}

/** "Crosswalk PDF": never gated. */
export async function handleProposalCrosswalk(job: BackgroundJob): Promise<Settled> {
  const res = await renderComplianceCrosswalk(job.organizationId, await who(job), job.resourceId);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate([`/proposals/${job.resourceId}`]);
  return {
    message: res.contentType === "application/pdf" ? `${kb(res.byteSize)}.` : `Stub mode: an HTML file, not a real PDF — ${kb(res.byteSize)}.`,
    href: res.downloadUrl,
  };
}
