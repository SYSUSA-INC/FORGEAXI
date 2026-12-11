import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { solicitations } from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/ui/PageHeader";
import { getAmendmentDiffAction } from "../../actions";
import { DiffView } from "./DiffView";

export const dynamic = "force-dynamic";

/**
 * BL-FB-SOL-AMEND-DIFF — diff page for a single amendment.
 *
 * URL: /solicitations/[id]/diff?base=<baseId>
 *
 * Without `?base`, an amendment is compared with the amendment issued
 * just before it (BL-STAB-4b), the first one with the base
 * solicitation. `?base` picks any earlier amendment or the base, which
 * the "Compare with" links offer.
 */
export default async function AmendmentDiffPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { base?: string };
}) {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  // Pre-flight: confirm the amendment exists in this org so we can
  // 404 cleanly instead of bubbling the action error.
  const [amendmentRow] = await db
    .select({
      id: solicitations.id,
      title: solicitations.title,
      amendmentNumber: solicitations.amendmentNumber,
      parentSolicitationId: solicitations.parentSolicitationId,
    })
    .from(solicitations)
    .where(
      and(
        eq(solicitations.id, params.id),
        eq(solicitations.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!amendmentRow) notFound();

  // If this solicitation isn't itself an amendment, send the operator
  // back to its detail page — there's nothing to diff against.
  if (!amendmentRow.parentSolicitationId && !searchParams.base) {
    redirect(`/solicitations/${params.id}`);
  }

  const res = await getAmendmentDiffAction(params.id, searchParams.base);

  return (
    <>
      <PageHeader
        eyebrow="What changed"
        title={
          amendmentRow.amendmentNumber
            ? `Amendment ${amendmentRow.amendmentNumber}`
            : amendmentRow.title || "Amendment"
        }
        subtitle={
          res.ok
            ? `What changed since ${res.base.label}`
            : "What changed since the amendment before it"
        }
        actions={
          <Link
            href={`/solicitations/${params.id}`}
            className="aur-link"
          >
            ← Back to solicitation
          </Link>
        }
      />

      {res.compareOptions && res.compareOptions.length > 1 ? (
        <nav
          aria-label="Compare with"
          className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted"
        >
          <span className="uppercase tracking-widest">Compare with</span>
          {res.compareOptions.map((o) => {
            const current = res.ok && res.base.id === o.id;
            const label =
              o.kind === "previous" ? `${o.label} (the one before)` : o.label;
            return current ? (
              <span key={o.id} aria-current="true" className="font-semibold text-text">
                {label}
              </span>
            ) : (
              <Link
                key={o.id}
                href={`/solicitations/${params.id}/diff?base=${o.id}`}
                className="aur-link"
              >
                {label}
              </Link>
            );
          })}
        </nav>
      ) : null}

      {res.ok && res.note ? (
        <p className="mb-3 font-mono text-[11px] text-brass">{res.note}</p>
      ) : null}

      {!res.ok ? (
        <div className="rounded-md border border-rose/40 bg-rose/10 px-4 py-3 font-mono text-[12px] text-rose">
          {res.error}
        </div>
      ) : (
        <DiffView
          baseLabel={res.base.label}
          amendmentLabel={res.amendment.label}
          diff={res.diff}
        />
      )}
    </>
  );
}
