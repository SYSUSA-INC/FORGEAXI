import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { OpportunitiesSection } from "./opportunities/OpportunitiesSection";
import { CompanyModelNudgePanel } from "./CompanyModelNudgePanel";
import { GettingStartedPanel } from "./GettingStartedPanel";
import { LessonsNudgePanel } from "./LessonsNudgePanel";
import { NextActionsPanel } from "./NextActionsPanel";
import { RecompeteAttentionPanel } from "./RecompeteAttentionPanel";

export const dynamic = "force-dynamic";
// BL-STAB-15 part 4a — Getting started's first scout search runs after the save returns.
export const maxDuration = 300;

/**
 * BL-NAV-DASHBOARD (owner, 2026-12-05: "get rid of the command center and
 * move the dashboard to the top in its place"; "we dont need to duplicate
 * things") — the Dashboard, the first page after sign-in: the
 * opportunities list with its stage tiles, and above them only what no
 * other page shows: Getting started (until setup is done), the admins'
 * nudges, the open Next actions across the company, and recompetes that
 * need attention. Each panel renders nothing when it has nothing to say.
 * The Command Center's counts, stage tiles, win-probability movers (on
 * the Brain page), proposal panels (the Proposals list) and quick links
 * (the menu) were duplicates and are gone.
 */
export default async function DashboardPage({ searchParams }: { searchParams: { stage?: string; days?: string; view?: string; mode?: string } }) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const isOrgAdmin = user.role === "admin" || user.isSuperadmin;

  const intro = (
    <>
      <GettingStartedPanel organizationId={organizationId} isOrgAdmin={isOrgAdmin} />
      <CompanyModelNudgePanel isOrgAdmin={isOrgAdmin} />
      <LessonsNudgePanel canConfirm={isOrgAdmin || user.role === "capture"} />
      <NextActionsPanel />
      <RecompeteAttentionPanel organizationId={organizationId} />
    </>
  );
  return <OpportunitiesSection searchParams={searchParams} intro={intro} />;
}
