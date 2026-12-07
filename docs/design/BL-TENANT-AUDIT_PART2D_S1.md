# BL-TENANT-AUDIT 2026-12 part 2d — S-1: `organization_id` on the ten child tables

Status: design (session FORGE AXI 64, 2026-12-07). Finding S-1 in
`docs/audits/10-multi-tenant-firewall-2026-12.md` §3.2 (P2).

## 1. The problem

Ten business tables carry no `organization_id`. They belong to a
company only through a parent row:

| Table | Created | Parent | Key | Volume |
|---|---|---|---|---|
| `opportunity_activity` | 0006 | `opportunity_id` | `id` | highest (the timeline: stage moves, notes, reviews, imports, plan freezes, submissions) |
| `opportunity_competitor` | 0006 | `opportunity_id` | `id` | low |
| `opportunity_evaluation` | 0006 | `opportunity_id` | PK = `opportunity_id` | ≤ 1 per opportunity |
| `proposal_section` | 0007 | `proposal_id` | `id` | tens per proposal, wide rows (`body_doc`) |
| `compliance_item` | 0010 | `proposal_id` | `id` | moderate to high |
| `proposal_review` | 0009 | `proposal_id` | `id` | low |
| `proposal_review_assignment` | 0009 | `review_id` | PK (review, user) | low |
| `proposal_review_comment` | 0009 | `review_id` | `id` | moderate |
| `proposal_review_section_assignment` | 0094 | `review_id` | PK (review, user, section) | low |
| `proposal_review_checklist_item` | 0094 | `review_id` | `id`, UNIQUE (review, user, item) | low |

Every parent FK is `ON DELETE CASCADE`, and both roots (`opportunity`,
`proposal`) carry a NOT NULL `organization_id`, so no row is orphaned
today. The risk is in the code that reaches them:

- **Both checkers are blind to them.** `check-isolation.mjs` and
  `check-tenant-firewall.mjs` watch only tables that have
  `organization_id`. A read or write of these tables can drop its
  company check and nothing fails.
- **15 writes touch a row by its own id only** (the audit counted 16),
  after an ownership check earlier in the function: nine on
  `proposal_review` (`reviews/actions.ts` close, cancel, reminder
  cadence; `review-workflow.ts` carry-forward; `review-summary.ts`;
  `review-meeting.ts` ×2; `review-reminders.ts` ×2, cross-company cron),
  three on `proposal_review_comment` (resolve, carry-forward, delete),
  two on `proposal_section` (`section-chat.ts:511`,
  `customer-voice-signals.ts:102`), one on `compliance_item`
  (`solicitation-qa.ts:495`). Each is correct today and one reorder
  away from writing another company's row.
- **Two upserts** have no guard on the row they update:
  `opportunity_evaluation` (`opportunities/[id]/evaluation-actions.ts:166`,
  conflict on `opportunity_id`) and `proposal_review_checklist_item`
  (`review-workflow.ts:139`, conflict on review + user + item).
- **About 200 reads** select these tables by parent id only.

## 2. Options considered

1. **A checker rule scoped by the parent** (a child read or write must
   name its parent id). Cheap, but it still trusts the parent check
   that ran earlier, and a parent id is no proof of company. Rejected
   as the fix; the column makes it unnecessary.
2. **The column, backfilled, NOT NULL, CASCADE (chosen).** It brings
   the ten tables under every existing rule (isolation E, F, G, H;
   firewall NOT NULL / CASCADE / leading index / schema). Every
   statement then carries the company itself.

## 3. The design

### 3.1 The column, per table

For each table, in one migration:

```sql
ALTER TABLE "x" ADD COLUMN IF NOT EXISTS "organization_id" uuid;
UPDATE "x" c SET organization_id = p.organization_id
  FROM "<parent>" p WHERE p.id = c.<parent>_id AND c.organization_id IS NULL;
-- review children: parent = proposal_review, which is filled first in the same migration
ALTER TABLE "x" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "x" ADD CONSTRAINT "x_organization_id_organization_id_fk"
  FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS "x_org_parent_idx" ON "x" ("organization_id", "<parent>_id");
```

The index leads with the company, as the firewall check requires, and
serves the new reads (company + parent). Existing parent indexes stay.
`schema.ts` declares the column `.notNull()` with the reference and the
index, so Drizzle's types make every insert name the company.

### 3.2 A fill-and-check trigger

