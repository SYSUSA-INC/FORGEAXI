"use server";

import { and, asc, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  memberships,
  opportunities,
  proposalSections,
  proposalSectionSnapshots,
  proposalTemplates,
  proposals,
  solicitations,
  users,
  type ProposalSectionKind,
  type ProposalSectionStatus,
  type ProposalStage,
  type TemplateSectionSeed,
  type TipTapDoc,
} from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { recordAudit } from "@/lib/audit-log";
import { autoMapAndApply } from "@/lib/compliance-automap";
import { seedComplianceItemsFromRequirements } from "@/lib/compliance-seed";
import { dispatchTriggerEvent } from "@/lib/notification-dispatcher";
import { sectionAssignedMessage } from "@/lib/section-plan-logic";
import {
  enforceQuota,
  ensureFeature,
  FeatureGateError,
  QuotaExceededError,
  refundQuota,
} from "@/lib/subscription-gates";
import { bootstrapProposal } from "@/lib/proposal-bootstrap";
import { DEFAULT_SECTIONS, countWords } from "@/lib/proposal-types";
import {
  EMPTY_DOC,
  countWords as countTipTapWords,
  hasPendingTrackedChanges,
  projectToPlain,
  validateDoc,
} from "@/lib/tiptap-doc";
import { getDefaultTemplate } from "@/lib/template-defaults";
import { noteFrozenChange } from "@/lib/plan-freeze-store";
import { runInBackground } from "@/lib/background";
import { log } from "@/lib/log";

async function ownsProposal(id: string, organizationId: string) {
  const [row] = await db
    .select({ id: proposals.id })
    .from(proposals)
    .where(and(eq(proposals.id, id), eq(proposals.organizationId, organizationId)))
    .limit(1);
  return !!row;
}

async function ownsOpportunity(id: string, organizationId: string) {
  const [row] = await db
    .select({ id: opportunities.id })
    .from(opportunities)
    .where(
      and(
        eq(opportunities.id, id),
        eq(opportunities.organizationId, organizationId),
      ),
    )
    .limit(1);
  return !!row;
}

export async function listOpportunitiesForProposal() {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const rows = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      agency: opportunities.agency,
      solicitationNumber: opportunities.solicitationNumber,
      stage: opportunities.stage,
    })
    .from(opportunities)
    .where(eq(opportunities.organizationId, organizationId))
    .orderBy(desc(opportunities.updatedAt));

  // BL-AIP-5b — which opportunities have a parsed solicitation with
  // instructions to offerors, so the form can offer the Section L
  // bootstrap. One query, not one per opportunity.
  const withInstructions = await db
    .select({ opportunityId: solicitations.opportunityId })
    .from(solicitations)
    .where(
      and(
        eq(solicitations.organizationId, organizationId),
        eq(solicitations.parseStatus, "parsed"),
        sql`(length(${solicitations.sectionLSummary}) > 0 OR length(${solicitations.rawText}) > 2000)`,
      ),
    );
  const hasSectionL = new Set(withInstructions.map((r) => r.opportunityId).filter(Boolean));
  return rows.map((r) => ({ ...r, hasSectionL: hasSectionL.has(r.id) }));
}

export async function listProposalTeamCandidates() {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        eq(memberships.organizationId, organizationId),
        eq(memberships.status, "active"),
      ),
    )
    .orderBy(asc(users.name), asc(users.email));
}

export type CreateProposalResult =
  | {
      ok: true;
      id: string;
      /** BL-AIP-5b — outcome of the Section L bootstrap when requested. */
      bootstrap?: { applied: boolean; sections?: number; error?: string };
    }
  | { ok: false; error: string };

