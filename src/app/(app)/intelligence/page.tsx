import Link from "next/link";
import { IntelTabs } from "@/components/intel/IntelTabs";
import { PageHeader } from "@/components/ui/PageHeader";
import { loadResourceJob } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { getAIProviderStatus } from "@/lib/ai";
import { latestBrief, toStoredBrief } from "@/lib/briefs";
import { safeQuery } from "@/lib/schema-resilience";
import { PwinMoversPanel } from "../PwinMoversPanel";
import { PipelineBriefPanel } from "./PipelineBriefPanel";
import { ProviderStatusPanel } from "./ProviderStatusPanel";
import { OutcomeInsightsPanel } from "./OutcomeInsightsPanel";
import { SectionSignalsPanel } from "./SectionSignalsPanel";

export const dynamic = "force-dynamic";
// BL-STAB-15 part 2b — the pipeline brief runs in the background after the
// click returns, and a failed run once more: the function stays alive.
export const maxDuration = 300;

export default async function IntelligencePage() {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const providerStatus = getAIProviderStatus();
  // BL-AIP-7a — the last stored pipeline brief.
  const pipelineBrief = await safeQuery(
    () => latestBrief({ organizationId, kind: "pipeline" }),
    null,
    { tag: "intelligence.pipelineBrief" },
  );
  // BL-STAB-15 part 2b — a brief running in the background, or just settled.
  const briefJob = await safeQuery(() => loadResourceJob({ organizationId, userId: user.id, kind: "pipeline_brief", resourceId: organizationId }), null, { tag: "intelligence.briefJob" });

  return (
    <>
      <PageHeader
        eyebrow="Platform Intelligence · Insights"
        title="Insights"
        subtitle="Your pipeline at a glance: the AI's brief, the week's biggest win-chance moves, what your outcomes say, and the signals from your sections."
      />
      <IntelTabs group="insights" />

      <section className="mb-8 grid grid-cols-1 gap-4 xl:grid-cols-[2fr_1fr]">
        <PipelineBriefPanel organizationId={organizationId} initial={pipelineBrief ? toStoredBrief(pipelineBrief) : null} initialJob={briefJob} />
        <ProviderStatusPanel
          active={providerStatus.active}
          all={providerStatus.all}
        />
      </section>

      {/* BL-AIP-7b part ii — the week's biggest PWin moves, from the nightly snapshots. */}
      <PwinMoversPanel organizationId={organizationId} limit={10} eyebrowSuffix=" · nightly model snapshots" />

      <section className="mb-8">
        <div className="mb-3 flex items-center justify-end">
          <Link
            href="/intelligence/losses"
            className="aur-btn aur-btn-ghost"
          >
            Loss patterns →
          </Link>
        </div>
        <OutcomeInsightsPanel />
      </section>

      <section className="mb-8">
        <SectionSignalsPanel organizationId={organizationId} />
      </section>
    </>
  );
}
