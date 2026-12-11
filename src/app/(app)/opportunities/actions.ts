"use server";

import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { isMarket, isStateCode } from "@/lib/opportunity-market";
import { db } from "@/db";
import {
  memberships,
  opportunities,
  users,
  type OpportunityStage,
  solicitations,
  opportunityActivities,
} from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { recordAudit } from "@/lib/audit-log";
import { log } from "@/lib/log";
import { isOpportunitySource, normalizeSourceUrl, samNoticeUrl, sourceUrlProblem } from "@/lib/opportunity-source";
import { notTeamMembers, teamMemberWhere } from "@/lib/team-members";

export type OpportunityInput = {
  title: string;
  agency?: string;
  office?: string;
  stage?: OpportunityStage;
  solicitationNumber?: string;
  noticeId?: string;
  valueLow?: string;
  valueHigh?: string;
  releaseDate?: string | null;
  responseDueDate?: string | null;
  awardDate?: string | null;
  naicsCode?: string;
  pscCode?: string;
  setAside?: string;
  contractType?: string;
  placeOfPerformance?: string;
  incumbent?: string;
  description?: string;
  pWin?: number;
  ownerUserId?: string | null;
  /** BL-WIN-MAP — left out, an update keeps what is there; '' clears it back to the guess. */
  market?: string;
  marketState?: string;
  /** BL-OPP-SOURCE — left out, an update keeps what is there. */
  source?: string;
  sourceUrl?: string;
};

/**
 * The source fields to write: only those given, checked. A SAM.gov
 * opportunity with no link takes its notice's page.
 */
function sourceFields(input: OpportunityInput): { source?: string; sourceUrl?: string } {
  const out: { source?: string; sourceUrl?: string } = {};
  if (input.source !== undefined && isOpportunitySource(input.source)) out.source = input.source;
  if (input.sourceUrl !== undefined) out.sourceUrl = normalizeSourceUrl(input.sourceUrl);
  if (out.source === "samgov" && out.sourceUrl === "") out.sourceUrl = samNoticeUrl(input.noticeId ?? "");
  return out;
}

/** BL-WIN-MAP — the market fields to write: only those given, checked against the lists. */
function marketFields(input: OpportunityInput): { market?: string; marketState?: string } {
  const out: { market?: string; marketState?: string } = {};
  if (input.market !== undefined) out.market = isMarket(input.market) ? input.market : "";
  if (input.marketState !== undefined) out.marketState = isStateCode(input.marketState) ? input.marketState : "";
  return out;
}