export async function createProposalAction(input: {
  opportunityId: string;
  title?: string;
  templateId?: string | null;
  proposalManagerUserId?: string | null;
  captureManagerUserId?: string | null;
  pricingLeadUserId?: string | null;
  /** BL-AIP-5b — build the outline from the solicitation's Section L. */
  bootstrapFromSolicitation?: boolean;
}): Promise<CreateProposalResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  if (!input.opportunityId) {
    return { ok: false, error: "Pick an opportunity." };
  }
  if (!(await ownsOpportunity(input.opportunityId, organizationId))) {
    return { ok: false, error: "Opportunity not found." };
  }

  // BL-16 Phase B-3b — bump the monthly proposal counter. Throws
  // QuotaExceededError when over limit; surfaced via the existing
  // result shape.
  try {
    await enforceQuota(organizationId, "proposalsPerMonth");
  } catch (err) {
    if (err instanceof QuotaExceededError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  const [opp] = await db
    .select({ title: opportunities.title })
    .from(opportunities)
    .where(eq(opportunities.id, input.opportunityId))
    .limit(1);

  const title = (input.title?.trim() || opp?.title || "Untitled proposal").slice(
    0,
    256,
  );

  // Resolve the template the user picked, or fall back to the org's default,
  // or fall back to the built-in DEFAULT_SECTIONS list.
  let templateId: string | null = input.templateId ?? null;
  let seedSections: { kind: ProposalSectionKind; title: string; ordering: number; pageLimit?: number | null }[] =
    DEFAULT_SECTIONS.map((s) => ({ ...s, pageLimit: null }));

  try {
    if (templateId) {
      const [t] = await db
        .select({
          id: proposalTemplates.id,
          sectionSeed: proposalTemplates.sectionSeed,
        })
        .from(proposalTemplates)
        .where(
          and(
            eq(proposalTemplates.id, templateId),
            eq(proposalTemplates.organizationId, organizationId),
          ),
        )
        .limit(1);
      if (t) {
        seedSections = (t.sectionSeed as TemplateSectionSeed[] | null) ?? seedSections;
      } else {
        templateId = null; // ignore stale id
      }
    } else {
      // Fall back to org default if one is set.
      const fallback = await getDefaultTemplate(organizationId);
      if (fallback) {
        templateId = fallback.id;
        seedSections =
          (fallback.sectionSeed as TemplateSectionSeed[] | null) ?? seedSections;
      }
    }
  } catch (err) {
    log.warn("[createProposalAction]", "template lookup failed", { error: err });
    templateId = null;
  }

  // BL-16 Phase B-3d — track whether the proposal row was actually
  // inserted; if a downstream step (sections insert / audit / dispatch)
  // fails, the proposal still exists in the DB so we keep the slot.
  // Only refund when the proposal itself was never created.
  let proposalCreated = false;
  try {
    const [row] = await db
      .insert(proposals)
      .values({
        organizationId,
        opportunityId: input.opportunityId,
        templateId,
        title,
        proposalManagerUserId: input.proposalManagerUserId ?? actor.id,
        captureManagerUserId: input.captureManagerUserId ?? null,
        pricingLeadUserId: input.pricingLeadUserId ?? null,
        createdByUserId: actor.id,
      })
      .returning({ id: proposals.id });
    if (!row) {
      await refundQuota(organizationId, "proposalsPerMonth");
      return { ok: false, error: "Could not create proposal." };
    }
    proposalCreated = true;

    await db.insert(proposalSections).values(
      seedSections.map((s) => ({
        proposalId: row.id,
        kind: s.kind,
        title: s.title,
        ordering: s.ordering,
        pageLimit: s.pageLimit ?? null,
      })),
    );

    // BL-AIP-5b — replace the template's outline with the one Section L
    // asks for (sections, page caps, briefs, due date, proposed themes).
    // Runs before the compliance auto-map so rows map to the final
    // sections. Gated and quota-metered like any draft; a failure keeps
    // the template and reports why.
    let bootstrap: { applied: boolean; sections?: number; error?: string } | undefined;
    if (input.bootstrapFromSolicitation) {
      // BL-AI-COST part 2 — a refusal by a monthly limit at the gateway
      // comes after the request was counted, so it is given back.
      let reserved = false;
      try {
        await ensureFeature(organizationId, "aiAutoDraft");
        await enforceQuota(organizationId, "aiRequestsPerMonth");
        reserved = true;
        const built = await bootstrapProposal({
          organizationId,
          proposalId: row.id,
          mode: "create",
          actor: { userId: actor.id, email: actor.email },
        });
        if (built.ok) {
          bootstrap = { applied: true, sections: built.record.sections.length };
        } else {
          await refundQuota(organizationId, "aiRequestsPerMonth");
          bootstrap = { applied: false, error: built.error };
        }
      } catch (err) {
        if (err instanceof FeatureGateError || err instanceof QuotaExceededError) {
          if (reserved) await refundQuota(organizationId, "aiRequestsPerMonth");
          bootstrap = { applied: false, error: err.message };
        } else {
          await refundQuota(organizationId, "aiRequestsPerMonth");
          log.warn("[createProposalAction]", "bootstrap failed", { error: err });
          bootstrap = { applied: false, error: "The outline could not be built; the template was used." };
        }
      }
    }

    // BL-AIP-5 — requirements-first: the matrix starts as the
    // solicitation's extracted requirements, and the rows are mapped to
    // the seeded sections in the background (high-confidence only,
    // feature- and quota-gated, audited as an automatic apply). Nothing
    // here can fail the proposal.
    let seededItems = 0;
    try {
      const seeded = await seedComplianceItemsFromRequirements({
        organizationId,
        proposalId: row.id,
        actor: { id: actor.id, email: actor.email },
      });
      if (seeded.ok) seededItems = seeded.inserted;
      if (seeded.ok && seeded.inserted > 0) {
        const proposalId = row.id;
        runInBackground("[createProposalAction] compliance auto-map", async () => {
          try {
            await ensureFeature(organizationId, "complianceMatrix");
            await enforceQuota(organizationId, "aiRequestsPerMonth");
          } catch (err) {
            if (err instanceof FeatureGateError || err instanceof QuotaExceededError) return;
            throw err;
          }
          const mapped = await autoMapAndApply({
            organizationId,
            proposalId,
            actor: { id: actor.id, email: actor.email },
            minConfidence: "high",
          });
          if (!mapped.ok) {
            await refundQuota(organizationId, "aiRequestsPerMonth");
            log.warn("[createProposalAction]", "auto-map skipped", { error: mapped.error });
          }
        });
      }
    } catch (err) {
      log.warn("[createProposalAction]", "compliance seed failed", { error: err });
    }

    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "proposal.create",
      resourceType: "proposal",
      resourceId: row.id,
      metadata: {
        title: input.title,
        opportunityId: input.opportunityId,
        sectionCount: bootstrap?.applied ? bootstrap.sections : seedSections.length,
        seededComplianceItems: seededItems,
        ...(bootstrap ? { bootstrap } : {}),
      },
    });

    // BL-13 — fire the rules engine.
    await dispatchTriggerEvent({
      organizationId,
      kind: "proposal_created",
      payload: {
        proposalId: row.id,
        opportunityId: input.opportunityId,
        title,
      },
      subject: `Proposal created: ${title}`,
      linkPath: `/proposals/${row.id}`,
      proposalId: row.id,
      actorUserId: actor.id,
    });

    revalidatePath("/proposals");
    revalidatePath("/");
    return { ok: true, id: row.id, ...(bootstrap ? { bootstrap } : {}) };
  } catch (err) {
    // BL-16 Phase B-3d — refund only if the proposal row itself never
    // landed. If a downstream insert/audit failed, the proposal exists
    // and the slot was legitimately consumed.
    if (!proposalCreated) {
      await refundQuota(organizationId, "proposalsPerMonth");
    }
    log.error("[createProposalAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Create failed.",
    };
  }
}

