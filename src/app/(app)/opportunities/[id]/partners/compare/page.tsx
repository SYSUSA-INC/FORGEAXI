import Link from "next/link";
import { notFound } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { loadCapabilityMatrix, loadOwnedOpportunity } from "@/lib/capability-matrix-build";
import { listPartnerAnswerSheets } from "@/lib/capture-store";
import { compareMatrix } from "@/lib/partner-compare-logic";
import { RatePanel } from "./RatePanel";

export const dynamic = "force-dynamic";

/**
 * BL-NAV-LIFECYCLE phase 3c-2 (C-6, C-7) — Compare. BL-STAB-13d: the
 * answers are read in one place, the capability matrix, which has a
 * column per partner; this page says how many gaps each partner closes,
 * links to that table filtered to the gaps, and keeps FORGE AI's rating
 * of the partners.
 */
export default async function ComparePartnersPage({ params }: { params: { id: string } }) {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const [opp, matrix, partners] = await Promise.all([loadOwnedOpportunity(params.id, organizationId), loadCapabilityMatrix(params.id, organizationId), listPartnerAnswerSheets(organizationId, params.id)]);
  if (!opp) notFound();
  const questions = matrix?.questions ?? [];
  const cmp = compareMatrix(questions, matrix?.answers ?? {}, partners);
  const submitted = new Map(partners.map((p) => [p.id, p.answeredAt !== null]));
  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Compare partners"
        eyebrow={`${questions.length} required capabilities · ${cmp.gaps} gaps · ${partners.length} ${partners.length === 1 ? "partner" : "partners"} with answers`}
        actions={
          <Link href={`/opportunities/${params.id}/partners`} className="font-mono text-[11px] uppercase tracking-label text-cobalt hover:underline">
            ← Partners
          </Link>
        }
      >
        {questions.length === 0 ? (
          <p className="font-body text-[13px] leading-[1.5] text-muted">Build the capability matrix under Evaluate first.</p>
        ) : partners.length === 0 ? (
          <p className="font-body text-[13px] leading-[1.5] text-muted">
            No partner has an answer yet. Invite partners from the Partners tab, or enter a partner&apos;s answers for it on the{" "}
            <Link href={`/opportunities/${params.id}/capability`} className="text-accent hover:underline">
              capability matrix
            </Link>
            .
          </p>
        ) : (
          <>
            <p className="mb-3 font-body text-[13px] leading-[1.5] text-muted">
              Your answers and each partner&apos;s now sit side by side in one table, the capability matrix. A gap is a required capability you answered No or Partial; a partner closes it when it covers more than you do (Yes, or a Partial with a higher share).
            </p>
            <ul className="mb-3 flex flex-col divide-y divide-layer/10">
              {cmp.partners.map((p) => (
                <li key={p.id} className="flex flex-wrap items-baseline gap-x-3 py-1.5 font-body text-[13px] text-text">
                  <span className="min-w-[12rem] flex-1">{p.name}</span>
                  <span className="font-mono text-[11px] text-muted">
                    {p.answered}/{questions.length} answered · closes {p.closed} of {cmp.gaps} gaps
                    {p.named > 0 ? ` · named by you on ${p.named}` : ""}
                    {submitted.get(p.id) ? "" : " · not submitted by the partner"}
                  </span>
                </li>
              ))}
            </ul>
            <Link href={`/opportunities/${params.id}/capability?show=gaps`} className="aur-btn aur-btn-primary">
              Open the capability matrix: gaps only
            </Link>
          </>
        )}
      </Panel>
      {partners.length > 0 && questions.length > 0 ? <RatePanel opportunityId={params.id} partnerCount={partners.length} /> : null}
    </div>
  );
}
