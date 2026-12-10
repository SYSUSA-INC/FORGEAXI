/**
 * BL-NAV-LIFECYCLE 4a — the Plan's pure rules: the roles, the RACI areas
 * and letters, the colour teams, how the solicitation's assignments seed
 * the team and stay in step with it, and what the plan still needs.
 * No database access; tested in tests/ai/plan-logic.test.ts.
 */
import type { OpportunityStage, PlanRaci, PlanRole } from "@/db/schema";
import type { SolicitationRole } from "@/db/schema";
import { SOLICITATION_ROLE_LABELS, SOLICITATION_ROLES } from "@/lib/solicitation-roles";
import type { CharterStatus } from "@/lib/plan-charter-logic";
import type { MilestoneKind } from "@/db/schema";
import type { ReviewColor } from "@/db/schema";
import { NO_PARTS, type PartsCount } from "@/lib/section-plan-logic";

/** Plan lists stage Captured; Move to Develop (4c-2, plan-freeze-logic.ts) moves it on to Pre-proposal, which Develop lists. */
export const PLAN_LISTS_STAGE: OpportunityStage = "capture";

export const PLAN_ROLES: PlanRole[] = [...SOLICITATION_ROLES, "executive_sponsor", "contracts"];

export const PLAN_ROLE_LABELS: Record<PlanRole, string> = {
  ...SOLICITATION_ROLE_LABELS,
  executive_sponsor: "Executive sponsor",
  contracts: "Contracts",
};


export const RACI_AREAS = ["management", "technical", "past_performance", "pricing", "compliance", "production"] as const;
export type RaciArea = (typeof RACI_AREAS)[number];
export const RACI_AREA_LABELS: Record<RaciArea, string> = {
  management: "Management",
  technical: "Technical",
  past_performance: "Past performance",
  pricing: "Pricing",
  compliance: "Compliance",
  production: "Production",
};

export const RACI_LETTERS = ["R", "A", "C", "I"] as const;
export type RaciLetter = (typeof RACI_LETTERS)[number];
export const RACI_LETTER_LABELS: Record<RaciLetter, string> = {
  R: "Responsible",
  A: "Accountable",
  C: "Consulted",
  I: "Informed",
};

/** The four colour teams a plan names ahead of their round (green, the pricing review, is not planned here). */
export const PLAN_COLOR_TEAMS = ["pink", "red", "gold", "white_gloves"] as const;
export type PlanColorTeam = (typeof PLAN_COLOR_TEAMS)[number];
export const PLAN_COLOR_TEAM_LABELS: Record<PlanColorTeam, string> = {
  pink: "Pink team",
  red: "Red team",
  gold: "Gold team",
  white_gloves: "White Gloves",
};

export function isPlanRole(v: string): v is PlanRole {
  return (PLAN_ROLES as string[]).includes(v);
}
export function isRaciArea(v: string): v is RaciArea {
  return (RACI_AREAS as readonly string[]).includes(v);
}
export function isRaciLetter(v: string): v is RaciLetter {
  return (RACI_LETTERS as readonly string[]).includes(v);
}
export function isPlanColorTeam(v: string): v is PlanColorTeam {
  return (PLAN_COLOR_TEAMS as readonly string[]).includes(v);
}

/** Keeps only known areas with known letters, so a stored RACI is always clean. */
export function normalizeRaci(input: unknown): PlanRaci {
  const out: PlanRaci = {};
  if (!input || typeof input !== "object") return out;
  for (const [area, letter] of Object.entries(input as Record<string, unknown>)) {
    if (isRaciArea(area) && typeof letter === "string" && isRaciLetter(letter)) out[area] = letter;
  }
  return out;
}

/** Sets or clears one area's letter. */
export function withRaciLetter(raci: PlanRaci, area: RaciArea, letter: RaciLetter | null): PlanRaci {
  const next = normalizeRaci(raci);
  if (letter) next[area] = letter;
  else delete next[area];
  return next;
}

export type PlanRoleLike = {
  id: string;
  userId: string;
  role: PlanRole;
  colorTeam: string | null;
  raci: PlanRaci;
};

export type AssignmentLike = { userId: string; role: SolicitationRole; notes: string };

/**
 * BL-STAB-14b item 8 — the plan is the one roster; the document's team is
 * copied in once. An assignment the plan lacks (same person, same role) is
 * added, once; nothing on the plan is removed. Colour-team reviewers are
 * compared per person: one assignment matches any colour row.
 */