export async function updateProposalAction(
  id: string,
  input: {
    title?: string;
    proposalManagerUserId?: string | null;
    captureManagerUserId?: string | null;
    pricingLeadUserId?: string | null;
    notes?: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsProposal(id, organizationId))) {
    return { ok: false, error: "Proposal not found." };
  }

  try {
    await db
      .update(proposals)
      .set({
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.proposalManagerUserId !== undefined
          ? { proposalManagerUserId: input.proposalManagerUserId || null }
          : {}),
        ...(input.captureManagerUserId !== undefined
          ? { captureManagerUserId: input.captureManagerUserId || null }
          : {}),
        ...(input.pricingLeadUserId !== undefined
          ? { pricingLeadUserId: input.pricingLeadUserId || null }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(proposals.id, id), eq(proposals.organizationId, organizationId)));
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "proposal.update",
      resourceType: "proposal",
      resourceId: id,
      metadata: {
        fields: Object.keys(input),
      },
    });
    revalidatePath(`/proposals/${id}`);
    return { ok: true };
  } catch (err) {
    log.error("[updateProposalAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Update failed.",
    };
  }
}

// ────────────────────────────────────────────────────────────────────
// BL-FB-GEN-THEMES — win themes
// ────────────────────────────────────────────────────────────────────

const MAX_THEMES = 3;
const MAX_THEME_TITLE_LEN = 80;
const MAX_THEME_STATEMENT_LEN = 360;

