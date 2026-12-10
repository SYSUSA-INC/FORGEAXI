-- BL-STAB-14b item 8 — one team roster, the Plan tab's (docs/design/BL-STAB-14_OLDER_FUNCTIONALITY.md, item 8).
-- Until now each Plan load brought the plan's team in step with its document's
-- Team panel (solicitation_assignment): assignments the plan lacked were added,
-- and plan rows in a shared role whose assignment was gone were removed. From
-- now on the plan (opportunity_plan_role) is the one roster and the document's
-- Team panel shows it read-only. This runs that step one last time for every
-- plan that has its document, so edits made on the document since its plan was
-- last opened are not lost. Plans not yet created, and plans that pick up a
-- document later, copy the document's team once when the Plan tab loads.
-- The document rows are kept, unread for any document with an opportunity.
-- Data only; no schema change.
INSERT INTO "opportunity_plan_role" ("organization_id", "plan_id", "opportunity_id", "user_id", "role", "notes", "source")
SELECT p.organization_id, p.id, p.opportunity_id, a.user_id, a.role::text::"plan_role", a.notes, 'seeded'
FROM "opportunity_plan" p
JOIN "solicitation_assignment" a ON a.solicitation_id = p.solicitation_id AND a.organization_id = p.organization_id
WHERE NOT EXISTS (
  SELECT 1 FROM "opportunity_plan_role" r
  WHERE r.plan_id = p.id AND r.user_id = a.user_id AND r.role::text = a.role::text
)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
DELETE FROM "opportunity_plan_role" r
USING "opportunity_plan" p
WHERE r.plan_id = p.id
  AND p.solicitation_id IS NOT NULL
  AND r.organization_id = p.organization_id
  AND r.role::text IN ('capture_lead', 'proposal_manager', 'technical_lead', 'pricing_lead', 'compliance_reviewer', 'color_team_reviewer', 'subject_matter_expert', 'contributor', 'observer')
  AND NOT EXISTS (
    SELECT 1 FROM "solicitation_assignment" a
    WHERE a.solicitation_id = p.solicitation_id AND a.organization_id = p.organization_id AND a.user_id = r.user_id AND a.role::text = r.role::text
  );