export function teamToCopy(planRows: Pick<PlanRoleLike, "userId" | "role">[], assignments: AssignmentLike[]): AssignmentLike[] {
  const seen = new Set(planRows.map((r) => `${r.userId}:${r.role}`));
  return assignments.filter((a) => {
    const key = `${a.userId}:${a.role}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export type PlanState = {
  people: number;
  /** Areas with an A (accountable) named. */
  accountable: RaciArea[];
  missingAccountable: RaciArea[];
  /** Members named per colour team. */
  colorTeams: Record<PlanColorTeam, number>;
  colorTeamsNamed: number;
  /** Milestones on the schedule (4b-1); zero until Build the schedule or a milestone added by hand. */
  milestones: number;
  /** The proposals' sections and how many have an owner and a date (4b-2); all zero until the outline exists. */
  parts: PartsCount;
  /** The charter (4c-1): not started, in draft, or signed. */
  charter: CharterStatus;
  /** The freeze (4c-2): the compliance matrix and the outline stamped at the end of Plan. */
  frozen: { matrix: boolean; outline: boolean };
};

export function planState(rows: PlanRoleLike[], milestones = 0, parts: PartsCount = NO_PARTS, charter: CharterStatus = "none", frozen: { matrix: boolean; outline: boolean } = { matrix: false, outline: false }): PlanState {
  const people = new Set(rows.map((r) => r.userId)).size;
  const accountable = RACI_AREAS.filter((area) => rows.some((r) => normalizeRaci(r.raci)[area] === "A"));
  const colorTeams = { pink: 0, red: 0, gold: 0, white_gloves: 0 } as Record<PlanColorTeam, number>;
  for (const r of rows) {
    if (r.role === "color_team_reviewer" && r.colorTeam && isPlanColorTeam(r.colorTeam)) colorTeams[r.colorTeam] += 1;
  }
  return {
    people,
    accountable,
    missingAccountable: RACI_AREAS.filter((a) => !accountable.includes(a)),
    colorTeams,
    colorTeamsNamed: PLAN_COLOR_TEAMS.filter((c) => colorTeams[c] > 0).length,
    milestones,
    parts,
    charter,
    frozen,
  };
}

export type PlanNextStep = "name_team" | "assign_raci" | "name_color_teams" | "build_schedule" | "own_parts" | "sign_charter" | "freeze" | "move_to_develop";

export const PLAN_NEXT_STEP_LABELS: Record<PlanNextStep, string> = {
  name_team: "Name the team",
  assign_raci: "Assign the RACI",
  name_color_teams: "Name the colour teams",
  build_schedule: "Build the schedule",
  own_parts: "Own the parts",
  sign_charter: "Sign the charter",
  freeze: "Freeze the matrix and outline",
  move_to_develop: "Move to Develop",
};

/** The next thing the plan needs, in the order a proposal manager fills it. */
export function planNextStep(state: PlanState): PlanNextStep {
  if (state.people === 0) return "name_team";
  if (state.missingAccountable.length > 0) return "assign_raci";
  if (state.colorTeamsNamed < PLAN_COLOR_TEAMS.length) return "name_color_teams";
  if (state.milestones === 0) return "build_schedule";
  if (state.parts.total > 0 && state.parts.owned < state.parts.total) return "own_parts";
  if (state.charter !== "signed") return "sign_charter";
  if (!state.frozen.matrix || !state.frozen.outline) return "freeze";
  return "move_to_develop";
}

/** One line for the Pipeline → Plan row: "4 people · A for 2 of 6 areas · 1 of 4 colour teams · 6 milestones". */
export function planStateLine(state: PlanState): string {
  return [
    `${state.people} ${state.people === 1 ? "person" : "people"}`,
    `A for ${state.accountable.length} of ${RACI_AREAS.length} areas`,
    `${state.colorTeamsNamed} of ${PLAN_COLOR_TEAMS.length} colour teams`,
    state.milestones === 0 ? "no schedule" : `${state.milestones} ${state.milestones === 1 ? "milestone" : "milestones"}`,
    state.parts.total > 0 ? `parts owned ${state.parts.owned} of ${state.parts.total}` : null,
    state.charter === "signed" ? "charter signed" : state.charter === "draft" ? "charter in draft" : "no charter",
    state.frozen.matrix && state.frozen.outline ? "frozen" : state.frozen.matrix || state.frozen.outline ? "partly frozen" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Subject and body of the plan_role_assigned notification. */
export function planRoleAssignedMessage(input: {
  actorName: string;
  role: PlanRole;
  colorTeam: PlanColorTeam | null;
  opportunityTitle: string;
  notes: string;
}): { subject: string; body: string } {
  const what = input.colorTeam ? `${PLAN_COLOR_TEAM_LABELS[input.colorTeam]} reviewer` : PLAN_ROLE_LABELS[input.role];
  const title = input.opportunityTitle || "an opportunity";
  return {
    subject: `Named ${what} on the plan for ${title}`,
    body: `${input.actorName} named you ${what} on the plan for ${title}.` + (input.notes ? `\n\nNotes: ${input.notes}` : ""),
  };
}

/** The milestone kind that carries each colour team's planned date. */
const COLOR_MILESTONE: Partial<Record<ReviewColor, MilestoneKind>> = { pink: "pink_team", red: "red_team", gold: "gold_team", white_gloves: "white_gloves" };

/**
 * What the plan already holds for a colour team's round (4c-2, P-3): the
 * reviewers named for that colour, once each, and the date of its
 * milestone (the earliest not missed, else the earliest). Green is not
 * planned here, so it has no round to prefill.
 */
export function plannedRound(
  rows: readonly Pick<PlanRoleLike, "userId" | "role" | "colorTeam">[],
  milestones: readonly { kind: MilestoneKind; date: string; status: string }[],
  color: ReviewColor,
): { reviewerUserIds: string[]; dueDate: string | null } {
  const kind = COLOR_MILESTONE[color];
  if (!kind) return { reviewerUserIds: [], dueDate: null };
  const reviewerUserIds = [...new Set(rows.filter((r) => r.role === "color_team_reviewer" && r.colorTeam === color).map((r) => r.userId))];
  const dates = milestones.filter((m) => m.kind === kind).sort((a, b) => (a.date < b.date ? -1 : 1));
  const live = dates.find((m) => m.status !== "missed") ?? dates[0];
  return { reviewerUserIds, dueDate: live?.date ?? null };
}