export async function updateWinThemesAction(
  id: string,
  themes: { title: string; statement: string }[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsProposal(id, organizationId))) {
    return { ok: false, error: "Proposal not found." };
  }

  // Clean + cap. Empty rows are dropped so the operator can stage a
  // theme by leaving statement blank without persisting noise.
  const cleaned = themes
    .map((t) => ({
      title: (t.title ?? "").trim().slice(0, MAX_THEME_TITLE_LEN),
      statement: (t.statement ?? "").trim().slice(0, MAX_THEME_STATEMENT_LEN),
    }))
    .filter((t) => t.title.length > 0 || t.statement.length > 0)
    .slice(0, MAX_THEMES);

  // Refuse half-filled themes — a theme without a statement is just
  // a label, and the AI prompt expects both.
  for (const t of cleaned) {
    if (!t.title) {
      return { ok: false, error: "Every theme needs a title." };
    }
    if (!t.statement) {
      return {
        ok: false,
        error: `Theme "${t.title}" is missing its statement.`,
      };
    }
  }

  try {
    await db
      .update(proposals)
      .set({ winThemes: cleaned, updatedAt: new Date() })
      .where(
        and(eq(proposals.id, id), eq(proposals.organizationId, organizationId)),
      );
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "proposal.win_themes.update",
      resourceType: "proposal",
      resourceId: id,
      metadata: { themeCount: cleaned.length },
    });
    revalidatePath(`/proposals/${id}`);
    return { ok: true };
  } catch (err) {
    log.error("[updateWinThemesAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Save failed.",
    };
  }
}

export async function advanceProposalStageAction(
  id: string,
  nextStage: ProposalStage,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsProposal(id, organizationId))) {
    return { ok: false, error: "Proposal not found." };
  }
  // BL-NAV-LIFECYCLE 6a — a submission is recorded on the opportunity's
  // Deliver tab (sign-off gate, the file, who and when), which sets this
  // stage itself. A bare stage click no longer marks a proposal submitted.
  if (nextStage === "submitted") {
    return { ok: false, error: "Record the submission on the opportunity's Deliver tab: it marks the proposal submitted." };
  }
  try {
    const [before] = await db
      .select({ stage: proposals.stage })
      .from(proposals)
      .where(and(eq(proposals.id, id), eq(proposals.organizationId, organizationId)))
      .limit(1);

    await db
      .update(proposals)
      .set({ stage: nextStage, updatedAt: new Date() })
      .where(and(eq(proposals.id, id), eq(proposals.organizationId, organizationId)));
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "proposal.advance_stage",
      resourceType: "proposal",
      resourceId: id,
      metadata: { fromStage: before?.stage ?? "unknown", toStage: nextStage },
    });

    // BL-AIP-3 — `proposal_advanced` was a selectable trigger kind that
    // nothing ever emitted. Fire it here so rules on it actually work.
    // Best-effort: a dispatcher failure must not undo the stage change.
    try {
      await dispatchTriggerEvent({
        organizationId,
        kind: "proposal_advanced",
        payload: {
          proposalId: id,
          stage: nextStage,
          fromStage: before?.stage ?? null,
        },
        subject: `Proposal advanced to ${nextStage}`,
        linkPath: `/proposals/${id}`,
        proposalId: id,
        actorUserId: actor.id,
      });
    } catch (err) {
      log.warn("[advanceProposalStage]", "proposal_advanced dispatch failed", {
        error: err,
      });
    }

    revalidatePath(`/proposals/${id}`);
    revalidatePath("/proposals");
    revalidatePath("/");

    // The harvest into the corpus (Phase 10f) starts when the submission
    // is recorded: `recordSubmission` in src/lib/deliver-store.ts.
    return { ok: true };
  } catch (err) {
    log.error("[advanceProposalStageAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Stage change failed.",
    };
  }
}

