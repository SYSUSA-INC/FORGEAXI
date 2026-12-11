import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { opportunityPlanRoles, opportunityPlans, solicitationAssignments, solicitations, users, type PlanRole } from "@/db/schema";

/**
 * BL-STAB-14b item 8 — one team roster. An opportunity's team is its Plan
 * tab's roles (opportunity_plan_role). A document's own assignments
 * (solicitation_assignment) are the team only while the document has no
 * opportunity; once it has one, they are copied onto the plan once, when
 * the plan picks the document up (loadPlan), and are no longer read.
 * Until that copy has happened (no plan yet, or a plan made before the
 * document was attached), the roster is the plan's roles plus the
 * documents' assignments, so nobody misses a reminder in between.
 * Callers own the auth gate; every query scopes by organizationId.
 */

export type RosterRow = {
  userId: string;
  userName: string;
  userEmail: string;
  role: PlanRole;
  colorTeam: string | null;
  notes: string;
};

export type DocumentTeam = {
  /** Set when the document belongs to an opportunity: the team is kept on its Plan tab. */
  opportunityId: string | null;
  rows: RosterRow[];
};

async function assignmentRows(organizationId: string, solicitationIds: string[]): Promise<RosterRow[]> {
  if (solicitationIds.length === 0) return [];
  const rows = await db
    .select({ userId: solicitationAssignments.userId, userName: users.name, userEmail: users.email, role: solicitationAssignments.role, notes: solicitationAssignments.notes })
    .from(solicitationAssignments)
    .innerJoin(users, eq(users.id, solicitationAssignments.userId))
    .where(and(eq(solicitationAssignments.organizationId, organizationId), inArray(solicitationAssignments.solicitationId, solicitationIds)))
    .orderBy(asc(solicitationAssignments.assignedAt));
  return rows.map((r) => ({ userId: r.userId, userName: r.userName ?? "", userEmail: r.userEmail ?? "", role: r.role, colorTeam: null, notes: r.notes ?? "" }));
}

/** The opportunity's team: its plan's roles, plus its documents' assignments until the plan has copied them. */
export async function opportunityTeam(organizationId: string, opportunityId: string): Promise<RosterRow[]> {
  const [plan] = await db
    .select({ id: opportunityPlans.id, solicitationId: opportunityPlans.solicitationId })
    .from(opportunityPlans)
    .where(and(eq(opportunityPlans.organizationId, organizationId), eq(opportunityPlans.opportunityId, opportunityId)))
    .limit(1);
  const out: RosterRow[] = [];
  if (plan) {
    const rows = await db
      .select({ userId: opportunityPlanRoles.userId, userName: users.name, userEmail: users.email, role: opportunityPlanRoles.role, colorTeam: opportunityPlanRoles.colorTeam, notes: opportunityPlanRoles.notes })
      .from(opportunityPlanRoles)
      .innerJoin(users, eq(users.id, opportunityPlanRoles.userId))
      .where(and(eq(opportunityPlanRoles.organizationId, organizationId), eq(opportunityPlanRoles.planId, plan.id)))
      .orderBy(asc(opportunityPlanRoles.assignedAt));
    for (const r of rows) out.push({ ...r, userName: r.userName ?? "", userEmail: r.userEmail ?? "", colorTeam: r.colorTeam ?? null });
    if (plan.solicitationId) return out;
  }
  const docs = await db
    .select({ id: solicitations.id })
    .from(solicitations)
    .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.opportunityId, opportunityId)));
  const seen = new Set(out.map((r) => `${r.userId}:${r.role}`));
  for (const r of await assignmentRows(organizationId, docs.map((d) => d.id))) {
    const key = `${r.userId}:${r.role}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

/** A document's team: its opportunity's team when it has one, else its own assignments. */
export async function documentTeam(organizationId: string, solicitationId: string): Promise<DocumentTeam> {
  const [doc] = await db
    .select({ opportunityId: solicitations.opportunityId })
    .from(solicitations)
    .where(and(eq(solicitations.organizationId, organizationId), eq(solicitations.id, solicitationId)))
    .limit(1);
  if (!doc) return { opportunityId: null, rows: [] };
  if (doc.opportunityId) return { opportunityId: doc.opportunityId, rows: await opportunityTeam(organizationId, doc.opportunityId) };
  return { opportunityId: null, rows: await assignmentRows(organizationId, [solicitationId]) };
}

/** Who to tell about a document (key-date reminders, Q&A answers): each person once. */
export async function documentTeamUserIds(organizationId: string, solicitationId: string): Promise<string[]> {
  const team = await documentTeam(organizationId, solicitationId);
  return [...new Set(team.rows.map((r) => r.userId))];
}

/** Who is on an opportunity's team: each person once. */
export async function opportunityTeamUserIds(organizationId: string, opportunityId: string): Promise<string[]> {
  return [...new Set((await opportunityTeam(organizationId, opportunityId)).map((r) => r.userId))];
}
