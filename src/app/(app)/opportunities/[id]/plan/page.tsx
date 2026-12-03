import { notFound } from "next/navigation";
import { loadResourceJob } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { loadSchedule } from "@/lib/milestone-store";
import { loadDevelopView } from "@/lib/plan-freeze-store";
import { loadCharterPanel } from "@/lib/plan-charter-store";
import { listPlanMembers, loadPlan } from "@/lib/plan-store";
import { loadParts } from "@/lib/section-plan-store";
import { PlanClient } from "./PlanClient";

export const dynamic = "force-dynamic";
// BL-STAB-15 part 2b — "Draft with ForgeAXI" runs in the background after
// the click returns, and a failed run once more: the function stays alive.
export const maxDuration = 300;

/**
 * BL-NAV-LIFECYCLE phase 4a (FORGE II footnote 7, P-1 to P-3) — the
 * opportunity's Plan tab: the team with its RACI and the colour teams.
 * The first visit creates the plan and seeds the team from the
 * solicitation's assignments; every visit keeps the two in step.
 * Phase 4b-1 (P-5) adds the schedule: the milestones, built by the
 * count-back from the due date and moved by the manager. Phase 4b-2
 * (P-4) draws the schedule as a timeline and adds the parts: the
 * proposals' sections with an owner and a due date each. Phase 4c-2
 * (P-7, P-8) adds the freeze and Move to Develop.
 */
export default async function OpportunityPlanPage({ params }: { params: { id: string } }) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const [plan, members, schedule, parts] = await Promise.all([
    loadPlan({ organizationId, opportunityId: params.id, actor: { userId: user.id, email: user.email, name: user.name } }),
    listPlanMembers(organizationId),
    loadSchedule({ organizationId, opportunityId: params.id }),
    loadParts({ organizationId, opportunityId: params.id }),
  ]);
  // After the plan: the first visit creates it.
  const [charter, develop] = plan
    ? await Promise.all([loadCharterPanel({ organizationId, opportunityId: params.id }), loadDevelopView({ organizationId, opportunityId: params.id, actor: { userId: user.id, email: user.email, name: user.name } })])
    : [null, null];
  if (!plan || !schedule || !parts || !charter || !develop) notFound();
  const charterJob = await loadResourceJob({ organizationId, userId: user.id, kind: "charter_draft", resourceId: params.id });
  return <PlanClient opportunityId={params.id} plan={plan} members={members} schedule={schedule} parts={parts} charter={charter} develop={develop} charterJob={charterJob} />;
}