/**
 * BL-AIP-5b — build (or rebuild) the outline from Section L on an
 * existing proposal. Written sections are never removed; empty sections
 * the instructions do not ask for are dropped; matching sections take
 * the page cap and brief; themes and the due date are set only when
 * empty. Gated and metered like a draft.
 */
export async function bootstrapProposalAction(
  proposalId: string,
): Promise<
  | { ok: true; sections: number; inserted: number; updated: number; removed: number; kept: number; themesSeeded: boolean; dueDateSet: boolean }
  | { ok: false; error: string }
> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsProposal(proposalId, organizationId))) {
    return { ok: false, error: "Proposal not found." };
  }
  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    await enforceQuota(organizationId, "aiRequestsPerMonth");
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }
  try {
    const built = await bootstrapProposal({
      organizationId,
      proposalId,
      mode: "rebuild",
      actor: { userId: actor.id, email: actor.email },
    });
    if (!built.ok) {
      await refundQuota(organizationId, "aiRequestsPerMonth");
      return built;
    }
    revalidatePath(`/proposals/${proposalId}`);
    revalidatePath(`/proposals/${proposalId}/sections`);
    const a = built.record.applied;
    return {
      ok: true,
      sections: built.record.sections.length,
      inserted: a.sectionsInserted,
      updated: a.sectionsUpdated,
      removed: a.sectionsRemoved,
      kept: a.sectionsKept,
      themesSeeded: a.themesSeeded,
      dueDateSet: a.dueDateSet,
    };
  } catch (err) {
    await refundQuota(organizationId, "aiRequestsPerMonth");
    log.error("[bootstrapProposalAction]", "error", { error: err });
    return { ok: false, error: err instanceof Error ? err.message : "Outline build failed." };
  }
}

export async function deleteProposalAction(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsProposal(id, organizationId))) {
    return { ok: false, error: "Proposal not found." };
  }
  await db
    .delete(proposals)
    .where(and(eq(proposals.id, id), eq(proposals.organizationId, organizationId)));
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "proposal.delete",
    resourceType: "proposal",
    resourceId: id,
  });
  revalidatePath("/proposals");
  revalidatePath("/");
  return { ok: true };
}

