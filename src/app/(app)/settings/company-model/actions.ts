"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { organizationModels, organizationModelVersions } from "@/db/schema";
import { aiPrecheck, loadResourceJob, startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { recordAudit } from "@/lib/audit-log";
import { requireCurrentOrg, requireOrgAdmin } from "@/lib/auth-helpers";
import { keywordsNotSearched, sanitizeCompanyModelBody } from "@/lib/company-model";
import { COMPANY_MODEL_BUILDS_PER_HOUR } from "@/lib/company-model-build";
import { log } from "@/lib/log";
import { getScoutProfile, saveScoutProfile } from "@/lib/scout";
import { enforceRateLimit } from "@/lib/rate-limit";

/**
 * BL-COMPANY-MODEL phase 1a — build, edit, approve and discard the
 * company model. Org admins only (the design's decision 1). A draft
 * never counts: readers use the approved body, and only Approve writes
 * it, with a version row.
 */
type Result = { ok: true } | { ok: false; error: string };
const PAGE = "/settings/company-model";

async function loadRow(organizationId: string) {
  const [row] = await db.select().from(organizationModels).where(eq(organizationModels.organizationId, organizationId)).limit(1);
  return row ?? null;
}

/**
 * BL-STAB-15 part 5c — "Build the model" runs as a background job
 * (`company_model_build`, the work in `src/lib/company-model-build.ts`);
 * this checks the admin role, the plan and the 5-an-hour limit, and
 * returns as soon as the job is queued. A second click while it runs
 * joins the running job and does not count against the hourly limit.
 */
export async function startCompanyModelBuildAction(): Promise<StartAiJobResult> {
  const { organizationId } = await requireCurrentOrg();
  const user = await requireOrgAdmin(organizationId);
  const actor = { userId: user.id, email: user.email };
  try {
    const open = await loadResourceJob({ organizationId, userId: user.id, kind: "company_model_build", resourceId: organizationId });
    if (open?.open) return { ok: true, job: open, reused: true };
    const refused = await aiPrecheck({ organizationId, userId: user.id, feature: "company_model" });
    if (refused) return { ok: false, error: refused };
    const limit = await enforceRateLimit({ key: `company-model:${organizationId}`, limit: COMPANY_MODEL_BUILDS_PER_HOUR, windowSeconds: 3600 });
    if (!limit.ok) return { ok: false, error: `Model-building limit reached (5/hour). Retry in ${Math.ceil(limit.retryAfter / 60)} min.` };
    return await startAiJob({ organizationId, actor, kind: "company_model_build", resourceId: organizationId });
  } catch (err) {
    log.error("[startCompanyModelBuildAction]", "could not start", { error: err });
    return { ok: false, error: "It could not be started just now. Try again." };
  }
}

export async function saveCompanyModelDraftAction(input: { body: unknown }): Promise<Result> {
  const { organizationId } = await requireCurrentOrg();
  const user = await requireOrgAdmin(organizationId);
  const body = sanitizeCompanyModelBody(input.body);
  if (!body) return { ok: false, error: "The draft has a field that is too long or malformed." };
  const now = new Date();
  await db
    .insert(organizationModels)
    .values({ organizationId, draft: body, draftGeneratedAt: now, draftEditedByUserId: user.id, updatedAt: now })
    .onConflictDoUpdate({ target: organizationModels.organizationId, set: { draft: body, draftEditedByUserId: user.id, updatedAt: now } });
  await recordAudit({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "organization.model.edit",
    resourceType: "organization",
    resourceId: organizationId,
    metadata: { capabilities: body.capabilities.length },
  });
  revalidatePath(PAGE);
  return { ok: true };
}

export async function approveCompanyModelAction(input: { body: unknown }): Promise<{ ok: true; version: number } | { ok: false; error: string }> {
  const { organizationId } = await requireCurrentOrg();
  const user = await requireOrgAdmin(organizationId);
  const body = sanitizeCompanyModelBody(input.body);
  if (!body) return { ok: false, error: "The draft has a field that is too long or malformed." };
  if (!body.summary && body.capabilities.length === 0) return { ok: false, error: "Write a summary or at least one capability before approving." };
  const row = await loadRow(organizationId);
  const version = (row?.approvedVersion ?? 0) + 1;
  const sources = row?.draftSources ?? null;
  const now = new Date();
  await db
    .insert(organizationModels)
    .values({ organizationId, approved: body, approvedSources: sources, approvedVersion: version, approvedByUserId: user.id, approvedAt: now, draft: null, draftSources: null, draftGeneratedAt: null, draftEditedByUserId: null, staleReasons: [], updatedAt: now })
    .onConflictDoUpdate({
      target: organizationModels.organizationId,
      set: { approved: body, approvedSources: sources, approvedVersion: version, approvedByUserId: user.id, approvedAt: now, draft: null, draftSources: null, draftGeneratedAt: null, draftEditedByUserId: null, staleReasons: [], updatedAt: now },
    });
  await db.insert(organizationModelVersions).values({ organizationId, version, body, sources, approvedByUserId: user.id, approvedAt: now });
  await recordAudit({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "organization.model.approve",
    resourceType: "organization",
    resourceId: organizationId,
    metadata: { version, capabilities: body.capabilities.length, keywords: body.keywords.length },
  });
  revalidatePath(PAGE);
  revalidatePath("/");
  return { ok: true, version };
}

export async function discardCompanyModelDraftAction(): Promise<Result> {
  const { organizationId } = await requireCurrentOrg();
  const user = await requireOrgAdmin(organizationId);
  const row = await loadRow(organizationId);
  if (!row?.draft) return { ok: true };
  await db
    .update(organizationModels)
    .set({ draft: null, draftSources: null, draftGeneratedAt: null, draftEditedByUserId: null, updatedAt: new Date() })
    .where(and(eq(organizationModels.id, row.id), eq(organizationModels.organizationId, organizationId)));
  await recordAudit({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "organization.model.discard",
    resourceType: "organization",
    resourceId: organizationId,
    metadata: {},
  });
  revalidatePath(PAGE);
  return { ok: true };
}

/**
 * Phase 1c (design decision 4) — the approved model's keywords are
 * proposed, not merged: an admin adds the ones the scout does not search
 * yet. BL-STAB-14b item 6: they go to the Scout's keywords, the one list
 * (they used to go to a Settings list no search read), up to its limit.
 */
export async function adoptCompanyModelKeywordsAction(): Promise<{ ok: true; added: number; notAdded: number } | { ok: false; error: string }> {
  const { organizationId } = await requireCurrentOrg();
  const user = await requireOrgAdmin(organizationId);
  const row = await loadRow(organizationId);
  if (!row?.approved) return { ok: false, error: "Approve the company model first." };
  const actor = { userId: user.id, email: user.email };
  const current = await getScoutProfile({ organizationId });
  const missing = keywordsNotSearched(row.approved, current.keywords);
  if (missing.length === 0) return { ok: true, added: 0, notAdded: 0 };
  const saved = await saveScoutProfile({ organizationId, patch: { keywords: [...current.keywords, ...missing] }, actor });
  const have = new Set(current.keywords.map((k) => k.toLowerCase()));
  const added = saved.keywords.filter((k) => !have.has(k.toLowerCase()));
  await recordAudit({
    organizationId,
    actor,
    action: "organization.model.keywords",
    resourceType: "organization",
    resourceId: organizationId,
    metadata: { added, notAdded: missing.length - added.length, list: "scout" },
  });
  revalidatePath(PAGE);
  revalidatePath("/settings");
  revalidatePath("/opportunities/scout");
  return { ok: true, added: added.length, notAdded: missing.length - added.length };
}
