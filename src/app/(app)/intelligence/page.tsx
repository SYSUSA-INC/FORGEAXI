import Link from "next/link";
import { Panel } from "@/components/ui/Panel";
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

const BD_LINKS = [
  {
    href: "/intelligence/awards",
    title: "Awards & recompetes",
    blurb: "Search federal awards by NAICS, agency, keyword. Surface recompetes.",
  },
  {
    href: "/intelligence/firms",
    title: "8(a) firms",
    blurb: "Active and recently graduated 8(a) participants — capture targets.",
  },
  {
    href: "/intelligence/watchlist",
    title: "Watchlist",
    blurb: "Pinned awards and firms your team is tracking.",
  },
  {
    href: "/intelligence/saved-searches",
    title: "Saved searches",
    blurb: "One-click re-run of past searches; share with the team.",
  },
];

export default async function IntelligencePage() {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const providerStatus = getAIProviderStatus();
  const bdEnabled = process.env.AWARDS_INTEL_ENABLED === "1";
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
      {bdEnabled ? (
        <section className="mb-8">
          <Panel title="BD intelligence" eyebrow="Capture intel — external data" dense>
            <ul className="grid grid-cols-1 gap-px bg-layer/5 md:grid-cols-2">
              {BD_LINKS.map((l) => (
                <li key={l.href} className="bg-bg/95">
                  <Link
                    href={l.href}
                    className="flex flex-col gap-1 px-5 py-3 transition-colors hover:bg-layer/[0.03]"
                  >
                    <span className="font-display text-[13px] text-text">
                      {l.title}
                    </span>
                    <span className="font-mono text-[11px] text-muted">
                      {l.blurb}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </section>
      ) : null}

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
            Cross-loss patterns →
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