export async function saveSectionAction(input: {
  proposalId: string;
  sectionId: string;
  title?: string;
  content?: string;
  bodyDoc?: import("@/db/schema").TipTapDoc;
  status?: ProposalSectionStatus;
  pageLimit?: number | null;
  authorUserId?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsProposal(input.proposalId, organizationId))) {
    return { ok: false, error: "Proposal not found." };
  }

  try {
    // BL-9 Slice 5b — when status crosses a meaningful milestone we
    // snapshot the body_doc as it stood BEFORE the transition so each
    // stage has a recoverable checkpoint. Read the prior state up-front
    // to avoid a race with the UPDATE below.
    let snapshotBody: TipTapDoc | null = null;
    let snapshotStage: ProposalSectionStatus | null = null;
    let snapshotWordCount = 0;
    // BL-AIP-3 — the same prior read also tells us whether the author
    // is changing hands, so the assignment notification fires only on
    // a real hand-off (not on every save that echoes the same author).
    let prior:
      | {
          status: ProposalSectionStatus;
          bodyDoc: TipTapDoc;
          wordCount: number;
          authorUserId: string | null;
          title: string;
          dueDate: string | null;
        }
      | undefined;
    if (input.status !== undefined || input.authorUserId !== undefined) {
      [prior] = await db
        .select({
          status: proposalSections.status,
          bodyDoc: proposalSections.bodyDoc,
          wordCount: proposalSections.wordCount,
          authorUserId: proposalSections.authorUserId,
          title: proposalSections.title,
          dueDate: proposalSections.dueDate,
        })
        .from(proposalSections)
        .where(
          and(
            eq(proposalSections.id, input.sectionId),
            eq(proposalSections.proposalId, input.proposalId),
          ),
        )
        .limit(1);
      if (
        input.status !== undefined &&
        prior &&
        prior.status !== input.status
      ) {
        snapshotBody = prior.bodyDoc;
        snapshotStage = prior.status;
        snapshotWordCount = prior.wordCount;
      }
    }

    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (input.title !== undefined) update.title = input.title.trim();
    if (input.bodyDoc !== undefined) {
      const validated = validateDoc(input.bodyDoc) ?? EMPTY_DOC;
      const projected = projectToPlain(validated);
      update.bodyDoc = validated;
      update.content = projected;
      update.wordCount = countTipTapWords(validated);
    } else if (input.content !== undefined) {
      update.content = input.content;
      update.wordCount = countWords(input.content);
    }
    if (input.status !== undefined) update.status = input.status;
    if (input.pageLimit !== undefined) update.pageLimit = input.pageLimit;
    if (input.authorUserId !== undefined)
      update.authorUserId = input.authorUserId || null;

    await db
      .update(proposalSections)
      .set(update)
      .where(
        and(
          eq(proposalSections.id, input.sectionId),
          eq(proposalSections.proposalId, input.proposalId),
        ),
      );

    // BL-AIP-3 — notify the newly-assigned author. Only when the author
    // actually changed to someone else (assigning yourself is silent).
    // Best-effort — never blocks the save.
    const newAuthor =
      input.authorUserId !== undefined ? input.authorUserId || null : null;
    if (
      newAuthor &&
      newAuthor !== (prior?.authorUserId ?? null) &&
      newAuthor !== actor.id
    ) {
      const sectionTitle =
        (input.title !== undefined ? input.title.trim() : prior?.title) ||
        "Untitled section";
      // BL-NAV-LIFECYCLE 4b-2 — the part's due date (set in Plan) rides along.
      const dueDate = prior?.dueDate ?? null;
      const msg = sectionAssignedMessage({ sectionTitle, byName: actor.name ?? actor.email ?? "", dueDate });
      try {
        await dispatchTriggerEvent({
          organizationId,
          kind: "proposal_section_assigned",
          payload: {
            proposalId: input.proposalId,
            sectionId: input.sectionId,
            sectionTitle,
            dueDate,
            mentionedUserIds: [newAuthor],
            assignedByUserId: actor.id,
          },
          subject: msg.subject,
          body: msg.body,
          linkPath: `/proposals/${input.proposalId}/sections`,
          proposalId: input.proposalId,
          actorUserId: actor.id,
        });
      } catch (err) {
        log.warn("[saveSectionAction]", "section-assigned dispatch failed", {
          error: err,
        });
      }
    }

    if (snapshotBody && snapshotStage && input.status) {
      // Best-effort: a failure here MUST NOT block the save itself.
      try {
        await db.insert(proposalSectionSnapshots).values({
          organizationId,
          proposalSectionId: input.sectionId,
          proposalId: input.proposalId,
          kind: "auto",
          label: `stage ${snapshotStage} → ${input.status}`,
          bodyDoc: snapshotBody,
          wordCount: snapshotWordCount,
          createdByUserId: actor.id,
          createdByNameSnapshot: actor.name ?? actor.email ?? "",
        });
      } catch (err) {
        log.warn("[saveSectionAction]", "auto-snapshot failed", { error: err });
      }
    }

    // BL-FB-SCAN-CONTINUOUS — flag the proposal as dirty so the next
    // overview-page load can fire a debounced re-scan. Only when the
    // save actually touched content (title alone doesn't move the
    // scan needle). Best-effort — failure here MUST NOT block the
    // save itself.
    if (
      input.bodyDoc !== undefined ||
      input.content !== undefined ||
      input.status !== undefined ||
      input.pageLimit !== undefined
    ) {
      try {
        const { markScanDirty } = await import("@/lib/proposal-scan-dirty");
        await markScanDirty(input.proposalId, organizationId);
      } catch (err) {
        log.warn("[saveSectionAction]", "markScanDirty failed", { error: err });
      }
    }

    // BL-11 — resolve any pending draft signal so we can measure how
    // much of the AI draft the user retained. Only when body content
    // actually changed. Best-effort — never blocks the save.
    if (input.bodyDoc !== undefined || input.content !== undefined) {
      const savedDoc = input.bodyDoc !== undefined ? validateDoc(input.bodyDoc) ?? EMPTY_DOC : null;
      const savedText = savedDoc ? projectToPlain(savedDoc) : (input.content ?? "");
      try {
        const { resolveDraftSignal } = await import("@/lib/draft-signal");
        await resolveDraftSignal({
          sectionId: input.sectionId,
          organizationId,
          savedText,
          savedHasPendingChanges: savedDoc ? hasPendingTrackedChanges(savedDoc) : false,
        });
      } catch (err) {
        log.warn("[saveSectionAction]", "resolveDraftSignal failed", { error: err });
      }
      // BL-FB-GEN-VOICE Slice 2 — the author's voice learns from what they
      // kept and rewrote; at most once an hour. Best-effort — never blocks
      // the save.
      try {
        const { refreshVoiceAfterSave } = await import("@/lib/voice");
        await refreshVoiceAfterSave({ organizationId, sectionId: input.sectionId, userId: actor.id, actor: { userId: actor.id, email: actor.email } });
      } catch (err) {
        log.warn("[saveSectionAction]", "voice refresh failed", { error: err });
      }
    }

    revalidatePath(`/proposals/${input.proposalId}/sections`);
    revalidatePath(`/proposals/${input.proposalId}`);
    return { ok: true };
  } catch (err) {
    log.error("[saveSectionAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Save failed.",
    };
  }
}

