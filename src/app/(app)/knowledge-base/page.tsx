import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { loadResourceJob } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import type { KnowledgeKind, KnowledgeOutcomeLabel } from "@/db/schema";
import { listKnowledgeEntriesAction } from "./actions";
import { EmbedMissingEntriesButton } from "./EmbedMissingEntriesButton";
import { KnowledgeBaseClient } from "./KnowledgeBaseClient";
import { RescoreEntriesButton } from "./RescoreEntriesButton";

export const dynamic = "force-dynamic";

const KINDS: { key: KnowledgeKind | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "capability", label: "Capability" },
  { key: "past_performance", label: "Past performance" },
  { key: "personnel", label: "Personnel" },
  { key: "boilerplate", label: "Boilerplate" },
];

const OUTCOME_OPTIONS: (KnowledgeOutcomeLabel | "all")[] = [
  "all",
  "won",
  "lost",
  "no_bid",
  "withdrawn",
  "none",
];

export default async function KnowledgeBasePage({
  searchParams,
}: {
  searchParams: { q?: string; kind?: string; outcome?: string };
}) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const embedJob = await loadResourceJob({ organizationId, userId: user.id, kind: "knowledge_embed_entries", resourceId: organizationId });

  const kind =
    (searchParams.kind as KnowledgeKind | "all" | undefined) ?? "all";
  const outcomeRaw = searchParams.outcome ?? "all";
  const outcome = (
    OUTCOME_OPTIONS.includes(outcomeRaw as KnowledgeOutcomeLabel | "all")
      ? outcomeRaw
      : "all"
  ) as KnowledgeOutcomeLabel | "all";
  const search = searchParams.q?.trim() ?? "";

  const all = await listKnowledgeEntriesAction({});
  const filtered = await listKnowledgeEntriesAction({ search, kind, outcome });

  const counts = {
    capability: all.filter((e) => e.kind === "capability").length,
    past_performance: all.filter((e) => e.kind === "past_performance").length,
    personnel: all.filter((e) => e.kind === "personnel").length,
    boilerplate: all.filter((e) => e.kind === "boilerplate").length,
  };

  return (
    <>
      <PageHeader
        eyebrow="Knowledge base · Corporate memory"
        title="Knowledge base"
        subtitle="Capabilities, past performance references, named personnel, and boilerplate text — searchable and tag-filtered. Used as grounding when the AI section drafter writes against your real assets."
        actions={
          <>
            <EmbedMissingEntriesButton organizationId={organizationId} initialJob={embedJob} />
            <RescoreEntriesButton />
            <Link
              href="/knowledge-base/import"
              className="aur-btn aur-btn-ghost"
              title="Drop old proposals, RFPs, contracts — anything historical — and let the Brain extract knowledge from them."
            >
              Import corpus
            </Link>
            <Link
              href="/knowledge-base/usaspending"
              className="aur-btn aur-btn-ghost"
              title="Pull federal contracts you've won from USAspending.gov as past-performance entries."
            >
              From USAspending
            </Link>
            <Link
              href="/knowledge-base/new"
              className="aur-btn aur-btn-primary"
            >
              + New entry
            </Link>
          </>
        }
        meta={[
          {
            label: "Total",
            value: String(all.length),
          },
          {
            label: "Capabilities",
            value: String(counts.capability),
          },
          {
            label: "Past performance",
            value: String(counts.past_performance),
          },
          {
            label: "Personnel",
            value: String(counts.personnel),
          },
        ]}
      />

      {all.length === 0 ? (
        <Panel title="Empty knowledge base">
          <p className="font-body text-[14px] leading-relaxed text-muted">
            Your knowledge base is empty. Add capabilities, past performance
            references, key personnel bios, and boilerplate text — these
            become grounding for the AI section drafter on every proposal.
          </p>
          <div className="mt-3">
            <Link
              href="/knowledge-base/new"
              className="aur-btn aur-btn-primary"
            >
              + Add your first entry
            </Link>
          </div>
        </Panel>
      ) : (
        <KnowledgeBaseClient
          entries={filtered}
          totalAcrossKinds={all.length}
          activeKind={kind}
          activeOutcome={outcome}
          search={search}
          kinds={KINDS}
        />
      )}
    </>
  );
}
