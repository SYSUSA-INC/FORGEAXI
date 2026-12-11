# ForgeAXI platform map

What the platform does today and how it is put together.

- **Read at:** commit `11fa8637` on `main`, 2026-12-02.
  Checked again at `712be869` (PR #549): no table, scheduled job, AI
  gateway or gate changed between the two. Sections 2.0 to 2.8 were
  read at `712be869`; sections 2.9 to 2.16 and the new items in
  section 8 at `69205e0f` (PR #550), and checked a second time
  against the code at `c29f6d46` (PR #551, which changed only the
  layout of the Scout list). PR #553 (the Expired section) is
  reflected in 2.0 and in the Dashboard row of 2.12.
- **Written from the code**, not from the backlog or the manuals. Those
  say what was intended and what a screen looks like; this says what the
  code does.
- **Keep it current.** Every PR that changes what the platform does
  updates this file in the same PR (`AGENTS.md` convention 13;
  `docs/BACKLOG.md` "How to keep this current", rule 7).
- **How to read it.** Each section opens in plain words. The paragraphs
  marked **For an engineer** hold the facts someone would need to
  rebuild that part.
- **What "not read" means.** Where a file was not opened, the map says
  so instead of guessing. Each section ends with its own "not read"
  list.

| Part | Sections | State |
|---|---|---|
| 1 | 1 The platform in one page · 3 Data · 4 Background jobs · 5 AI · 6 Outside services and secrets · 7 Quality gates | written (PR #550) |
| 2 | 2 Every function, by lifecycle stage (Identify to Measure), with solicitations and compliance | written (PR #552) |
| 3 | 2.9 to 2.16 The functions around the lifecycle (customer relations, platform intelligence, notifications, operations, administration, billing, platform staff, sign-in) · 8 Overlaps, retired code and gaps | written (PR #554) |

Section 8 collects every overlap and gap found while reading, in one
place, grouped by kind. Each is a statement of what the code does;
none is ranked and none has been acted on.

---

## 1. The platform in one page

**In plain words.** ForgeAXI is one web application. Every company that
uses it (a "tenant", stored as an *organization*) shares the same
application and the same database. What keeps one company's data apart
from another's is a rule followed in the code: every stored record
carries the company it belongs to, and every read and write asks for
that company's records only. Automatic checks refuse a change that
breaks the rule. The database itself does not enforce it.

### 1.1 What it is built from

| Piece | What is used | Where |
|---|---|---|
| Application | Next.js 14.2 (App Router), React 18, TypeScript | `src/app`, `package.json` |
| Hosting | Vercel: the app, a preview per pull request, 17 scheduled jobs | `vercel.json` |
| Database | One PostgreSQL database (Neon), with the pgvector extension for search by meaning | `src/db/index.ts`, `src/db/schema.ts` |
| Database access | Drizzle ORM over one `pg` connection pool | `src/db/index.ts` |
| Sign-in | NextAuth v5 (beta): password, Google, Microsoft Entra ID; a second step by authenticator app, passkey or recovery code | `src/auth.ts`, `src/auth.config.ts` |
| Files | Cloudflare R2 object storage; the browser uploads straight to it | `src/lib/storage.ts`, `src/lib/uploads.ts` |
| AI | Anthropic by default, called over plain HTTP; OpenAI for embeddings | `src/lib/ai.ts`, `src/lib/embeddings.ts` |
| Email out | Resend | `src/lib/email.ts` |
| Email in | A shared Exchange mailbox read through Microsoft Graph | `src/lib/inbound-graph.ts` |
| Payments | Stripe | `src/lib/stripe.ts` |
| Editor | TipTap; a separate real-time editing service exists in `services/collab` (see 6.2) | `src/components`, `services/collab` |
| Documents | Word export by `docxtemplater`; Excel by `exceljs`; PDF by Browserless or CloudConvert | `src/lib/docx-render.ts`, `src/lib/pdf.ts`, `src/lib/docx-to-pdf.ts` |

Size at this commit: 122 database tables, 184 migration files, 120
screens (`page.tsx`), 45 API routes of which 17 are scheduled jobs, 109
server-action files, 41 AI features that send a prompt plus 2 embedding
features.

### 1.2 How a request flows

**In plain words.** A person opens a screen. The application checks they
are signed in and have passed the second step, finds which company they
belong to, reads that company's records, and draws the page. When they
press a button, a small piece of server code (a "server action") runs
the same checks again, writes the change, records it in the audit log,
and refreshes the page.

**For an engineer.**

1. **Middleware** (`src/middleware.ts`, `src/auth.config.ts`). Every
   path needs a session except a fixed public list: the sign-in,
   sign-up, verify-email, forgot- and reset-password pages and their API
   routes, `/request-trial`, `/request-access` and
   `/request-access/confirm` with their two API routes, `/pricing`, `/api/auth`,
   `/api/samgov/health`, `/api/error-report`, `/api/cron/*`,
   `/api/webhooks/stripe`, `/api/v1/*`, `/review/*` and `/partner/*`.
   The public API routes each do their own check (a secret, a signature
   or a token; see 1.4).
2. **Page or server action.** There is no shared gate in the layout:
   `src/app/(app)/layout.tsx` only draws the shell. Each page and each
   action calls a gate from `src/lib/auth-helpers.ts` itself:
   - `requireAuth()`: a signed-in user who has passed the second step.
   - `requireCurrentOrg()`: the same, and returns the company to work
     in. This is the gate nearly every tenant action opens with.
   - `requireOrgMember(orgId)`, `requireOrgAdmin(orgId)`: membership or
     the admin role in a named company; a refusal is audited.
   - `requireSuperadmin()`: the platform's own staff
     (`user.is_superadmin`); a refusal is audited.
   - `requireApiTenant()` (`src/lib/api-tenant.ts`): the same as
     `requireCurrentOrg()` for API routes; answers 401 instead of
     redirecting.
3. **Database.** Queries go through Drizzle with
   `eq(table.organizationId, organizationId)` in the `where`.
4. **Audit.** `recordAudit()` after a write, `recordRead()` on a
   sensitive read, `recordAuthDenied()` on a refusal
   (`src/lib/audit-log.ts`). All three are best-effort: a failure to
   write the audit row never fails the action.
5. **Slow work** is handed to a background job (section 4) so the
   request can answer.

Streaming: the AI chat and AI draft routes (`/api/ai/chat`,
`/api/ai/draft`) answer as a server-sent event stream.

### 1.3 How companies are kept apart

**In plain words.** Three things, in order of strength:

1. Every table that holds a company's data has a column naming the
   company, and that column can never be empty. If a company is
   deleted, the database removes its rows with it.
2. The code asks for one company's rows at a time. The company comes
   from the signed-in person's membership, never from anything the
   browser sends.
3. Automatic checks on every pull request read the code and the
   database definition and fail if a query on a company's table has no
   company filter, or if a new table breaks rule 1.

What there is **not**: the database does not enforce the separation on
its own (no row-level security). A query written without the filter
would return every company's rows; the checks in point 3 exist to stop
such a query being merged.

**For an engineer.**

- **No row-level security and no per-request tenant setting.** A search
  of `src`, `drizzle`, `next.config.mjs` and `vercel.json` for
  `set_config` and `ROW LEVEL` finds nothing. The application connects
  with one database role (`DATABASE_URL`).
- **Where the current company comes from.** The session token carries
  `organizationId` and `role`. On every token refresh `enrichFromDb()`
  (`src/auth.ts:24-61`) re-reads them: the first *active* membership in
  a company that is not disabled, with `limit(1)` and **no ordering**.
  The schema allows a user several memberships
  (`membership` has the key user + organization), but there is no
  company switcher: a user with two active memberships works in
  whichever the database returns first.
- **Platform staff looking at a company.** `requireCurrentOrg()`
  (`src/lib/auth-helpers.ts:138-165`) swaps in the target company when
  a superadmin has an open impersonation session. The session needs a
  written reason (8 to 500 characters), lasts one hour, is recorded in
  `superadmin_impersonation_session`, and its start and end are audited
  in the target company (`superadmin.assume_start`,
  `superadmin.assume_end`). It is read-only: the middleware answers 403
  to any server action or non-GET request while the impersonation
  cookie is present, except the route that ends it.
- **The static checks** (the "Multi-tenant isolation check" gate, 7.1):
  - `scripts/check-isolation.mjs`: a server action, API route or
    server component that touches a tenant table must call a gate and
    reference `organizationId`; a library function that touches one
    must reference `organizationId`; a vector search (`<=>`) must sit
    in SQL that filters `organization_id`; every join of a tenant table,
    in any action, route, library or component file, must check that
    table's own `organizationId` in the join condition or the same
    statement, with no exception list (rule F, BL-TENANT-AUDIT part 2b,
    PR #603); every single-table read (`.from(t)`) of a tenant table in
    an action, route or library file must check `t`'s own organization
    in the same statement, or say why not in an `// isolation:` comment
    above it (rule G, part 2b-2, PR #604: 747
    reads, 20 with a written reason; comments never count as the check);
    an `alias()` of a tenant table counts as the table, and a raw SQL
    INSERT / UPDATE / DELETE on one must name `organization_id` (rule H,
    part 2c-3, PR #607). Since part 2d-1 a function whose parameters
    open with an object type on their own line is read to its real
    body (before, the check read only the parameter block, so many
    actions and every API route escaped the function rules), and a
    table that gains `organization_id` by `ADD COLUMN IF NOT EXISTS` is
    watched. Exceptions are listed, each
    with a reason, in `.isolation-allow.json` (14 entries: the two
    public token links, the Stripe webhook, the superadmin screens
    under `/admin`, the invite landing page, the platform approval
    queue, the AI-log retention sweep and source-request triage).
  - `scripts/check-tenant-firewall.mjs`: on every tenant table
    `organization_id` must be NOT NULL, reference `organization` with
    ON DELETE CASCADE, and lead an index.
- **Child tables** (BL-TENANT-AUDIT part 2d, S-1): ten tables reached
  only through a parent are gaining `organization_id`; the three
  opportunity children have it since migration 0208 (part 2d-1), with a
  trigger (`forge_org_from_opportunity`) that fills it from the
  opportunity when an insert leaves it out and refuses another
  company's; the five review tables since migration 0209 (part 2d-2),
  with the same kind of trigger from the proposal
  (`forge_org_from_proposal`, for the round) and from the round
  (`forge_org_from_review`, for its four children); `compliance_item`
  since migration 0210 (part 2d-3) and `proposal_section` since
  migration 0211 (part 2d-4), both with the proposal's trigger; with
  that all ten have it (`docs/design/BL-TENANT-AUDIT_PART2D_S1.md`).
- **A runtime check** also exists: 113 test files under
  `tests/isolation` run against a real database in the "Runtime
  isolation tests" gate, and the table `isolation_check_result` stores
  results of isolation probes (how those probes are started: not read).
- **Vector search.** The two search-by-meaning indexes
  (`knowledge_entry`, `knowledge_artifact_chunk`) cover all companies
  at once, so every such query must filter by company; the static check
  above enforces it.
- **Tables with no company column** are either the platform's own
  (plans, promotion codes, SAM.gov notice copies, the certification
  registry, the extraction test set) or reach a company through their
  parent (a proposal's sections, a review's comments). Section 3 marks
  each one.

### 1.4 Ways in that do not use a signed-in session

| Way in | How it proves itself | What it can do |
|---|---|---|
| Scheduled jobs `/api/cron/*` | `Authorization: Bearer` + `CRON_SECRET`, compared in constant time by `verifyCronAuth` (`lib/cron-auth.ts`); refuses to run at all if the secret is not set; a failed run answers "Cron run failed; see logs.", the detail only in the log | Section 4 |
| Stripe webhook `/api/webhooks/stripe` | Stripe's signature (`STRIPE_WEBHOOK_SECRET`); the company is found from the stored Stripe customer id, never from the payload | Billing state |
| REST API `/api/v1/*` | A company's API token (`forge_` + 32 random bytes; only its SHA-256 is stored) | Read-only: `me`, opportunities, proposals, one proposal section, the OpenAPI description. 120 requests a minute per token; up to 20 live tokens per company; needs the plan feature `apiAccess`; every successful read is audited (`api.v1.read`). No per-token scopes |
| Bid/no-bid review link `/review/[token]` | A random token (24 bytes), valid 72 hours; only its sha-256 is stored in `opportunity_review_request.token` (BL-TENANT-AUDIT part 2a-2, migration 0206 hashed the earlier ones) | Read one opportunity's review request and submit a recommendation once (one claiming UPDATE; every statement after the token lookup is scoped by the request row's organization, BL-TENANT-AUDIT part 2c, PR #605); each load is audited |
| Partner link `/partner/[token]` | A random token (24 bytes), valid 14 days; only its SHA-256 is stored | Read and answer that partner's own capability questions; opening and saving are audited |
| Public forms | Rate limits per address (register 5/hour, trial request 3/hour, access request 5/hour per address and 3/day per email, forgot password 5/hour per IP and 3/hour per address, reset password 10/hour per IP and per address, error report 60/hour) | Create an account, a trial request or an access request, start a reset, report a browser error |
| Access request confirmation `/request-access/confirm` | A one-time token (32 bytes), valid 24 hours; only its SHA-256 is stored | Confirm one request's address, which routes it (BL-ACCESS-REQUEST phase 2a) |
| `/api/samgov/health` | Nothing | Reports whether SAM.gov answers; at most one live call per 30 minutes |

### 1.5 Sign-in and sessions, in brief

Section 2.16 lists the screens and their audit entries. The mechanics:

- **Ways to sign in:** email and password (bcrypt, 12 rounds; at least
  10 characters with upper case, lower case and a digit), Google,
  Microsoft Entra ID (optionally limited to named Entra tenants). An
  outside account is linked to an existing email only when an invite is
  pending (`src/lib/oauth-policy.ts`: not read).
- **Second step:** authenticator app (TOTP), passkey, or a recovery
  code. Five wrong codes in 15 minutes locks the step. The second step
  is **switched off** when `MFA_ENFORCEMENT=off` or when
  `FORGE_SECRET_KEYS` is not set; each sign-in that skips it is audited
  (`auth.mfa.bypassed`). A preview-only bypass code
  (`MFA_PREVIEW_BYPASS_CODE`) also exists.
- **Session:** a signed token (JWT), not a database session. 8 hours
  idle, 24 hours at most, 10 minutes to finish the second step. Once a
  minute it is checked against the user's `session_version`, the
  user's disabled flag and a platform-wide "sign everyone out" stamp.
- **One environment per session** (BL-ACCESS-REQUEST phase 1,
  `src/lib/session-environment.ts`): the token carries one company,
  set at sign-in for a person with one and by the picker
  (`/choose-environment`) for one with more; never changed by the
  refresh, which on every request checks the person is still an active
  member of it and ends the session when not. Switching signs out and
  in again. `requireOrgMember` / `requireOrgAdmin` accept only the
  session's company (`auth_denied`, `other_environment`). Audited:
  `session.environment_selected`.
- **Sign-up:** `SIGNUP_MODE` is `open`, `invite_only` (the default) or
  `disabled`. A new user whose email domain does not already belong to
  a company gets a company of their own and is its admin.
- **Rate limits** are counters in the database (`rate_limit_counter`),
  not a separate service: sign-in 10 per email and 60 per address per
  15 minutes. They fail closed (a database error refuses the attempt).
- **Roles inside a company:** admin, capture, proposal, author,
  reviewer, pricing, viewer (the default).

### 1.6 Files

**In plain words.** A file never passes through the application on its
way in. The browser asks for permission to upload, sends the file
straight to storage, and the application then checks it and files it.

**For an engineer.** `src/lib/uploads.ts`, `src/lib/upload-policy.ts`,
`src/lib/storage.ts`; ledger table `file_upload`.

1. *Intent*: a pending ledger row and a presigned PUT for a key the
   server builds (`org|tmp/{orgId}/uploads/{uuid}`). The link lives 15
   to 60 minutes depending on size.
2. *Upload*: the browser PUTs to R2.
3. *Complete*: the server checks size, type and the file's first bytes
   (and zip limits for Office files) and marks the row stored.
4. *Claim*: the action that wants the file claims it by upload id
   (stored → claiming → claimed), reads verified bytes, then finishes,
   releases or fails the claim.
5. *Sweep*: the jobs schedule (4.1, row 9) expires unclaimed files after
   24 hours, deletes their objects, and removes ledger rows 90 days
   after the purge.

Limits: a document up to 500 MiB (`UPLOAD_MAX_FILE_MB`, hard ceiling
1 GiB); a Word template or chat attachment 50 MiB; 10 pending and 200
stored uploads per user; 50 GB a day per company
(`UPLOAD_DAILY_GB_PER_ORG`); the plan's storage quota on top. **Files
are not scanned for viruses**: nothing in the code does it.

If R2 is not configured the code keeps files in memory; production and
staging refuse uploads in that state. A proxy mode
(`UPLOAD_TRANSPORT=proxy`) sends small files through
`/api/uploads/[uploadId]` (4 MiB at most on Vercel).

### 1.7 What starts up with the application

`src/instrumentation.ts` runs once when a server instance boots:

1. Checks the required settings (`DATABASE_URL`, `AUTH_SECRET`); in
   production a missing one stops the boot.
2. **Applies any new database migrations** (7.3), under a lock so two
   instances cannot both do it, within 8 seconds. Since BL-STAB-20 the
   production build has already applied them, so this finds nothing
   pending unless the build skipped them.
3. Checks the database matches what the code expects.
4. Compares the environment's name with a marker stored in the
   database, so a production build cannot run against a preview
   database or the reverse; on a mismatch, production and staging exit.

**Not read for this section:** `src/lib/oauth-policy.ts`; the passkey
and second-step action bodies; `src/lib/upload-verify.ts`;
`src/lib/secret-box.ts`; `src/lib/env-marker.ts` beyond a search; the
full bodies of the three check scripts (their header comments and exit
points were read); how `isolation_check_result` rows are produced.

---

## 2. Every function, by lifecycle stage

**In plain words.** This section walks the eight stages in
`src/lib/lifecycle.ts` and lists what a person can do at each one.
For every function it says where it is on screen, what it stores,
whether it uses AI and whether that use takes one of the company's
monthly **AI requests**, what it calls outside the platform, and what
it leaves in the audit log.

How to read the tables:

- **Where**: the screen, then the code that does the work. Paths are
  shortened: `app/` is `src/app/(app)/`, `lib/` is `src/lib/`.
- **Stores**: the tables written (section 3 says what each holds).
- **AI**: the feature name from section 5.6, then **charged** if the
  code takes an AI request for it or **not charged** if it does not.
  Every AI call uses AI tokens either way (5.3). "none" means no AI.
- **Audit**: the action name written to `audit_log`. "none" means the
  function leaves no audit entry.

### 2.0 Three facts that hold across all eight stages

**1. Almost nothing checks a person's role.** Nearly every function
below is open to any signed-in member of the company: the code checks
that the person belongs to the company and stops there. The seven
roles (1.5) are checked in only these places:

| What | Who may |
|---|---|
| Scout settings, run Scout, Scout learning, the bid email address, the company's SAM.gov key, reading held bid emails, the procurement portals and their sign-ins (BL-SCOUT-PORTAL-LOGIN) | company admin |
| Proposal templates | company admin |
| Accepting or rejecting tracked changes | the section's owner, or a company admin |
| Deleting a review comment | its author |
| Marking a next action done or not now | the opportunity's owner, Capture role, or admin |
| Sending or recording a submission, attaching a receipt, replying to the government | a company admin, or the person named as the proposal's proposal manager or capture manager |
| Overriding the export or sign-off gate | a company admin or the proposal's named proposal manager, with a written reason |
| Confirming, editing or retiring a lesson; drafting lessons by hand | admin or Capture role |

Everything else, including deleting an opportunity or a proposal,
recording Go or No-Go, signing the charter, moving a stage, closing a
review and recording an outcome, can be done by any member.

**2. The stage shown on screen is worked out from two stored values.**
An opportunity stores one of ten pipeline stages
(`opportunity.stage`); a proposal stores one of ten colour-team stages
(`proposal.stage`). The eight lifecycle stages are a view over them:

| Lifecycle stage | Stored opportunity stage | What moves it on |
|---|---|---|
| Identify | (none: this is where opportunities are created) | creating one puts it in `identified` or `sources_sought` |
| Evaluate | `identified`, `sources_sought`, the capability matrix or the compliance matrix not complete (BL-COMPLIANCE-OPP b) | answering the last row of the two matrices. Nothing is stored: it is worked out each time, and clearing an answer moves it back |
| Decide | the same two, both matrices complete (built, every row answered) | recording Go or Partner → `qualification`; No-Go → `no_bid` |
| Capture | `qualification` | "Move to Plan" → `capture` |
| Plan | `capture` | "Move to Develop" → `pre_proposal` |
| Develop | `pre_proposal`, `writing` | a submission → `submitted` |
| Deliver | `submitted` | recording the outcome → `won`, `lost`, `no_bid` |
| Measure | `won`, `lost`, `no_bid` | (end) |

**The names on screen** (BL-STAB-14b item 2, BL-NAV-LIFECYCLE phase 9,
2026-12-10; `STAGES` in `src/lib/opportunity-types.ts` and the Reports
funnel's map in `src/lib/reports-logic.ts`): `identified` Identify,
`sources_sought` Evaluate (Decide on the opportunity's header when its
matrix is complete), `qualification` Capture, `capture` Plan,
`pre_proposal` and `writing` Develop, `submitted` Submitted, `won` Won,
`lost` Lost, `no_bid` No bid. Until then they read Identified,
Evaluated, Qualified, Captured, Developed, Closed-Won and Archived, one
step behind the lifecycle from Qualified on. Each stage's short code is
its lifecycle step (1, 2, 4 to 7; W, L, NB).

**Expired is a view too** (BL-EVAL-EXPIRED, PR #553; every stage
before Submitted since BL-PIPELINE-EXPIRED, 2026-12-09). An opportunity
at `identified`, `sources_sought`, `qualification`, `capture`,
`pre_proposal` or `writing` (`EXPIRING_STAGES`) whose response date
(`opportunity.response_due_date`) is before today, by UTC calendar
day, is shown under **Expired** and not at its stage: an Expired tile
on the Dashboard and the Opportunities list, an Expired panel on
Pipeline → Evaluate and Decide, a notice on the opportunity's own
page. Nothing is stored and nothing is deleted: one function,
`isExpired()` (`lib/opportunity-expired.ts`), works it out on each
page load, so a date moved by an amendment or an edit brings the
opportunity back. **On the Pipeline page and its stage pages only**,
an expired opportunity is shown for 7 days after its date
(`EXPIRED_SHOWN_DAYS`; `daysPastDue`) and then hidden
(`isHiddenExpired`): left out of the funnel's counts, the stage lists
and the stage pages' Expired panel; the Opportunities list, the
Dashboard and the reports keep it (owner, 2026-12-09: "Hide, keep the
record"). Nothing is stored for this either. The reports count an
expired opportunity at its stored stage.

Stage changes go through one function, `applyOpportunityStage()`
(`lib/opportunity-stage.ts`), which updates the stage, adds a timeline
note, writes the audit entry `opportunity.advance_stage` or
`opportunity.gate_decision`, and fires the notification rules. There is
one exception (2.2, "Ask for a bid/no-bid view").

**The Pipeline page** (`/pipeline`, `app/pipeline/page.tsx`,
BL-PIPELINE-FLOW, owner 2026-12-03) draws a horizontal funnel across
the top (BL-PIPELINE-FUNNEL-H: entered, each active stage's count now
and full value, won; under it the submitted-of-entered value ratio and
selected : submitted : won, all from `buildFunnelData` in
`app/pipeline/funnel-stats.ts`; full value is `fullValueOf` in
`lib/pipeline-drill.ts`) and, below it, each stage's first five opportunities in the page's
time window (soonest due first, then the expired ones, the most
recently passed first; `lib/pipeline-next.ts` `firstPerStage`), with **See all N** when there are more (the same
filtered list the band opens). Each row shows labelled columns
(BL-PIPELINE-COLUMNS): Source (`pipelineSource` in `lib/pipeline-next.ts`
from `opportunity.source`, `source_url` or the SAM.gov `notice_id`, and,
for `manual`, the creator's `user.name` or email through
`created_by_user_id`; a portal is named by its link's host), Customer
(`agency`), Issue date (`release_date`) and Close date
(`response_due_date`). Each row has the step to the next stage:
**Move to Evaluate** (Identified → Evaluated), **Move to Qualify**,
**Move to Capture**, **Move to Develop**, **Mark submitted**; a
Submitted row's **Record outcome** opens the opportunity; an expired
row has a red **Expired** tag instead (BL-PIPELINE-EXPIRED). The move is
`movePipelineStageAction` (`app/pipeline/actions.ts`): it checks the
stage the page saw is still the stored one (a second click never skips
a stage) and refuses an expired opportunity, then calls `applyOpportunityStage()` with source
`pipeline_move` (audit `opportunity.advance_stage`, timeline note,
rules). After a move the page reloads with `?moved=<id>`: the opportunity
leads the list of the stage it is in now, marked "Moved to Evaluate"
(`movedLabel`). **Canceled pursuit** under the funnel lists the no-bid
opportunities (first five, See all). It stores nothing else, calls no outside service and takes no
AI request. `?added=<id>` names an opportunity just added from Scout
above the funnel and puts it first in its stage's list.

**3. Which AI features take an AI request.** Read from each feature's
own code:

| Takes one AI request per use | Takes none (tokens only) |
|---|---|
| Scout triage; reading a bid-alert email; the Analysis Report; building the capability matrix (one per 40 requirements); suggested matrix answers; partner ranking; partner rating; charter draft; outline from Section L; section draft (two for an A/B draft); section chat; web research; health scan; graphics suggestions; AI pre-review (one for up to 8 calls); review summary; compliance pre-flight; compliance auto-map; dictation on the server; reading a government reply; winner analysis; protest check; lesson drafting; loss narrative | reading a solicitation (15 to 39 calls for a large RFP); the solicitation AI review; clarification questions; the pursuit brief; the pasted eBuy and GSA readers; the citation check inside every cited draft; mining a file or a finished proposal for knowledge; every embedding; the compliance auto-map when "prepare ahead" runs it overnight |

### 2.1 Identify

**In plain words.** Where opportunities come from. One page,
`/pipeline/identify`, with two tabs: **Scout** (what the platform
found, plus a bar to search SAM.gov, paste an eBuy or GSA notice, or
read emailed bid alerts) and **Create** (add one by hand or from an
uploaded document). The older addresses `/opportunities/scout`,
`/opportunities/new` and `/opportunities/import/*` only redirect here.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| See Scout's finds, with fit and reasons | Scout tab · `lib/scout.ts` | nothing | none | none |
| Set Scout's criteria (keywords, extra NAICS codes, agencies, look-back, and what to leave out: codes, agencies, set-asides we do not qualify for). Admin | `app/opportunities/scout/actions.ts` `saveScoutProfileAction` | `scout_profile` | none | `scout.profile.update` |
| Run Scout now, search once from the bar, or "search every open notice". Admin | same file, `startScoutRunAction`, a background job `scout_run` on the organization (BL-STAB-15 part 4a, `handleScoutRun` in `lib/ai-jobs-scout.ts`, payload rules in `lib/scout-job-logic.ts`) → `runScoutForOrganization` | `scout_run`, `scout_candidate` | `opportunity_triage` **charged**, up to 25 finds a run; Scout keeps a fifth of the month's requests for the rest of the product. Embeddings for fit | `scout.run` |
| (Nightly) Scout runs by itself | schedule 11 (4.1) | the same | the same, as a half-price batch | **none** for a scheduled run |
| Add a find to the pipeline; the find leaves every Scout list and the person lands on the Pipeline page (BL-PIPELINE-FLOW: `/pipeline?added=<id>`; the same for a pasted eBuy RFQ, a GSA email with every file filed, and a SAM.gov search import). The "Recently rejected" line lists rejected finds only | `decideScoutCandidateAction`; `listScoutCandidates` status `decided` reads `dismissed` only | `opportunity` (owner = the person), `scout_candidate`; queues the notice's files | none | `scout.candidate.import` |
| Reject a find, "Not for us", with a reason (the button read "Set aside" until BL-SCOUT-REJECTED) | the same action | `scout_candidate` (reason, note) | none | `scout.candidate.dismiss`, with the reason in the entry |
| See the rejected finds; add one, or put it back (BL-SCOUT-REJECTED) | Scout tab, **Rejected** · `lib/scout.ts` `listScoutCandidates` status `rejected`, `countRejectedScoutCandidates`; add is `decideScoutCandidateAction` (allowed from rejected); put back is `restoreScoutCandidateAction` → `restoreScoutCandidate` | `scout_candidate` (put back: status `new`, reason, note, grade and decider cleared) | none | `scout.candidate.import` with `fromRejected`; `scout.candidate.restore` with the withdrawn reasons |
| Take back an "Add to pipeline" (BL-SCOUT-UNDO-ADD): **Remove from pipeline** on the opportunity's page, **Undo** on the Pipeline page's "added" line; only while the opportunity is at the stage Scout put it in (`stageFor`) and its find is still `imported` | `app/pipeline/actions.ts` `removeFromPipelineAction` → `lib/scout-undo.ts` `removeAddedByMistake` (`scoutUndoCandidate` decides whether it is offered); the stage through `applyOpportunityStage` with source `added_by_mistake`, which skips the rules event and brief grading | `scout_candidate` (status `new`; grade, decider and `opportunity_id` cleared), `opportunity` (stage `no_bid`), `opportunity_activity` ("Added by mistake") | none | `scout.candidate.unimport` (opportunity, stage left, reason); `opportunity.gate_decision` |
| See Scout's suggestions after the same "Not for us" reason repeats five times (BL-SCOUT-WHY). Admin | Scout tab · `lib/scout-suggest.ts`, `lib/scout.ts` `listScoutSuggestions` | nothing | none | none |
| Accept a suggestion (a code or agency goes on a leave-out list, or the set-aside switch goes on) or decline it. Admin | `answerScoutSuggestionAction` | `scout_profile` | none | `scout.suggestion.accept`, `scout.suggestion.decline` |
| Switch Scout's learning on or off; reset it. Admin | `setScoutLearningAction`, `resetScoutLearningAction` | `scout_profile` | none | `scout.learning.switch`, `scout.learning.reset` |
| Search SAM.gov live | SAM.gov source · `POST /api/import/sam` (BL-STAB-15 part 4b, a plain request) → `app/opportunities/import/actions.ts` `loadSamGovOpportunitiesAction` | nothing | none | none |
| Read more notice descriptions for a keyword | `POST /api/import/sam/descriptions` (BL-STAB-15 part 4b, a plain request) → `readSamDescriptionsAction` (10 notices a call) | nothing | none | none |
| Import ticked SAM.gov notices | `POST /api/import/sam/add` (BL-STAB-15 part 5a, a plain request) → `importSamGovOpportunitiesAction` (100 at most) | `opportunity` (**no owner set**); queues each notice's files | none | `opportunity.import`, one entry for the batch |
| Paste a GSA eBuy request | eBuy source · the reading through `POST /api/import/ebuy` (BL-STAB-15 part 4b, a plain request) → `parseEbuyTextAction`; the create in `app/opportunities/import/ebuy/actions.ts` | `opportunity`, `opportunity_activity` | `ebuy_extract` **not charged** | `opportunity.create_from_ebuy` (the reading step itself: none) |
| Paste a forwarded GSA email with its attachments | GSA source · the reading through `POST /api/import/gsa` (BL-STAB-15 part 4b, a plain request) → `parseGsaTextAction`; the create in `app/opportunities/import/gsa/actions.ts` | `opportunity`, `opportunity_activity`, a `solicitation` per attachment; queues their reading | `gsa_extract` **not charged** | `opportunity.create_from_gsa` |
| Create an opportunity by hand | "No document? Enter the opportunity by hand" on the Create tab, or New opportunity (`/opportunities/new`): the review page empty, `/pipeline/review` (BL-REVIEW-PAGE; the form was on the Create tab until 2026-12-04) · `app/opportunities/actions.ts` `createOpportunityAction` | `opportunity` | none | `opportunity.create` |
| Upload a document on Create without reading it; see it under "Uploaded documents" (every root solicitation of the company with no opportunity, newest 25, with its status, uploader and date) | Create tab · `CreateSection.tsx`, `UploadedDocumentRow.tsx`; `createSolicitationFromUploadAction` with `read: false` (a batch's base: `fileSolicitationBatchAction` with `read: false`) | `solicitation` with `parse_status` `uploaded`; no job queued (BL-CREATE-UPLOAD part 2) | none | `solicitation.upload` with `readLater: true` |
| "Analyze" (and Re-try) on an uploaded document (labelled "Analyze / Add to pipeline" until 2026-12-04) | Create tab · `startSolicitationReadAction` in `app/solicitations/actions.ts`, a background job `solicitation_read` (BL-CREATE-UPLOAD part 2, migration 0200; the same read as `solicitation_parse`, `handleSolicitationRead` in `lib/jobs.ts`); refused for an amendment, a document on an opportunity or one being read | the solicitation's reading; the job's `result` links to the review page (`/pipeline/review`) | `solicitation_extract` **charged** (checked at the click) | `ai_job.started` |
| Remove an uploaded document | Create tab · `deleteSolicitationAction` | deletes the `solicitation`, releases its file | none | `solicitation.delete` |
| Create one from an uploaded document | Create tab, "Review" once the read is done, then "Move to pipeline" on the form (2.3; "Check and add to pipeline" and "Create opportunity" until 2026-12-04) | `opportunity`, links the `solicitation` | none here | `opportunity.create` |
| Review a read document: Information Review and Validation | `/pipeline/review?from=<solicitation>` (`app/(app)/pipeline/review/page.tsx`; BL-REVIEW-PAGE), opened by Review, Evaluate's documents list, the ribbon and the inbox note (older `?tab=create&from=` links redirect there): the already-in-pipeline warning (same solicitation number or notice id), what was read (fields counted by `review-logic.ts`, requirements, L and M, key dates), Read again (`startSolicitationReadAction`), the form with Move to pipeline at the top and bottom | reads `solicitation`, `opportunity` | none (Read again: `solicitation_extract`) | none to view |
| Open an uploaded document's original | "Open the original" on the review page · `GET /api/solicitations/[id]/file` (`readSolicitationFile` in `lib/opportunity-attachments.ts`), tenant-scoped; a PDF or picture opens inline, anything else downloads | reads the file from storage | none | `solicitation.file.read` (read audit) |
| Create the company's bid-alert email address. Admin | Portals source and Settings → Integrations · `app/settings/integrations/inbound-actions.ts` | `inbound_address` | none | `inbound_address.create` |
| (Automatic) An emailed bid alert becomes Scout finds | schedule 12 → job `inbound_email_parse` · `lib/inbound-bids.ts` | `inbound_email`, `scout_candidate` | `inbound_bids` **charged** | `inbound_email.receive`, `inbound_email.read` |
| (Automatic) A company's procurement portals read into Scout each night (BL-SCOUT-PORTAL-LOGIN part 2b) | the scout cron, after the Scout → `queueNightlyPortalReads` → jobs `portal_read` · `lib/portal-read.ts`, `lib/portal-list-read.ts`; finds written by `createBidFinds` (`lib/inbound-bids.ts`, shared with the bid emails) | `organization_portal`, `scout_candidate` (`portal_login`) | `portal_read` **charged**; Browserless minutes | `portal.credential_used`, `portal.read` |
| Read a held or failed bid email. Admin | `app/opportunities/scout/inbox-actions.ts`, `startReadBidsAction`, a background job `inbound_email_read` (BL-STAB-15 part 4a, `handleInboundEmailRead` in `lib/ai-jobs-scout.ts`) | the same | `inbound_bids` **charged** | `inbound_email.read` |
| Ask for a new opportunity source | `app/opportunities/import/source-requests/actions.ts` (10 a day per company) | `opportunity_source_request` | none | `source_request.create` |
| Save or remove the company's own SAM.gov key. Admin | Settings → Integrations · `lib/samgov-key.ts` | `organization_samgov_key` (encrypted; removal deletes it) | none | `settings.samgov_key.set`, `.test_failed`, `.remove` |
| Edit an opportunity | `updateOpportunityAction` | `opportunity` | none | `opportunity.update` |
| **Delete an opportunity** (any member; removes it and what hangs from it) | `deleteOpportunityAction` | deletes `opportunity` | none | `opportunity.delete` |

**For an engineer.**

- **Outside calls.** SAM.gov search: one request per NAICS code, up to
  10 codes, 1,000 rows each; the first "search every open notice" reads
  up to 8 pages over 364 days. Notice descriptions come from the
  platform's own copy (`sam_notice`) first, then live from SAM.gov
  (30 live reads a run on the platform key, 10 on a company key).
  Emailed alerts come through Microsoft Graph (4.1, row 12).
- **A sender that fails SPF and DKIM is held**, not read, until an
  admin reads it.
- **Scout deletes its own waiting finds** on each full run (stale,
  folded, re-scored); a find someone has decided on is never deleted.
- **Platform staff** have three screens here: `/admin/sam-notices`
  (the notice copy: switch, run now, spot check), `/admin/samgov-keys`
  (remove a company's key with a reason; re-encrypt all keys) and
  `/admin/source-requests` (triage). Each writes an audit entry.
- **In stub mode** Scout scores but does not triage; the pasted readers
  return an empty form.

**Not read for 2.1:** `lib/scout-logic.ts`, `scout-fit.ts`,
`scout-learn.ts` (how fit and learning are calculated: constants only);
`lib/samgov-match.ts`; `lib/recompete-*.ts` bodies; most of
`lib/samgov.ts`; every browser component (only which actions they call).

### 2.2 Evaluate and Decide

**In plain words.** Two stages over the same opportunities. In
**Evaluate** the team reads the solicitation, runs the analysis and
answers the capability matrix. When every row has an answer the
opportunity appears under **Decide**, where Go, No-Go or Partner is
recorded. A decision made before the earlier steps are complete needs
a written justification, and the justification is kept.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Open or download any document attachment of the opportunity (a PDF or a picture opens in a new tab; anything else downloads as plain bytes) | Overview's **Attachments**, top of the right column under Next action (BL-OPP-OVERVIEW-LAYOUT) · `GET /api/opportunities/[id]/attachments/[kind]/[fileId]` · `lib/opportunity-attachments.ts` | nothing | none | `opportunity.attachment.read` (a read: the file's kind, id, name, size, and whether it opened) |
| Run the Analysis Report (win probability, brief, and a tying call) | `/opportunities/[id]/analysis`, or Overview → **Analyze** (BL-PIPELINE-FLOW 2b; the Overview also summarises the capability matrix and the questionnaire, `EvaluateSections.tsx`) · `lib/opportunity-analysis.ts` | `opportunity_report` (a new numbered version each time), sometimes `ai_brief` | `analysis_report` **charged**; may also call `opportunity_brief`, not charged | `opportunity.report.save` |
| Get, refresh or rate the pursuit brief | Overview · `app/opportunities/[id]/ai/actions.ts` · `lib/briefs.ts` | `ai_brief` | `opportunity_brief` **not charged**; a brief under 24 hours old on unchanged facts is reused | `opportunity.brief.generate`, `ai_brief.feedback` |
| Build or rebuild the capability matrix **and the compliance matrix** (one run fills both, BL-COMPLIANCE-OPP a1: each request returns the capability rows and the compliance items; standing rows and Section L rows are added without AI; every requirement lands on one row of one matrix) | `/opportunities/[id]/capability` · `lib/capability-matrix-build.ts`, `lib/compliance-matrix-types.ts` | `opportunity_capability_matrix`, `opportunity_compliance_matrix`; partner answers are re-keyed | `capability_questions` **charged**, one per 40 requirements; 10 builds an hour | `opportunity.capability_questions.build` |
| Answer or clear a row (have it proven, have it unproven, partly, gap a partner fills, gap, not applicable) | `app/opportunities/[id]/capability-matrix-actions.ts` | the matrix | none | `…capability_questions.answer`, `.clear_answer` |
| Answer, clear, add, reword or delete a compliance item; confirm or dismiss a suggestion; comment on a row (BL-COMPLIANCE-OPP a2; Can meet / Cannot meet / N/A; standing rows are not edited or deleted) | `/opportunities/[id]/compliance` · `app/opportunities/[id]/compliance-matrix-actions.ts` · `lib/compliance-matrix-store.ts` | `opportunity_compliance_matrix` | none (Build and Suggest answers are the capability matrix's jobs: one run fills both) | `opportunity.compliance_matrix.answer`, `.clear_answer`, `.dismiss_suggestion`, `.add`, `.edit`, `.remove`, `.comment` |
| Add, edit or remove a row; comment on a row | same file | the matrix | none | `….add`, `.edit`, `.remove`, `.comment` |
| Ask for suggested answers; dismiss one | same file | the matrix (suggestions only; nothing counts until confirmed) | `capability_suggestions` **charged**, only when the AI layer runs | `….suggest`, `.dismiss` |
| Export the matrix to Excel | `GET /api/opportunities/[id]/capability-matrix` | nothing | none | `….export` (a read) |
| Save a dated Matrix Report; open any report | the Capability page; `/report/[reportId]` | `opportunity_report` | none | `opportunity.report.save`; **opening a report: none** |
| Score the five factors (calculated from the capability matrix, past performance and the usual contract size; a score changed by hand asks why, BL-EVAL-AUTO) | `/opportunities/[id]/evaluation` · `saveEvaluationAction` · `lib/evaluation-auto.ts`, `lib/evaluation-auto-store.ts` | `opportunity_evaluation` (`manual_scores`: each hand-set score, its calculated value and the reason), `opportunity_activity` | none | `opportunity.evaluation.save` (with `manualChanges`); `opportunity.evaluation.auto_update` when a matrix answer moves the saved scores |
| **Record Go, No-Go or Partner** (reached from the Decision step, or, while the opportunity is in Evaluate with no decision, the steps row's **Decide early** link, owner decision 23, `lib/opportunity-steps.ts` `decideEarly`) | the same page · `decideOpportunityAction` → `lib/opportunity-decision-store.ts` | a new `opportunity_decision` row each time; the stage | none | `opportunity.decision`, with the steps bypassed and the justification in the entry |
| Change the stage from the older "Gate decision" panel | the same page, once past Evaluate · `setStageWithLogAction` | the stage, a timeline note | none | `opportunity.advance_stage`; **the reason is not in the entry** |
| Ask a colleague or an outsider for a bid/no-bid view by link | button on the opportunity · `app/opportunities/[id]/review/actions.ts`; the public page `/review/[token]` | `opportunity_review_request`, `opportunity_activity` | none | `opportunity.review.request`, `.link_loaded`, `.submit` |
| See and apply the win-probability estimate | Overview · `applyPwinEstimateAction` · `lib/pwin.ts` | `opportunity.p_win`, `pwin_snapshot` | none | `opportunity.pwin.apply` |
| Keep the list of competitors | `/opportunities/[id]/competitors` | `opportunity_competitor` (removal deletes) | none | `opportunity.competitor.create`, `.update`, `.delete` |
| Add or delete a timeline note | `/opportunities/[id]/activity` | `opportunity_activity` (**delete removes any timeline row, including a stage-change note**) | none | `opportunity.activity.create`, `.delete` |
| See similar past awards | `/opportunities/[id]/similar` | nothing | none | none |
| Draft clarification questions for the agency | `/opportunities/[id]/questionnaire` (2.3) | `solicitation_question_set` | `question_generator` **not charged** | `solicitation.questions.run` |
| Mark a next action done or not now | `app/opportunities/[id]/next-action-actions.ts` | `opportunity_next_action` | none | not read |
| Check SAM.gov now for amendments | `checkSamNowAction` → `lib/amendment-watch.ts` | new `solicitation` rows; queues their reading | through the queue | `opportunity.sam_watch` |

**For an engineer.**

- **"Matrix complete"** is `questions > 0 && answered >= questions`
  (`lib/opportunity-decision.ts:96`); "not applicable" counts as
  answered.
- **The decision's bypass rule is enforced on the server.** If the
  analysis has not run, the matrix is not built, or rows are
  unanswered, a justification of at least 20 characters is required;
  No-Go needs a category and 20 characters. This is the model for
  `AGENTS.md` convention 16.
- **Three roads lead out of Evaluate, and only one keeps a decision
  record.** (a) `decideOpportunityAction`: decision row, gap check,
  audited justification. (b) `setStageWithLogAction`: any member can
  set **any** stage; the reason is required only in the browser, not on
  the server; no decision row. (c) The review link: when an outside
  reviewer answers "Bid" and the opportunity is still `identified`, the
  code moves it straight to `qualification`
  (`app/opportunities/[id]/review/actions.ts:397-431`), without
  `applyOpportunityStage()`, without a decision row, without the gap
  check and without firing the notification rules. The public
  submit action has no rate limit.
- **The review link shows an outsider** the title, agency, NAICS,
  set-aside, value range and full description.
- **Similar awards** calls USAspending (20 results) on every page load,
  with no plan check and no audit entry. The brief calls USAspending
  only when `AWARDS_INTEL_ENABLED=1`.
- **Rebuilding the matrix** clears every suggestion and drops any
  answer (the company's or a partner's) whose row no longer exists.
- **Nothing deletes** a decision, a report, a brief or a
  win-probability snapshot.

**Not read for 2.2:** the prompt files; `lib/pwin-model.ts`,
`pwin-movers.ts`; the next-action libraries; most of `lib/briefs.ts`
outside the call; the browser components.

### 2.3 Solicitations and the compliance matrix

**In plain words.** A solicitation is the government's document (RFP,
RFI, RFQ) with its amendments, attachments and questions and answers.
The platform reads it, pulls out the instructions (Section L), the
evaluation criteria (Section M), the requirements and the key dates,
and people check what it pulled out. On a proposal, the requirements
become the **compliance matrix**. These functions serve Evaluate
through Develop, so they have their own subsection.

`/solicitations` and `/solicitations/new` only redirect to the pipeline
pages; the working screens are `/solicitations/[id]`, its `/verify` and
`/diff` pages, and `/proposals/[id]/compliance`.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Upload a solicitation | `app/solicitations/actions.ts` `createSolicitationFromUploadAction` | `solicitation`; queues `solicitation_parse`, except on Create (`read: false`: stored only, read by the `solicitation_read` job on Analyze) | see "the reading" below | `solicitation.upload` |
| Upload several files at once; the platform labels each (base, amendment, Q&A, PWS, SOW, …) by rules, and a label the rules leave unsure is checked by AI (BL-STAB-3c) | `app/solicitations/batch-actions.ts` (25 files); the AI check is `POST /api/solicitations/label-check` → `lib/file-label-ai.ts` (a plain request, one per unsure file) | the same, per file; the AI check stores nothing | `file_label_check` (fast model), one request per unsure file: name plus the first 8,000 characters; free (not counted in monthly AI requests or a person's limit, decision 19); never for a file the rules lean to pricing or form, nor a spreadsheet | `solicitation.batch.upload` plus each file's own entry |
| Add a companion document | `app/solicitations/[id]/document-actions.ts` | `solicitation_document`; queues its reading; a pricing document is saved `protected` (BL-FILE-ACCESS part 2a) | as the reading; pricing, forms and Q&A files are never sent to AI | `solicitation.document.upload`; `opportunity.attachment.protect` (`automatic: true`) for pricing |
| Read it again | `reparseSolicitationAction`, `reparseSolicitationDocumentAction` | the same | the whole reading again; **no limit on how often** | **none** |
| Add an amendment; see what it changed | `/solicitations/[id]/diff` · `lib/solicitation-amendment-diff.ts`; amendments in issue order (number, posted date, upload time) by `lib/amendment-order.ts`, each compared with the one before it, the first with the base, `?base=` any earlier one (BL-STAB-4b) | a child `solicitation`; the comparison is worked out on each view | none for the comparison | `solicitation.amendment.upload` |
| Check and correct the extracted requirements | `/solicitations/[id]/verify` · `app/solicitations/[id]/verify-actions.ts` | `requirement_correction`; corrections survive a re-read | none | `solicitation.requirement.review`, `.add`, `.review_undo` |
| Assign roles on the solicitation (only one with no opportunity; one with an opportunity shows the Plan tab's team read-only, `PlanTeamPanel`, BL-STAB-14b item 8) | `app/solicitations/[id]/team-actions.ts` · `lib/team-roster.ts` | `solicitation_assignment` | none | `solicitation.role.assign`, `.unassign` |
| Add government Q&A (paste, upload, or check SAM.gov) | `app/solicitations/[id]/qa-actions.ts`; **Upload a Q&A file** on the Q&A panel files it as a `qa` companion document (BL-STAB-5); a Q&A file is read by `lib/qa-extract.ts` (Word tables kept as rows, Excel one line per row, CSV) and its pairs by `readQaPairs` (a Question / Answer table, else `Q1:` / `A1:` lines); a Q&A file neither reads is read by the AI in its background read (`readQaWithAi`, feature `qa_read`, one AI request, only pairs found in the file kept, marked `read_by_ai`; BL-STAB-5b) | `solicitation_qa`; flags the `compliance_item` rows an answer changes | none (read by rules) | `solicitation.qa.add`, `.poll` |
| Run the AI review | `startSolicitationReviewAction`, a background job (BL-STAB-15 part 2a); the run is `runSolicitationReview` in `lib/solicitation-review-run.ts` (5 an hour) | `solicitation_review` | `solicitation_review` **not charged** | `solicitation.review.run` |
| Draft clarification questions | `startQuestionGeneratorAction`, a background job (BL-STAB-15 part 2a); the run is `runQuestionGenerator` (10 an hour) | `solicitation_question_set` | `question_generator` **not charged** | `solicitation.questions.run` |
| Turn a solicitation into an opportunity | "Convert to opportunity" opens the Review page, `/pipeline/review?from=<id>` (BL-STAB-14b item 7), whose form starts from `initialFromDocument` (`app/pipeline/review/review-logic.ts`) and saves with `createOpportunityAction(input, { solicitationId })`; the older `convertToOpportunityAction`, which created at once, is removed | `opportunity`, links the document and its amendments | none | `opportunity.create` (with `from: document`, `solicitationId`) |
| Delete a solicitation or a companion document | `deleteSolicitationAction`, `deleteSolicitationDocumentAction` | deletes the row and, with it, its amendments, documents, Q&A, roles, review and corrections; the files are released for deletion. Compliance rows already made from it stay | none | `solicitation.delete`, `solicitation.document.delete` |
| Compliance matrix: add, edit, delete, paste in rows | `/proposals/[id]/compliance` · `app/proposals/[id]/compliance/actions.ts` | `compliance_item`, `compliance_seed_dismissal` | none | `proposal.compliance.create`, `.update`, `.delete`, `.bulk_import` |
| Fill the matrix from the solicitation | `seedComplianceFromSolicitationAction` (400 rows; also automatic when a proposal is created) | `compliance_item` | none | `proposal.compliance.seed` |
| Map requirements to sections | `runComplianceAutoMapAction` through the plain request `POST /api/proposals/[id]/compliance-automap` (BL-STAB-15 part 3d), `applyComplianceAutoMapAction` (5 an hour) | `compliance_item` | `compliance_automap` **charged**, one request a run | `proposal.compliance.automap.run`, `.apply`, `.auto_apply` |
| AI pre-flight: does each section meet its requirements? | `startCompliancePreflightAction`, a background job `proposal_preflight` (BL-STAB-15 part 3d, `handleProposalPreflight` in `lib/ai-jobs-compliance.ts`) → `runCompliancePreflight` in `lib/compliance-preflight.ts` (10 an hour); accept or dismiss each finding | `compliance_item` | `compliance_preflight` **charged**, one request a run, one AI call per section | `proposal.compliance.preflight.run`, `.ai_accept`, `.ai_dismiss` |
| Link evidence to a requirement | `attachComplianceEvidenceAction`, `detachComplianceEvidenceAction` | `compliance_item_evidence` | none | `proposal.compliance.evidence.attach`, `.detach` |
| Export the compliance crosswalk | `startProposalExportAction` format `crosswalk`, a background job (BL-STAB-15 part 3b, `handleProposalCrosswalk` in `lib/ai-jobs-export.ts`) → `renderComplianceCrosswalk` in `lib/proposal-export.ts` (2.7) | `proposal_pdf_render` | none | `proposal.compliance.crosswalk.render` |

**The reading, for an engineer** (`lib/solicitation-parse.ts`,
`lib/solicitation-extract.ts`; job `solicitation_parse`):

- **File types:** PDF, Word, Excel, PowerPoint, text, and images. Old
  `.doc`, `.xls`, `.ppt` are refused. A file larger than the reading
  budget for its type (PDF 150 MiB, Word 100, Excel 40) is stored but
  not read.
- **The front matter** (`readSolicitationFrontMatter`; BL-EXTRACT-FIELDS,
  2026-12-04): one AI call reads every field of the opportunity form
  (title, agency, office, number, type, NAICS, set-aside, due date,
  notice id, link, value low and high, release and award dates, PSC,
  contract type, place of performance, incumbent, description), the L
  and M summaries and the key dates, for any issuer and layout. It reads
  the whole text up to 90,000 characters; past that, the beginning, the
  located Sections L and M, and up to eight ~1,500-character passages
  that mention the place or period of performance, value, contract type,
  incumbent or award. `lib/solicitation-details.ts` then cleans the
  answer (dates, money, codes, links, the form's set-aside and contract-
  type choices) and fills NAICS, PSC, the SAM.gov link and notice id
  from the text, and the release and award dates from the key dates,
  where the AI left them empty. The details are kept in
  `solicitation.extracted_details` (migration 0201) and fill Create's
  review form and "Create opportunity". About 1.5 to 4.5 cents a
  document. Per-field accuracy on six sample documents is measured live
  by `npm run eval:extract-fields` (107 of 108 on 2026-12-04).
- **AI calls for one document with text:** one for the front matter;
  then the requirement sweep in windows of 60,000 characters, **12
  windows at most** (about 700,000 characters; anything beyond is not
  read and is reported as not covered); then up to two for the
  structure of Sections L and M. A typical large RFP is **15 calls**.
  A window's answer may run to 16,000 output tokens and list 300
  requirements (BL-CREATE-UPLOAD, 2026-12-04; it was 4,000 and 150, too
  little for a list of several hundred "must" lines); a window whose
  answer is still cut off is halved, and each half halved again, so the
  worst case is **87 calls** (1 + 12 × 7 + 2). Output is billed only for
  what is written: a window that fills its answer costs about $0.24 at
  Sonnet's $15 per million output tokens. At most 400 requirements are
  kept per document.
- **When no window can be read for requirements,** the front matter
  already read (title, agency, number, dates) is kept and the document
  is marked read, with the reason in its parse error and the coverage
  note "None of the document's requirements could be read" (it used to
  fail the whole parse and fill nothing). A companion document, read
  for its requirements alone, still fails.
- **A scanned PDF** (almost no text layer) is sent whole to the model
  in **one** call with a short answer allowed, so a long scanned RFP
  yields only its front matter; there is no requirement sweep. Needs
  Anthropic; refused over 24 MB.
- **None of this takes an AI request.** A parse, a re-parse, the AI
  review and the questions cost tokens only.
- Where each requirement came from (page, part, paragraph, word for
  word or not) is worked out without AI.
- **Roles on a solicitation are labels.** Nothing checks them for
  permission; they decide who is notified and seed the plan's team.
- **Only one plan switch** applies in this area: `complianceMatrix`,
  on auto-map and pre-flight.

**Not read for 2.3:** `lib/solicitation-segments.ts`,
`solicitation-sections.ts`, `solicitation-lm.ts`,
`requirement-provenance.ts` (bodies); parts of `lib/solicitation-qa.ts`,
`compliance-seed.ts`, `compliance-automap.ts`; the prompts; the browser
components.

### 2.4 Capture

**In plain words.** The Go and Partner decisions. The team finds and
qualifies a teaming partner where one is needed: search for firms, have
AI rank them, send a partner a link to answer the capability questions,
compare the answers, choose, and move to Plan.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Add one of the company's known companies as a candidate | `/opportunities/[id]/partners` · `app/opportunities/[id]/partners/actions.ts` → `lib/capture-store.ts` | `opportunity_partner` | none | `opportunity.partner.add` (the optional reason is stored but is not in the entry) |
| Search for candidate partners | `POST /api/opportunities/[id]/partner-search` (BL-STAB-15 part 2c, a plain request) → `searchPartnersAction` → `lib/partner-search.ts` (40 results) | nothing | none | `opportunity.partner.search` (a read) |
| Have AI rank the results | the same route with `rank: true` → `rankPartnersAction` → `lib/partner-rank.ts` (20 an hour) | nothing | `partner_rank` **charged** | `opportunity.partner.rank` |
| Add a found firm | `addSearchedPartnerAction` | `company` (from SAM.gov when it answers), `opportunity_partner` | none | `company.import_samgov` or `company.create`, then `opportunity.partner.add` |
| Invite a partner to answer by link | `invitePartnerAction` → `lib/partner-invite-store.ts` | `opportunity_partner_invite` (14 days; earlier unanswered links for that partner are deleted) | none | `opportunity.partner.invite` |
| (The partner, no account) Answer on the public page | `/partner/[token]` · `app/partner/[token]/actions.ts` | `opportunity_partner` (answers, certifications) | none | `opportunity.partner.invite.open` on every load; `opportunity.partner.answers.save`, `.submit` |
| Enter a partner's answer for them | the Capability page | `opportunity_partner` | none | `opportunity.partner.answers.enter_on_behalf` |
| Compare partners side by side | `/opportunities/[id]/partners/compare` | nothing | none | none |
| Have AI rate the partners that answered | `POST /api/opportunities/[id]/partner-rate` (BL-STAB-15 part 2c, a plain request) → `ratePartnersAction` → `lib/partner-rate.ts` (10 an hour) | nothing (the rating is not kept) | `partner_rate` **charged** | `opportunity.partner.rate` |
| Choose, decline or reconsider a partner | `setPartnerStatusAction` | `opportunity_partner` | none | `opportunity.partner.choose`, `.decline`, `.reconsider` |
| Remove a partner | `removePartnerAction` | deletes the row and its answers | none | `opportunity.partner.remove` |
| Move to Plan | `moveToPlanAction` | the stage → `capture`; a timeline note | none | `opportunity.advance_stage` |
| (Admin) Make a partner's person a partner user; (anyone else) ask an admin to (BL-ACCESS-REQUEST 3a) | the Partners tab · `makePartnerUserAction` → `lib/partner-users.ts` | `opportunity_partner_member` (requested or active); a new person: an `allowlist` invitation with the Partner role (never held for platform approval); an existing sign-in: a `membership` with the Partner role. Counted against the plan's `partnerUsersIncluded`, not seats | none | `partner_user.request`, `.grant` |
| (Admin) Approve, reject (a reason, sent to the asker) or remove a partner user's access | `decidePartnerUserAction`, `revokePartnerUserAction` | `opportunity_partner_member` status | none | `partner_user.approve`, `.reject`, `.revoke` |
| (Partner user) See the opportunities shared with them | `/partner-work` (outside the app shell) · `requirePartnerUser` → `listPartnerWork` | nothing | none | none |
| (Partner user) Open one shared opportunity: title, agency, solicitation number, due date; their own company's capability questions; the files ticked "Shared with partners"; their own people (BL-ACCESS-REQUEST 3b) | `/partner-work/[opportunityId]` · `requirePartnerOpportunity` → `loadPartnerOpportunity`, `loadPartnerMatrixForPartner`, `listOpportunityAttachments({ sharedOnly })`, `listPartnerPeople` (`lib/partner-workspace.ts`) | nothing | none | `partner.opportunity.view` (read) |
| (Partner user) Answer their own company's capability questions (save or submit; the granting admin is told on submit) | `savePartnerWorkAnswersAction` → `savePartnerAnswersForPartner` (`lib/partner-invite-store.ts`, shared with the emailed link) | `opportunity_partner.partner_answers`, `certifications`, `answered_at`, status `answered` on submit; a `partner_answered` inbox line | none | `opportunity.partner.answers.save`, `.submit` |
| (Partner user) Open a shared file (anything not ticked, or not on that opportunity, is a 404) | `GET /api/partner-work/[opportunityId]/files/[kind]/[fileId]` · `readOpportunityAttachment({ sharedOnly: true })` | nothing | none | `partner.file.read` (read) |
| (Partner user) Invite a colleague: a one-use request link for this opportunity and their own partner company (BL-ACCESS-REQUEST phase 4) | `/partner-work/[opportunityId]`, people section, **Invite a colleague** (`InviteColleague.tsx`) · `createColleagueLinkAction` → `createPartnerRequestLink` (`lib/partner-request-links.ts`) | `access_request` row with status `link`, `via` partner_link, the opportunity, the partner, the maker, the link's sha-256 and expiry | 14 days, one use, at most 10 unused per opportunity per partner user; the link is shown once | `access_request.link_created` |
| (A team lead or admin) Tick or untick **Shared with partners** on one of the opportunity's attachments; (anyone else but a viewer) ask a lead, or withdraw the ask, or untick (BL-FILE-ACCESS part 1) | the Overview's Attachments panel (`AttachmentShareToggle.tsx`) · `setAttachmentSharedAction` → `tickShareWithPartners` (`lib/file-share-requests.ts`; who decides: `shareTickOutcome` in `lib/file-share-logic.ts`; leads: `lib/opportunity-lead.ts`, the owner, each proposal's proposal and capture managers, admins) → `setAttachmentShared` (`lib/opportunity-attachments.ts`) | `solicitation.shared_with_partners` or `solicitation_document.shared_with_partners`; a `file_share_request` row (open, withdrawn); a `notification` of kind `file_share_request` per lead (per admin when none is named) | one open request per file; viewers refused | `opportunity.attachment.share`, `.unshare` (with `via`), `.share_requested` (the note), `.share_withdrawn`. Emails through Resend: one per lead ("Open in ForgeAXI", no decision buttons) |
| (A team lead or admin) Approve, or reject with a reason, a request to share | the Attachments panel, **Approve** / **Reject** · `decideShareRequestAction` → `decideShareRequest` (`lib/file-share-requests.ts`) | `file_share_request` (approved or rejected, by, when, reason); the file's `shared_with_partners` on approve; a `notification` to the asker | the first decision wins (one conditional update); only a lead of that opportunity | `opportunity.attachment.share_approved`, `.share_rejected` (the reason, convention 16), `.share` (`via: request`). Email through Resend to the asker |
| (Admin, pricing role, a lead of the opportunity, or a person named on it) Open a protected companion document; (anyone else) see it locked: name, size, "Protected. Ask <lead> for access", no link (BL-FILE-ACCESS part 2a) | the Attachments panel · `GET /api/opportunities/[id]/attachments/[kind]/[fileId]` → `readOpportunityAttachment({ viewer })`; who: `mayOpenProtected` (`lib/file-share-logic.ts`), `openableProtectedDocumentIds` (`lib/opportunity-lead.ts`), reading `file_access_grant` | nothing | protected files never in partner lists or reads, never shared or requested; their requirements left out of `mergeSolicitationRequirements` and their L/M out of the document review and a new proposal's outline; the Verify page shows none of their text | `opportunity.attachment.read`; a refusal `auth_denied` (`protected_file`); a super admin's open also a staff read |
| (A lead of the opportunity, the pricing role or an admin) Protect a companion document (not Q&A) and tick who else may open it; change the list (**People**); Unprotect with a reason (BL-FILE-ACCESS part 2b) | the Attachments panel (`AttachmentProtectMenu.tsx`) · `saveProtectionAction` → `saveProtection`, `unprotectAction` → `unprotectDocument` (`lib/file-protect.ts`; who: `mayManageProtection`, `mayBeProtected` in `lib/file-share-logic.ts`) | `solicitation_document.protected`, `protected_at`, `protected_by_user_id`, `shared_with_partners` (off on protect); `file_access_grant` rows; the file's open `file_share_request` withdrawn; the solicitation's merged requirements | only this company's active team can be named; a reason of 3+ characters to unprotect | `opportunity.attachment.protect` (`automatic: false`), `.unprotect` (the reason), `.access_granted`, `.access_removed` |

**For an engineer.**

- **The partner search** draws on: the platform's certification
  registry (`cert_firm`); one SAM.gov company search on the company's
  or the platform's key; the company's own `company` records; and
  USAspending award history **only when `AWARDS_INTEL_ENABLED=1`**.
  The search has no rate limit, and ranking runs the search again.
- **The public partner page** has no rate limit on loading or saving.
  The partner never sees the inviting company's own answers. The
  invite email goes by Resend when email is configured; the link can
  always be copied by hand. The inviter is told in-app when the
  partner answers (written straight to the inbox, not through the
  notification rules).
- **Partner users** (BL-ACCESS-REQUEST phase 3a): a membership with
  the `partner` role. `requireAuth()` refuses that role (recorded as
  `auth_denied` / `partner_user`) and redirects to `/partner-work`, so
  every gate built on it (`requireCurrentOrg`, `requireOrgMember`,
  `requireOrgAdmin`) closes every existing screen, action and API route
  to them. Their own gates are `requirePartnerUser()` and
  `requirePartnerOpportunity(id)`, which reads an active
  `opportunity_partner_member` row of the session's account on every
  call (BL-TENANT-AUDIT part 2c-3: `user_id` is filled the first time
  the person is matched, and a row matches its address only until then;
  deleting an account closes its grants everywhere). The admins' and the asker's notices are in-app only.
  Phase 3b: the grant, not the address, names the partner company whose
  questions, answers and people a partner user sees; partner users get
  no AI. BL-TENANT-AUDIT 2026-12: "the team" is `teamMemberWhere()` in
  `lib/team-members.ts` (an active membership whose role is not
  `partner`), used by every person picker, team check and notification
  recipient; `notTeamMembers()` refuses an owner, lead or reviewer id
  outside it before the write. Removing a membership calls
  `revokeAllPartnerGrants` (`partner_user.revoke_all`). In an ITAR
  environment a grant needs the US-person attestation, stored on the
  membership or the invitation.
- **Move to Plan** is refused unless the opportunity is in
  `qualification`, was not No-Go, and, on a Partner decision, has at
  least one chosen partner.

**Not read for 2.4:** `lib/partner-compare-logic.ts`,
`partner-rank-logic.ts`, `partner-search-logic.ts`,
`partner-invite-logic.ts` (bodies); whether deleting a partner also
deletes its invites (the database rule was not checked); the browser
components.

### 2.5 Plan

**In plain words.** The response plan on one page,
`/opportunities/[id]/plan`: the team and who is responsible for what,
the charter (strategy and win themes) and its sign-off, the teaming
agreement, budget, risks, the schedule back from the due date, and who
writes which part. When it is complete the plan is frozen and the
opportunity moves to Develop.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Open the plan | the page itself · `lib/plan-store.ts` `loadPlan` | **creates** `opportunity_plan` on first view and copies the solicitation's roles onto the team once, when the plan picks its document up (adds `opportunity_plan_role` rows, sets `solicitation_id`; BL-STAB-14b item 8: the plan is the one roster, migration 0223 ran the old two-way step a last time) | none | `opportunity.plan.create`, `opportunity.plan.team.seed` |
| Add or remove a team member, including colour-team reviewers | `app/opportunities/[id]/plan/actions.ts` | `opportunity_plan_role` (no longer mirrored into `solicitation_assignment`) | none | `opportunity.plan.role.add`, `.remove` |
| Set the RACI letters | `setPlanRaciAction` | `opportunity_plan_role` | none | `opportunity.plan.raci.set` |
| Write the charter | `app/opportunities/[id]/plan/charter-actions.ts` → `lib/plan-charter-store.ts` | `opportunity_plan` | none | `opportunity.plan.charter.save` |
| Have AI draft the charter | `startCharterDraftAction`, a background job (BL-STAB-15 part 2b) → `lib/plan-charter-draft.ts` (10 an hour) | overwrites the charter text (refused once signed) | `plan_charter_draft` **charged** | `opportunity.plan.charter.draft_ai`, `.draft` |
| Sign the charter; reopen it | `signCharterAction`, `reopenCharterAction` | sign-off stamp; copies up to three win themes into the proposal if it has none | none | `opportunity.plan.charter.sign`, `.reopen` |
| Record the teaming agreement's status; attach and download the file | `setAgreementAction`, `attachAgreementFileAction`; `GET /api/opportunities/[id]/plan-agreement` | `opportunity_plan`; the file in storage (a replaced file is deleted); the download reads it through `getVerifiedObject` (the organization's key, the object unchanged since upload) | none | `opportunity.plan.agreement`, `.agreement.file`, `.agreement.download` |
| Budget, cut-off dates, risks | `saveBudgetAction`, `saveRisksAction` | `opportunity_plan` | none | `opportunity.plan.budget`, `.risks` |
| Build the schedule back from the due date; add, change, remove milestones | `lib/milestone-store.ts` | `opportunity_milestone` | none | `opportunity.milestone.build`, `.add`, `.update`, `.remove` |
| Say who writes each part and by when | `setPartOwnerAction`, `setPartDueDateAction` → `lib/section-plan-store.ts` | `proposal_section` (owner, due date) | none | `proposal.section.owner.set`, `.due_date.set` |
| Freeze or unfreeze the plan | `lib/plan-freeze-store.ts` | freeze stamps; a timeline note | none | `opportunity.plan.freeze`, `.unfreeze` |
| Move to Develop | `moveToDevelopAction` | a `plan` row in `opportunity_decision`; the stage → `pre_proposal` | none | `opportunity.plan.move_to_develop`, `opportunity.advance_stage` |

**For an engineer.**

- **Opening the plan page writes.** `loadPlan()` runs on every view at
  any stage: it creates the plan if missing and adds or deletes team
  rows to match the solicitation's roles, with an audit entry each
  time something changes.
- **The freeze is advisory.** Nothing is blocked after a freeze; a
  later change to the compliance matrix or the outline only adds a
  timeline note (`noteFrozenChange`).
- **Move to Develop** is refused unless: the stage is `capture`; every
  RACI area has an Accountable person; the charter is signed; there is
  at least one milestone; the matrix and outline are frozen; and, on a
  Partner bid, the agreement's status is "signed". The status is typed
  by hand; nothing ties it to a file being attached.
- **The plan does not create the proposal or the review rounds.** The
  proposal is created in Develop (2.6); a new review round takes its
  default reviewers and due date from the plan's colour-team roles and
  milestones at that moment.
- **Notifications:** `plan_role_assigned`, `proposal_section_assigned`,
  and from the daily schedule `milestone_due_soon` (7, 3 and 1 days)
  and `proposal_section_overdue`.
- The schedule's default count-back from the due date: submit 2 days
  before, white gloves 4, gold 10, red 20, pink 30.

**Not read for 2.5:** `lib/plan-logic.ts`, `plan-charter-logic.ts`,
`milestone-logic.ts`, `section-plan-logic.ts` (in part or exports
only); the browser components.

### 2.6 Develop

**In plain words.** The proposal itself: the outline, the sections and
who writes them, AI drafting and chat, research, the health scan, and
the colour-team reviews (pink, red, green, gold, white gloves).

**Creating and shaping the proposal**

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Create the draft from the opportunity, in one click | `/opportunities/[id]/develop` · `createDraftAction` | `proposal`, `proposal_section`, `compliance_item` | as the next row | `opportunity.develop.draft_create`, `proposal.create` |
| Create a proposal from an opportunity and a template | `/proposals/new` · `app/proposals/actions.ts` `createProposalAction`; the outline from Section L is the `proposal_outline` job in create mode, which maps the matrix rows after it (BL-STAB-15 part 3b) | the same. Counts against the plan's proposals-a-month limit | optional: `proposal_bootstrap` **charged**; background `compliance_automap` **charged** | `proposal.create` |
| Build or rebuild the outline from Section L | Overview · `startProposalOutlineAction`, a background job (BL-STAB-15 part 3a, `handleProposalOutline` in `lib/ai-jobs-develop.ts`) → `lib/proposal-bootstrap.ts` | `proposal_section` (adds, updates, and **deletes empty sections the outline no longer asks for**) | `proposal_bootstrap` **charged** | `proposal.bootstrap` |
| Edit the overview and the win themes | `updateProposalAction`, `updateWinThemesAction` | `proposal` | none | `proposal.update`, `proposal.win_themes.update` |
| Move the proposal's stage | `advanceProposalStageAction` | `proposal.stage` | none | `proposal.advance_stage` |
| Delete a proposal | `deleteProposalAction` | deletes the proposal and its sections | none | `proposal.delete` |
| File the proposal into the knowledge base | Overview · `startProposalMineAction`, a background job (BL-STAB-15 part 3a, `handleProposalMine`) → `lib/proposal-harvest.ts` | `knowledge_artifact` and candidates (part 3) | `knowledge_extract`, `embedding` **not charged** | `proposal.harvest` |
| Manage export templates. Admin | `/settings/templates` · `app/settings/templates/actions.ts` | `proposal_template` (archived, not deleted) | none | `template.create`, `.update`, `.set_default`, `.archive`, `.unarchive`, `.set_kind`, `.upload_docx`, `.clear_docx` |

**Sections and the editor**

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Add or remove a section | `/proposals/[id]/sections` · `addCustomSectionAction`, `removeSectionAction` | `proposal_section` (removal deletes) | none | **none** |
| Write and save a section; set its status, page limit, author | `saveSectionAction` | `proposal_section`; a version is kept whenever the status changes | none | **none: saving is not audited** |
| Edit together in real time | the editor, only when the editing service is switched on (6.2) | `yjs_doc`, by that service | none | none |
| See who else has the section open | `app/proposals/[id]/sections/presence-actions.ts` | `section_presence` | none | none |
| Accept or reject tracked changes. Section owner or admin | `recordChangeDecisionsAction` | `section_change_decision` | none | `proposal_section.changes_resolved`, `.changes_resolve_denied` |
| Keep, view, restore or delete a version | `app/proposals/[id]/sections/snapshot-actions.ts` | `proposal_section_snapshot` (a version saved before an AI draft cannot be deleted) | none | `proposal_section.snapshot_create`, `_restore`, `_delete` |
| See and resolve review comments beside the text | `resolveSectionReviewCommentAction` | `proposal_review_comment` | none | not read |

**AI help while writing** (all need the plan feature `aiAutoDraft`)

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Draft, improve or tighten one section, with sources cited | `POST /api/ai/draft` (streamed) · `lib/section-draft.ts` | `section_draft_signal` | `section_draft` **charged**; the citation check that follows is a second call, **not charged**. **No hourly or daily limit on this route** | **none** |
| Get two versions and pick one | `POST /api/sections/[id]/assist` tool `ab` (BL-STAB-15 part 2c, a plain request) → `generateSectionDraftABAction` | `section_draft_signal` | `section_draft` **charged twice** | none |
| Draft every empty section in the background | `startAutoDraftAction` → job `section_auto_draft` | `proposal_section`, versions before and after; over existing text the draft lands as tracked changes | `section_draft` **charged** per section; 200 drafts a day per company | `proposal.auto_draft.start`, `proposal.section.auto_draft` |
| Web research with numbered sources | runs only as the first step of the background draft · job `proposal_research` | `proposal_research_source` (each run replaces the last) | `develop_research` **charged**; up to 5 web searches reserved from the monthly allowance; Anthropic only | `proposal.research.run` |
| Research rail: company knowledge, uncovered requirements, the customer's own phrases | `researchForSectionAction` (40 calls in 10 minutes per person) | nothing | one embedding, not charged | none |
| Search the Brain for a section | `POST /api/sections/[id]/assist` tool `brain` (part 2c) → `brainSuggestForSectionAction` | nothing | one embedding, not charged | none |
| Chat with AI about a section; slash commands; @mentions | `POST /api/ai/chat` (streamed) · `lib/section-chat.ts` | `section_chat_message` | `section_chat` **charged**; 30 an hour per section | **none** for an AI turn |
| Team notes in the thread; clear the thread | `app/proposals/[id]/sections/ai/chat-actions.ts` | `section_chat_message`, `section_chat_read` (clearing deletes the messages and the attachments) | none | `section_chat.note`, `.notes_to_model`, `.clear` |
| Attach a file to the chat; save it to Knowledge | same file (5 files a section) | `section_chat_attachment`, `knowledge_artifact` | text extraction; an embedding on save | `section_chat.attach`, `.detach`, `.attachment.save_to_knowledge` |
| Dictate | the browser's own speech recognition; else `POST /api/ai/transcribe` | nothing (the clip is not kept) | on the server: **charged**; 60 clips an hour | none |
| Health scan of the whole proposal | `startProposalScanAction`, a background job (BL-STAB-15 part 3a, `handleProposalScan`); the scan is `runProposalScan` in `lib/proposal-scan-run.ts` (10 an hour); also automatic after saves and by schedule 5 | `proposal_scan_result` | `proposal_scan` / `proposal_scan_background` **charged** | none seen |
| Tone check | in the browser · `lib/tone-check.ts` | nothing | none | none |
| Suggest graphics | `POST /api/sections/[id]/assist` tool `graphics` (part 2c) → `suggestSectionGraphicsAction` | nothing | `graphics_suggest` **charged** | `section.graphics.suggest` |
| Insert a ready-made block | `app/proposals/[id]/sections/block-actions.ts` | `knowledge_entry` (use count) | none | `knowledge_entry.reuse` |
| Voice check against the author's own style | `sectionVoiceProfileAction`; `/proposals/[id]/voices` | `author_voice_profile` | none | `voice.*` (the settings actions: not read) |
| See how much AI text survived, and the style notes | `getDraftInsightsAction` | nothing | none | none |

**Colour-team reviews** (`/proposals/[id]/reviews`,
`app/proposals/[id]/reviews/actions.ts`)

| What a person can do | Stores | AI | Audit |
|---|---|---|---|
| Start a round (pink, red, gold, white gloves, green) with reviewers, their sections, instructions and a checklist; carry open comments forward | `proposal_review`, `proposal_review_assignment`, `proposal_review_section_assignment`, `section_draft_retention` | starts the pre-review below | `proposal.review.start`, `.carry` |
| (Automatic) AI pre-review: first comments from the platform | `proposal_review_comment` (no author) | `review_preflight` **charged once** for up to 8 section calls | `proposal.review.preflight` |
| Add or remove reviewers; set their sections | the assignment tables (removal deletes) | none | `proposal.review.assign`, `.unassign`, `.sections.set` |
| Tick the checklist | `proposal_review_checklist_item` | none | `proposal.review.checklist.set` |
| Comment, mention a colleague, resolve, delete | `proposal_review_comment` | none | `proposal.review.comment`, `.comment.delete` |
| Submit my verdict (pass, conditional, fail) | `proposal_review_assignment` | none | `proposal.review.verdict_submit` |
| AI summary of the round (`startReviewSummaryAction`, a background job, BL-STAB-15 part 3a, `handleReviewSummary`) | `proposal_review` | `review_summary` **charged** | `proposal.review.summarize` |
| Set the review meeting; send calendar invites | `proposal_review`; an email to each reviewer | none | `proposal.review.meeting_invites` |
| Set how often reviewers are reminded | `proposal_review` | none | `proposal.review.reminder_cadence` |
| Close the round with an overall verdict; cancel it | `proposal_review` | none | `proposal.review.close`, `.cancel` |

**For an engineer.**

- **Three drafting entry points share one engine**
  (`prepareSectionDraft`): the streamed route, the A/B action, and the
  background job. Only the background job has the 200-a-day limit,
  writes the text into the section itself, and leaves an audit entry.
- **A section's text is stored twice**: `body_doc` (the editor's
  document, the source) and `content` (plain text, rewritten on each
  save). The scan, chat and graphics read `content`.
- **Stage and reviews are two separate tracks.** Starting or closing a
  round never changes the proposal's stage or a section's status.
  `advanceProposalStageAction` accepts any stage from any member in any
  order, except `submitted`, which only a recorded submission (2.7) can
  set. A section's status changes only when a person picks it, or to
  "in progress" when a background draft lands. Any member can close a
  round, whether or not the reviewers have submitted.
- **Section saves are a button**, with a warning on leaving the page;
  there is no autosave to the server in the single-user editor.
- **Notifications fired here:** `proposal_created`,
  `proposal_advanced`, `proposal_section_assigned`,
  `review_request_pending`, `review_assignment_added`,
  `comment_mentioned`, `review_completed`, and from the daily schedule
  `review_due_soon` and the meeting reminder.

**Not read for 2.6:** this is the largest area and the least deeply
read. Bodies not read: nearly every browser component; `lib/tiptap-*.ts`;
`components/editor`; `services/collab`; `lib/citations.ts`,
`citation-verify.ts`, `tracked-diff.ts`, `style-note*.ts`, `voice*.ts`,
`draft-learning*.ts`, `review-workflow*.ts`, `review-meeting*.ts`,
`review-reminders.ts`, `brain-retrieval.ts`, `brain-rank.ts` (their
exported names and limits were read). Functions and their audit names
were taken from the action files.

### 2.7 Deliver

**In plain words.** Produce the final document, confirm every colour
team has signed off, send it (from the platform, or record that it was
sent elsewhere), and keep the exact files that went, with a
fingerprint of each. Replies from the government arrive back on the
opportunity.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Render the PDF from an HTML template | Overview → Export · `app/proposals/[id]/pdf/export-actions.ts` `startProposalExportAction` (the gate is checked at the click), a background job `proposal_pdf` (BL-STAB-15 part 3b) → `renderProposalPdf` in `lib/proposal-export.ts` | `proposal_pdf_render`; the file in storage | none | `proposal.export.render`; `proposal.export.gate_override` when the gate is overridden |
| Render Word from a Word template | job `proposal_docx` → `renderProposalDocx` | the same | none | `proposal.export.render` |
| Render PDF from the Word template | job `proposal_pdf` through the Word template → `renderProposalDocxAsPdf` | the same | none | `proposal.export.render` |
| Download a render | `GET /api/proposals/[id]/pdf/[renderId]`: only a key under the organization's own prefix is read (`isKeyInOrg`); an HTML render shows inline under `Content-Security-Policy: sandbox` (no script, no access to the site), PDF inline, Word as a download | nothing | none | `proposal.export.download` (a read) |
| Record a submission made elsewhere (own email, government portal). Admin, or the proposal's named proposal or capture manager | `/opportunities/[id]/deliver` · `recordSubmissionAction` → `lib/deliver-store.ts` | `proposal_submission`; a kept copy of the file with its SHA-256; both stages → `submitted` | none | `proposal.submission.recorded`; `proposal.submission.gate_override` with the reason |
| Send the submission by email from the platform. Same people | `sendSubmissionAction` → job `submission_send` | the same, status sending → sent or failed | none | `proposal.submission.sent`, `.send_failed` |
| Attach a receipt | `attachReceiptAction` (5 at most) | `proposal_submission` | none | `proposal.submission.receipt_attached` |
| Download a kept file | `GET /api/opportunities/[id]/submissions/[submissionId]/file` | nothing | none | `proposal.submission.download` (a read, with the fingerprint) |
| (Automatic) A government reply is filed on the opportunity | schedule 12 → job `submission_reply_parse` · `lib/correspondence.ts` | `inbound_email`, `opportunity_activity` | `delivery_reply` **charged**; if refused, the reply is still filed | `opportunity.correspondence.received` |
| Read a reply (Open; it is then no longer unread for that person, decision 3: `markReplyOpened`); download its attachment; file an attachment as a solicitation document | `readReplyAction`, `fileReplyAttachmentAction` | `inbound_email_read` (one row per reply and person, 0228); `solicitation` when filed | none | `opportunity.correspondence.read`, `.filed` |
| See unread replies: **New** on the Deliver tab's Correspondence, "N unread" per opportunity on Pipeline → Deliver's Delivered list (per person, like an inbox) | `listReplies`, `deliveredSummaries` (`lib/deliver-pipeline.ts`) → `openedBy` in `lib/correspondence.ts` | nothing | none | none (a read of the person's own list) |
| Reply from the platform. Same people as may submit | `sendReplyAction` → `lib/deliver-reply.ts` | a `proposal_submission` row linked to the reply | none | `opportunity.correspondence.replied` |

**For an engineer.**

- **Two gates.** The *export gate* (`lib/compliance-gate.ts`) blocks a
  render while any compliance row is not addressed or partial, or a
  `[NEEDS CITATION]` marker remains. The *sign-off gate*
  (`lib/deliver-logic.ts`) is clear only when the newest round of each
  of pink, red, green, gold and white gloves is complete with a pass
  and every reviewer signed, the White Gloves "submission pack" item is
  ticked, and the export gate is clean. Either can be overridden by an
  admin or proposal manager with a reason of at least 10 characters,
  which goes into the audit entry. **The compliance crosswalk render
  does not pass through the export gate.**
- **Three routes to a document, two outside services.** HTML template
  → Browserless → PDF. Word template → Word file (made inside the
  platform). Word template → CloudConvert → PDF. **If a service is not
  configured the code falls back silently**: the "PDF" is stored as an
  HTML page, or the Word file is returned unchanged.
- **A render is stamped to expire after 24 hours**, but nothing was
  found that deletes it or refuses a download after that.
- **Sending** needs both Resend and the inbound mail domain. The email
  goes from "*Company* via ForgeAXI" at a per-opportunity address on
  that domain, with replies returning to the same address. Limits: 20
  recipients a field, 10 files, 35 MB. The job's id is used as the
  send's idempotency key, so a retry cannot send twice. **A sent
  submission cannot be recalled or deleted**; a failed one is never
  re-sent, the person sends again as a new record.
- **What a submission sets off:** both stages to `submitted`, a
  timeline note, the `proposal_submitted` notification, and, the first
  time, the job that files the proposal into the knowledge base.

**Not read for 2.7:** `lib/pdf-template-render.ts`, `docx-render.ts`,
`docx-template.ts`, `tiptap-to-ooxml.ts`, `tiptap-html.ts`,
`compliance-crosswalk-render.ts` (bodies); part of
`lib/deliver-store.ts` (lines 421-535); the browser components.

### 2.8 Measure

**In plain words.** How it ended and what the next bid learns: the
outcome, the debrief, an AI comparison with the winner, a view on
whether a protest has grounds, lessons, loss patterns and reports.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Record the outcome (won, lost, no-bid, withdrawn) with reasons | `/proposals/[id]/outcome` · `app/proposals/[id]/outcome/actions.ts` `saveOutcomeAction` | `proposal_outcome`; both stages; outcome labels on the knowledge base; a `pwin_snapshot`; lesson results | on the first won or lost save, `lessons_extract` **charged** | `proposal.outcome.save` |
| Record the debrief | `saveDebriefAction` | `proposal_debrief` | when the debrief is held, `lessons_extract` **charged** | `proposal.debrief.save` |
| Produce a debrief request letter | `generateDebriefRequestLetterAction` | nothing | none (a fixed letter with the FAR citation and deadline) | none |
| AI comparison with the winner | `startWinnerAnalysisAction` in `app/proposals/[id]/outcome/outcome-ai-actions.ts`, a background job `proposal_winner` (BL-STAB-15 part 3c, `handleProposalWinner` in `lib/ai-jobs-measure.ts`) → `runWinnerAnalysis` in `lib/winner-analysis.ts` (5 an hour) | `proposal_winner_analysis` | `winner_analysis` **charged**; plan feature `winnerAnalysis` | `proposal.winner_analysis.run` |
| AI view on a protest | `startProtestCheckAction`, a background job `proposal_protest` (BL-STAB-15 part 3c, `handleProposalProtest`) → `runProtestCheck` in `lib/protest-check.ts` (5 an hour) | `proposal_protest_check` | `protest_viability` **charged**; the same plan feature | `proposal.protest_check.run` |
| Draft lessons by hand (admin or Capture; `startDraftLessonsAction`, a background job `proposal_lessons`, BL-STAB-15 part 3c; the drafts on saving an outcome or a held debrief run after the save returns); add one (any member); confirm, edit, retire (admin or Capture) | `app/proposals/[id]/outcome/lessons-actions.ts`; `/intelligence/lessons` | `opportunity_lesson` (retired, never deleted) | `lessons_extract` **charged** | `opportunity.lesson.draft`, `.create`, `.confirm`, `.edit`, `.retire` |
| See loss patterns; ask for a written narrative | `/intelligence/losses` · `lib/loss-intelligence.ts` | nothing (the narrative is not kept) | `loss_intelligence` **charged**; 10 an hour | none |
| Reports: win rate by agency, NAICS and set-aside, the funnel, a 12-month series; export CSV | `/reports` · `lib/reports.ts` (plan feature `advancedReporting`) | nothing; the CSV is built in the browser | none | `report.export` (a read) |
| (Automatic) Finished proposals are filed into the knowledge base | job `proposal_harvest` · `lib/proposal-harvest.ts` | `knowledge_artifact`, extraction candidates | `knowledge_extract`, `embedding` **not charged** | `proposal.harvest` |

**For an engineer.**

- **What recording an outcome sets off**, each step best-effort: the
  proposal's stage (won → `awarded`, lost → `lost`, no-bid or withdrawn
  → `no_bid`); the opportunity's stage and its notification
  (`opportunity_won`, `_lost`, `_no_bid`); the outcome label on the
  proposal's knowledge-base file and the entries made from it; the
  harvest job on a win; a win-probability snapshot marked "outcome";
  the result written onto every place a lesson was applied; and, the
  first time, the lesson draft.
- **An outcome can be saved again**; each won or lost save adds another
  outcome snapshot (no check for a repeat was seen).
- **Any member can record an outcome or a debrief**, and that click can
  spend an AI request (the lesson draft).
- **The winner analysis** looks the winner up on USAspending (8
  awards); a failed lookup is tolerated.
- **How well win probability is calibrated** is worked out in
  `lib/pwin.ts` from the "outcome" snapshots (a Brier score, and a
  correction applied once there are 10 decided bids). It has no screen
  of its own; the estimate and the brief use it.
- **Nothing in this stage deletes a record.**

**Not read for 2.8:** `lib/loss-intelligence.ts`, `reports-logic.ts`,
`pwin-model.ts`, `knowledge-outcome.ts`, `lessons.ts` (bodies); the
prompts; the browser components.

---

**Beyond the eight stages.** Sections 2.9 to 2.16 cover what sits
around the lifecycle: customer relations, the knowledge base and the
Brain, notifications, the home page and audit log, administration,
billing, the platform staff's screens and sign-in. The tables read the
same way. Two of the three facts in 2.0 carry over:

- **Roles.** Outside the lifecycle the checks are simpler still: a
  function is open to any member, or to the company admin
  (`requireOrgAdmin`), or to platform staff (`requireSuperadmin`).
  Each section says which.
- **AI requests.** In these sections one request is taken by: a Brain
  answer, building the company model, the Getting-started proposal,
  the drafting check (two a case) and mining a file overnight. None is
  taken by: the pipeline brief, mining a file from the button,
  classifying or reading an uploaded file, any embedding, the search
  check, or the platform staff's gold set.

### 2.9 Customer relations and market intelligence

**In plain words.** The address book of the people a company knows at
each agency and every contact with them, the list of other firms
(customers, primes, partners, competitors), and a look at the federal
market: who won what, which contracts come up again, which small
firms hold a certification.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Add, edit or delete a firm record | `/companies`, `/companies/new`, `/companies/[id]` · `app/companies/actions.ts` `createCompanyAction`, `updateCompanyAction`, `deleteCompanyAction` | `company` (a hard delete; partner rows on opportunities go with it) | none | `company.create`, `.update`, `.delete` |
| Search SAM.gov's registered firms; import one; refresh one by its UEI | `/companies/search` · `POST /api/companies/sam-search` (BL-STAB-15 part 5a, a plain request) → `searchSamGovCompaniesAction`, `importSamGovCompanyAction` (`lib/company-import.ts`), `refreshCompanyFromSamGovAction` | `company` | none | search: none · `company.import_samgov`, `company.refresh_samgov` |
| Add or edit a contact; log a meeting, call, email or note with a next-touch date; delete a contact | `/contacts`, `/contacts/[id]` · `app/contacts/actions.ts` · `lib/crm.ts` | `customer_contact`, `customer_touch` (deleting a contact is a hard delete and takes its history) | none | `crm.contact.create`, `.update`, `.delete`, `crm.touch.log` |
| Import contacts from a CSV or vCard file | `/contacts?import=1` · `commitContactImportAction` (`lib/crm-import.ts`) | `customer_contact` (new, or updated where the email or agency and name match) | none | `crm.contact.import` |
| Export the contact list as CSV | `/contacts` · `recordContactExportAction` | nothing (built in the browser) | none | `crm.contacts.export` (a read) |
| See what an agency has been buying | the contact pages · `POST /api/contacts/agency-history` (BL-STAB-15 part 5a, a plain request) → `agencyHistoryAction` → `lib/crm-history.ts` | `agency_history_cache` (kept 24 hours) | none | `crm.agency.history` (a read, only when fetched live) |
| Search federal contract awards and likely recompetes; export CSV | `/intelligence/awards` · `POST /api/intelligence/awards` (BL-STAB-15 part 4b, a plain request) → `searchAwardsIntelAction` | nothing | none | none |
| Search the registry of certified small firms; export CSV | `/intelligence/firms` · `searchFirmsAction` | nothing (reads `cert_firm`) | none | none |
| Star an award or a firm; note it; remove it | `/intelligence/watchlist` · `app/intelligence/watchlist/actions.ts` | `bd_watchlist_item` (shared by the company; a hard delete) | none | `watchlist.award.add`, `.remove`, `.update_notes`; the same three for `watchlist.firm` |
| Save a search; share it; delete it | `/intelligence/saved-searches` · `app/intelligence/saved-searches/actions.ts` | `bd_saved_search` (a hard delete) | none | `saved_search.awards.create`, `.update`, `.delete`; the same three for `saved_search.firms` |
| Write the pipeline brief; mark it useful or not | `/intelligence` · `app/intelligence/actions.ts` · `lib/briefs.ts` | `ai_brief` | `pipeline_brief` **not charged** | `pipeline.brief.generate`, `ai_brief.feedback` |
| (Automatic) Remind a contact's owner that a follow-up is due | the 08:00 key-dates schedule · `lib/crm-reminders.ts` | `customer_contact.touch_reminder_for`; through the rules (event `contact_touch_due`), `notification_delivery`, `notification` and an email when an active rule exists | none | none |
| (Automatic) Refresh agency buying history overnight | schedule `crm-agency-refresh` | `agency_history_cache` | none | `crm.agency.history`, actor `cron:crm-agency-refresh` |
| (Automatic) Refresh the certified-firm registry monthly | schedule `refresh-certifications` · `lib/cert-refresh.ts` | `cert_firm`, `cert_import_run` | none | none |

**For an engineer.**

- **Who may.** Every action here opens with `requireAuth` and
  `requireCurrentOrg` and nothing more: no role check, no plan feature,
  no quota and no rate limit. The one finer rule: a saved search can be
  changed or deleted only by the person who made it. A watchlist item
  can be removed by any member.
- **One deployment-wide switch.** Awards, firms, the watchlist, saved
  searches, agency history and the "market view" on a solicitation
  work only when `AWARDS_INTEL_ENABLED` is `1`. It is a setting of the
  whole installation, not of a company or a plan. The switch is checked
  when searching, starring and saving, and not when removing, editing,
  listing or loading.
- **SAM.gov.** The firm search returns 10 results a request (the
  free-tier page size) with a 20-second limit, using the company's own
  SAM.gov key when it has one and the platform's shared key
  (`SAMGOV_API_KEY`) when it does not. Searches are not audited and not
  limited. A refresh overwrites the hand-entered website, contact,
  phone, email, address and NAICS with SAM.gov's values, blanks
  included; the name is only kept from being blanked. CAGE, DUNS, the
  SBA certifications and the registration status and expiry are
  overwritten too.
- **USAspending** (free, no key): awards search up to 100 rows; agency
  history 25 awards in up to four requests a load. Neither request in
  `lib/usaspending.ts` has a time limit or a retry.
- **The certified-firm registry is one list for every company**
  (`cert_firm` has no company column; companies only read it). The
  monthly job pulls 300 firms per certification type from SAM.gov with
  the platform's key, for three types (8(a), WOSB, EDWOSB); four more
  types are defined but marked unverified and are never pulled. The
  file's own note gives SAM.gov's free allowance as 1,000 requests a
  day. The job also hard-deletes graduated firms older than the
  retention period platform staff set.
- **The overnight agency refresh takes 40 agencies a night across all
  companies**, never-fetched first, so one company with many agencies
  can use a night's allowance.
- **Contact import** reads the file in the browser (no upload), 500
  contacts an import; a part sent twice is answered from its audit
  entry.
- **A firm record and the contacts at the same agency share no key.**
- **Deleting here is always a hard delete**, confirmed only by a
  browser prompt; a single touch cannot be edited or deleted.

**Not read for 2.9:** the browser components; the bodies of
`lib/crm-logic.ts`, `crm-import-logic.ts` (warmth score, file parsing),
`customer-patterns.ts`, `customer-voice.ts`; most of `lib/sba-8a.ts`
(parsers) and of `lib/briefs.ts`; `lib/section-signals.ts`.

### 2.10 Platform intelligence: the knowledge base, the Brain and the company model

**In plain words.** What the platform knows about the company and how
it uses it. The knowledge base is the company's own material: written
entries, and uploaded files the platform reads and mines for entries.
The Brain is the search over all of it, and the question box that
answers from it with citations. The company model is a short
structured description of what the company does, drafted by AI and
approved by an admin. Next actions are the suggested next steps on
each pursuit. The AI checks let an admin measure how good the drafting
and the search are.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Write, edit, archive, restore a version of, or delete an entry (a past-performance entry's form also keeps customer, contract, value and period start and end in its metadata, BL-STAB-14b item 9b, `lib/past-performance-fields.ts`; `/new?kind=past_performance` opens on that kind) | `/knowledge-base`, `/new`, `/[id]` · `app/knowledge-base/actions.ts` · `lib/entry-versions.ts` | `knowledge_entry`, `knowledge_entry_version` (delete is a hard delete and takes the versions) | `embedding` **not charged** | `knowledge_entry.create`, `.update`, `.archive`, `.unarchive`, `.delete`, `.version.restore`, `.backfill_embeddings` |
| Upload a file to the knowledge base | `/knowledge-base/import` · `app/knowledge-base/import/actions.ts` `createKnowledgeArtifactFromUploadAction`; job `knowledge_artifact_extract` | `knowledge_artifact` | `image_ocr` (an image), `knowledge_classify` **not charged** | `knowledge_artifact.upload` |
| Set a file's kind, tags or outcome; rename or remove a tag everywhere; archive; read it again; delete it | the same file | `knowledge_artifact` (delete is a hard delete with its chunks, runs and candidates; the stored file is released) | none | `knowledge_artifact.set_kind`, `.set_tags`, `.set_outcome`, `.rename_tag`, `.delete_tag`, `.archive`, `.unarchive`, `.reextract`, `.delete` |
| Index a file for search; search the files by meaning | "Embed for search" and "Embed missing" as background jobs `knowledge_embed` (on the file) and `knowledge_embed_artifacts` (on the company) (BL-STAB-15 part 5b, `lib/ai-jobs-knowledge.ts` → `lib/knowledge-artifact-embed.ts`); the search through `POST /api/knowledge-base/search` (BL-STAB-15 part 5a, a plain request) → `semanticSearchAction` | `knowledge_artifact_chunk` (replaced each time) | `embedding`, `embedding_query` **not charged** | none |
| Mine a file for entries; approve, edit, reject or reset each candidate; approve all | `/knowledge-base/import/[id]` · `app/knowledge-base/import/[id]/actions.ts` · `lib/knowledge-extraction.ts`; "Run extraction" and "Approve all N" as background jobs `knowledge_extraction` (BL-STAB-15 part 5b) and `knowledge_approve_all` (part 5b-2; one approval is `approveCandidate` in `lib/knowledge-approve.ts`) | `knowledge_extraction_run`, `knowledge_extraction_candidate`; an approval adds a `knowledge_entry` | `knowledge_extract` **not charged** from the button | `knowledge_extraction.run`, `.promote`, `.dismiss`, `.reset`, `.bulk_promote` |
| Find the company's federal awards and import them as past performance | `/knowledge-base/usaspending` · the search through `POST /api/knowledge-base/usaspending` (BL-STAB-15 part 4b, a plain request) → `searchUsaspendingAction`; the import in `app/knowledge-base/usaspending/actions.ts` | `knowledge_entry` | none | `knowledge.usaspending.search` (a read), `knowledge_artifact.usaspending_import` |
| Ask the Brain a question (Ctrl or ⌘ K) | the command palette · `POST /api/palette` (BL-STAB-15 part 2c, a plain request) → `app/palette/actions.ts` `askBrainAction` · `lib/brain-answer.ts` | nothing (the answer is not kept) | `brain_answer` **charged**; 60 an hour a company; plan switch `aiAutoDraft` | `brain.answer` (with the first 200 characters of the question) |
| Build, edit, approve or discard the company model; adopt its keywords for searches (company admin) | `/settings/company-model` · `app/settings/company-model/actions.ts`; "Build the model" as the background job `company_model_build` (BL-STAB-15 part 5c, `lib/ai-jobs-settings.ts` → `lib/company-model-build.ts`) | `organization_model`, `organization_model_version`; keywords onto the Scout's `scout_profile.keywords`, the one keyword list (BL-STAB-14b item 6; Settings → Search keywords shows it read-only; `organization.search_keywords` is kept, unread, after migration 0222 copied it once) | `company_model` **charged**; 5 an hour a company | `organization.model.build`, `.edit`, `.approve`, `.discard`, `.keywords` |
| Mark a suggested next action done, or dismiss it for 14 days (admin, Capture, or the pursuit's owner) | the opportunity page · `app/opportunities/[id]/next-action-actions.ts` | `opportunity_next_action` (never deleted) | none | `opportunity.next_action.done`, `.dismiss`; the rules write `.propose` |
| Check drafting against won proposals (company admin) | `/settings/ai-engine` · `startGoldenEvalAction` → the background job `golden_eval` (BL-STAB-15 part 5c, `lib/ai-jobs-settings.ts`) · `lib/golden-eval.ts` | `ai_eval_run` (with the drafts) | `section_draft` and `draft_judge` **charged**, two a case, up to 5 cases, unused ones returned | `ai.eval.run` |
| Rate one of those drafts 1 to 5 (any member) | `rateGoldenDraftAction` · `lib/eval-ratings.ts` | `ai_eval_rating` | none | `ai.eval.rate` |
| Check that the Brain finds won text (company admin) | `POST /api/settings/retrieval-eval` (BL-STAB-15 part 5a, a plain request) → `runRetrievalEvalAction` · `lib/retrieval-eval.ts` | `retrieval_eval_run` | `embedding_query` **not charged** (up to 40 searches) | `ai.retrieval_eval.run` |
| (Automatic) Every six hours: refresh next actions, prepare some ahead, file finished proposals, index what is not indexed, mine files never mined | schedule `brain-index` · `lib/brain-index-cron.ts` | the tables above | mining: `knowledge_extract` **charged**, 3 files a run; preparing ahead: `section_draft` **charged** (up to 6 drafts a company a night) and the capability-matrix questions and answers **charged** per batch | `opportunity.next_action.propose`, `.prepare`, `proposal.section.prepared_draft` |

**For an engineer.**

- **Who may.** Everything in the knowledge base, deleting included, is
  open to any member. Only two back-fill buttons (quality scores;
  classifying up to 50 files) and the whole company model call
  `requireOrgAdmin`.
- **Search is three different things.** The list's search box is a
  plain text match on entries. The "search by meaning" on the import
  page is vector-only over file chunks. The Brain (`lib/brain-retrieval.ts`
  `searchBrain`) is the hybrid one that drafting, the palette and the
  capability matrix use: vector nearness and Postgres full-text, fused
  by reciprocal rank, then nudged up for won work, curated entries,
  recent and well-scored material, and down for lost and old.
- **Embeddings:** OpenAI `text-embedding-3-small`, 1,536 dimensions
  (`lib/embeddings.ts`), 30-second limit. Without `OPENAI_API_KEY` a
  stand-in is used and the Brain falls back to full-text only. No
  embedding ever takes an AI request.
- **Mining a file takes a request overnight and none from the button.**
  The same function is used; the button has no plan check and no
  limit either.
- **An uploaded file is read but not indexed for search** until someone
  presses Embed or the six-hourly job reaches it (10 files a run).
- **The Brain's answer** is built from six search results, 700
  characters each, and nothing else; the request is returned when
  nothing is found or the call fails.
- **Entries are made four ways and each does a different part of the
  work**: by hand (scored, indexed, version 1 kept); from a candidate
  (scored and indexed, no version); from USAspending (none of the
  three, until the overnight job indexes it); by harvest (2.8).
- **The USAspending import takes the award details from the browser**,
  not from a fresh lookup, and has no limit on how many.
- **"Used N times" counts only reusable text blocks placed in a
  section**; drafts and Brain answers that cite an entry do not add to
  it.
- **The company model** is built from the profile, the Scout's keywords, 40 entries, 20
  decided pursuits, 200 questionnaire answers and 30 lessons. Only the
  approved version is read, by Scout, drafting, the brief and the
  capability matrix. Earlier versions are kept and no screen restores
  one.
- **Next actions** come from 21 fixed rules with no AI; three show per
  pursuit. The overnight "prepare ahead" step does five kinds of work
  in advance (outline, questionnaire, compliance map, drafts, health
  scan), once a day per pursuit and kind, at most 6 drafts a company a
  night, and writes drafts only into empty sections as tracked
  insertions. A company can switch it off.
- **The checks change nothing in the product.** No schedule runs one;
  the only effect is that a "Judge" column appears once 10 ratings
  agree with the judge. Every member can open the page and read the
  re-drafted sections.
- **What deletes:** an entry or a file, by any member; a file's chunks
  on each re-index. Archive is the soft alternative. Candidates,
  versions, next actions and check results are never deleted on their
  own.

**Not read for 2.10:** every browser component and page body; the
prompts; `lib/knowledge-quality.ts`, `company-model-prompt.ts`,
`palette-search.ts`, `lessons-read.ts`; the rule bodies of
`lib/next-actions.ts`; the scoring bodies of the `*-eval-logic.ts`
files.

### 2.11 Notifications

**In plain words.** Something happens (a review is assigned, a due
date is near, a solicitation is amended), a rule the company's admin
controls decides who should know and how, and the person gets a line
in their inbox, an email, or both. Only the inbox and email really
send. Slack and Teams can be named in a rule and deliver nothing.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Read their own inbox and the bell's count; mark one or all read (any member) | `/notifications` · `app/notifications/actions.ts` | `notification.read_at`; `notification_delivery.acked_at` | none | `notification.mark_read`, `notification.mark_all_read` |
| List, create, edit, switch on or off, delete and test a rule (company admin) | `/notifications/rules`, `/new`, `/[id]` · `app/notifications/rules/actions.ts` | `notification_rule` (delete is a hard delete and takes the rule's delivery history) | none | `notification_rule.create`, `.update`, `.activate`, `.deactivate`, `.delete`, `.test_send` |
| (Automatic) Send on an event | `lib/notification-dispatcher.ts` `dispatchTriggerEvent` | `notification_delivery` (one row per person and channel), `notification` | none | none |
| (Automatic) Daily and weekly digests | schedule `notification-batches` (04:00 UTC; weekly on Sunday) · `lib/notification-cron.ts` | the same two tables | none | none |
| (Automatic) Mark a missed response time and escalate | schedule `notification-sla` (every 15 minutes) | `notification_delivery`; an inbox line in `notification` for each escalation | none | none |

**For an engineer.**

- **A rule** names one of 26 events; a filter (every key must equal the
  event's value, nothing more); who receives (named people, a role, a
  formula such as "the proposal's owner", or the people mentioned);
  the channels; immediate, daily or weekly; an optional response time
  (up to 30 days) and who to escalate to.
- **The 26 events** cover opportunities (due soon, advanced, won, lost,
  no-bid, reviewed), proposals (created, advanced, submitted, a reply
  received, a section assigned or overdue), reviews (requested,
  assigned, completed, due soon, a mention), solicitations (a role
  assigned, amended), the plan (a role assigned, a milestone due), a
  contact follow-up, and membership (invited, disabled). Two can be
  chosen and are never raised: `compliance_overdue` and
  `audit_anomaly`.
- **With no active rule for an event, nothing is sent.** Companies
  that existed when each default rule was added by migration have it.
  For a company made later, the code creates only five defaults on
  first use (plan role, milestone, section overdue, amendment,
  submission reply); the defaults for review requests, finished
  reviews, review assignment, reviews due soon, mentions, opportunity
  reviews, solicitation roles, section assignment and contact
  follow-ups are not created for it, so such a company gets no
  contact follow-up reminders until an admin writes the rule.
- **Email** goes through Resend (`RESEND_API_KEY`, sender
  `EMAIL_FROM`), one message a person, no retry. Without the key each
  email delivery is recorded as "email not configured".
- **Slack and Teams** are values in the channel list with no sender and
  nowhere to store an address. The editor disables them; the server
  still accepts them; such a delivery is recorded as "channel not yet
  implemented".
- **There are no personal settings**: no mute, no unsubscribe, no
  dismiss or delete. The rules page says personal mute settings exist;
  none was found.
- **Nothing in the sender removes duplicates.** Two rules reaching one
  person produce two inbox lines and two emails; a few of the event
  sources avoid repeats on their own.
- **A digest is a count.** The inbox line reads "<rule name> — N daily
  (or weekly) updates" and the individual subjects are not carried
  into it. The weekly email also lists the reader's open next
  actions.
- **Reading the inbox acknowledges only inbox deliveries.** An email
  delivery is never acknowledged, so a rule with a response time and
  the email channel is always marked missed. An escalation is itself an
  ordinary delivery of the same rule, so an unread one is marked missed
  and escalated again each time the response time passes.
- **The inbox shows 11 kinds for the 26 events** (the rules produce
  10 of them; "a partner answered" is written directly), so several read
  oddly: a new proposal, a submission and a digest all appear as
  "Review assigned"; an invitation appears as "Assigned to
  solicitation"; a contact follow-up as "Opportunity review back".
- **Three places write to the inbox without the rules**: key-date
  reminders, solicitation Q&A notices, and "a partner answered". They
  send no email.
- **Inbox lines and delivery rows are never pruned.** They go with
  the company, and also with the person (inbox lines), the proposal
  (inbox lines) or the rule (delivery rows) they belong to.

**Not read for 2.11:** the inbox and rule-editor components; the
payload each event source sends; most of `lib/email.ts` (the other
emails).

### 2.12 Operations: the home page, getting started, search, help and the audit log

**In plain words.** The screen a person lands on and the tools around
the work: the Dashboard with its counts, the first-run setup, the
search box that opens with Ctrl or ⌘ K, the built-in manuals, and the
company's record of who did what.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| See the Dashboard (any member; the Command Center until BL-NAV-DASHBOARD renamed it and put it at the top of the menu, 2026-12-05): headline numbers and charts (BL-DASHBOARD-VISUAL: stage bars with Expired, value donut, 90-day deadline timeline, outcomes, monthly trend, proposals by stage). The full list (`/opportunities`) is no longer in the menu: Pipeline's "See all" and the tiles open it | `/` · `app/page.tsx` · `lib/org-snapshot.ts` | nothing | none | none |
| Getting started: pull the SAM.gov registration, have a setup proposed, save it and run Scout once (company admin) | `/` · `app/getting-started-actions.ts` (the proposal through `POST /api/onboarding/propose` (BL-STAB-15 part 5a, a plain request) → `proposeOnboardingAction`) · `lib/onboarding.ts`; calls SAM.gov; the Scout run is the `scout_run` background job, started after the save (BL-STAB-15 part 4a) | `organization`; the Scout profile (keywords, extra NAICS and, since BL-STAB-14b item 5, Focus agencies from the kept target agencies); one `knowledge_entry` | `onboarding_assist` **charged**; the Scout run charges `opportunity_triage`, one a find | `settings.samgov_sync`, `onboarding.assist.generate`, `onboarding.apply`, `scout.run` |
| Find a page or a record with Ctrl or ⌘ K (any member) | the palette · `GET /api/palette?q=` (part 2c) → `app/palette/actions.ts` `paletteSearchAction` · `lib/palette-search.ts` | nothing | none (asking the Brain is in 2.10) | none |
| Read the user guide and the FAQ (anyone signed in); the admin guide (company admin) | `/help/user`, `/help/faq`, `/help/admin` | nothing | none | none |
| Browse and filter the audit log (company admin) | `/audit-log` · `app/audit-log/actions.ts` | nothing | none | none |
| Export the audit log as CSV (company admin; plan switch `bulkExport`) | `exportAuditLogCsvAction` | nothing | none | none |
| Set how long the audit log is kept, 90 to 3,650 days (company admin) | `/settings` · `setAuditRetentionDaysAction` | `organization.audit_retention_days` (365 to start) | none | `settings.audit_retention.update` |
| See why there is no workspace (anyone signed in); create one (platform staff only) | `/onboarding` · `app/admin/workspace-actions.ts` | `organization`, `membership` | none | `org.create` |
| (Automatic) Delete audit entries past the company's period | schedule `prune-audit-logs` (03:30 UTC) · `lib/audit-log.ts` | `audit_log` (a hard delete); the AI call ledger too, for every company after one platform-wide period (`AI_CALL_LOG_RETENTION_DAYS`, 90 days to start), not the company's | none | none |

**For an engineer.**

- **The Dashboard's numbers** (BL-DASHBOARD-VISUAL, `lib/dashboard-charts.ts`, pure functions over the snapshot's rows), all for the whole company:
  - live pursuits: not won, lost, no-bid or expired; pipeline value: the
    sum of their value-range midpoints; due in 30 days: by UTC calendar
    day; overdue: the expired ones (BL-PIPELINE-EXPIRED: a Submitted
    pursuit is past its date by design and never overdue);
  - pipeline by stage: the stage stats (count, value, past due) for
    Identified to Submitted and Expired;
  - value by stage: the live pursuits' midpoints by stage (writing
    counted as Developed);
  - deadlines ahead: live pursuits due from 14 days ago to 90 ahead;
  - outcomes: won, lost and no-bid counts, won and lost value, the win
    rate as won over won plus lost;
  - where you win (BL-WIN-MAP, `winsByMarket`): per market (stored
    `opportunity.market`, else `guessMarket` in
    `lib/opportunity-market.ts` from the source, agency and place of
    performance), bids (submitted, won, lost), won, lost, pursuing (live,
    not submitted), value won and win rate; per buyer (`buyerName`) and,
    outside federal, per state (`market_state`, else the guess); no-bids
    and expired work are left out;
  - new opportunities by month: the last 12 calendar months by
    `created_at`;
  - proposals by stage and in review, the 5 most recent proposals, up
    to 8 next actions, the recompete list, the win-probability movers.
  The Command Center's stage grid (`CommandCenterStageGrid`), Next
  deadline and Quick links panels were retired with the redesign.
- **Who sees what on it.** Every member, viewers included, sees every
  number. Three panels are narrower: Getting started and the company
  model nudge (company admin), and Lessons waiting (admin or Capture).
  No plan switch changes the page.
- **Getting started counts as complete** when the company has a UEI, a
  NAICS code, at least one Scout keyword and at least one capability
  entry.
- **The menu** (`lib/nav-workspaces.ts`) is decided by three facts
  only: platform staff, company admin, has a workspace. No plan hides
  an item, and the six roles below admin all see the same menu. Each
  page enforces its own gate. There are three workspaces to switch
  between (work; company, for admins; platform, for staff).
- **Platform Intelligence** (BL-NAV-INTEL, 2026-12-11) has five items:
  Companies, Market research, Insights, Win/loss lessons, Knowledge.
  An item may stand for several pages (`also`), shown as tabs under the
  page header (`INTEL_TABS`, `components/intel/IntelTabs.tsx`); the
  sidebar lights the most specific match (`lib/nav-active.ts`). The
  add and import pages left the menu for their page buttons and ⌘K
  (`WORK_SHORTCUTS`). No address changed. The dashboard at
  `/intelligence` is titled Insights; its "BD intelligence" panel of
  links to the market pages is gone (they are the Market research tabs).
- **The palette's record search** is a plain text match over
  opportunities, proposals, solicitations, firms and knowledge
  entries, four of each, each scoped to the company.
- **Help** renders `docs/USER_MANUAL.md`, `docs/FAQ.md` and
  `docs/ADMIN_MANUAL.md` from the deployed files. Its "View on GitHub"
  link points at a repository named `SYSUSA-INC/FORGE`.
- **What an audit entry holds** (`audit_log`): the company, who (the id
  and a copy of the email), the action, the kind and id of the thing,
  free details, the IP address and the browser. A read is the same row
  with `category: read`. A refusal is the action `auth_denied` with
  the reason `not_member`, `not_org_admin` or `not_superadmin`.
- **Writing an audit entry never fails the action**: if the insert
  fails, the entry is lost and the action still succeeds. A refusal of
  someone who belongs to no company writes nothing.
- **Reading the audit log, and exporting it (up to 50,000 rows with IP
  addresses), is not itself recorded.**
- **Shortening the retention period deletes the older entries** on the
  next 03:30 run. The change of period is audited.
- **Uploads are not a screen**: `app/uploads/actions.ts` is the server
  half of every upload (1.6), audited as `file_upload.intent`,
  `.reject`, `.verified`, `.cancel`.

**Not read for 2.12:** the shell and palette components; the stage
grid, movers and recompete panels beyond their first lines;
`lib/recompete-radar.ts`, `pwin-nightly.ts`, `palette.ts`,
`onboarding-logic.ts` (one function read); `src/middleware.ts` here.

### 2.13 Administration by a company's own admin

**In plain words.** What a company's admin controls: who belongs and
in what role, the company profile, the writing style the AI follows,
the AI budget, the SAM.gov key, the bid-alert address, and the tokens
other systems use to read the company's data.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| Invite a person; make a link to hand over; resend; revoke (company admin) | `/users` · `app/users/actions.ts` | `allowlist` (the invitation; revoke is a flag), `verification_token` | none | `user.invite`, `user.invite_link`, `user.resend_invite`, `user.invite_revoke`, `user.invite_denied`, `user.invite_held_cross_domain` |
| Change a member's role; disable or enable; remove (company admin) | `changeMemberRoleAction`, `setMemberStatusAction`, `removeMemberAction` | `membership` (remove is a hard delete of the membership; the account stays) | none | `user.role_change`, `user.disable`, `user.enable`, `user.remove` |
| See each member's sign-in methods; reset a member's second step, with a reason (company admin) | `/users/security` (Members' sign-in) · `app/users/security/actions.ts` · `lib/company-security.ts` | the member's `user_mfa_factor` and `user_recovery_code` rows (hard-deleted); every session of theirs ended | none | `user.mfa.reset` (the reason is in the entry) |
| Edit the company profile; pull it from SAM.gov (company admin). Its Past performance panel lists the Knowledge base's past-performance entries read-only, with **Add or import in the Knowledge base** (BL-STAB-14b item 9b); the save no longer writes `organization.past_performance` | `/settings` · `app/settings/actions.ts` · `lib/past-performance.ts` | `organization`; reads `knowledge_entry` | none | `settings.update`, `settings.samgov_sync` |
| Set review reminders (company admin) | `setReviewReminderCadenceAction` | `organization` | none | `settings.review_reminders.update` |
| Set the house style and a style per volume (company admin) | `app/settings/voice-actions.ts` · `lib/voice.ts` | `organization.house_style`, `house_style_by_volume` | none | `voice.house_style.update`, `voice.volume_style.update` |
| Build your own writing profile; add or remove a sample; switch it on or off (any member, their own) | the same file | `author_voice_profile`, `author_voice_sample` (a sample is hard-deleted) | none: it is measured, not generated | `voice.profile.rebuild`, `voice.sample.add`, `.remove`, `voice.settings.update` |
| See AI use per person this month: requests, share, tokens, refusals (company admin; BL-AI-COST) | `/settings/ai-engine` `PeopleUsagePanel` · `lib/ai-engine-control.ts` `getTenantAiUsage` | nothing (reads `ai_call_log.user_id`) | none | none |
| Set monthly AI request limits: for everyone, per person, per AI feature (company admin; BL-AI-COST part 2) | `/settings/ai-engine` `AiLimitsPanel` · `setAiCapsAction` · `lib/ai-engine-control.ts` `setAiCaps` · enforced in `lib/ai.ts` `refuseIfOverCap` | `tenant_subscription.custom_overrides.aiCaps` | none | `ai_engine.person_cap.update`, `ai_engine.feature_cap.update` (before and after) |
| Be warned at 80% and 100% of the company's monthly AI limit (company admins, automatically; BL-AI-COST part 3) | `lib/ai-usage-alerts.ts` `alertIfNearAiLimit`, called by the AI gateway | `ai_usage_alert`, `notification` (kind `ai_usage_threshold`) | Resend email, at most four a company a month | `ai_engine.usage_alert.sent` (system) |
| Choose a model class per AI feature; set a lower AI budget; switch prepare-ahead; set web research (company admin) | `/settings/ai-engine` · `app/settings/ai-engine/actions.ts` · `lib/ai-engine-control.ts` | `tenant_subscription.custom_overrides` | none | `ai_engine.routing.update`, `.budget.update`, `.prepare_ahead.update`, `.research.update` |
| Save, test or remove the company's own SAM.gov key (company admin) | `/settings/integrations` · `samgov-key-actions.ts` · `lib/samgov-key.ts` | `organization_samgov_key` (encrypted; remove is a hard delete) | none | `settings.samgov_key.set`, `.test_failed`, `.remove`; the system writes `.accepted`, `.rejected` |
| Add, edit, change the password of, pause, check again or remove a procurement portal; file its written permission (company admin; the list for everyone) | `/settings/portals` · `app/settings/portals/actions.ts`; Save portal and Check again as plain requests `/api/settings/portals`, `/api/settings/portals/[id]/robots` · `lib/portals.ts`, `lib/portal-robots.ts` | `organization_portal` (username and password encrypted; remove deletes them, keeps the row); the permission file in storage, claimed as `organization_portal` | the plan's `portalsIncluded` plus Extra portals add-ons; one robots.txt request a save or check | `portal.create`, `.terms_confirmed`, `.credential_set`, `.permission_uploaded`, `.update`, `.remove` |
| Test a portal's sign-in; Read now; Set list address (company admin) | `/settings/portals` · `startPortalSignInAction` (with `read` for Read now) → the background job `portal_read` (BL-SCOUT-PORTAL-LOGIN parts 2a, 2b) · `setPortalListUrlAction` · `lib/portal-read.ts`, `lib/portal-list-read.ts`, `lib/portal-list-logic.ts`, `lib/portal-browser.ts`, `lib/portal-browser-script.ts` | `organization_portal`: the last sign-in and read, the state, the kept cookies (encrypted), the list's address; `scout_candidate` (`portal_login`, `portal_id`) | Browserless, one to three minutes; `portal_read` **charged**, one to find the list once, then about one per long list, at most 8 a read; 4 by hand a portal a day | `portal.credential_used`, `portal.read`, `portal.update` |
| Type a portal's one-time sign-in code (company admin; BL-SCOUT-PORTAL-LOGIN part 3b) | `/settings/portals`, the **Sign-in code** box on a portal **Waiting for a code** · a plain request, `POST /api/settings/portals/[id]/code` → `enterPortalCodeAction` → `enterPortalCode` in `lib/portal-code.ts` (types it once into the kept browser, `runPortalCode`); on a read, the background job `portal_read` with `resume` reads the list in the same browser (`runPortalGather`); the jobs cron's `sweepPortalCodeWaits` stops a page no one typed a code into within 10 minutes. The pause itself: `pauseForCode` in `lib/portal-read.ts`; every active admin told by `lib/portal-code-notify.ts` (inbox kind `portal_code`) | `organization_portal` (the kept browser's address encrypted, the wait's end, the mode; the cookies after the code); `notification` (`portal_code`) | Browserless: the browser kept open up to 10 minutes while the code is awaited (billed by the time used; stopped as soon as it is done); no AI to type a code (the read after it as any read); 3 codes a portal in 15 minutes | `portal.code_entered` (who, how it went; never the code), `portal.code_expired`, `portal.credential_used` (outcome `code_asked`) |
| Create the company's bid-alert email address (company admin) | `inbound-actions.ts` · `lib/inbound-email.ts` | `inbound_address` | none | `inbound_address.create` |
| Create or revoke an API token (company admin; plan switch `apiAccess`) | `/settings/api` · `lib/api-tokens.ts` | `api_token` (revoke is a flag) | none | `api_token.create`, `api_token.revoke` |
| (Another system) Read opportunities, proposals and section text with a token | `GET /api/v1/…` · `lib/api-v1.ts` | nothing | none | `api.v1.read` (a read, on each success) |

**For an engineer.**

- **Roles.** Seven: `admin`, `capture`, `proposal`, `author`,
  `reviewer`, `pricing`, `viewer`. In the code `admin` passes
  `requireOrgAdmin`, and `capture` may also confirm lessons and decide
  next actions. No check anywhere names the other five, so they behave
  alike, and a viewer is not read-only. Platform staff pass every
  company-admin check.
- **No last-admin guard on the company's own screen.** An admin cannot
  act on themselves, which keeps one admin in place; the removal code
  reads the count of admins and ignores it. Platform staff acting in a
  company can remove its last admin here; their own screen (2.15)
  refuses that. There is no owner role and no transfer by the company.
- **Invitations.** An address may be invited directly only if its
  domain is one of the company's own or one approved for it; any other
  is held, sends nothing, and waits for platform staff (2.15). The
  emailed link lasts 7 days. The invitation row itself never expires:
  signing in with that address later (password, Google or Microsoft)
  joins every company holding an approved, unrevoked invitation for
  it, with no link and no time limit (`lib/invite-accept.ts`
  `attachPendingInvitesByEmail`).
- **Seats** are checked when inviting, against active members only;
  resending, the hand-over link and both ways of accepting do not
  check again.
- **Security is not set per company.** The second sign-in step, the
  session lengths and the lock after wrong codes are fixed for the
  whole installation (1.5). The only per-company controls are the
  ITAR flag and the domain lists, and no company admin screen edits
  those.
- **AI.** A company cannot choose a provider, name a model or bring
  its own AI key. It can pick a class (fast, standard, strong) per
  feature and lower its own monthly budget below the plan's.
- **The Integrations tab** offers two things to configure: the SAM.gov
  key and the bid-alert address. The rest is a status list read from
  the installation's settings, the same for every company and visible
  to every member. There is no Slack, Teams, CRM or single-sign-on
  connection.
- **The SAM.gov key** is tested against SAM.gov before saving (10
  tests an hour a person, 5 a company) and stored with AES-256-GCM
  under `FORGE_SECRET_KEYS`, bound to the company so a copied row does
  not decrypt. An unreadable key falls back silently to the shared
  key; a key SAM.gov rejects does not.
- **API tokens** belong to the company, not a person: no scopes, read
  only, up to 20, lifetime 30, 90 or 365 days or never. Only a SHA-256
  hash is stored. 120 requests a minute a token; that limiter lets
  requests through if its own store fails. The API serves lists and
  single records of opportunities and proposals, and a section's text.
  The API description at `/api/v1/openapi.json` is public.
- **Settings pages are readable by every member** (profile, AI caps and
  usage, service status); only saving is admin.

**Not read for 2.13:** every browser component; the four thin
`/api/v1` route files beyond their export lines; `lib/research-store.ts`,
`ai-routing.ts`, `voice-logic.ts`, `secret-box.ts` past its first 60
lines, `inbound-email.ts` in part; whether disabling a member ends
their session at once was not traced.

### 2.14 Billing, plans and limits

**In plain words.** What a company's plan allows, how it pays, and
what happens when it stops paying. Plans are rows in the database that
platform staff edit; payment goes through Stripe; each limit is checked
at the moment someone tries to use it.

| What a person can do | Where | Stores | AI | Audit |
|---|---|---|---|---|
| See the plan, its status, prices, add-ons and search balance (any member) | `/settings/billing` | nothing | none | none |
| Choose or change a plan (company admin) | `app/settings/billing/actions.ts` `createCheckoutSessionAction` → Stripe Checkout | on Stripe's confirmation: `tenant_subscription` | none | `subscription.checkout_started`, then `subscription.checkout_completed` |
| Open Stripe's billing portal (company admin) | `createPortalSessionAction` | nothing | none | `subscription.portal_opened` |
| Buy an add-on; change its quantity; remove it (company admin) | `createAddonCheckoutSessionAction`, `changeAddonQuantityAction`, `removeAddonAction` | `tenant_addon` | none | `subscription.addon_checkout_started` or `subscription.addon_added_to_plan`; `tenant.addon.quantity_change`; `tenant.addon.removed` or `tenant.addon.cancel_requested`; from Stripe `tenant.addon.purchased`, `.cancelled`, `.reactivated` |
| Buy a pack of web searches (company admin) | `createSearchPackCheckoutAction` | on payment: `tenant_search_credit`, `search_credit_entry` | none | `billing.search_pack.checkout_start`, `.credited`, `.refunded` |
| Read the public price list (anyone) | `/pricing` | nothing | none | none |
| Ask for a trial (anyone) | `/request-trial` · `POST /api/trial-request` · `lib/trial-requests.ts` | `trial_request` (nothing for an address whose domain a tenant owns) | 3 an hour per IP, 3 a day per address; the same answer for every address (BL-TRIAL-SAME-REPLY) | none; an address at an existing customer is emailed through Resend "Your company already uses ForgeAXI" with a Request access link |
| (Stripe) Report a payment, a change, a failure or a refund | `POST /api/webhooks/stripe` | `payment_event` (every event, whole); `tenant_subscription`; `tenant_addon`; search credits | none | `subscription.updated`, `subscription.cancelled`, `subscription.payment_failed` |

**For an engineer.**

- **Who may.** Every buying action calls `requireAuth`,
  `requireCurrentOrg` and `requireOrgAdmin` (the `admin` role, or
  platform staff). The billing page itself needs only membership.
- **Plans** live in `subscription_tier`, seeded by migrations and edited
  by platform staff (2.15); no code creates or removes one. The seeds:
  Bronze $99 a month, Silver $249, Gold $499, Platinum $999, Custom $0.
  Live values may differ from the seeds.
- **A new company starts on Platinum, status active**, on every road
  in: self-registration, first OAuth sign-in, a workspace made by
  platform staff, an approved trial request
  (`lib/tenant-subscription.ts` `DEFAULT_TIER_SLUG`). An approved
  trial request is then set to status "trial" for 14 days
  (`lib/trial-requests.ts` calls `startTenantTrial`). If the Platinum
  plan is retired, the first active plan by sort order is used
  instead (`resolveDefaultTier`). The seeded Platinum has no limit on
  requests, seats, storage or proposals.
- **How a company's allowance is worked out**
  (`lib/subscription-gates.ts` `getCurrentTier`), on every gated call:
  the plan's switches and limits; then the company's own overrides;
  then live add-ons; then, if a trial has ended, the three AI switches
  forced off; then the company's own lower AI budget. No subscription
  row means every gate refuses.
- **The seven plan switches and where each is enforced**
  (`ensureFeature`; none is defined and unused):

  | Switch | Enforced at |
  |---|---|
  | `aiAutoDraft` | 32 call sites: in effect "any AI feature" (drafting, chat, transcription, scans, Scout, the Brain, the company model, analysis, reviews, partners, graphics, correspondence, onboarding) and buying a search pack |
  | `winnerAnalysis` | the winner comparison and the protest view (2.8) |
  | `complianceMatrix` | only the AI steps of the matrix (auto-map, pre-flight); the matrix screen itself is not gated |
  | `bulkExport` | one place: the audit-log CSV (2.12) |
  | `apiAccess` | making an API token and every API request (2.13) |
  | `customTemplates` | authoring a template; using an existing one is not gated |
  | `advancedReporting` | `/reports` (2.8) |

- **The six limits** (0 means unlimited, except web searches where 0
  means none). Monthly counts are rows in `tenant_usage_counter` for
  the UTC calendar month; a new month is a new row and no job resets
  anything.

  | Limit | Counted by | Enforced at | At the limit |
  |---|---|---|---|
  | `aiRequestsPerMonth` | one per charged feature call (2.0) | each charged call site | the call is refused; a refused attempt still adds to the count |
  | `aiTokensPerMonth` | real tokens after each call | the AI gateway only | the next call is refused; the one that crossed it finishes |
  | `proposalsPerMonth` | one per proposal created | `app/proposals/actions.ts` | creating is refused |
  | `webSearchesPerMonth` | reserved before a research run (5 a run at most) | `lib/research-job.ts` | the paid pack balance is drawn; when both are empty, no search |
  | `seatsIncluded` | a live count of active members | inviting (2.13, 2.15) | the invitation is refused; pending invitations are not counted |
  | `storageGb` | a live sum of stored file sizes | every upload, inbound mail and amendment fetch | the file is refused |

- **A company's status restricts nothing, except an ended trial.**
  "Past due", "canceled" and "paused" are written by the Stripe webhook
  and read by no gate. After a failed payment the admins get one email
  and an audit entry. After a cancellation the status changes and the
  company keeps its plan's switches and limits. The failed-payment
  email says access "will revert to your previous tier"; no code does
  that.
- **Trials.** 14 days. No job ends one: expiry is worked out on each
  read. An ended trial pauses AI (the three AI switches, both AI
  limits, web searches); editing, creating proposals, inviting,
  uploading, exporting and the API carry on, and nothing is deleted. A
  trial with no end date, which is what Stripe's own "trialing" status
  produces here, never ends.
- **A plan change made in Stripe's portal applies at once.** What is
  already over a lower limit is left alone.
- **Add-ons** (`tier_addon`, `tenant_addon`): more AI tokens, portals, seats or
  storage, or one plan switch. The catalogue is made by platform staff
  and none is seeded; the price charged is the Stripe price's. An
  add-on never lifts an unlimited limit. Retiring a catalogue entry
  stops every company's grant of it counting while Stripe goes on
  billing.
- **Search packs**: one is seeded, 500 web searches for $25, a one-time
  card payment; credited once per paid Checkout, never expiring,
  refunded in proportion. No screen manages the pack catalogue.
- **Two kinds of promo code that do not meet.** Stripe's own codes work
  at Checkout. The platform's `promotion_code` table can be managed by
  staff (2.15), and nothing validates or redeems its codes.
- **Per-company overrides of switches and limits are honoured and have
  no writer**: only a direct database edit sets them.
- **The Stripe webhook** checks Stripe's signature, files each event
  once in `payment_event` (if writing that row fails, the event is
  handled anyway), and always answers 200 after that; a
  handler error is recorded on the row. No screen reads or replays
  those rows. A Stripe status of "incomplete" is stored as active.
- **A second plan checkout is not refused**: it makes a second Stripe
  subscription and the stored id is overwritten.
- **Stripe settings:** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`; the
  price ids are in the plan and add-on rows. Calls have a 10-second
  limit and two retries.
- **No billing event deletes a company's data.**

**Not read for 2.14:** the billing and pricing page components; the
admin forms for plans, add-ons, promo codes and trials; migrations
0056, 0105 to 0108 and 0174; each of the 32 AI call sites was found by
search, not opened.

### 2.15 Platform staff

**In plain words.** The screens only the platform's own staff see:
every company and every account, plans and trials, the health of the
background work, the database, and the shared data all companies read.
Staff can look inside a company read-only for an hour. Staff can also
delete a company outright.

**One gate.** Every page and action here calls `requireSuperadmin`
(`lib/auth-helpers.ts`): a signed-in account with the second step
passed and the staff flag set. A refusal is audited as `auth_denied`.
There are no grades of staff: any staff account can do all of it.

| What staff can do | Where | Stores | Audit (and whose log) |
|---|---|---|---|
| Create a company with an invited admin; disable or restore it | `/admin` · `app/admin/actions.ts` | `organization`, `tenant_subscription`, `allowlist` | `org.create`, `org.disable`, `org.restore` (the company's) |
| Resend the invitation of a company's first admin | `app/admin/actions.ts` `resendOrgAdminInviteAction` (sends an email) | `verification_token`, `allowlist` | `user.resend_invite` |
| **Delete a company** | `deleteOrganizationAction` | the `organization` row and everything that cascades from it | `org.delete` (the staff member's own company's log) |
| Make or unmake staff; disable an account; force a password reset; reset a second step (with a reason); delete an account; purge unverified accounts | `app/admin/actions.ts` · `lib/account-hygiene.ts` | `user`; for a delete, also any company where the person was the only member | `user.set_superadmin`, `user.set_disabled`, `user.force_password_reset`, `user.mfa.reset`, `user.delete`, `user.purge_unverified` (the staff member's own company; `user.delete` also in each company the person stays a member of) |
| Sign everyone out, with a reason | `endAllSessionsAction` | `platform_setting` `auth.session_epoch` | `auth.sessions.end_all` (staff's own) |
| Look at one company: summary, users, activity | `/admin/orgs/[id]`, `/users`, `/activity` | nothing | `tenant.view_summary`, `tenant.view_users`, `tenant.view_activity` (reads, the company's) |
| Change a company's plan; start, extend or convert a trial; grant or revoke an add-on; correct its search balance | `app/admin/orgs/[id]/actions.ts`, `addon-actions.ts` | `tenant_subscription`, `tenant_addon`, search credits | `tenant.tier_change`, `tenant.trial_start`, `.trial_extend`, `.trial_convert`, `tenant.addon.grant`, `.revoke`, `admin.search_credit.adjust` (the company's) |
| Issue an enterprise invoice (purchase order, bank transfer) | `enterprise-invoice-actions.ts` → Stripe | the Stripe ids on `tenant_subscription` | `subscription.enterprise_invoice_issued` (the company's) |
| Manage a company's people: invite in any role, change a role, disable, remove, approve or deny an invitation from another domain | `app/admin/orgs/[id]/users/actions.ts` | `allowlist`, `membership` | `user.invite`, `user.role_change`, `user.disable`, `user.enable`, `user.remove`, `user.invite_revoke`, `user.invite_resend`, `user.invite_link`, `user.invite_cross_domain_approve`, `_deny` (the company's) |
| Set a company's domains and ITAR flag; name its primary admin; revoke its API tokens; remove its SAM.gov key (with a reason) | the same folder; `/admin/samgov-keys` | `organization`, `api_token`, `organization_samgov_key` | `tenant.email_domains_change`, `tenant.itar_restricted_on`, `_off`, `tenant.transfer_ownership`, `api_token.revoke`, `.revoke_all`, `settings.samgov_key.remove` (the company's) |
| Enter a company read-only for an hour, with a reason | `impersonation-actions.ts` · `lib/impersonation.ts` | `superadmin_impersonation_session` | `superadmin.assume_start`, `superadmin.assume_end` (the company's) |
| Download a company's summary | `GET /api/admin/orgs/[id]/export` | nothing | `tenant.data_export` (a read, the company's) |
| Run the separation probe on a company | `isolation-check-actions.ts` | `isolation_check_result` | `superadmin.isolation_check_passed`, `_failed` (the company's) |
| Edit a plan; manage the add-on catalogue and promo codes | `/admin/tiers`, `/admin/promo-codes` | `subscription_tier`, `tier_addon`, `promotion_code` | `subscription_tier.update`, `tier_addon.create`, `.update`, `promo_code.create`, `.update` (staff's own) |
| Approve or decline a trial request | `/admin/trial-requests` · `lib/trial-requests.ts` | `trial_request`; approval makes the company, its admin invitation and a 14-day trial | `trial_request.approve` (the new company's), `trial_request.decline` (staff's own) |
| Triage companies' requests for new sources | `/admin/source-requests` | `opportunity_source_request` | `source_request.update_status` (the company's) |
| Run queued jobs now; test file storage | `/admin/jobs`; "Run due jobs now" through `POST /api/admin/jobs/run` (BL-STAB-15 part 5c, a plain request) | `background_job` | `admin.jobs.run_now`, `admin.storage.probe`, `admin.storage.self_test` (staff's own) |
| Acknowledge, resolve and annotate production errors | `/admin/errors` | `production_error` | `production_error.acknowledge`, `.resolve`, `.unresolve`, `.notes.update` (staff's own) |
| **Apply pending database changes to the live database**; relabel the environment | `/admin/migrations` | the schema; the migration ledger | `platform.migrations.run`, `.failed`, `platform.env_marker.relabel` (staff's own) |
| See AI use and estimated cost per company | `/admin/usage` | nothing | none |
| Switch the SAM.gov notice copy on or off; load it now; spot-check it | `/admin/sam-notices` | `platform_setting`, `sam_notice` | `admin.sam_notice.switch`, `.run_now`, `.spot_check` (staff's own) |
| Re-encrypt every company's SAM.gov key | `/admin/samgov-keys` | `organization_samgov_key` | `admin.samgov_keys.reencrypt` (staff's own) |
| Fill the certified-firm registry from SAM.gov or a pasted CSV; set its retention | `/admin/sba-8a` | `cert_firm`, `cert_import_run`, `platform_setting` | none |
| Build the set of marked-up public RFPs and measure reading accuracy against it | `/admin/gold-set` · `lib/gold-set.ts`, `extraction-eval.ts`; "Draft annotations with AI" and "Run accuracy check" step through `POST /api/admin/gold-set/[id]/draft` and `POST /api/admin/gold-set/accuracy` (BL-STAB-15 part 5c, plain requests) | `extraction_gold_doc`, `extraction_gold_item`, `extraction_eval_run` | `gold_set.doc.create`, `.append_text`, `.approve`, `.reopen`, `.delete`, `gold_set.item.add`, `.edit`, `.decide`, `gold_set.ai_draft`, `.ai_draft_reset`, `gold_set.eval.start`, `.finish` (staff's own) |
| Read and export every company's audit log | `/platform/audit-log` | nothing | `platform.audit_log.list`, `platform.audit_log.export` in `staff_audit_log` (BL-TENANT-AUDIT part 2c-2) |

**For an engineer.**

- **The staff audit log** (`staff_audit_log`, migration 0207,
  BL-TENANT-AUDIT part 2c-2, `src/lib/staff-audit.ts`). Staff actions on
  one company go into that company's `audit_log`, where its admins can
  read them. Platform-wide actions (users, sessions, deleting a company,
  tiers, add-ons, promo codes, migrations, jobs, storage tests, errors,
  the gold set, SAM.gov notices and keys, the certified-firm registry,
  held access requests, account clean-up) and staff reads across
  companies (the platform audit log's list and export, the admin portal,
  the usage page, a company's admins) are written to `staff_audit_log`,
  whether or not the staff account has a company; when it has one, the
  same entry also goes into that company's log, as before. The staff log
  has no `organization_id`; `target_organization_id` names the company an
  entry was about, with no foreign key, so it outlives a deleted company.
  It has no screen yet: read it in the database.
- **Deleting a company** is one statement,
  `db.delete(organizations)` (`app/admin/actions.ts:375`), behind one
  browser prompt. The only refusal is when the staff member belongs to
  that company. No reason is asked, there is no delay, no second
  person, and no export is taken first.
  - *Goes:* 89 of the 122 tables reference the company with
    delete-cascade, so its opportunities, proposals, knowledge base,
    members, plan and **its whole audit log** go with it.
  - *Stays:* the people's accounts (with no company); the files in
    object storage (no storage call is made and the rows that pointed
    at them are gone); the Stripe customer and subscription (no Stripe
    call is made, so billing continues); `payment_event` rows, with
    the company blanked.
  - *The record:* one `org.delete` entry with the name, in the staff
    member's own company's log; none if they have no company.
  - *The reversible alternative* is disable: members lose the
    workspace and the data stays.
  - Two other roads delete a company: deleting an account whose
    owner was its only member (the box for this is ticked to start
    with), and the purge of accounts unverified for N days (1 to 365,
    7 to start, 500 at a time). Both refuse staff accounts. Deleting
    an account is also refused for oneself and for the only active
    admin of a company that has other active members
    (`lib/account-hygiene-logic.ts`).
- **Entering a company** takes a reason (8 to 500 characters), makes a
  one-hour session row and sets a cookie. Staff then see what the
  company sees, as themselves. Every request that would change
  something is refused by `src/middleware.ts` while the cookie is
  present, except the request to leave. GET requests are not blocked.
  A session that times out writes no end entry, and reads made inside
  it carry no mark of it: a constant for that mark exists and nothing
  uses it.
- **The export** is one JSON download for staff only, stored nowhere:
  the company profile, and lists of members, opportunities, proposals,
  knowledge files and notification rules, by their headline fields. It
  holds no proposal text, no solicitation, no knowledge content, no
  contacts, no billing and no audit log. It is a list of what existed,
  not a copy that could be restored. A company cannot export its own
  data by this road.
- **The enterprise invoice** reuses the company's Stripe customer
  (creating one only if there is none) and creates a
  send-invoice subscription (bank transfer, a required PO number, 30
  days to pay unless set, 120 at most). The plan and status change
  only when Stripe reports it. An existing Stripe subscription is not
  checked, so a second can be made.
- **Editing a plan changes every company on it at once**; it does not
  write to Stripe. A plan with companies on it cannot be retired.
- **Staff inviting into a company** skip the other-domain approval and
  keep the seat limit and the ITAR tick. Removing a member refuses the
  only active admin; changing that person's role or disabling them
  does not.
- **Outside services.** Filling the registry: SAM.gov with the
  platform's key, 10 records a page, 1 to 50 pages a click. The notice
  copy: a public file from SAM.gov's data extracts, up to 1 GB a load,
  no key. The spot-check: up to 13 live SAM.gov requests, 3 runs a
  day. The gold set: SAM.gov notices and up to 15 attachments of 25 MB.
- **The gold set's AI** (`gold_annotate`, and the two reading
  features) takes no AI request and counts its tokens against the
  staff member's own company. The accuracy targets shown (98% of
  requirements, 100% of limits) are text; nothing checks them.
- **The cost on `/admin/usage`** is priced per model since BL-AI-COST
  part 1 (see 5.4).
- **Jobs** can be run now, five at a time; there is no button to
  retry, cancel or purge one job.

**Not read for 2.15:** the browser components (the main one,
`AdminClient.tsx`, is 1,387 lines; about 80 were read); most page
bodies beyond their gate; `lib/invite-approval.ts`, `migration-runner.ts`,
`env-marker.ts`, `storage-diagnostics.ts`, `sam-notice-load.ts`; the
cascade of each table was counted by script, not read table by table.

### 2.16 Sign-in and a person's own security

**In plain words.** How a person gets an account, proves who they are
and looks after their own sign-in. Section 1.5 has the mechanics; this
lists the functions, their limits and what each leaves in the audit
log.

| What a person can do | Where | Stores | Limits | Audit |
|---|---|---|---|---|
| Sign in with a password | `/sign-in` · `src/auth.ts` `authorize` | nothing of its own | 10 tries per address and 60 per IP address in 15 minutes | none |
| Sign in with Google or Microsoft | the same page · `lib/oauth-policy.ts` | `user`, `account` on first use | none | none |
| Pass the second step: a 6-digit code, a recovery code or a passkey | `/sign-in/verify` · `app/(auth)/sign-in/verify/actions.ts` | `user_mfa_factor`, `user_recovery_code.used_at` | 5 wrong in 15 minutes | `auth.mfa.verified` (with the method) |
| Be emailed a recovery link, and use it | the same file · `lib/mfa-recovery.ts` | a hash of the link on `user` | 3 a day; good for 15 minutes | `auth.mfa.recovery_link_sent`, then `auth.mfa.verified` |
| Register, where registering is open, or accept an invitation | `/sign-up` · `POST /api/register` | `user`; for self-service also `organization`, `membership`, the plan | 5 an hour per IP address | none |
| Verify the email address; ask for the email again | `/verify-email` · `POST /api/resend-verification` | `user.email_verified` | resend: 10 an hour per IP address, 3 per address; the lookup and the email run after the response, so its timing says nothing about the account | none |
| Ask for a password reset; set the new password | `/forgot-password`, `/reset-password` and their two API routes | `user.password_hash`; every session ended | request: 5 an hour per IP address and 3 per address, refused when the counter store is down; the account lookup and the email run after the response (`runInBackground`), so its timing says nothing about the account; setting it: 10 an hour per IP and per address; the token is spent by one `DELETE … RETURNING`, so two racing requests cannot both use it | none |
| Add an authenticator app or a passkey | `/settings/security` (My sign-in), `/sign-in/enrol` · `app/settings/security/actions.ts` | `user_mfa_factor`; 10 recovery codes with the first | 3 methods a person | `user.mfa.enrol` |
| Remove a method; make new recovery codes (needs a current code) | the same file | hard-deletes the factor; replaces the codes | the 5-wrong limit | `user.mfa.remove`, `user.mfa.recovery_regenerate` |
| Change the email address (needs a current code), confirm from the new address, or cancel | the same file · `/confirm-email` · `lib/email-change-store.ts` | `user.pending_email`, then `user.email`; every session ended | the link is good for 24 hours | `user.email.change_requested`, `.change_cancelled`, `user.email.change` |
| Add, verify, change or remove the person's mobile phone (BL-STAB-8c part 1; shown only while text messages are switched on) | `/settings/security` · `PhonePanel.tsx` · `requestPhoneCodeAction`, `confirmPhoneCodeAction`, `cancelPhoneCodeAction`, `removePhoneAction` → `lib/phone-store.ts` (rules in `lib/phone-logic.ts`) | `user.phone`, `user.phone_verified_at`; the open verification in `user.pending_phone`, `phone_code_hash`, `phone_code_expires_at` (0229) | a code works once, 10 minutes; 3 codes a person an hour, 5 a number a day, 5 wrong codes lock 15 minutes; one account a number | `user.phone.code_sent`, `.verified`, `.removed` (number masked) |
| Ask to join one's company (BL-ACCESS-REQUEST phase 2a) | `/request-access` · `POST /api/access-request`; the emailed link opens `/request-access/confirm` · `POST /api/access-request/confirm` · `lib/access-requests.ts` | `access_request`; a one-time token in `verification_token` | 5 an hour per IP address, 3 a day per email (both refuse when the limiter is down); honeypot and fill time; link one use, 24 hours | `access_request.routed` (or `access_request.closed_recent_rejection`) in the environment it reaches; nothing for a request that reaches none. Same reply for every address (decision 5). Emails through Resend: the link, then one of "could not match", "already have access" or a repeat refusal |
| Decide a request (BL-ACCESS-REQUEST phase 2b) | Users page, **Requests (N)** tab (`/users?tab=requests`, admins of the environment) · `users/access-request-actions.ts` (approve, reject) · `lib/access-request-admin.ts` (release, list, claim); links "No account? Request access" on `/sign-in` and on `/sign-up`'s "Invitation required" notice | `access_request` (status approved or rejected, decided at, by, reason; `routed_at` set when it reaches the admins); a `notification` of kind `access_request` per admin; on approve a `membership` (existing sign-in) or an `allowlist` invitation | At most 30 requests a day reach one environment's admins, the rest wait ("N more waiting"); the first decision wins (one conditional update), the second admin sees who decided; ITAR environments need the US-person attestation; the seat limit applies | `access_request.approved` (role, ITAR attestation, approving admin, membership or invitation) and `access_request.rejected` (the reason, convention 16), plus `user.invite` when an invitation is sent. Emails through Resend: one per admin when a request arrives ("Review in ForgeAXI", no decision buttons); to the person "You now have access" or the normal invitation, or "not approved" with the reason |
| Ask while signed in; held requests (BL-ACCESS-REQUEST phase 2b part 2) | Account menu **Request access to my company** (`components/auth/RequestCompanyAccessButton.tsx` · `app/(app)/account-access-actions.ts`), shown when `canRequestCompanyAccess` finds the verified address's domain listed by an active environment the person is not in; Platform admin → Organizations, **Held access requests** (`admin/HeldAccessRequestsPanel.tsx` · `admin/access-request-actions.ts`); the tenant page's domain editor (`admin/orgs/[id]/actions.ts` with `domainsOwnedElsewhere` in `lib/invite-approval.ts`) | `access_request` (`via` form or signed_in; a held request becomes open or unrouted) | Signed in: no confirmation step; 5 an hour per network and the address's 3 a day, shared with the form; routed by `routeRequest` as the confirmation link is. Held: Route again refuses while two active environments list the domain. Domains: an owned domain another active environment lists is refused | `access_request.routed` in the environment (`via: signed_in`, or `afterHold`); `access_request.held_rerouted` / `.held_closed` at platform level (the platform admin's own environment). Emails through Resend: the confirmation link's outcome emails; Close sends "could not match" |
| A partner colleague asks through a link (BL-ACCESS-REQUEST phase 4) | `/request-access/partner/[token]` (names the customer, the opportunity, the partner company and the link's maker) · `POST /api/access-request/partner` · `submitPartnerLinkRequest`; the confirmation link as for the form, routed by `routePartnerRequest` in `lib/access-requests.ts` to the link's environment; the Requests tab shows "Partner: company, for opportunity, asked via person's link"; Approve calls `grantColleagueRequest` (`lib/partner-users.ts`) | the same `access_request` row (status unconfirmed, then open; `link_used_at`); on approve an `opportunity_partner_member` grant and a Partner `membership` or `allowlist` invitation | The form's IP and address limits and bot checks; a public mailbox accepted; refused (with the reason, by email at confirmation, on screen at approval) when the opportunity is won, lost or no bid, the partner was removed, or the maker lost their grant; the partner-user allowance applies; unused links expire after 14 days (the jobs cron) | `access_request.routed`, `.approved` (role partner, the opportunity), `.rejected` (the reason), each with `via: partner_link`; `partner_user.approve`. Emails through Resend as for a company request, naming the customer instead of "your company" |
| Remind and expire (BL-ACCESS-REQUEST phase 2c) | The jobs cron, `/api/cron/jobs` (every 15 minutes, `Bearer CRON_SECRET`) · `sweepAccessRequests` in `lib/access-request-admin.ts` | `access_request` (`reminded_at`; status expired with `decided_at`; old unconfirmed and unrouted rows deleted); a `notification` of kind `access_request` per admin for the reminder | Releases requests that waited for a new day's allowance; one reminder 3 days after a request reached the admins; expiry 14 days after; prune after 90 days for rows with no environment; at most 100 of each per tick | `access_request.expired` in the environment (actor "system"). Emails through Resend: one reminder per admin per request; "Your request expired. You can ask again." to the person |
| Sign out | the user menu | nothing (this browser's cookie only) | none | none |

**For an engineer.**

- **Not in the code:** changing a password while signed in (the only
  road is the reset link); a list of one's sessions or a way to end
  one; "sign out everywhere" for a person; a switcher between
  companies; a check of passwords against known breaches; a CAPTCHA
  (registration uses a hidden field and a timing check); deleting
  one's own account.
- **Password rules:** at least 10 characters with an upper-case
  letter, a lower-case letter and a digit; stored with bcrypt, 12
  rounds. There is no lockout of the account, only the limits above.
- **Google and Microsoft** (`lib/oauth-policy.ts`, read in full), in
  order:
  1. A Microsoft sign-in is refused unless its directory is on the
     allow-list (`AUTH_MICROSOFT_ENTRA_ID_TENANTS`, or the one named in
     the issuer setting). With neither set, every Microsoft sign-in is
     refused.
  2. A provider account already attached to a person signs in, unless
     the person is disabled.
  3. The provider must have verified the email. Google has to say so;
     Microsoft is always treated as verified.
  4. Where an account with that email already exists, the provider
     account is attached to it only if an invitation is waiting for
     that address; otherwise the person is told to use their password.
  5. Where no account exists, one is created only with a waiting
     invitation or when registration is open.
  There is no domain rule for Google, and no screen to attach or
  detach a provider later. The waiting invitation can be from any
  company.
- **Registration modes** (`SIGNUP_MODE`): `invite_only` unless set;
  `open`; `disabled`. In open mode a self-registered person gets a new
  company on the default plan (2.14), unless their domain belongs to a
  company already, in which case the answer names that company.
- **Links** are 32 random bytes, stored only as a hash, single-use,
  one live per purpose: verify 24 hours, reset 1 hour, invitation 7
  days, email change 24 hours. `/verify-email` and `/confirm-email`
  act on a plain page load.
- **Two addresses meant for people without a session are missing from
  the public list** in `src/auth.config.ts`: `/api/resend-verification`
  and `/confirm-email`. As written, a signed-out request to either is
  not let through. This was read, not run.
- **The actions that add a method accept a session that still owes
  its second step.** `requireAuthOrPending` passes any session that is
  not yet complete, and confirming a new method then marks the second
  step passed. Nothing in those actions checks that the person has no
  method yet; what stands between is the redirect of such a session
  away from the enrolment page. This was read, not run.
- **One counter of wrong codes** serves sign-in, the passkey, the
  recovery link and every code prompt in Settings, so five wrong codes
  in one place lock the others for 15 minutes.
- **A passkey-only person** has no "current code" to give, so removing
  a method, making new codes or changing email each spends a recovery
  code.
- **A preview installation** with `MFA_PREVIEW_BYPASS_CODE` set
  accepts that code as the second step for any account.
- **Sessions** end within about a minute of a reset, an email change,
  a second-step reset or a disable (the token is checked against the
  database every 60 seconds). Idle 8 hours, 24 hours at most.
- **Which limits fail which way** if their counter store is down:
  sign-in, codes and resend refuse; registration and the reset request
  let through.
- **What is not audited:** a password or provider sign-in, right or
  wrong; a refused provider sign-in; sign-out; registration;
  verification; a reset request or a reset; a wrong code or a lock.
  Entries made before a person has passed the second step go to their
  first company; a person with no company leaves only a server log
  line.
- **Housekeeping that does not run:** the limit counters are never
  swept, and the function that purges expired links has no caller.
- **Outside services:** Resend for every email here; Google and
  Microsoft; a DNS lookup (3 seconds, let through on doubt) to see
  whether a new address's domain takes mail.
  Twilio's Messages API for the phone code (`lib/sms.ts`, the only
  file that knows the provider; 10 second timeout), **switched off**
  until `SMS_ENABLED=1` and the Twilio account are set (owner,
  2026-12-11: on at launch). The number is not yet used at sign-in or
  for recovery.

**Not read for 2.16:** the browser forms; the email templates;
`lib/safe-redirect.ts` past its first 40 lines; no test was run.

---

## 3. Data

**In plain words.** Everything is in one database of 122 tables. The
tables below are grouped by what they are for. The column "Company?"
says how each is tied to a company:

- **yes**: the table has its own company column (never empty; the rows
  go when the company goes);
- **via …**: no company column of its own; it belongs to a parent
  record that has one;
- **platform**: the platform's own data, shared by all companies or
  seen only by platform staff;
- **optional**: the company column may be empty.

Nothing is "soft deleted" with a deleted-at stamp. Where a record is
retired instead of removed, the table says how (disabled, archived,
revoked, or a status).

**For an engineer.** Names are the SQL table names; the Drizzle exports
in `src/db/schema.ts` are the camel-case plurals. Counts, from reading the schema: 87 tables
carry `organization_id` NOT NULL (4 of them as the primary key), 2 have
it nullable, 1 uses `target_organization_id`, 10 reach a tenant through
a parent, and 22 have no company column (21 platform or sign-in tables
and `organization` itself).

### 3.1 People and sign-in

| Table | Company? | What it holds |
|---|---|---|
| `user` | platform | A person: email (unique), password hash, superadmin flag, second-step and recovery state, session version, a pending email change, the company last chosen on the picker (`last_organization_id`, only a "Last used" mark). Disabled by `disabled_at` |
| `user_mfa_factor` | platform | A second factor: an authenticator secret (encrypted) or a passkey |
| `user_recovery_code` | platform | Hashed one-use recovery codes, ten to a batch |
| `account` | platform | NextAuth: a linked Google or Microsoft account |
| `session` | platform | NextAuth's session table. Sessions are signed tokens, so whether anything writes here was not checked |
| `verificationToken` | platform | Email-link tokens (verify 24 hours, reset 1 hour), stored hashed |
| `rate_limit_counter` | platform | The counters behind every rate limit |

### 3.2 Companies, members and plans

| Table | Company? | What it holds |
|---|---|---|
| `organization` | the company itself | Profile: UEI, CAGE, NAICS and PSC codes, socio-economic flags, contract vehicles, past performance (`past_performance`: kept, copied once into the Knowledge base by migration 0224 and read by no screen or AI step since BL-STAB-14b item 9a and written by nothing since item 9b; only the super admin's export reads it), house style, email domains, audit retention days (default 365), ITAR flag. Disabled by `disabled_at` |
| `membership` | yes | A user's role and status in one company; US-person attestation |
| `allowlist` | yes | Pending invitations: email, role, used or revoked, ITAR attestation, platform approval for an outside email domain |
| `organization_model` | yes | The "company model": the platform's written account of what the company does, as an AI draft and as the approved text. One per company |
| `organization_model_version` | yes | Every approved version of it, kept |
| `subscription_tier` | platform | The plans: prices, Stripe price ids, feature switches, quotas (portals 1/3/5/10 and partner users 2/3/6/10 for Bronze to Platinum, set by the owner 2026-12-11, migration 0225) |
| `tenant_subscription` | yes (key) | A company's plan, status (trial, active, past due, cancelled, paused), dates, Stripe ids, and per-company overrides (quotas, AI models, AI budget, research) |
| `tier_addon` | platform | Add-ons for sale: AI tokens, a feature, seats, storage, portals (`extra-portal`, one portal at $25 a month, migration 0225; no Stripe price until one is attached) |
| `tenant_addon` | yes | An add-on a company holds |
| `tenant_usage_counter` | yes | The monthly meters: AI requests, AI tokens, web searches and others, one row per company, meter and month. Old months are kept |
| `search_pack` | platform | Prepaid web-search packs for sale |
| `tenant_search_credit` | yes (key) | A company's balance of prepaid searches |
| `search_credit_entry` | yes | Every change to that balance (purchase, use, refund), kept |
| `promotion_code` | platform | Discount codes |
| `trial_request` | platform | The request-a-trial queue and what was decided |
| `access_request` | set once routed | A person's request to join their company (BL-ACCESS-REQUEST, migration 0198): email and its domain, name, job title, note, status (unconfirmed, open, unrouted, held, already member, duplicate, refused as a repeat, and from phase 2b approved, rejected, expired), how it came (`via`: the form, signed_in from the account menu, or partner_link), the IP it came from, when confirmed, routed, reminded and decided, by whom and why. Phase 4 (migration 0205): a partner colleague's link is a row with status `link` and the customer's environment set from the start, its opportunity, partner, maker, the link's sha-256 (unique), expiry and when it was used. `organization_id` is null until the confirmed address routes to exactly one environment. One open request per address per environment |
| `payment_event` | optional | Every Stripe event received, with its raw payload and whether it was handled |
| `api_token` | yes | API tokens (hash only), expiry, last use. Revoked, not deleted |

### 3.3 Opportunities (Identify to Plan)

| Table | Company? | What it holds |
|---|---|---|
| `opportunity` | yes | A pursuit: agency, stage, dates, value, codes, set-aside, win probability, where it came from, its SAM.gov watch state, its own inbound email address, its market and US state (`market`, `market_state`, '' = ForgeAXI's guess; BL-WIN-MAP, drizzle/0204) |
| `opportunity_activity` | yes (0208; was via opportunity) | The timeline: notes, meetings, stage changes, decisions, submissions, correspondence |
| `opportunity_evaluation` | yes (0208; was via opportunity) | The five-factor bid/no-bid score and its reasoning (one per opportunity); `manual_scores` (0226) keeps the scores set by hand against their calculated value, with why |
| `opportunity_competitor` | yes (0208; was via opportunity) | Known competitors |
| `opportunity_review_request` | yes | A request to a colleague or an outsider for a bid/no-bid view, by link |
| `opportunity_capability_matrix` | yes | The capability matrix: the questions drawn from the solicitation, the answers, AI suggestions, comments (one per opportunity) |
| `opportunity_compliance_matrix` | yes | The compliance matrix (migration 0230): what the submission must contain or obey to be accepted; the items, the answers before the decision (Can meet / Cannot meet / N/A), AI suggestions, the red-review answers (Met / Not met; not used yet), comments (one per opportunity). Filled by the capability Build; shown and answered on the opportunity's Compliance matrix step |
| `opportunity_report` | yes | Dated, numbered copies of the Matrix and Analysis reports; never overwritten |
| `opportunity_decision` | yes | Each Go, No-Go, Partner or Plan decision with its reason, win probability, coverage and any steps bypassed; never overwritten |
| `opportunity_partner` | yes | A candidate teaming partner for an opportunity and its answers |
| `opportunity_partner_invite` | yes | The partner's 14-day link (hash only) |
| `file_access_grant` | yes | The people named on a protected file besides admins, the pricing role and the opportunity's leads (BL-FILE-ACCESS part 2a, migration 0213): `file_kind` (document), `file_id`, `user_id`, who named them and when. Set with **Protect** / **People** (part 2b); cleared on Unprotect |
| `file_share_request` | yes | A team member's request to share one of an opportunity's files with partners (BL-FILE-ACCESS part 1, migration 0212): the file (`file_kind` solicitation or document, `file_id`), who asked and their note, status (open, approved, rejected, withdrawn), who decided, when and why. One open request per file. A request whose file is deleted is no longer listed |
| `opportunity_partner_member` | yes | A partner user's access to one opportunity: asked for, active, rejected (with the reason) or removed; given to an address, then matched by the account (`user_id`, filled on first match; BL-ACCESS-REQUEST 3a, BL-TENANT-AUDIT part 2c-3) |
| `opportunity_plan` | yes | The response plan: charter and sign-off, teaming agreement, budget, cut-off dates, risks, freeze stamps (one per opportunity) |
| `opportunity_plan_role` | yes | Who is on the plan: role, colour team, RACI. The opportunity's one team: key-date reminders, Q&A and amendment alerts read it (`lib/team-roster.ts`) |
| `opportunity_milestone` | yes | The plan's schedule |
| `opportunity_next_action` | yes | The next step the platform proposes for a pursuit, and work prepared ahead for it |
| `opportunity_lesson` | yes | Lessons from decided bids (do, avoid, watch): proposed, confirmed or retired |
| `opportunity_lesson_application` | yes | Where a lesson was applied and how that bid ended |
| `opportunity_source_request` | yes | A company's suggestion of a new opportunity source, triaged by platform staff |
| `pwin_snapshot` | yes | Dated copies of the win-probability estimate and its factors |
| `ai_brief` | yes | Stored AI briefs on a pursuit or the whole pipeline, with reader feedback and how the bid ended |

### 3.4 Scout and SAM.gov

| Table | Company? | What it holds |
|---|---|---|
| `scout_profile` | yes (key) | A company's Scout settings: keywords, extra NAICS codes, focus agencies, what to leave out (codes, agencies, ineligible set-asides), the suggestions declined, whether Scout learns from decisions |
| `scout_run` | yes | Each Scout run and its counts |
| `scout_candidate` | yes | A find: the notice or expiring award, its signals and fit, the AI's triage, the person's decision and the reason given |
| `organization_samgov_key` | yes (key) | A company's own SAM.gov key, encrypted; the last four characters in clear |
| `organization_portal` | yes | A procurement portal the company holds an account on (BL-SCOUT-PORTAL-LOGIN, migration 0217): name, kind, sign-in address, state, what its robots.txt said, the username, password and kept cookies encrypted (bound to the company and the portal), the first two characters of the username, the admin's confirmation word for word; a removed portal keeps its row with the secrets deleted. Its written permission's file (migration 0218). The last sign-in, its outcome and when the cookies were kept (migration 0219). The page that lists its open opportunities, found or pasted (migration 0220). While it waits for a one-time code: where to reach its kept browser on Browserless (encrypted, bound to the company and the portal), when the wait began and ends, and whether it was a test or a read; never the code (migration 0221) |
| `sam_notice` | platform | The platform's copy of public SAM.gov notices from the nightly file; a notice is removed 30 days after it leaves the file |
| `sam_notice_load_run` | platform | Each nightly load (kept 180 days) |
| `inbound_address` | yes | A company's bid-alert email address |
| `inbound_email` | yes | Each email received: headers, kind (bid alert, proposal reply, other), attachments |
| `inbound_email_read` | yes (0228) | Which person has opened which proposal reply (decision 3); no row is unread for that person. Replies already filed when 0228 ran were marked read for every member then |

### 3.5 Solicitations and compliance

| Table | Company? | What it holds |
|---|---|---|
| `solicitation` | yes | An uploaded or fetched RFP, RFI or RFQ: the file, its text, the Section L and M summaries, the extracted requirements and key dates, and the other opportunity details it states (`extracted_details`, BL-EXTRACT-FIELDS). Amendments hang under their parent. `shared_with_partners` (default off) opens the file to the opportunity's partner users (BL-ACCESS-REQUEST 3b) |
| `solicitation_document` | yes | Companion files (PWS, SOW, CDRL, attachments) with their own text and requirements; `shared_with_partners` as on `solicitation`; `protected`, `protected_at`, `protected_by_user_id` (BL-FILE-ACCESS part 2a, migration 0213; every pricing document) |
| `solicitation_qa` | yes | Government questions and answers, and which requirements they touch; since BL-STAB-5b (migration 0227) the AI's suggested change to the response (`suggestion`, `suggested_at`) and whether a pair was read by the AI (`read_by_ai`) |
| `solicitation_assignment` | yes | Who holds which role on a solicitation with no opportunity; copied onto the plan once, then unread for that document (BL-STAB-14b item 8) |
| `solicitation_review` | yes | The AI review of a solicitation (one per solicitation) |
| `solicitation_capability_matrix` | yes | An older matrix: each requirement against the company's evidence, with a win-probability range (see 8.9, item 15) |
| `solicitation_question_set` | yes | AI-drafted clarification questions for the contracting officer |
| `requirement_correction` | yes | A person's correction of an extracted requirement, kept for that company only |
| `compliance_item` | yes (0210; was via proposal) | A row of the compliance matrix: the requirement, its status, owner, linked section, the AI pre-check |
| `compliance_item_evidence` | yes | Evidence linked to a requirement |
| `compliance_seed_dismissal` | yes | Requirements a person dismissed, so re-seeding skips them |

### 3.6 Proposals (Develop and Deliver)

| Table | Company? | What it holds |
|---|---|---|
| `proposal` | yes | A proposal: stage, managers, win themes, the outline plan, scan state |
| `proposal_section` | yes (0211; was via proposal) | A section: its text (plain and as an editor document), kind, status, page limit, due date |
| `proposal_section_snapshot` | yes | Saved versions of a section (manual, automatic, before an AI draft) |
| `proposal_scan_result` | yes | The latest AI health scan (one per proposal) |
| `proposal_research_source` | yes | The public web sources one research run gathered, numbered for citation |
| `proposal_template` | yes | Export templates (Word, or older HTML). Archived by `archived_at` |
| `proposal_pdf_render` | yes | A rendered PDF: where it is stored, size, pages, expiry |
| `proposal_submission` | yes | A submission: how it was sent, to whom, the files kept with their SHA-256, the sign-off as it stood; also replies to the government |
| `section_chat_message` | yes | The AI and team chat on a section |
| `section_chat_read` | yes | Each person's last-read point in that chat |
| `section_chat_attachment` | yes | Files dropped into the chat |
| `section_presence` | yes | Who has a section open right now |
| `section_draft_signal` | yes | For each AI draft: how much of it was kept |
| `section_draft_retention` | yes | How much AI text was still there when a review began |
| `section_change_decision` | yes | Each accepted or rejected tracked change |
| `section_style_note` | yes | A style note per kind of section, rebuilt weekly from the edits people made |
| `author_voice_profile` | yes | A writer's measured voice |
| `author_voice_sample` | yes | The samples it was measured from |
| `yjs_doc` | yes | Live-editing state written by the separate editing service (6.2) |

### 3.7 Reviews and outcomes (Develop and Measure)

| Table | Company? | What it holds |
|---|---|---|
| `proposal_review` | yes (0209; was via proposal) | A colour-team round (pink, red, gold, white gloves, green): status, verdict, checklist, AI summary, meeting |
| `proposal_review_assignment` | yes (0209; was via review) | A reviewer on a round and their verdict |
| `proposal_review_section_assignment` | yes (0209; was via review) | Which sections a reviewer covers |
| `proposal_review_comment` | yes (0209; was via review) | Reviewers' comments |
| `proposal_review_checklist_item` | yes (0209; was via review) | A reviewer's tick on a checklist line |
| `proposal_outcome` | yes | Won, lost, no-bid or withdrawn; award value, reasons, the winner |
| `proposal_debrief` | yes | The government debrief |
| `proposal_winner_analysis` | yes | The AI comparison with the winner |
| `proposal_protest_check` | yes | The AI view on whether a protest has grounds |

### 3.8 Knowledge base and the Brain

| Table | Company? | What it holds |
|---|---|---|
| `knowledge_entry` | yes | A reusable piece of knowledge: a capability, past performance, a person, boilerplate; tags, outcome label, quality score, and its embedding for search by meaning. Archived by `archived_at`. The kind past_performance is the company's one past-performance list (BL-STAB-14b item 9a, `lib/past-performance.ts`): drafting, the company model, Suggest answers, the compliance evidence dock and Scout fit read it, cited as `pp:<ref>` (a record copied from Settings keeps its old id in `metadata.settingsId`) |
| `knowledge_entry_version` | yes | Its history |
| `knowledge_artifact` | yes | A source file in the library (old proposal, RFP, CPARS, résumé, …): its text (up to 500 KB) and AI classification. Archived by `archived_at` |
| `knowledge_artifact_chunk` | yes | That text cut into pieces of about 2,000 characters, each with an embedding |
| `knowledge_extraction_run` | yes | One AI pass that proposes entries from a file |
| `knowledge_extraction_candidate` | yes | The proposed entries waiting for a person to approve or reject |

### 3.9 Customers and market intelligence

| Table | Company? | What it holds |
|---|---|---|
| `company` | yes | An outside company: customer, prime, subcontractor, competitor, teaming partner or watchlist |
| `customer_contact` | yes | A person at a customer agency, and when to be in touch next |
| `customer_touch` | yes | Each logged contact |
| `agency_history_cache` | yes | An agency's buying history from USAspending, kept about a day |
| `bd_watchlist_item` | yes | A watched award or firm |
| `bd_saved_search` | yes | A saved award or firm search |
| `cert_firm` | platform | The registry of firms' SBA certifications (8(a), HUBZone, WOSB, …), from SAM.gov |
| `cert_import_run` | platform | Each registry import |

### 3.10 Notifications

| Table | Company? | What it holds |
|---|---|---|
| `notification` | yes | A person's inbox |
| `notification_rule` | yes | A company's rules: what event, who is told, by which channel, at once or in a digest, and the response time expected |
| `notification_delivery` | yes | Each delivery under a rule, whether acknowledged, whether late and escalated |

### 3.11 Audit, operations and measurement

| Table | Company? | What it holds |
|---|---|---|
| `audit_log` | yes | Who did what to which record, when, from where. Kept for the company's retention period, then deleted nightly |
| `staff_audit_log` | no | What ForgeAXI staff did and looked at, platform-wide, with the company it was about (no foreign key, so it survives the company). Never pruned (BL-TENANT-AUDIT part 2c-2, migration 0207) |
| `ai_call_log` | yes | Every AI call: feature, model, prompt version, tokens, time taken, result, and since BL-AI-COST the person who asked (none for scheduled work). Kept 90 days by default, then deleted nightly |
| `ai_usage_alert` | yes | The 80% and 100% warnings sent to a company's admins about its monthly AI limit: one row per month, measure (tokens or requests) and threshold, with the use, the cap and how many admins (BL-AI-COST part 3, migration 0188) |
| `ai_batch` | yes | AI work sent as an overnight batch |
| `background_job` | yes | The work queue (section 4.2) |
| `file_upload` | yes | Every upload (1.6) |
| `superadmin_impersonation_session` | names its target company | Each time platform staff looked at a company, and why |
| `isolation_check_result` | yes | Results of company-separation probes |
| `production_error` | optional | Application errors, grouped; seen by platform staff |
| `platform_setting` | platform | Platform-wide settings |
| `ai_eval_run`, `ai_eval_rating` | yes | Tests of AI drafting against a company's own won proposals, and experts' scores |
| `retrieval_eval_run` | yes | Tests of whether search finds the right text |
| `extraction_gold_doc`, `extraction_gold_item`, `extraction_eval_run` | platform | Public RFPs marked up by hand, used to measure how well requirements are extracted |

Outside these 122, the migration runner keeps two small tables of its
own: `_forge_migration` (which migration files have been applied) and
`_forge_env` (the environment marker).

**Not read for this section:** every table was read in
`src/db/schema.ts`. The 184 SQL migration files were not read one by
one; the gate that compares them with the schema (7.1) is relied on.

---

## 4. Background jobs

**In plain words.** Two things run without anyone pressing a button:

- **Scheduled jobs.** Vercel calls 17 addresses on a timetable. Some
  only tidy up; some call SAM.gov; a few use AI and so use a company's
  AI allowance.
- **The work queue.** Slow work a person starts (reading a 300-page
  RFP, drafting ten sections, sending a submission) is written to a
  queue and done behind the scenes. It starts at once; if it fails or
  the server is recycled, a scheduled job picks it up again within 15
  minutes.

All times below are UTC.

### 4.1 The 17 scheduled jobs

Every one is a GET route under `src/app/api/cron/`, refuses to run
unless `CRON_SECRET` is set and sent, and works across all companies,
writing each row under its own company.

| # | Job | When | What it does | Calls outside | AI |
|---|---|---|---|---|---|
| 1 | `refresh-certifications` | 03:00 on the 1st | Refreshes the SBA certification registry (`cert_firm`), up to 30 pages per certification; deletes firms that left a programme more than 36 months ago | SAM.gov (platform key) | none |
| 2 | `prune-audit-logs` | 03:30 daily | **Deletes** audit rows older than each company's retention period, and AI call records older than 90 days | none | none |
| 3 | `notification-batches` | 04:00 daily | Builds the daily digest (and on Sundays the weekly one) from held notifications; one email per person | Resend | none |
| 4 | `notification-sla` | every 15 min | Marks notifications nobody acknowledged in time and tells the fallback people in-app | none | none |
| 5 | `proposal-scan` | every 15 min | Re-runs the health scan on up to 5 proposals changed at least 5 minutes ago | AI provider | **yes**: `proposal_scan_background`, strong model; 1 AI request each |
| 6 | `solicitation-key-dates` | 08:00 daily | Seven reminders: key dates 1, 3 and 7 days out, opportunities due soon, reviews due, review meetings tomorrow, customer contacts due, milestones due, sections overdue | Resend (for rules set to email at once) | none |
| 7 | `solicitation-qa` | 08:15 daily | Checks SAM.gov for new government Q&A on up to 25 live solicitations, files the answers, flags the requirements they change | SAM.gov (company key, else platform key) | not confirmed (see below) |
| 8 | `brain-index` | every 6 hours at :30 | Keeps the Brain current: refreshes next actions; prepares work ahead (up to 6 drafts a night per company, if the company has "Prepare ahead" on); harvests up to 3 finished proposals into the library; embeds new library text; mines up to 3 new files for knowledge | AI provider, OpenAI (embeddings) | **yes**: `section_draft`, `capability_questions`, `capability_suggestions`, `compliance_automap`, `proposal_bootstrap`, `knowledge_extract`, `embedding` |
| 9 | `jobs` | every 15 min | Collects finished AI batches; sweeps uploads (1.6); runs up to 3 waiting queue jobs | whatever the jobs call | whatever the jobs call |
| 10 | `sam-notices` | 04:20, 06:20, 08:20 daily | Loads SAM.gov's public nightly file of notices into `sam_notice`; unchanged file costs one small request | SAM.gov public file (no key) | none |
| 11 | `scout` | 09:00 daily | Scout for up to 25 companies: searches SAM.gov, adds expiring watched awards, scores fit, has AI triage up to 25 finds per company | SAM.gov, USAspending, OpenAI (embeddings), AI provider | **yes**: `opportunity_triage`, fast model, sent as an overnight batch at half price when Anthropic is the provider |
| 12 | `inbound-mail` | every 15 min | Reads up to 50 new emails from the shared mailbox, files them and their attachments, queues the reading of each | Microsoft Graph, R2 | through the queue: `inbound_bids`, `delivery_reply` |
| 13 | `amendment-watch` | 09:45 daily | Checks up to 150 open opportunities on SAM.gov for amendments, downloads new files, queues their reading, moves the due date if it moved, notifies | SAM.gov, R2 | through the queue: `solicitation_extract` |
| 14 | `pwin-snapshots` | 09:30 daily | Stores a dated copy of each win-probability estimate that changed | none | none |
| 15 | `crm-agency-refresh` | 04:45 daily | Refreshes buying history for up to 40 agencies people have contacts at. **Does nothing unless `AWARDS_INTEL_ENABLED=1`** | USAspending | none |
| 16 | `partner-invites` | 07:50 daily | Retires expired partner links | none | none |
| 17 | `style-notes` | Mondays 08:23 | Rebuilds each company's style notes from the last 180 days of edits | none | none |

**For an engineer.**

- Every route calls `verifyCronAuth(req, tag)` (`src/lib/cron-auth.ts`),
  which hashes both sides and compares them with `timingSafeEqual`
  (BL-TENANT-AUDIT part 2a, R-1). A run that throws answers with a fixed
  message; the error is logged (R-2).
- Jobs 1 to 4, 6 and 16 allow 60 seconds; the rest allow 300.
- Job 5 backs off a failing proposal from 5 minutes, doubling to 6
  hours, and drops it after 5 tries
  (`src/lib/proposal-scan-backoff.ts`). A failed scan gives its AI
  request back.
- Job 7: `src/lib/solicitation-qa.ts` uses the shared text extractor,
  which can call AI for scanned pages. Whether the Q&A path reaches
  that call was not confirmed.
- Job 11: the route's comment says the "best ten" finds are triaged;
  the code's limit is 25 (`MAX_TRIAGE_PER_RUN`, `src/lib/scout.ts:157`).
- Job 12: a comment in `src/lib/inbound-graph.ts` says the mailbox is
  read "every couple of minutes"; the schedule is every 15.
- No GitHub Actions workflow runs on a schedule.

### 4.2 The work queue

**For an engineer.** `src/lib/jobs.ts`, `src/lib/jobs-policy.ts`; table
`background_job`.

- **One open job per record.** A partial unique index allows one
  queued-or-running job per company + kind + record, so pressing a
  button twice does not start the work twice.
- **Start now, recover later.** `runDurable()` writes the row and
  starts the work at once after the response is sent
  (`runInBackground()` in `src/lib/background.ts`, which uses Vercel's
  `waitUntil`). The `jobs` schedule then recovers anything left: it
  runs up to 3 waiting jobs per tick, oldest first.
- **Claiming** is a conditional update (`where status = 'queued'`), so
  two servers cannot run the same job.
- **Retries:** 3 attempts, waiting 1, 5 then 15 minutes. A job marked
  permanent fails at once. A job running for 15 minutes is treated as
  stuck and re-queued.
- Platform staff can see the queue and press "Run now" on
  `/admin/jobs`.
- **AI work a person starts (BL-STAB-15, `src/lib/ai-jobs.ts`,
  `src/lib/ai-jobs-policy.ts`).** Analyze, the capability matrix
  Build and Suggest answers, the pursuit brief, the document review and
  its questionnaire, the charter draft, the pipeline brief, a proposal's
  outline, health scan and Brain mining, and a review round's debrief are jobs
  (part 2a added four, migration 0190; part 2b two, migration 0191, the
  pipeline brief keyed by the organization's own id; part 3a four,
  migration 0192, handlers in `src/lib/ai-jobs-develop.ts`, the debrief
  keyed by the review with its proposal's id kept on the payload for the link;
  part 3b the PDF, Word and crosswalk exports, migration 0193, handlers in
  `src/lib/ai-jobs-export.ts`, no AI so no plan check, the compliance gate
  checked at the click, the ribbon linking to the download; and a new
  proposal's outline is the outline job in create mode; part 3c the
  Outcome tab's protest check, winner analysis and Draft lessons,
  migration 0194, handlers in `src/lib/ai-jobs-measure.ts`; part 3d the
  compliance pre-flight, migration 0195, `src/lib/ai-jobs-compliance.ts`
  (the compliance auto-map is a plain request); part 4a the Scout's
  searches (`scout_run`, one job on the organization) and the Bid inbox's
  "Read the bids" (`inbound_email_read`), migration 0196,
  `src/lib/ai-jobs-scout.ts`; BL-CREATE-UPLOAD part 2 Create's "Analyze /
  Add to pipeline" (`solicitation_read`), migration 0200; a list screen reads each row's newest job with
  `loadResourceJobs`, one query): the click checks access and the AI limits, queues the
  row (the person in `requested_by_user_id`) and returns. Two runs at
  most (a failed first run is run again at once); presumed dead after
  6 minutes, not 15. When one settles for good the starter gets an
  inbox notification (`ai_job_finished`), and `result` holds the
  ribbon's words and link. The page and the ribbon (`AiJobRibbon` in
  the app shell) read `/api/ai-jobs`, a plain `GET`, never a server
  action: Next.js holds a click on a link while a server action runs.
  `seen_at` records the ribbon was dismissed or followed.
- **Answers shown in place are plain requests (BL-STAB-15 part 2c).**
  Buttons whose answer is read on the spot and not stored need no job:
  they call a route handler with `fetch` (`requestAnswer` in
  `src/lib/plain-request.ts`), which does not hold the page. Partner
  search and rank (`/api/opportunities/[id]/partner-search`), the
  palette's record search and "Ask the Brain" (`/api/palette`), the
  section panel's A/B Compare, Suggest graphics and Brain Suggest
  (`/api/sections/[id]/assist`), partner rating
  (`/api/opportunities/[id]/partner-rate`), Intelligence → Losses
  "Explain patterns" (`/api/intelligence/loss-narrative`; owner
  2026-12-03, "Free the page") and the "Draft N sections" progress
  poll (`GET /api/proposals/[id]/auto-draft`, which also keeps a queued
  run moving). Each route answers 401 when signed out
  (`requireApiTenant`), then runs the same gated server function as
  before through `plainAnswer` (`src/lib/api-tenant.ts`), so sign-in,
  organization, limits and audits are those of the action.

| Kind | Started by | What it does | AI feature |
|---|---|---|---|
| `solicitation_parse` | Uploading a solicitation anywhere but Create, an amendment, or importing one; an emailed bid; the amendment watch; Re-parse | Reads the file, extracts sections L and M, requirements and dates; re-matches Q&A | `solicitation_extract` |
| `solicitation_read` | "Analyze" or "Re-try" under Create's Uploaded documents (an upload there is stored, not read) | The same read, as AI work: ribbon, inbox note, two runs at most; links to the review page (`/pipeline/review`) | `solicitation_extract` |
| `solicitation_document_parse` | Adding a companion document | The same for one companion file | `solicitation_extract` (not confirmed per call) |
| `section_auto_draft` | "Draft" on a proposal | Drafts one section. Over existing text it saves a version first and lands the draft as tracked changes. 200 drafts a day per company | `section_draft` |
| `proposal_research` | The same button, when research is on | Gathers public web sources for the proposal; the searches are reserved against the monthly allowance first | `develop_research` (with web search) |
| `proposal_harvest` | Recording an outcome; a submission | Files the finished proposal into the library | `knowledge_extract`, `embedding` (neither takes an AI request) |
| `knowledge_artifact_extract` | Adding a file to the library | Extracts and indexes its text | `knowledge_classify`, sometimes `image_ocr`, `embedding` |
| `knowledge_extraction`, `knowledge_embed`, `knowledge_approve_all` | "Run extraction", "Embed for search" (BL-STAB-15 part 5b), "Approve all N" (part 5b-2) on a library file | The Brain's candidates; the file's search chunks; every pending candidate approved | `knowledge_extract`; `embedding`; `embedding` per entry |
| `knowledge_reclassify`, `knowledge_embed_entries`, `knowledge_embed_artifacts` | "Reclassify" (admins), "Embed missing" on the knowledge base and on the import page (BL-STAB-15 part 5b) | Up to 50 files classified; entries without a vector embedded; files without chunks indexed | `knowledge_classify`; `embedding` |
| `company_model_build`, `golden_eval` | "Build the model" on Settings → Company model, "Run eval" on Settings → AI Engine (admins; BL-STAB-15 part 5c) | The company model's draft; a draft-quality eval run | `company_model`; `section_draft` and `draft_judge` |
| `portal_read` | "Test sign-in" and "Read now" on Settings → Portals (admins; BL-SCOUT-PORTAL-LOGIN parts 2a and 2b, `lib/portal-read.ts`); the nightly Scout's cron, after the Scout, for every Ready portal (no person) | One sign-in to the portal in a browser opened on Browserless for it and stopped after it (part 3a), or kept open up to 10 minutes when the portal asks for a code an admin can type (part 3b; a read then goes on as a second `portal_read` run with `resume`, in the same browser), with its decrypted password (decrypted in the job only); keeps the cookies encrypted; a refusal, code, "not a robot" check or missing form changes the portal's state. A read then finds the list (once, with the AI; kept) and reads it into Scout finds `portal_login` (`lib/portal-list-read.ts`). One run only, never retried; at most 4 by hand a portal a day | `portal_read` (a read; a test sign-in none) and Browserless minutes |
| `inbound_email_parse` | The `inbound-mail` schedule | Reads a bid-alert email and turns each bid into a Scout find | `inbound_bids` |
| `submission_reply_parse` | The `inbound-mail` schedule | Reads a government reply to a submission | `delivery_reply` |
| `sam_notice_files` | Importing from SAM.gov; adding a Scout find | Fetches the notice's attached files | none itself (queues `solicitation_parse`) |
| `opportunity_analysis` | "Run the analysis" on an opportunity's Analysis tab | PWin, the pursuit brief and the Analysis Report | `opportunity_brief`, `analysis_report` |
| `capability_matrix_build` | "Build capability matrix" / "Rebuild matrix"; arriving from a Capability Matrix button | Lists the required capabilities and the compliance items, one AI request per 40 requirements | `capability_questions` |
| `capability_suggest` | "Suggest answers" on the Capability tab | Pre-fills unanswered capabilities from the solicitation's matrix, earlier matrices and one AI pass | `capability_suggestions` |
| `opportunity_brief` | "Generate brief" / "Regenerate" on an opportunity's Overview | The pursuit brief (reused when nothing that matters changed) | `opportunity_brief` |
| `solicitation_review` | "Initiate review" / "Re-run review" on a solicitation; "Initiate review" / "Re-review" under an opportunity's Documents & AI review | The AI document review, built on the parse (keyed by the solicitation) | `solicitation_review` |
| `solicitation_questions` | "Generate questionnaire" on a solicitation and on an opportunity's Questionnaire tab | The clarification questions for the agency (keyed by the solicitation) | `question_generator` |
| `qa_suggest` | "Suggest changes" on a solicitation's Answers the agency released (BL-STAB-5b, migration 0227) | For up to 60 answers with no suggestion yet, what the response should change, from each answer and the requirements it was matched to (`lib/qa-ai.ts`; one AI request a run, refunded when nothing is kept); audit `solicitation.qa.suggest` | `qa_suggest` |
| `charter_draft` | "Draft with ForgeAXI" on the Plan tab's charter | Drafts the charter from cited records; never over a signed one | `plan_charter_draft` |
| `pipeline_brief` | "Generate brief" / "Regenerate" on Intelligence | The pipeline brief (keyed by the organization) | `pipeline_brief` |
| `submission_send` | "Send" on Deliver | Copies the files and sends the submission email once (the job's id guards against a second send) | none |

Other work that runs after the response without a queue row (so it is
**not** retried if the server stops): background proposal scans started
from the sections screen, the compliance auto-map when a proposal is
created, the AI pre-review when a review starts, and the re-merge after
a companion document is deleted.

**Not read for this section:** `src/lib/notification-dispatcher.ts`
beyond its comments; the bodies of the Scout run for one company, the
SAM.gov Q&A poll, the amendment check, the proposal harvest, the library
extraction and the win-probability calculation (their entry points,
limits and callers were read).

---

## 5. AI

**In plain words.** Every AI feature goes through one doorway in the
code. The doorway picks the model, refuses if the company has used its
monthly allowance or its trial has ended, adds a standing instruction
that text quoted from documents is material to read and never orders to
follow, makes the call, and records it. A company is metered two ways:
by **AI requests** (one per use of most features) and by **AI tokens**
(the amount of text in and out).

If no AI key is configured, the platform does not fail: it answers with
a canned "running in stub mode" note. Nothing at start-up refuses to run
without a key.

### 5.1 Providers and models

| Use | Provider | Model as written in the code | Setting that overrides it |
|---|---|---|---|
| Text, standard | Anthropic | `claude-sonnet-4-6` | `ANTHROPIC_MODEL` |
| Text, fast | Anthropic | `claude-haiku-4-5-20251001` | `ANTHROPIC_MODEL_FAST` |
| Text, strong | Anthropic | the standard model, unless set | `ANTHROPIC_MODEL_STRONG` |
| Embeddings (search by meaning) | OpenAI | `text-embedding-3-small`, 1,536 numbers per text | `OPENAI_EMBEDDING_MODEL` |
| Dictation, when the browser cannot do it itself | any OpenAI-compatible service | `whisper-1` | `TRANSCRIPTION_API_URL`, `TRANSCRIPTION_MODEL` |

**For an engineer.**

- No vendor SDK: every provider is called with `fetch`
  (`src/lib/ai.ts`). `AI_PROVIDER` chooses `anthropic` (default),
  `azure`, `vllm`, `bedrock` or `stub`. Azure OpenAI and a self-hosted
  vLLM endpoint are implemented; **Bedrock is a placeholder that
  throws**. A provider that is chosen but not configured falls back to
  the stub. `AI_FALLBACK_PROVIDER` names a second provider used once
  when the first looks to be down.
- Each feature belongs to a class: fast, standard or strong
  (`src/lib/ai-routing.ts`). The model for a call is, in order: a model
  the caller pinned; the company's override for that feature; the
  company's override for that class; the settings above. Company
  overrides live in `tenant_subscription.custom_overrides.aiModels`. A
  company admin can pick a class per feature on Settings → AI engine;
  only platform staff can pin a named model.
- There is no "bring your own key": AI keys come only from the
  platform's settings.
- Retries: up to 3 attempts on overload and server errors, within 120
  seconds; a full answer may take 150 seconds, a stream must start
  within 60.

### 5.2 The path of one AI call

`completeForTenant()` and `completeStructuredForTenant()` in
`src/lib/ai.ts` both run `runTenantCompletion()`:

1. Take the feature's prompt version (5.6).
2. Read the company's plan and pick the model.
3. `refuseIfOverCap()`: refuse if the trial has ended, or if this
   month's tokens have reached the cap; then, when the company admin
   set one, if the person's or the feature's monthly request cap is
   reached (`custom_overrides.aiCaps`, counted from `ai_call_log` by
   `countMonthRequests`; BL-AI-COST part 2). A refusal is recorded.
4. Refuse a request with documents if the provider cannot read them.
5. Limit the answer length to what the model allows; add the
   quoted-material rule to the system prompt.
6. Call the provider (with retries; then once with the fallback
   provider, if any).
7. For structured answers, check the shape and repair small faults.
8. Record the call in `ai_call_log`.
9. Add the tokens used to the company's monthly meter.
10. Warn the company's admins at 80% and 100% of a monthly limit
    (`alertIfNearAiLimit` in `src/lib/ai-usage-alerts.ts`; BL-AI-COST
    part 3): an inbox notice `ai_usage_threshold` and an email to each
    active company admin, once a month per measure and threshold
    (`ai_usage_alert`). Also run at a refusal at the company token cap
    and after a batch result. It never fails the call.

What the doorway does **not** do: it does not check who is signed in
(the caller has already), it does not count the AI *request* (the
caller does, see 5.3), it has no off switch of its own, and it does not
work out money.

A refusal at step 3 is a `QuotaExceededError` carrying the plain
message. Every screen that calls the doorway shows that message
(BL-AI-COST part 2b, PR #559). Where a screen has a
version that needs no AI, it keeps that version and shows the message
beside it: Ask the Brain (a quoted source), Suggest graphics and the
review summary (rule-based), the onboarding proposal (built from the
registration). The rest stop and show it: compliance pre-flight and
auto-map (keeping what was done before the refusal), Build capability
matrix, the opportunity analysis, reading a bid email, Run the Scout
now ("Triage stopped: …" in the run's note), and a new proposal whose
outline the refusal kept from being read (the form says why before it
opens the proposal).

### 5.3 What counts against a company

| Meter | Counted by | When |
|---|---|---|
| AI tokens a month | the doorway, on every call | after the call; the *next* call is refused once the cap is reached |
| AI requests a month | each feature's own code | before the call; given back if the call fails |
| Web searches a month | the research job | reserved before the search |

- **The rule for "does this feature cost an AI request":** it does if
  its code calls `enforceQuota(organizationId, "aiRequestsPerMonth")`
  (`src/lib/subscription-gates.ts`). About 30 files do. Nothing central
  in the code lists which features charge and which do not; section
  2.0 lists them as read from each feature's code.
- **Every** call through the doorway costs tokens. **Embeddings** are
  recorded but charged to neither meter. **Dictation** costs one
  request and is not recorded in `ai_call_log`.
- **Where a limit comes from**, in order: the plan; a platform override
  for that company; add-ons (token top-ups); and the company's own AI
  budget, which can only lower it. A limit of 0 means unlimited.
- **At the limit** the feature answers "quota exceeded" (HTTP 402 on the
  API routes). An ended trial pauses AI only; the rest keeps working.
- The meters reset by calendar month, UTC.

### 5.4 What it costs the platform

Since BL-AI-COST part 1 (PR #556), `src/lib/ai-pricing.ts` holds a price list
per model (Claude Sonnet 4.6 $3 in / $15 out per million tokens, Claude
Haiku 4.5 $1 / $5, Opus 4.6 $5 / $25, Sonnet 4.5 $3 / $15). The only money
figure is on the platform staff's usage screen (`/admin/usage`): each
`ai_call_log` row is priced by its model, its cache reads at a tenth of
the input price, cache writes at 1.25 times, batched calls at half. A
model not in the list is priced at one blended rate, `AI_COST_PER_MTOK`
(default **$9 per million tokens**), and the screen says how many tokens
were. Companies see requests and tokens, never dollars (owner,
2026-12-02).

It is an estimate for watching trends, not a bill.

### 5.5 Overnight batches

Only one feature uses them: Scout's triage (`opportunity_triage`), and
only on the nightly run with Anthropic as the provider. The finds are
sent as one Anthropic Message Batch per company (half price), stored in
`ai_batch`, and collected by the `jobs` schedule every 15 minutes. Each
result is recorded and metered like a live call. A batch not finished
in 26 hours is given up and its requests given back.
`AI_BATCH_NIGHTLY=off` turns batching off (triage then runs live).

### 5.6 Prompt versions

Each of the 41 prompted features has a version in
`src/lib/ai-prompt-versions.ts`, written as a date and a counter, and
stored on every `ai_call_log` row. A test renders every prompt and fails
if the text changed without the version changing
(`tests/ai/prompt-versions.test.ts`).

| Class | Features |
|---|---|
| Fast | `file_label_check`, `knowledge_classify`, `image_ocr`, `ebuy_extract`, `gsa_extract`, `inbound_bids`, `delivery_reply`, `opportunity_triage`, and the two embedding features |
| Standard | `opportunity_brief`, `pipeline_brief`, `section_chat`, `solicitation_extract`, `solicitation_review`, `solicitation_structure`, `knowledge_extract`, `capability_questions`, `capability_suggestions`, `company_model`, `lessons_extract`, `question_generator`, `compliance_preflight`, `compliance_automap`, `loss_intelligence`, `partner_rank`, `partner_rate`, `plan_charter_draft`, `review_preflight`, `review_summary`, `brain_answer`, `onboarding_assist`, `graphics_suggest`, `analysis_report`, `develop_research`, `qa_read`, `qa_suggest` |
| Strong | `section_draft`, `proposal_bootstrap`, `proposal_scan`, `proposal_scan_background`, `winner_analysis`, `protest_viability`, `gold_annotate`, `draft_judge` |

### 5.7 Safeguards and measurement

- **Quoted-material rule** (`src/lib/prompt-safety.ts`): added to every
  company call, live and batched. Document text is fenced, and the
  fence cannot be closed from inside the text.
- **Citations** (`src/lib/citation-verify.ts`): in a cited draft, a
  marker that names no listed source is dropped, and the model is asked
  whether each cited passage supports its sentence; unsupported ones
  are marked `[NEEDS CITATION]`. Best-effort.
- **Stub mode:** image reading, scanned-PDF reading, Scout triage and
  "prepare ahead" refuse or skip instead of storing stub text.
- **Measurement:** drafting is tested against a company's own won
  proposals with the winning text held back; a judge model scores
  drafts and is trusted only once it agrees with experts' scores;
  requirement extraction is tested against public RFPs marked up by
  hand; search is tested for whether it finds a won section's text; and
  how much AI text people keep is measured from their edits.
- **No AI off switch.** The levers are: `AI_PROVIDER=stub` (canned
  answers everywhere), plan caps and feature switches, a company's own
  budget, and `AI_BATCH_NIGHTLY`. `src/lib/ai-stop.ts` is about why a
  model stopped writing, not about stopping AI.

**Not read for this section:** `src/lib/ai.ts` lines 420-486, 645-800
and 1010-1235; `src/lib/addons.ts`; the prompt texts
(`src/lib/ai-prompts*.ts`); `src/lib/sse.ts`; the panels under Settings
→ AI engine; which of the 41 features charge an AI request (for
section 2).

---

## 6. Outside services and secrets

**In plain words.** The platform depends on the services below. For
each: what it is used for, what stops working without it, and what the
code says about cost or limits. Prices are the service's own and are
not in the code unless stated.

### 6.1 Services

| Service | Used for | Without it | Cost and limits written in the code |
|---|---|---|---|
| **Neon** (PostgreSQL) | The database; a copy per pull request; a snapshot before each automatic migration | Nothing works | A note in `src/lib/neon-snapshot.ts` records 820 leftover snapshot branches once appearing on the bill; old snapshots are now pruned |
| **Vercel** | Hosting, previews, the 17 schedules | Nothing works | Request bodies are limited to 4.5 MB, which is why files go straight to storage and dictation clips stop at 4 MB |
| **Anthropic** | All text AI, image reading, web research | AI answers with the stub note | Section 5. Web research uses Anthropic's web-search tool with a cap on searches per call |
| **OpenAI** | Embeddings; dictation fallback | Search by meaning falls back to made-up (stub) vectors; dictation works only in browsers that do it themselves | Each text is cut at 8,000 characters |
| **SAM.gov** | Opportunity search and import, Scout, amendment and Q&A checks, company lookups, the certification registry | Those features report the key problem | A company's own key is used when it has one, else the platform's shared key. The code reads the remaining quota from SAM.gov's replies and warns below 10%. A note in `src/lib/sba-8a.ts`: a free key allows 10 records a page and 1,000 requests a day. The nightly notice file needs no key |
| **USAspending** | Award history for competitors, customers and recompetes | Those panels are empty | Free, no key, no retry |
| **Stripe** | Plans, add-ons, search packs, the billing portal, invoices | No self-service billing; platform staff can still set a plan by hand | Stripe's fees, not in the code |
| **Resend** | Every email the platform sends, including submissions | Emails are not sent; digests record an error | No retry in the code |
| **Microsoft Graph** | Reading the shared inbound mailbox | Emailed bid alerts and government replies are not picked up | 50 messages a run; 10 attachments of 20 MB a message |
| **Cloudflare R2** | Every stored file | Production refuses uploads | Storage is metered against the plan's quota |
| **CloudConvert** | Turning a Word export into PDF | No PDF from a Word template | A note in `src/lib/docx-to-pdf.ts`: about $0.01 to $0.02 a conversion |
| **Browserless** | Turning an HTML export into PDF (its `/pdf` API); signing in to a company's procurement portal (BL-SCOUT-PORTAL-LOGIN: since part 3a a browser opened with its Session API, `POST /session` with a time to live, on the v2 cloud `production-sfo.browserless.io` unless `BROWSERLESS_PORTAL_BASE_URL` names another; ForgeAXI drives it with Playwright (`playwright-core`) over the DevTools connection, where the portal's username and password are typed, and stops it with `DELETE` after each sign-in) | No PDF from an HTML template; no portal sign-in | The key travels in the web address of the request; the account's plan must include the Session API, with sessions of at least 18 minutes (part 3b: a page kept while a code is awaited) |
| **Google, Microsoft Entra ID** | Sign-in | Password sign-in still works | none |

Not used: no analytics service; no outside error tracker (errors go to
the `production_error` table and `/admin/errors`); no Redis or other
cache (rate limits are database rows); eBuy and GSA have no API, so
their notices are pasted in and read by AI.

### 6.2 The real-time editing service

`services/collab` is a second, small program (Hocuspocus, a Yjs
WebSocket server) that lets several people edit one section at once. It
stores its state in `yjs_doc` and writes the text back to
`proposal_section.body_doc`. The application gives a signed-in user a
15-minute pass for it (`POST /api/collab/token`, signed with
`AUTH_SECRET`), and the browser only connects when
`NEXT_PUBLIC_COLLAB_ENABLED=1`.

Its README says it was "not deployed" when written and names Fly.io as
the plan; the repository holds a Dockerfile but no deployment
configuration. **Whether it is running in production cannot be told
from the code.**

### 6.3 Settings and secrets (names only)

There is no `.env.example` in the repository. `src/lib/env-check.ts`
names two as required and nine as optional; the code reads many more.
No real secret value was found in the repository (four test or
documentation files hold made-up examples).

| Group | Names |
|---|---|
| Required to start | `DATABASE_URL`, `AUTH_SECRET` |
| Required in practice | `CRON_SECRET` (every schedule refuses without it) |
| Encryption keyring | `FORGE_SECRET_KEYS` (encrypts companies' SAM.gov keys, procurement-portal usernames and passwords, and authenticator secrets; without it the second sign-in step is off) |
| Sign-in | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_MICROSOFT_ENTRA_ID_ID`, `AUTH_MICROSOFT_ENTRA_ID_SECRET`, `AUTH_MICROSOFT_ENTRA_ID_ISSUER`, `AUTH_MICROSOFT_ENTRA_ID_TENANTS`, `AUTH_URL`, `SIGNUP_MODE`, `MFA_ENFORCEMENT`, `MFA_PREVIEW_BYPASS_CODE`, `WEBAUTHN_ORIGIN`, `WEBAUTHN_RP_ID`, `WEBAUTHN_EXTRA_HOSTS` |
| AI | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_MODEL_FAST`, `ANTHROPIC_MODEL_STRONG`, `AI_PROVIDER`, `AI_FALLBACK_PROVIDER`, `AI_MODEL_ROUTING`, `AI_BATCH_NIGHTLY`, `AI_DEFAULT_MODEL`, `AI_COST_PER_MTOK`, `AI_CALL_LOG_RETENTION_DAYS`, `OPENAI_API_KEY`, `OPENAI_EMBEDDING_MODEL`, `EMBEDDING_PROVIDER`, `TRANSCRIPTION_API_URL`, `TRANSCRIPTION_API_KEY`, `TRANSCRIPTION_MODEL`, and the `AZURE_OPENAI_*` and `VLLM_*` families |
| Files | `R2_BUCKET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `STORAGE_PROVIDER`, `UPLOAD_TRANSPORT`, `UPLOAD_SIGN_CONTENT_LENGTH`, `UPLOAD_ALLOWED_ORIGINS`, `UPLOAD_MAX_FILE_MB`, `UPLOAD_PARSE_SCALE`, `UPLOAD_DAILY_GB_PER_ORG` |
| PDF and the portal browser | `BROWSERLESS_API_KEY`, `BROWSERLESS_BASE_URL`, `BROWSERLESS_PORTAL_BASE_URL` (portals only; the older `chrome.browserless.io` address is never used for portals, it has no Session API), `CLOUDCONVERT_API_KEY`, `PDF_PROVIDER`, `DOCX_PDF_PROVIDER` |
| Email | `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_ADDRESS`, `EMAIL_DELIVERABILITY_CANARY`, `INBOUND_EMAIL_DOMAIN`, `INBOUND_MAILBOX`, `MS_GRAPH_TENANT_ID`, `MS_GRAPH_CLIENT_ID`, `MS_GRAPH_CLIENT_SECRET` |
| Text messages (off until launch) | `SMS_ENABLED` (`1` switches them on), `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_MESSAGING_SERVICE_SID` or `TWILIO_FROM_NUMBER` |
| Government data | `SAMGOV_API_KEY`, `AWARDS_INTEL_ENABLED` |
| Billing | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Database operations | `NEON_API_KEY`, `NEON_PROJECT_ID`, `NEON_BRANCH_PARENT`, `DISABLE_AUTO_MIGRATE`, `AUTO_MIGRATE_BOOT_BUDGET_MS`, `FORGE_ENV_OVERRIDE`, `FORGE_ALLOW_DRIZZLE_KIT` |
| Addresses | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_COLLAB_ENABLED`, `NEXT_PUBLIC_COLLAB_URL` |

Stripe events the platform acts on: `checkout.session.completed`,
`customer.subscription.updated`, `customer.subscription.deleted`,
`invoice.paid`, `invoice.payment_failed`, `charge.refunded`. Any other
event is stored in `payment_event` as unhandled. Stripe price ids are
not in the code: platform staff enter them per plan on `/admin/tiers`.

**Not read for this section:** the Stripe webhook's handler bodies;
`docs/architecture/collab-editor.md`; `docs/ENVIRONMENTS.md` and
`docs/SECRETS_ROTATION.md` beyond the parts that name secrets.

---

## 7. Quality gates and how a change ships

**In plain words.** Nobody changes production directly. A change is a
pull request; 15 automatic checks run on it; the owner approves and
merges; Vercel then publishes it. Database changes travel with the code
and are applied automatically when the new version starts.

### 7.1 The checks on a pull request

Three workflow files in `.github/workflows`. A pull request shows 16
checks: 15 run, and "Delete Neon branch" is skipped until the pull
request closes.

| Check | Fails when |
|---|---|
| Type check + ESLint | TypeScript or lint errors |
| Next build | The application does not build |
| RSC boundary check | Server code imports a non-component from a browser-only file |
| Internal link check | A link, redirect or refresh points at a screen that does not exist |
| Multi-tenant isolation check | The company-separation rules of 1.3 are broken, or an index differs between the migrations and the schema |
| Fresh-DB migration verification | The migrations do not apply cleanly, or applying them twice changes something |
| Runtime isolation tests | Any test fails. Despite the name this runs the whole test suite (295 test files) against a real PostgreSQL |
| PR title format | The title is not a conventional commit |
| Backlog hygiene | The title or body names a `BL-…` item and `docs/BACKLOG.md` is not in the change |
| Schema / migration coupling | The schema changed with no migration file |
| Diff-size guard | More than 1,500 lines added plus removed (lock files excepted) |
| Secret scan | An added line looks like a key (AWS, Stripe, GitHub, Slack, a private key, an `sk-` key). Markdown and test files are not scanned |
| Drizzle schema validate | Drizzle's own consistency check fails |
| Pre-push self-review section | The pull request's self-review table is missing or has an unfilled row |
| Create Neon branch | A database copy for the pull request could not be made |

Two of these can be bypassed with a label: `schema-no-migration`,
`oversized-ok`. Which checks GitHub *requires* before merging is a
repository setting and is not in the code.

**Not enforced by any check:** that the manuals were updated
(convention 12), that this map was updated (convention 13), and that a
feature charges an AI request.

### 7.2 Review and merge

`.github/CODEOWNERS` names one owner for everything, with the database,
sign-in, audit and isolation files and `.github` called out. One
pull request at a time; the owner merges.

### 7.3 Database changes

- **Migrations are hand-written SQL**, one numbered file per change in
  `drizzle/` (latest: `0185_scout_dismiss_reason.sql`), forward only.
  Drizzle's own generate, migrate and push commands are blocked
  (`scripts/drizzle-kit-guard.mjs`): its journal stopped at file 0017.
- **How they are applied.** The same logic runs in two places:
  `scripts/apply-schema.mjs` (by hand and in the checks) and
  `src/lib/migration-runner.ts` (when the application starts, 1.7). It
  keeps a ledger (`_forge_migration`: file name and SHA-256), applies
  new files in order, each in one transaction, and stops if a file
  already applied has been edited.
- **Production.** No workflow applies migrations. Since BL-STAB-20
  (2026-12-10) the production build applies them before the new version
  goes live (`scripts/migrate-on-build.ts`, rules in
  `src/lib/build-migrate.ts`, run by `npm run build` with `tsx`): the same
  runner, lock and Neon snapshot as at start-up; a failure, or the lock
  held for two minutes, stops the deploy; preview builds skip it. The
  new version also tries at start-up, as a fallback, after taking a Neon
  snapshot when `NEON_API_KEY` is set. **Destructive statements** (dropping a table,
  column or type, truncating, changing a column's type) are refused at
  start-up and must be applied by platform staff on
  `/admin/migrations`. `DISABLE_AUTO_MIGRATE=1` turns the automatic
  step off.

### 7.4 Publishing

Nothing in the repository deploys. Vercel's link to GitHub builds a
preview for each pull request and publishes `main` to production on
merge. `docs/PRODUCTION_DEPLOY_GATE.md` describes a manual approval
step before production; **the workflow it describes does not exist**.

**Not read for this section:** `docs/PR_QUALITY.md`; the
`/admin/migrations` screen; the test bodies.

---

## 8. Known overlaps, retired or unreachable code, and gaps

**In plain words.** Everything found while reading the code that a
person rebuilding or tightening the platform would want to know: where
the code does less than the screen suggests, where two pieces do the
same job, what nobody can reach, and what no check stops. Each item is
a statement of what the code does. None is ranked and none has been
acted on; the owner and the product session decide what becomes a
backlog item.

Items 1 to 47 keep the numbers they had while parts 1 and 2 were being
written, so earlier references still hold; items 48 onward were found
reading part 3. The numbers are names, not an order. Each item points
to the section that has the detail.

### 8.1 Security and separation

1. **No security headers.** No Content-Security-Policy, HSTS,
   X-Frame-Options or X-Content-Type-Options is set anywhere in the
   repository (`next.config.mjs`, `vercel.json`, middleware). Vercel
   may add some on its own; that is not visible in the code.
2. **Uploaded files are not virus-scanned.**
3. ~~**The bid/no-bid review link's token is stored as plain text**~~
   Fixed (BL-TENANT-AUDIT part 2a-2, PR #602): only its sha-256 is stored,
   as for the partner link.
4. **A user with two companies cannot choose between them**, and which
   one they get is not fixed by any ordering (`src/auth.ts:24-61`).
   There is no switcher (2.16).
5. **The second sign-in step is off whenever `FORGE_SECRET_KEYS` is
   missing.** It is audited, but nothing refuses to start in that
   state.
6. ~~**The schedules' secret is compared as a plain string**~~ Fixed
   (BL-TENANT-AUDIT part 2a, PR #601): one constant-time helper,
   `verifyCronAuth`.
7. **Separation rests on the code and its checks**; the database has no
   row-level security as a second line. The probe staff can run (2.15)
   samples three tables. Since BL-TENANT-AUDIT part 2b (PR #603)
   every join also checks the joined
   table's organization, so a foreign key that points into another
   company matches nothing.
47. **Public pages without a rate limit:** the partner link (load and
    save) and the review link's submit.
48. **The actions that add a sign-in method accept a session that
    still owes its second step**, and confirming the new method marks
    the step passed (2.16). Read, not run.
49. **`/api/resend-verification` and `/confirm-email` are not on the
    public list** in `src/auth.config.ts`, though both are meant for
    people without a session (2.16). Read, not run.
50. **A preview installation with `MFA_PREVIEW_BYPASS_CODE` set**
    accepts that code as the second step for any account.
51. **Microsoft sign-ins are always treated as having a verified
    email**, and a waiting invitation from any company lets a provider
    account attach to an existing password account (2.16).
52. **An invitation never expires, only its link does.** Signing in
    with the address later joins every company holding an approved
    invitation for it, with no link (2.13).
53. **API tokens have no scopes, may be made never to expire, and
    their limiter lets requests through if its store fails** (2.13).
54. **Limits that are missing or fail open:** registration lets
    requests through if the counter store is down. (Setting a new
    password and the reset request's per-address limit, both closed on
    failure, came with BL-TENANT-AUDIT part 2a, PR #601.)
55. **`/verify-email` and `/confirm-email` act on a plain page load**,
    so anything that follows links in mail completes them.
56. **Passkeys do not require the device to verify the person**
    (`requireUserVerification: false`).
57. **Entering a company as staff is read-only by a cookie check.**
    GET requests are not blocked, a timed-out session writes no end
    entry, and reads made inside it are not marked (2.15).
58. **Registration tells a visitor the name of the company that owns
    their email domain**, and says when an address already has an
    account. The reset and resend routes do not.
59. **Some inner queries filter by a parent's id and not by the
    company**, each after a company-scoped lookup of the parent: the
    candidate update on approval, the pursuit-state reads for next
    actions, the mine-status read. The Brain's last-resort word match
    does not exclude archived entries.
60. **Three actions store what the browser sends without checking
    it:** the USAspending import (award details, no limit on number),
    watchlist metadata and saved-search criteria.
61. **Caught database errors are returned to the browser word for
    word** in the firm, watchlist and saved-search actions.

### 8.2 Who may do what

22. **Almost nothing checks a role** (2.0). Any member can delete an
    opportunity or a proposal, record a decision, sign the charter,
    freeze the plan, move a stage, close a review round, and record an
    outcome or a debrief.
23. **Solicitation roles and plan roles are labels.** They decide who
    is notified; they grant and withhold nothing.
62. **Five of the seven roles have no coded difference** (`proposal`,
    `author`, `reviewer`, `pricing`, `viewer`); a viewer is not
    read-only (2.13).
63. **No last-admin guard on the company's own screen**; staff acting
    there can remove the last admin, and on their own screen can
    demote or disable the only admin though not remove them (2.13,
    2.15).
64. **Staff pass every company-admin check, and there are no grades of
    staff**: any staff account can delete a company, apply database
    changes or sign everyone out (2.15).
65. **Open to any member in part 3's areas:** deleting knowledge
    entries and files, renaming or removing a tag across the company,
    approving every candidate at once, deleting firms, contacts and
    watchlist items, importing 500 contacts over existing ones, and
    rating the AI check's drafts (2.9, 2.10).
66. **Readable by every member:** the company profile, billing, AI
    caps and usage, the installation's service status, and the AI
    check's re-drafted sections.
67. **Seats count active members only.** Any number of invitations can
    be outstanding, and accepting one does not check seats again.
68. **A staff member who forces a password reset is handed the reset
    link every time**, with a "Copy link" button, whether or not the
    email was sent (`forcePasswordResetAction` returns it in every
    case).

### 8.3 Stages and decisions

24. **The bid/no-bid review link moves an opportunity by itself.** An
    outside reviewer's "Bid" takes it from `identified` straight to
    `qualification`, without the decision record, the gap check or the
    notification rules, and the stage update looks the opportunity up
    by its id alone. The public submit action has no rate limit.
25. **The older "Gate decision" panel** let any member set any stage;
    since BL-STAB-14b item 4 (2026-12-10) it is **Walk away**: only No
    bid or Lost (`closeOpportunityAction`), a reason of 10 characters
    checked on the server and kept in the audit entry's `reason`. The
    opportunity form has no stage field: create starts at `identified`
    or `sources_sought`, and an edit never writes the stage. The unused
    `setOpportunityStageAction` is removed.
26. **A proposal's stage can be set to anything by any member**, in
    any order, except "submitted". Nothing was seen stopping a move to
    "awarded" or "lost" without an outcome.
27. **Reviews and stage are not linked.** Closing a round changes no
    stage and no section status, and a round can be closed before the
    reviewers have submitted.
28. **The plan's freeze blocks nothing.**
29. **Opening the plan page writes**: it creates the plan and adds or
    deletes team rows.
30. **Two roads from a SAM.gov notice to an opportunity differ.**
    Importing from the search sets no owner and checks for duplicates
    by notice id only; adding a Scout find sets the owner and also
    checks the solicitation number.
69. **Overnight "prepare ahead" writes AI drafts into empty sections
    with no person involved**, as tracked insertions, unless the
    company switches it off (2.10).

### 8.4 Plans, billing and limits

70. **Every new company starts on Platinum, status active**, whose
    seeded limits are all unlimited (2.14); one that came through an
    approved trial request is then set to a 14-day trial.
71. **A company's status restricts nothing except an ended trial.**
    After a failed payment or a cancellation the company keeps its
    plan. The failed-payment email says access will revert; no code
    does it.
72. **The platform's promo codes are never redeemed**: staff can
    manage them and nothing reads them. Stripe's own codes work.
73. **Per-company overrides of plan switches and limits are honoured
    and have no writer.**
74. **Stripe events are filed and never shown**: no screen reads or
    replays `payment_event`, a failed handler is only marked on the
    row, a status of "incomplete" is stored as active, and Stripe's
    own "trialing" produces a trial that never ends.
75. **A second subscription is not refused**, from the plan checkout
    or from an enterprise invoice; the stored id is overwritten.
76. **An add-on can stop counting while Stripe goes on billing**: when
    staff retire its catalogue entry, or revoke a grant bought through
    Stripe.
77. **Two plan switches cover less than their names**: `bulkExport`
    gates only the audit-log CSV; `complianceMatrix` gates only the
    matrix's AI steps.
78. **A refused AI request still adds to the month's count**, so
    "used" can exceed real use.
79. **No screen manages the search-pack catalogue, and no code creates
    or removes a plan.**

### 8.5 AI cost

19. **No central list in the code says which AI features charge a
    request** (5.3); sections 2.0 and 2.9 to 2.16 list them as read.
20. **Four pieces of AI work run after the response with no queue
    row** (end of 4.2), so they are lost, not retried, if the server
    stops.
21. **The AI cost shown to platform staff is one blended estimate**
    (5.4), not what the provider bills.
31. **Features that take no AI request** although they call AI:
    reading a solicitation (15 to 39 calls for a large RFP), reading
    it again (no limit on how often, and no audit entry), the
    solicitation AI review, the clarification questions, the pursuit
    brief, the pasted eBuy and GSA readers, the citation check, and
    mining a file or a proposal for knowledge. They are bounded only
    by the monthly token cap.
32. **One request can cover many calls, or one click two requests**:
    the AI pre-review is up to 8 calls for one request; compliance
    pre-flight is one call per section for one request; an A/B draft
    is two requests.
33. **The interactive draft route has no hourly or daily limit**; the
    200-a-day limit applies only to background drafts. A comment says
    the limit is shared; no other code uses it.
34. **The overnight "prepare ahead" compliance auto-map** takes no AI
    request; the same function from the button does.
35. **A scanned PDF is read in one short call**, so a long scanned RFP
    yields its front matter and no requirement list.
36. **Recording an outcome or a held debrief spends an AI request**
    (the lesson draft), and any member can do it.
80. **More that takes no AI request:** the pipeline brief; classifying
    an uploaded file (and 50 at once from the back-fill); reading an
    uploaded image; every embedding, including the two "index what is
    missing" buttons, which have no limit on rows; the search check
    (up to 40 searches); the gold set's AI, which counts against the
    staff member's own company.
81. **Mining a file is charged overnight and free from the button**,
    which also has no plan check and no limit.
82. **Lookups a member starts are neither limited nor audited:** the
    SAM.gov firm search (which can spend the platform's shared key's
    daily allowance) and the awards search. A forced agency-history
    refresh (up to four USAspending requests a click) is not limited;
    it is recorded as a read (`crm.agency.history`) when awards come
    back.
83. **USAspending requests have no time limit**, in a member's click
    or in the overnight job.
84. **The overnight agency refresh has one allowance for all
    companies** (40 a night).

### 8.6 Notifications

85. **Slack and Teams can be chosen by the server and deliver
    nothing** (2.11).
86. **A rule with a response time and the email channel is always
    marked missed**, because email is never acknowledged; an unread
    escalation is escalated again every time the response time passes.
87. **A company made after the default rules were added by migration
    gets only five of them**, so reviews, mentions, section
    assignment, contact follow-ups and several other events notify
    nobody there until an admin writes a rule.
88. **No personal settings, no duplicate check, and a digest that is
    only a count** (the weekly email also lists the reader's open next
    actions). The rules page says personal mute settings exist.
89. **Two events can be chosen and are never raised**
    (`compliance_overdue`, `audit_anomaly`), and the inbox shows 11
    kinds for 26 events, so several appear under the wrong name. The
    inbox displays an "email sent" time that nothing writes.

### 8.7 Audit

37. **No audit entry for:** an interactive AI draft, an AI chat turn,
    saving a section, re-reading a solicitation, opening a dated report,
    the loss narrative, a scheduled Scout run, and the pasted readers'
    AI step. (Adding or removing a section and turning a solicitation
    into an opportunity are audited since BL-TENANT-AUDIT part 2c,
    PR #605.)
38. **The optional reason for adding a partner** is stored but is not
    in the audit entry.
90. ~~**There is no staff audit log.**~~ Fixed (BL-TENANT-AUDIT part
    2c-2, migration 0207): `staff_audit_log` records platform-wide staff
    actions and cross-company reads whether or not the staff account has
    a company, deleting a company included. It has no screen yet.
91. **Deleting a company deletes its audit log**, with every record of
    staff having looked at, entered or exported it. (The deletion itself
    and staff reads made through the platform screens are kept in
    `staff_audit_log` since BL-TENANT-AUDIT part 2c-2.)
92. **Also not audited:** a password sign-in (only the second step
    is: `auth.mfa.verified`, `auth.mfa.bypassed`), sign-out,
    registration or password reset; a wrong second-step code or a lock; reading or
    exporting one company's audit log (all companies' is recorded in
    `staff_audit_log` since BL-TENANT-AUDIT part 2c-2, as are the
    certified-firm registry's pulls, imports, refresh and retention); SAM.gov
    and awards searches and the awards and firms CSV exports; indexing
    actions in the knowledge base (a file's embed and re-embed; the
    entry embedding back-fill is audited, as
    `knowledge_entry.backfill_embeddings`, and since BL-TENANT-AUDIT
    part 2c, PR #605, the classification and quality-score back-fills
    and accepting a suggested kind are too); a refused next-action
    decision.
93. **Entries that say less than they could, or too much:** several
    are written even when nothing matched (a knowledge delete,
    mark-read; the member actions, tenant and super admin, and a
    partner request's rejection write only what matched since
    BL-TENANT-AUDIT part 2c, PR #605); a role change
    records the new role only; a deleted firm's or entry's name is not
    kept; the Brain's entry keeps the start of the question.
94. **The same thing is recorded under different names**: three
    spellings of "done by staff" in the details, and two action names
    for resending an invitation.
95. **Writing an audit entry never fails the action**; a failed write
    loses the entry (2.12).

### 8.8 Deleting and keeping

39. **Hard deletes open to any member:** an opportunity, a proposal, a
    solicitation, a section, a timeline note (including a stage-change
    note), a competitor, a partner with its answers, a milestone, a
    saved version (except one made before an AI draft).
40. **A render's 24-hour expiry is written but not enforced.**
41. **When a PDF service is not configured the fallback is silent**: an
    HTML page or an unconverted Word file is stored as the render, and
    an HTML render is served from the platform's own address.
42. **The compliance crosswalk render skips the export gate.**
96. **Deleting a company takes one browser prompt and no reason**
    (convention 16 asks for one elsewhere). Its stored files and its
    Stripe subscription are left, with the rows that pointed to them
    gone, so billing continues (2.15).
97. **Deleting a person's account also deletes any company where they
    were the only member**, and that box is ticked to start with.
98. **The company export is a list, not a copy**: headline fields of
    five kinds of record, for staff only. Nothing lets a company take
    its own data out, and nothing is taken before a delete.
99. **More hard deletes open to any member:** knowledge entries and
    files, firms, contacts with their history, watchlist items. An
    admin deleting a notification rule also deletes its delivery
    history.
100. **Shortening the audit retention deletes the older entries the
     next night.**
101. **Kept for ever:** inbox lines and delivery rows, limit counters,
     expired links (the purge function has no caller), check results,
     Stripe events, old usage counters.
102. **A SAM.gov refresh of a firm overwrites hand-entered details**,
     blanks included, with no record of the old values.
103. **Resetting a knowledge candidate and approving it again makes a
     second entry.**

### 8.9 Unreachable, unfinished or duplicated code

13. **Amazon Bedrock** is selectable as an AI provider but only throws.
14. **The real-time editing service** is in the repository; whether it
    is deployed cannot be told from the code (6.2).
15. **Two capability matrices exist in the data**:
    `opportunity_capability_matrix` (the one the Evaluate stage uses)
    and the older `solicitation_capability_matrix`. Nothing writes the
    older one any more: its scoring (`runCapabilityMatrixAction`, its
    run, the `capability_matrix` AI feature and its prompts) was removed
    by BL-STAB-14b item 1 (2026-12-10). Its rows are kept and still read
    by one live function, the first layer of "suggested answers" (2.2).
16. **`session`** (NextAuth's table) exists although sessions are signed
    tokens.
17. **The proposal outcome reason list** exists as a database type that
    no column uses; reasons are stored as free text.
18. **`opportunity_next_action`**: a comment says one open action per
    opportunity and kind; no database rule enforces it.
43. **Exported server actions with no caller:** removed by BL-STAB-14b
    item 19 (`getLatestOpportunityBriefAction`, `listSolicitationQaAction`,
    `listMyAssignmentsAction` (item 8), `listProposalSectionsLite`,
    `chatWithSectionAction` (the chat streams through `/api/ai/chat`),
    `plainifyAction`, `getSectionPlainContent`, `startReviewAndGoAction`,
    `createTemplateAndGoAction`; `setOpportunityStageAction`,
    `getReviewStatusAction` and `runCapabilityMatrixAction` went earlier
    in items 1 and 4).
44. **`src/lib/pipeline.ts`** is imported by nothing (an older
    nine-stage model).
45. **Parallel code paths:** three drafting entry points over one
    engine; two solicitation parsers with the same branches copied;
    two health-scan runners; two near-identical pasted readers; the
    redirect-only addresses `/opportunities/scout`, `/new`,
    `/import/*`, `/solicitations`, `/solicitations/new`.
104. **More exported server actions with no caller:** removed by
     BL-STAB-14b item 19 (`listCompaniesSorted`, `getLatestPipelineBriefAction`,
     the intelligence page's `getProviderStatusAction`, `listEntryVersionsAction`,
     `getBillingSummary`, `getMigrationStatusAction`,
     `getEnvMarkerStatusAction`, `getCertRetentionMonthsAction`).
     `touchSavedSearchLastRunAction` is now called by the awards and
     8(a) firms pages when they run a saved search, so "Last run" moves.
105. **Written or defined and never used:** the earlier versions of the company model; the mark
     for "done while inside a company as staff"; three older
     notification emails in `lib/email.ts`; the search-pack ledger's
     reader; four certification types the registry never pulls; the
     AI judge on a real draft (it runs only inside the check); the
     checks themselves, which change nothing in the product. The
     Settings past-performance list (`organization.past_performance`)
     joined this list with BL-STAB-14b item 9a: copied once into the
     Knowledge base (migration 0224) and no longer read by drafting, the
     company model, Suggest answers, the evidence dock or Scout fit;
     since item 9b Settings shows the entries and no longer writes it.
106. **More parallel paths:** three searches of the knowledge base
     (text, vector, hybrid); entries created four ways, each doing a
     different part of the work; two ways to set up a new company at
     sign-up; two second-step resets; the SAM.gov-to-firm mapping
     written twice; two screens both titled "Security"; two things
     called a watchlist; the company's and the staff's copies of the
     member actions, with different guards; three inbox writers
     outside the rules.
107. **One installation-wide switch, checked unevenly:**
     `AWARDS_INTEL_ENABLED` is checked when searching and saving and
     by the watchlist and saved-search pages, and not by the actions
     that remove, edit or list (2.9).

### 8.10 Documents, comments and screens that disagree with the code

8. `docs/SECRETS_ROTATION.md` says the application accepts a second
   signing secret (`AUTH_SECRET_NEW`) during a rotation. No code reads
   it, so rotating `AUTH_SECRET` signs everyone out and breaks open
   editing passes.
9. The same document's rotation table leaves out the Stripe, OpenAI,
   CloudConvert, Browserless, transcription, R2, Microsoft Graph, Google
   and Entra secrets.
10. `docs/PRODUCTION_DEPLOY_GATE.md` describes a production approval
    workflow that does not exist.
11. `src/lib/env-check.ts` lists `USASPENDING_API_KEY`, which nothing
    reads, and does not list `CRON_SECRET`, the Stripe secrets or the
    Graph secrets.
12. The Scout schedule's comment says ten finds are triaged; the limit
    is 25. The inbound-mail comment says "every couple of minutes"; the
    schedule is every 15.
46. **A comment that disagrees with the code, and a reused label:**
    the solicitation review's note says a re-run clears the matrix
    and questions (it keeps them); key-date and Q&A notices are stored
    under the "role assigned" notification kind.
108. **Screens that say something the code does not do:** the billing
     page says a downgrade applies at the period's end (it applies at
     once); the failed-payment email promises a revert (item 71); the
     notification rules page promises personal mute settings; the
     accuracy panel names targets nothing checks and a review step no
     longer run; "Used N times" on a knowledge entry counts one kind
     of use (2.10).
109. **Labels that name the wrong thing:** the menu's "8(a) firms"
     searches every certification type; "Company Search" in the menu
     was the firm list and the SAM.gov search is elsewhere (fixed by
     BL-NAV-INTEL, 2026-12-11: the item is now "Companies"); the
     database-changes page says "this tenant's database" for the one
     shared database; Help's "View on GitHub" points at a repository
     named `SYSUSA-INC/FORGE`; the page footer's "Docs · System
     status · API" is text, not links.
110. **Comments that are out of date:** the enterprise-invoice and
     webhook comments on which Stripe event changes the plan; the
     plans page's "lands in" note for work that exists; the jobs page
     listing three kinds of five; the audit module listing a
     `notification.dismiss` action nothing records; a stand-in
     knowledge candidate whose text tells the reader to set an API key
     and which can be approved into the knowledge base.