export async function addCustomSectionAction(input: {
  proposalId: string;
  kind: ProposalSectionKind;
  title: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsProposal(input.proposalId, organizationId))) {
    return { ok: false, error: "Proposal not found." };
  }
  if (!input.title.trim()) return { ok: false, error: "Title required." };

  const [maxOrder] = await db
    .select({ max: proposalSections.ordering })
    .from(proposalSections)
    .where(eq(proposalSections.proposalId, input.proposalId))
    .orderBy(desc(proposalSections.ordering))
    .limit(1);

  const [row] = await db
    .insert(proposalSections)
    .values({
      proposalId: input.proposalId,
      kind: input.kind,
      title: input.title.trim(),
      ordering: (maxOrder?.max ?? 0) + 1,
    })
    .returning({ id: proposalSections.id });

  await noteFrozenChange({ organizationId, proposalId: input.proposalId, userId: actor.id, change: { area: "outline", action: "added", label: input.title.trim() } });
  revalidatePath(`/proposals/${input.proposalId}/sections`);
  return { ok: true, id: row!.id };
}

export async function removeSectionAction(
  proposalId: string,
  sectionId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsProposal(proposalId, organizationId))) {
    return { ok: false, error: "Proposal not found." };
  }
  const [removed] = await db
    .delete(proposalSections)
    .where(
      and(
        eq(proposalSections.id, sectionId),
        eq(proposalSections.proposalId, proposalId),
      ),
    )
    .returning({ title: proposalSections.title });
  if (removed) await noteFrozenChange({ organizationId, proposalId, userId: actor.id, change: { area: "outline", action: "removed", label: removed.title } });
  revalidatePath(`/proposals/${proposalId}/sections`);
  return { ok: true };
}
