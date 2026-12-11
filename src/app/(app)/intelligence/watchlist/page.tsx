import { IntelTabs } from "@/components/intel/IntelTabs";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { listWatchlistRows } from "./actions";
import { WatchlistClient } from "./WatchlistClient";

export const dynamic = "force-dynamic";

export default async function WatchlistPage() {
  await requireAuth();
  await requireCurrentOrg();

  const enabled = process.env.AWARDS_INTEL_ENABLED === "1";

  if (!enabled) {
    return (
      <>
        <PageHeader
          eyebrow="Platform Intelligence · Market research"
          title="Watchlist"
          subtitle="Pinned awards and firms your team is tracking."
        />
        <IntelTabs group="market" />
        <Panel title="Preview feature" eyebrow="Disabled by default">
          <p className="font-mono text-[12px] text-muted">
            The watchlist is gated behind{" "}
            <code className="rounded bg-layer/5 px-1.5 py-0.5">
              AWARDS_INTEL_ENABLED
            </code>
            . Set it to <code className="rounded bg-layer/5 px-1.5 py-0.5">1</code>{" "}
            on the deployment to enable.
          </p>
        </Panel>
      </>
    );
  }

  const rows = await listWatchlistRows();

  return (
    <>
      <PageHeader
        eyebrow="Platform Intelligence · Market research"
        title="Watchlist"
        subtitle="Pinned awards and firms your team is tracking. Add notes; saved here, visible to your whole org."
      />
      <IntelTabs group="market" />
      <WatchlistClient rows={rows} />
    </>
  );
}
