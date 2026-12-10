import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { NewEntryForm } from "./NewEntryForm";

export const dynamic = "force-dynamic";

export default async function NewKnowledgeEntryPage({
  searchParams,
}: {
  searchParams?: { kind?: string };
}) {
  await requireAuth();
  await requireCurrentOrg();
  return (
    <>
      <PageHeader
        eyebrow="Knowledge base"
        title="New entry"
        subtitle="Capture a capability, a past-performance reference, a key person, or a chunk of boilerplate. Tag it so it shows up when you filter."
        actions={
          <Link href="/knowledge-base" className="aur-link">
            Back
          </Link>
        }
      />
      <Panel title="Entry">
        {/* BL-STAB-14b item 9b — Settings' "Add or import in the Knowledge base" opens past performance. */}
        <NewEntryForm initialKind={searchParams?.kind === "past_performance" ? "past_performance" : "capability"} />
      </Panel>
    </>
  );
}