function parseDate(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function withoutStage<T extends { stage: unknown }>(row: T): Omit<T, "stage"> {
  const { stage: _stage, ...rest } = row;
  return rest;
}

/** A new opportunity starts at Identify or Evaluate (a Sources Sought, RFI or Special Notice); later stages are reached by Move and Decide (BL-STAB-14b item 4). */
function entryStage(stage: OpportunityStage | undefined): OpportunityStage {
  return stage === "sources_sought" ? "sources_sought" : "identified";
}

function toRow(input: OpportunityInput) {
  return {
    title: input.title.trim(),
    agency: input.agency?.trim() ?? "",
    office: input.office?.trim() ?? "",
    stage: entryStage(input.stage),
    solicitationNumber: input.solicitationNumber?.trim() ?? "",
    noticeId: input.noticeId?.trim() ?? "",
    valueLow: input.valueLow?.trim() ?? "",
    valueHigh: input.valueHigh?.trim() ?? "",
    releaseDate: parseDate(input.releaseDate ?? null),
    responseDueDate: parseDate(input.responseDueDate ?? null),
    awardDate: parseDate(input.awardDate ?? null),
    naicsCode: input.naicsCode?.trim() ?? "",
    pscCode: input.pscCode?.trim() ?? "",
    setAside: input.setAside?.trim() ?? "",
    contractType: input.contractType?.trim() ?? "",
    placeOfPerformance: input.placeOfPerformance?.trim() ?? "",
    incumbent: input.incumbent?.trim() ?? "",
    description: input.description?.trim() ?? "",
    pWin: typeof input.pWin === "number" ? Math.max(0, Math.min(100, Math.round(input.pWin))) : 0,
    ownerUserId: input.ownerUserId ?? null,
  };
}

export async function createOpportunityAction(
  input: OpportunityInput,
  /** BL-NAV-LIFECYCLE 1a — Create from a document: the solicitation it was read from, linked from birth. */
  from?: { solicitationId: string },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  if (!input.title?.trim()) {
    return { ok: false, error: "Title is required." };
  }
  const linkProblem = sourceUrlProblem(input.sourceUrl ?? "");
  if (linkProblem) return { ok: false, error: linkProblem };
  // BL-TENANT-AUDIT 2026-12 (C-4): the owner must be on this environment's team.
  const outsider = await notTeamMembers(organizationId, [input.ownerUserId]);
  if (outsider) return { ok: false, error: outsider };

  // The document must be this organization's, and not already an opportunity's.
  let source: { id: string; fileName: string } | null = null;
  if (from?.solicitationId) {
    const [sol] = await db
      .select({ id: solicitations.id, fileName: solicitations.fileName, opportunityId: solicitations.opportunityId })
      .from(solicitations)
      .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.id, from.solicitationId)))
      .limit(1);
    if (!sol) return { ok: false, error: "That document is not in this workspace." };
    if (sol.opportunityId) return { ok: false, error: "That document already belongs to an opportunity." };
    source = { id: sol.id, fileName: sol.fileName };
  }

  try {
    const [row] = await db
      .insert(opportunities)
      .values({
        ...toRow(input),
        source: source ? "document" : "manual",
        ...sourceFields(input),
        ...marketFields(input),
        organizationId,
        createdByUserId: actor.id,
      })
      .returning({ id: opportunities.id });
    if (!row) return { ok: false, error: "Could not create opportunity." };

    if (source) {
      // The document and any amendments already uploaded under it follow the new opportunity.
      await db
        .update(solicitations)
        .set({ opportunityId: row.id, updatedAt: new Date() })
        .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.id, source.id), isNull(solicitations.opportunityId)));
      await db
        .update(solicitations)
        .set({ opportunityId: row.id, updatedAt: new Date() })
        .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.parentSolicitationId, source.id), isNull(solicitations.opportunityId)));
      await db.insert(opportunityActivities).values({
        organizationId,
        opportunityId: row.id,
        userId: actor.id,
        kind: "note",
        title: "Created from a document",
        body: source.fileName ? `Created on Identify → Create from ${source.fileName}; the document is linked.` : "Created on Identify → Create from an uploaded document; the document is linked.",
      });
      revalidatePath("/pipeline/evaluate");
    }

    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "opportunity.create",
      resourceType: "opportunity",
      resourceId: row.id,
      metadata: { title: input.title, stage: entryStage(input.stage), from: source ? "document" : "hand", solicitationId: source?.id ?? null },
    });

    revalidatePath("/opportunities");
    revalidatePath("/");
    return { ok: true, id: row.id };
  } catch (err) {
    log.error("[createOpportunityAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Create failed.",
    };
  }
}

export async function updateOpportunityAction(
  id: string,
  input: OpportunityInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  if (!input.title?.trim()) {
    return { ok: false, error: "Title is required." };
  }
  const linkProblem = sourceUrlProblem(input.sourceUrl ?? "");
  if (linkProblem) return { ok: false, error: linkProblem };
  // BL-TENANT-AUDIT 2026-12 (C-4): the owner must be on this environment's team.
  const outsider = await notTeamMembers(organizationId, [input.ownerUserId]);
  if (outsider) return { ok: false, error: outsider };

  try {
    await db
      .update(opportunities)
      // BL-STAB-14b item 4 — editing never moves the stage: only the Pipeline's Move and Decide do.
      .set({ ...withoutStage(toRow(input)), ...sourceFields(input), ...marketFields(input), updatedAt: new Date() })
      .where(
        and(
          eq(opportunities.id, id),
          eq(opportunities.organizationId, organizationId),
        ),
      );
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "opportunity.update",
      resourceType: "opportunity",
      resourceId: id,
      metadata: { title: input.title },
    });
    revalidatePath("/opportunities");
    revalidatePath(`/opportunities/${id}`);
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    log.error("[updateOpportunityAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Update failed.",
    };
  }
}

export async function deleteOpportunityAction(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  try {
    await db
      .delete(opportunities)
      .where(
        and(
          eq(opportunities.id, id),
          eq(opportunities.organizationId, organizationId),
        ),
      );
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "opportunity.delete",
      resourceType: "opportunity",
      resourceId: id,
    });
    revalidatePath("/opportunities");
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    log.error("[deleteOpportunityAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Delete failed.",
    };
  }
}

export async function listOpportunityOwners(): Promise<
  { id: string; name: string | null; email: string }[]
> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        teamMemberWhere(organizationId),
      ),
    )
    .orderBy(asc(users.name), asc(users.email));
  void desc;
  return rows;
}
