import type { NotificationKind } from "@/db/schema";
import { THEME } from "@/lib/theme-colors";

export const NOTIFICATION_KIND_LABELS: Record<NotificationKind, string> = {
  review_assigned: "Review assigned",
  review_section_assigned: "Section review assigned",
  review_comment_mentioned: "Mentioned in comment",
  review_completed: "Review closed",
  opportunity_review_completed: "Opportunity review back",
  solicitation_role_assigned: "Assigned to solicitation",
  solicitation_amended: "Solicitation amended",
  partner_answered: "Partner answered",
  plan_role_assigned: "Named on a plan",
  milestone_due_soon: "Milestone due soon",
  proposal_section_overdue: "Section overdue",
  ai_usage_threshold: "AI limit",
  ai_job_finished: "AI work finished",
  access_request: "Access request",
  file_share_request: "Share request",
  portal_code: "Portal sign-in code",
};

export const NOTIFICATION_KIND_ICONS: Record<NotificationKind, string> = {
  review_assigned: "✦",
  review_section_assigned: "❑",
  review_comment_mentioned: "@",
  review_completed: "✓",
  opportunity_review_completed: "✉",
  solicitation_role_assigned: "👥",
  solicitation_amended: "±",
  partner_answered: "✓",
  plan_role_assigned: "👥",
  milestone_due_soon: "◷",
  proposal_section_overdue: "!",
  ai_usage_threshold: "%",
  ai_job_finished: "◆",
  access_request: "+",
  file_share_request: "⇄",
  portal_code: "⌨",
};

export const NOTIFICATION_KIND_COLORS: Record<NotificationKind, string> = {
  review_assigned: THEME.indigo,
  review_section_assigned: THEME.cobalt,
  review_comment_mentioned: THEME.plum,
  review_completed: THEME.green,
  opportunity_review_completed: THEME.cobalt,
  solicitation_role_assigned: THEME.brass,
  // Attention: the solicitation changed under the team.
  solicitation_amended: THEME.brass,
  // Done: the partner's answers are in.
  partner_answered: THEME.green,
  // In progress: a duty on the plan.
  plan_role_assigned: THEME.cobalt,
  // Attention: a milestone you own is close.
  milestone_due_soon: THEME.brass,
  // Blocked: a part past its date with nothing written.
  proposal_section_overdue: THEME.red,
  // Attention: the company's AI use nears or reaches its monthly limit.
  ai_usage_threshold: THEME.brass,
  // In progress until it is done: work started in the background.
  ai_job_finished: THEME.cobalt,
  // Attention: a person waits for an admin's decision.
  access_request: THEME.brass,
  // Attention: a file waits for a team lead before partners see it.
  file_share_request: THEME.brass,
  // Attention: an admin is needed within 10 minutes.
  portal_code: THEME.brass,
};
