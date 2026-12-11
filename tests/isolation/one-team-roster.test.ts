/**
 * BL-STAB-14b item 8 (owner, 2026-12-10) — one team roster, the Plan
 * tab's. The document's team is copied onto the plan once; reminders and
 * alerts go to the plan's team; the document page shows it read-only and
 * refuses edits; migration 0223 runs the old sync one last time.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, memberships, opportunities, opportunityPlanRoles, opportunityPlans, solicitationAssignments, solicitations, users } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const sessionUserStub = {
  id: "PLACEHOLDER",
  email: "admin@one-team-roster.test",
  name: "Admin",
  image: null as null,
  isSuperadmin: false as const,
  organizationId: "PLACEHOLDER",
  role: "admin" as const,
};

vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => sessionUserStub,
  requireCurrentOrg: async () => ({ user: sessionUserStub, organizationId: sessionUserStub.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => sessionUserStub,
  getSessionUser: async () => sessionUserStub,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/email", () => ({
  emailConfigured: () => false,
  sendRuleNotificationEmail: vi.fn(async () => undefined),
}));

import { assignSolicitationRoleAction, loadDocumentTeamAction, unassignSolicitationRoleAction } from "@/app/(app)/solicitations/[id]/team-actions";
import { addPlanRole, loadPlan } from "@/lib/plan-store";
import { documentTeamUserIds, opportunityTeamUserIds } from "@/lib/team-roster";

const MIGRATION = readFileSync(join(process.cwd(), "drizzle/0223_one_team_roster.sql"), "utf8");

async function runMigration() {
  for (const stmt of MIGRATION.replace(/^\s*--.*$/gm, "").split(/;\s*$/m).map((x) => x.trim()).filter(Boolean)) {
    await db.execute(sql.raw(stmt));
  }
}

describe("BL-STAB-14b item 8 — one team roster", () => {
  let fx: TwoTenantFixture;
  let sme: string;
  let docId: string;
  const actor = () => ({ userId: fx.orgA.userId, email: "a@one-team-roster.test", name: "Ana" });

  beforeEach(async () => {
    fx = await createTwoTenants("oneroster");
    sessionUserStub.id = fx.orgA.userId;
    sessionUserStub.organizationId = fx.orgA.organizationId;
    sme = `sme-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    await db.insert(users).values({ id: sme, name: "Sam Expert", email: `${sme}@one-team-roster.test` });
    await db.insert(memberships).values({ userId: sme, organizationId: fx.orgA.organizationId, role: "proposal", status: "active" });
    const [doc] = await db.insert(solicitations).values({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, title: "RFP" }).returning({ id: solicitations.id });
    docId = doc.id;
    await db.insert(solicitationAssignments).values({ organizationId: fx.orgA.organizationId, solicitationId: docId, userId: fx.orgA.userId, role: "capture_lead" });
  });

  afterEach(async () => {
    await fx.cleanup();
    await db.delete(users).where(eq(users.id, sme));
  });

  it("before the plan exists the document's team is the roster; after, the plan's roles are", async () => {
    const org = fx.orgA.organizationId;
    expect(await documentTeamUserIds(org, docId)).toEqual([fx.orgA.userId]);
    await loadPlan({ organizationId: org, opportunityId: fx.orgA.opportunityId, actor: actor() });
    // A row added to the document after the copy is not read; a plan role is.
    await db.insert(solicitationAssignments).values({ organizationId: org, solicitationId: docId, userId: sme, role: "observer" });
    expect(await documentTeamUserIds(org, docId)).toEqual([fx.orgA.userId]);
    await addPlanRole({ organizationId: org, opportunityId: fx.orgA.opportunityId, userId: sme, role: "contracts", colorTeam: null, notes: "", actor: actor() });
    expect((await documentTeamUserIds(org, docId)).sort()).toEqual([fx.orgA.userId, sme].sort());
    expect((await opportunityTeamUserIds(org, fx.orgA.opportunityId)).sort()).toEqual([fx.orgA.userId, sme].sort());
    // Another company reads nothing.
    expect(await documentTeamUserIds(fx.orgB.organizationId, docId)).toEqual([]);
    expect(await opportunityTeamUserIds(fx.orgB.organizationId, fx.orgA.opportunityId)).toEqual([]);
  });

  it("a plan made before its document copies the document's team once when the document arrives", async () => {
    const org = fx.orgA.organizationId;
    const [opp] = await db.insert(opportunities).values({ organizationId: org, title: "Later doc" }).returning({ id: opportunities.id });
    const first = await loadPlan({ organizationId: org, opportunityId: opp.id, actor: actor() });
    expect(first!.solicitationId).toBeNull();
    const [late] = await db.insert(solicitations).values({ organizationId: org, opportunityId: opp.id, title: "Late RFP" }).returning({ id: solicitations.id });
    await db.insert(solicitationAssignments).values({ organizationId: org, solicitationId: late.id, userId: sme, role: "pricing_lead", notes: "costs" });
    // Until the plan picks it up, the document's team still gets its alerts.
    expect(await documentTeamUserIds(org, late.id)).toEqual([sme]);
    const second = await loadPlan({ organizationId: org, opportunityId: opp.id, actor: actor() });
    expect(second!.solicitationId).toBe(late.id);
    expect(second!.roles.map((r) => [r.userId, r.role, r.source, r.notes])).toEqual([[sme, "pricing_lead", "seeded", "costs"]]);
    // Copied once: a later removal on the document does not reach the plan.
    await db.delete(solicitationAssignments).where(and(eq(solicitationAssignments.organizationId, org), eq(solicitationAssignments.solicitationId, late.id)));
    const third = await loadPlan({ organizationId: org, opportunityId: opp.id, actor: actor() });
    expect(third!.roles).toHaveLength(1);
    const seeds = await db.select({ metadata: auditLogs.metadata }).from(auditLogs).where(and(eq(auditLogs.organizationId, org), eq(auditLogs.action, "opportunity.plan.team.seed"), eq(auditLogs.resourceId, opp.id)));
    expect(seeds).toHaveLength(1);
    expect(seeds[0].metadata).toMatchObject({ solicitationId: late.id, added: 1, once: true });
  });

  it("the document page shows the plan's team and refuses edits; a document without an opportunity keeps its own", async () => {
    const org = fx.orgA.organizationId;
    const team = await loadDocumentTeamAction(docId);
    expect(team.opportunityId).toBe(fx.orgA.opportunityId);
    expect(team.rows.map((r) => r.userId)).toEqual([fx.orgA.userId]);
    const refused = await assignSolicitationRoleAction({ solicitationId: docId, userId: sme, role: "observer" });
    expect(refused).toEqual({ ok: false, error: expect.stringContaining("Plan tab") });
    expect(await unassignSolicitationRoleAction({ solicitationId: docId, userId: fx.orgA.userId, role: "capture_lead" })).toEqual({ ok: false, error: expect.stringContaining("Plan tab") });
    expect(await db.select().from(solicitationAssignments).where(eq(solicitationAssignments.solicitationId, docId))).toHaveLength(1);

    const [loose] = await db.insert(solicitations).values({ organizationId: org, title: "No opportunity" }).returning({ id: solicitations.id });
    expect((await assignSolicitationRoleAction({ solicitationId: loose.id, userId: sme, role: "observer" })).ok).toBe(true);
    expect(await loadDocumentTeamAction(loose.id)).toMatchObject({ opportunityId: null, rows: [{ userId: sme, role: "observer" }] });
    expect(await documentTeamUserIds(org, loose.id)).toEqual([sme]);
  });

  it("migration 0223 brings each plan in step with its document one last time, per company", async () => {
    const org = fx.orgA.organizationId;
    const plan = await loadPlan({ organizationId: org, opportunityId: fx.orgA.opportunityId, actor: actor() });
    // Since the plan was last opened: one person added on the document, the capture lead removed there.
    await db.insert(solicitationAssignments).values({ organizationId: org, solicitationId: docId, userId: sme, role: "technical_lead", notes: "Vol II" });
    await db.delete(solicitationAssignments).where(and(eq(solicitationAssignments.solicitationId, docId), eq(solicitationAssignments.userId, fx.orgA.userId)));
    // A plan-only role stays.
    await addPlanRole({ organizationId: org, opportunityId: fx.orgA.opportunityId, userId: fx.orgA.userId, role: "executive_sponsor", colorTeam: null, notes: "", actor: actor() });
    // Company B's plan, without a document, is untouched.
    const planB = await loadPlan({ organizationId: fx.orgB.organizationId, opportunityId: fx.orgB.opportunityId, actor: { userId: fx.orgB.userId } });
    await db.insert(opportunityPlanRoles).values({ organizationId: fx.orgB.organizationId, planId: planB!.id, opportunityId: fx.orgB.opportunityId, userId: fx.orgB.userId, role: "capture_lead" });

    await runMigration();

    const rows = await db.select({ userId: opportunityPlanRoles.userId, role: opportunityPlanRoles.role, notes: opportunityPlanRoles.notes }).from(opportunityPlanRoles).where(eq(opportunityPlanRoles.planId, plan!.id));
    expect(rows.map((r) => `${r.userId}:${r.role}:${r.notes}`).sort()).toEqual([`${fx.orgA.userId}:executive_sponsor:`, `${sme}:technical_lead:Vol II`].sort());
    expect(await db.select().from(opportunityPlanRoles).where(eq(opportunityPlanRoles.planId, planB!.id))).toHaveLength(1);
    // Running it again changes nothing.
    await runMigration();
    expect(await db.select().from(opportunityPlanRoles).where(eq(opportunityPlanRoles.planId, plan!.id))).toHaveLength(2);
    expect(await db.select({ id: opportunityPlans.id }).from(opportunityPlans).where(eq(opportunityPlans.id, plan!.id))).toHaveLength(1);
  });
});