Migrations apply when a new server boots (`src/instrumentation.ts`),
while the previous deployment can still be serving. Code from before
the change inserts without `organization_id`, and after `SET NOT NULL`
those inserts would fail for the minutes the two overlap.

So each table gets a `BEFORE INSERT OR UPDATE OF organization_id,
<parent>_id` trigger, one function per parent kind
(`forge_org_from_opportunity()`, `forge_org_from_proposal()`,
`forge_org_from_review()`):

- `organization_id` NULL → filled from the parent (old code keeps
  working through the deploy);
- `organization_id` given and different from the parent's → the
  statement fails (`raise exception`), so a child can never point at
  another company's parent, whatever the code does.

The trigger stays after the deploy: it is the database's own guarantee
that the child's company is its parent's (the composite `(org, id)`
foreign key that S-3 asks for, without changing every parent's keys).
It costs one primary-key lookup of the parent per insert. These are the
first triggers in the schema; `check-schema-drift` and the fresh-DB
migration check are unaffected (they compare indexes and replay the
SQL). The design doc and the migration header say why it exists.

### 3.3 The code, per table

When a table gains the column, `check-isolation.mjs` starts applying
every rule to it automatically (it reads the migrations). The same PR
therefore:

- **inserts** pass `organizationId` (every insert site already has it
  in scope, except `plan-freeze-store.ts`'s private `note()` helper,
  which gains the argument from its two callers);
- **updates and deletes** add `eq(t.organizationId, organizationId)`
  to their own WHERE (rule E), the 15 bare-id writes included; the two
  cron writes in `review-reminders.ts` use the row's
  `organizationId`, already in their select;
- **upserts** add `organizationId` to the values and
  `setWhere: eq(t.organizationId, organizationId)`;
- **reads** add `t.organizationId` to the statement (rule G) or an
  `// isolation:` reason where a cross-company read is by design
  (the reminder cron, the brain-index cron, the collab service);
  **joins** check the joined table's company (rule F);
- **tests** that insert these tables directly add the company (about 70
  lines across ~35 files; `tests/helpers/fixtures.ts` inserts none).

The collab service (`services/collab/src/server.ts:148`, raw SQL) already
scopes its `proposal_section` UPDATE through `proposal.organization_id`;
the trigger covers it, and it gains `ps.organization_id = $5`.

### 3.4 Phases (one PR each, one migration each)

The ~200 reads do not fit one 1,500-line PR, and a table cannot gain
the column without its code in the same PR (the checker would fail).
So, by family:

| Part | Tables | Migration | Size (est.) |
|---|---|---|---|
| 2d-1 | `opportunity_activity`, `opportunity_competitor`, `opportunity_evaluation` (with its upsert) | 0208 | ~20 inserts, ~25 reads, 1 upsert |
| 2d-2 | the five `proposal_review*` tables (the 12 bare-id review writes, the checklist upsert) | 0209 | ~10 inserts, ~60 reads |
| 2d-3 | `compliance_item` | 0210 | ~5 inserts, ~40 reads |
| 2d-4 | `proposal_section` (the most read; collab service) | 0211 | ~3 inserts, ~70 reads; split 2d-4a/4b by directory if over the limit |

Each part adds its own test file
(`tests/isolation/tenant-audit-2026-12-part2d-N.test.ts`): a child
inserted with another company's id is refused by the trigger; an insert
without the company is filled from the parent; each fixed write and
upsert leaves another company's row untouched. Each bumps
`EXPECTED_LATEST_MIGRATION`.

## 4. What changes for people

Nothing visible. No screen, label or behaviour changes, so the user
and admin manuals are untouched; PLATFORM_MAP §3 (Data) gains the
column on each table as each part ships.

## 5. Cost and risk

- **Outside services:** none. **Cost:** none.
- **Deploy:** the backfill is one `UPDATE … FROM` per table inside the
  migration's transaction. `opportunity_activity` is the largest table;
  its production row count is not known from here (the sessions have
  no production access). A set-based UPDATE handles millions of rows
  in well under a minute; the boot hook serves traffic after its wait
  even if a migration is still running, and the trigger keeps new rows
  correct meanwhile. Rows inserted
  during the deploy are filled by the trigger.
- **Rollback:** the column can stay (nullable-safe for old code thanks
  to the trigger); a revert of the code alone is safe.
- **Not in scope:** composite `(org, id)` keys on the parents (S-3);
  changing the parent indexes.

## 6. Decision needed

None from the owner: this is internal hardening with no visible change,
done in four parts in the order above, starting with 2d-1.
