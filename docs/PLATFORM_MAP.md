# ForgeAXI platform map

What the platform does today and how it is put together.

- **Read at:** commit `11fa8637` on `main`, 2026-12-02.
  Checked again at `712be869` (PR #549): no table, scheduled job, AI
  gateway or gate changed between the two. Section 2 was read at
  `712be869`.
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
| 3 | 2 continued (customer relations, platform intelligence, operations, administration, sign-in, billing) · 8 Overlaps, retired code and gaps | to come |

Section 8 will collect every overlap and gap in one place. Until it is
written, the ones found while reading parts 1 and 2 are listed at the
end of this file under "Found while reading parts 1 and 2".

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
   routes, `/request-trial`, `/pricing`, `/api/auth`,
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
    in SQL that filters `organization_id`. Exceptions are listed, each
    with a reason, in `.isolation-allow.json` (14 entries: the two
    public token links, the Stripe webhook, the superadmin screens
    under `/admin`, the invite landing page, the platform approval
    queue, the AI-log retention sweep and source-request triage).
  - `scripts/check-tenant-firewall.mjs`: on every tenant table
    `organization_id` must be NOT NULL, reference `organization` with
    ON DELETE CASCADE, and lead an index.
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
| Scheduled jobs `/api/cron/*` | `Authorization: Bearer` + `CRON_SECRET`; refuses to run at all if the secret is not set | Section 4 |
| Stripe webhook `/api/webhooks/stripe` | Stripe's signature (`STRIPE_WEBHOOK_SECRET`); the company is found from the stored Stripe customer id, never from the payload | Billing state |
| REST API `/api/v1/*` | A company's API token (`forge_` + 32 random bytes; only its SHA-256 is stored) | Read-only: `me`, opportunities, proposals, one proposal section, the OpenAPI description. 120 requests a minute per token; up to 20 live tokens per company; needs the plan feature `apiAccess`; every successful read is audited (`api.v1.read`). No per-token scopes |
| Bid/no-bid review link `/review/[token]` | A random token (24 bytes), valid 72 hours, **stored as plain text** in `opportunity_review_request.token` | Read one opportunity's review request and submit a recommendation; each load is audited |
| Partner link `/partner/[token]` | A random token (24 bytes), valid 14 days; only its SHA-256 is stored | Read and answer that partner's own capability questions; opening and saving are audited |
| Public forms | Rate limits per address (register 5/hour, trial request 3/hour, forgot password 5/hour, error report 60/hour) | Create an account or a trial request, start a reset, report a browser error |
| `/api/samgov/health` | Nothing | Reports whether SAM.gov answers; at most one live call per 30 minutes |

### 1.5 Sign-in and sessions, in brief

Part 3 will cover the screens. The mechanics:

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
   instances cannot both do it, within 8 seconds.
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
| Scout settings, run Scout, Scout learning, the bid email address, the company's SAM.gov key, reading held bid emails | company admin |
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
| Evaluate | `identified`, `sources_sought`, matrix not complete | answering the last row of the capability matrix. Nothing is stored: it is worked out each time, and clearing an answer moves it back |
| Decide | the same two, matrix complete | recording Go or Partner → `qualification`; No-Go → `no_bid` |
| Capture | `qualification` | "Move to Plan" → `capture` |
| Plan | `capture` | "Move to Develop" → `pre_proposal` |
| Develop | `pre_proposal`, `writing` | a submission → `submitted` |
| Deliver | `submitted` | recording the outcome → `won`, `lost`, `no_bid` |
| Measure | `won`, `lost`, `no_bid` | (end) |

**Expired is a view too** (BL-EVAL-EXPIRED, PR #553). An opportunity
at `identified` or `sources_sought` whose response date
(`opportunity.response_due_date`) is before today, by UTC calendar
day, is shown under **Expired** and not at its stage: an Expired tile
on the Command Center and the Opportunities list, an Expired panel on
Pipeline → Evaluate and Decide, a notice on the opportunity's own
page. Nothing is stored and nothing is deleted: one function,
`isExpired()` (`lib/opportunity-expired.ts`), works it out on each
page load, so a date moved by an amendment or an edit brings the
opportunity back. The later stages still show "past due" in place
(open owner decision 27); the Pipeline funnel and the reports count an
expired opportunity at its stored stage.

Stage changes go through one function, `applyOpportunityStage()`
(`lib/opportunity-stage.ts`), which updates the stage, adds a timeline
note, writes the audit entry `opportunity.advance_stage` or
`opportunity.gate_decision`, and fires the notification rules. There is
one exception (2.2, "Ask for a bid/no-bid view").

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
| Run Scout now, search once from the bar, or "search every open notice". Admin | same file, `runScoutNowAction` → `runScoutForOrganization` | `scout_run`, `scout_candidate` | `opportunity_triage` **charged**, up to 25 finds a run; Scout keeps a fifth of the month's requests for the rest of the product. Embeddings for fit | `scout.run` |
| (Nightly) Scout runs by itself | schedule 11 (4.1) | the same | the same, as a half-price batch | **none** for a scheduled run |
| Add a find to the pipeline | `decideScoutCandidateAction` | `opportunity` (owner = the person), `scout_candidate`; queues the notice's files | none | `scout.candidate.import` |
| Set a find aside, "Not for us", with a reason | the same action | `scout_candidate` (reason, note) | none | `scout.candidate.dismiss`, with the reason in the entry |
| See Scout's suggestions after the same "Not for us" reason repeats five times (BL-SCOUT-WHY). Admin | Scout tab · `lib/scout-suggest.ts`, `lib/scout.ts` `listScoutSuggestions` | nothing | none | none |
| Accept a suggestion (a code or agency goes on a leave-out list, or the set-aside switch goes on) or decline it. Admin | `answerScoutSuggestionAction` | `scout_profile` | none | `scout.suggestion.accept`, `scout.suggestion.decline` |
| Switch Scout's learning on or off; reset it. Admin | `setScoutLearningAction`, `resetScoutLearningAction` | `scout_profile` | none | `scout.learning.switch`, `scout.learning.reset` |
| Search SAM.gov live | SAM.gov source · `app/opportunities/import/actions.ts` `loadSamGovOpportunitiesAction` | nothing | none | none |
| Read more notice descriptions for a keyword | `readSamDescriptionsAction` (10 notices a call) | nothing | none | none |
| Import ticked SAM.gov notices | `importSamGovOpportunitiesAction` (100 at most) | `opportunity` (**no owner set**); queues each notice's files | none | `opportunity.import`, one entry for the batch |
| Paste a GSA eBuy request | eBuy source · `app/opportunities/import/ebuy/actions.ts` | `opportunity`, `opportunity_activity` | `ebuy_extract` **not charged** | `opportunity.create_from_ebuy` (the reading step itself: none) |
| Paste a forwarded GSA email with its attachments | GSA source · `app/opportunities/import/gsa/actions.ts` | `opportunity`, `opportunity_activity`, a `solicitation` per attachment; queues their reading | `gsa_extract` **not charged** | `opportunity.create_from_gsa` |
| Create an opportunity by hand | Create tab · `app/opportunities/actions.ts` `createOpportunityAction` | `opportunity` | none | `opportunity.create` |
| Create one from an uploaded document | Create tab, after the upload is read (2.3) | `opportunity`, links the `solicitation` | none here | `opportunity.create` |
| Create the company's bid-alert email address. Admin | Portals source and Settings → Integrations · `app/settings/integrations/inbound-actions.ts` | `inbound_address` | none | `inbound_address.create` |
| (Automatic) An emailed bid alert becomes Scout finds | schedule 12 → job `inbound_email_parse` · `lib/inbound-bids.ts` | `inbound_email`, `scout_candidate` | `inbound_bids` **charged** | `inbound_email.receive`, `inbound_email.read` |
| Read a held or failed bid email. Admin | `app/opportunities/scout/inbox-actions.ts` | the same | `inbound_bids` **charged** | `inbound_email.read` |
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
| Run the Analysis Report (win probability, brief, and a tying call) | `/opportunities/[id]/analysis` · `lib/opportunity-analysis.ts` | `opportunity_report` (a new numbered version each time), sometimes `ai_brief` | `analysis_report` **charged**; may also call `opportunity_brief`, not charged | `opportunity.report.save` |
| Get, refresh or rate the pursuit brief | Overview · `app/opportunities/[id]/ai/actions.ts` · `lib/briefs.ts` | `ai_brief` | `opportunity_brief` **not charged**; a brief under 24 hours old on unchanged facts is reused | `opportunity.brief.generate`, `ai_brief.feedback` |
| Build or rebuild the capability matrix | `/opportunities/[id]/capability` · `lib/capability-matrix-build.ts` | `opportunity_capability_matrix`; partner answers are re-keyed | `capability_questions` **charged**, one per 40 requirements; 10 builds an hour | `opportunity.capability_questions.build` |
| Answer or clear a row (have it proven, have it unproven, partly, gap a partner fills, gap, not applicable) | `app/opportunities/[id]/capability-matrix-actions.ts` | the matrix | none | `…capability_questions.answer`, `.clear_answer` |
| Add, edit or remove a row; comment on a row | same file | the matrix | none | `….add`, `.edit`, `.remove`, `.comment` |
| Ask for suggested answers; dismiss one | same file | the matrix (suggestions only; nothing counts until confirmed) | `capability_suggestions` **charged**, only when the AI layer runs | `….suggest`, `.dismiss` |
| Export the matrix to Excel | `GET /api/opportunities/[id]/capability-matrix` | nothing | none | `….export` (a read) |
| Save a dated Matrix Report; open any report | the Capability page; `/report/[reportId]` | `opportunity_report` | none | `opportunity.report.save`; **opening a report: none** |
| Score the five factors | `/opportunities/[id]/evaluation` · `saveEvaluationAction` | `opportunity_evaluation`, `opportunity_activity` | none | `opportunity.evaluation.save` |
| **Record Go, No-Go or Partner** | the same page · `decideOpportunityAction` → `lib/opportunity-decision-store.ts` | a new `opportunity_decision` row each time; the stage | none | `opportunity.decision`, with the steps bypassed and the justification in the entry |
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
| Upload a solicitation | `app/solicitations/actions.ts` `createSolicitationFromUploadAction` | `solicitation`; queues `solicitation_parse` | see "the reading" below | `solicitation.upload` |
| Upload several files at once; the platform labels each (base, amendment, Q&A, PWS, SOW, …) by rules | `app/solicitations/batch-actions.ts` (25 files) | the same, per file | none for the labelling | `solicitation.batch.upload` plus each file's own entry |
| Add a companion document | `app/solicitations/[id]/document-actions.ts` | `solicitation_document`; queues its reading | as the reading; pricing, forms and Q&A files are never sent to AI | `solicitation.document.upload` |
| Read it again | `reparseSolicitationAction`, `reparseSolicitationDocumentAction` | the same | the whole reading again; **no limit on how often** | **none** |
| Add an amendment; see what it changed | `/solicitations/[id]/diff` · `lib/solicitation-amendment-diff.ts` | a child `solicitation`; the comparison is worked out on each view | none for the comparison | `solicitation.amendment.upload` |
| Check and correct the extracted requirements | `/solicitations/[id]/verify` · `app/solicitations/[id]/verify-actions.ts` | `requirement_correction`; corrections survive a re-read | none | `solicitation.requirement.review`, `.add`, `.review_undo` |
| Assign roles on the solicitation | `app/solicitations/[id]/team-actions.ts` | `solicitation_assignment` | none | `solicitation.role.assign`, `.unassign` |
| Add government Q&A (paste, upload, or check SAM.gov) | `app/solicitations/[id]/qa-actions.ts` | `solicitation_qa`; flags the `compliance_item` rows an answer changes | none (read by rules) | `solicitation.qa.add`, `.poll` |
| Run the AI review | `runSolicitationReviewAction` (5 an hour) | `solicitation_review` | `solicitation_review` **not charged** | `solicitation.review.run` |
| Draft clarification questions | `runQuestionGeneratorAction` (10 an hour) | `solicitation_question_set` | `question_generator` **not charged** | `solicitation.questions.run` |
| Turn a solicitation into an opportunity | `convertToOpportunityAction` | `opportunity`, links | none | **none** |
| Delete a solicitation or a companion document | `deleteSolicitationAction`, `deleteSolicitationDocumentAction` | deletes the row and, with it, its amendments, documents, Q&A, roles, review and corrections; the files are released for deletion. Compliance rows already made from it stay | none | `solicitation.delete`, `solicitation.document.delete` |
| Compliance matrix: add, edit, delete, paste in rows | `/proposals/[id]/compliance` · `app/proposals/[id]/compliance/actions.ts` | `compliance_item`, `compliance_seed_dismissal` | none | `proposal.compliance.create`, `.update`, `.delete`, `.bulk_import` |
| Fill the matrix from the solicitation | `seedComplianceFromSolicitationAction` (400 rows; also automatic when a proposal is created) | `compliance_item` | none | `proposal.compliance.seed` |
| Map requirements to sections | `runComplianceAutoMapAction`, `applyComplianceAutoMapAction` (5 an hour) | `compliance_item` | `compliance_automap` **charged**, one request a run | `proposal.compliance.automap.run`, `.apply`, `.auto_apply` |
| AI pre-flight: does each section meet its requirements? | `runCompliancePreflightAction` (10 an hour); accept or dismiss each finding | `compliance_item` | `compliance_preflight` **charged**, one request a run, one AI call per section | `proposal.compliance.preflight.run`, `.ai_accept`, `.ai_dismiss` |
| Link evidence to a requirement | `attachComplianceEvidenceAction`, `detachComplianceEvidenceAction` | `compliance_item_evidence` | none | `proposal.compliance.evidence.attach`, `.detach` |
| Export the compliance crosswalk | `renderComplianceCrosswalkAction` (2.7) | `proposal_pdf_render` | none | `proposal.compliance.crosswalk.render` |

**The reading, for an engineer** (`lib/solicitation-parse.ts`,
`lib/solicitation-extract.ts`; job `solicitation_parse`):

- **File types:** PDF, Word, Excel, PowerPoint, text, and images. Old
  `.doc`, `.xls`, `.ppt` are refused. A file larger than the reading
  budget for its type (PDF 150 MiB, Word 100, Excel 40) is stored but
  not read.
- **AI calls for one document with text:** one for the front matter;
  then the requirement sweep in windows of 60,000 characters, **12
  windows at most** (about 700,000 characters; anything beyond is not
  read and is reported as not covered); then up to two for the
  structure of Sections L and M. A typical large RFP is **15 calls**;
  the worst case, when windows have to be split and re-read, is **39**.
  At most 400 requirements are kept per document.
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
| Search for candidate partners | `searchPartnersAction` → `lib/partner-search.ts` (40 results) | nothing | none | `opportunity.partner.search` (a read) |
| Have AI rank the results | `rankPartnersAction` → `lib/partner-rank.ts` (20 an hour) | nothing | `partner_rank` **charged** | `opportunity.partner.rank` |
| Add a found firm | `addSearchedPartnerAction` | `company` (from SAM.gov when it answers), `opportunity_partner` | none | `company.import_samgov` or `company.create`, then `opportunity.partner.add` |
| Invite a partner to answer by link | `invitePartnerAction` → `lib/partner-invite-store.ts` | `opportunity_partner_invite` (14 days; earlier unanswered links for that partner are deleted) | none | `opportunity.partner.invite` |
| (The partner, no account) Answer on the public page | `/partner/[token]` · `app/partner/[token]/actions.ts` | `opportunity_partner` (answers, certifications) | none | `opportunity.partner.invite.open` on every load; `opportunity.partner.answers.save`, `.submit` |
| Enter a partner's answer for them | the Capability page | `opportunity_partner` | none | `opportunity.partner.answers.enter_on_behalf` |
| Compare partners side by side | `/opportunities/[id]/partners/compare` | nothing | none | none |
| Have AI rate the partners that answered | `ratePartnersAction` → `lib/partner-rate.ts` (10 an hour) | nothing (the rating is not kept) | `partner_rate` **charged** | `opportunity.partner.rate` |
| Choose, decline or reconsider a partner | `setPartnerStatusAction` | `opportunity_partner` | none | `opportunity.partner.choose`, `.decline`, `.reconsider` |
| Remove a partner | `removePartnerAction` | deletes the row and its answers | none | `opportunity.partner.remove` |
| Move to Plan | `moveToPlanAction` | the stage → `capture`; a timeline note | none | `opportunity.advance_stage` |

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
| Open the plan | the page itself · `lib/plan-store.ts` `loadPlan` | **creates** `opportunity_plan` on first view and brings the team in line with the solicitation's roles (adds and removes `opportunity_plan_role` rows) | none | `opportunity.plan.create`, `opportunity.plan.team.seed` |
| Add or remove a team member, including colour-team reviewers | `app/opportunities/[id]/plan/actions.ts` | `opportunity_plan_role`; mirrored into `solicitation_assignment` | none | `opportunity.plan.role.add`, `.remove` |
| Set the RACI letters | `setPlanRaciAction` | `opportunity_plan_role` | none | `opportunity.plan.raci.set` |
| Write the charter | `app/opportunities/[id]/plan/charter-actions.ts` → `lib/plan-charter-store.ts` | `opportunity_plan` | none | `opportunity.plan.charter.save` |
| Have AI draft the charter | `draftCharterAction` → `lib/plan-charter-draft.ts` (10 an hour) | overwrites the charter text (refused once signed) | `plan_charter_draft` **charged** | `opportunity.plan.charter.draft_ai`, `.draft` |
| Sign the charter; reopen it | `signCharterAction`, `reopenCharterAction` | sign-off stamp; copies up to three win themes into the proposal if it has none | none | `opportunity.plan.charter.sign`, `.reopen` |
| Record the teaming agreement's status; attach and download the file | `setAgreementAction`, `attachAgreementFileAction`; `GET /api/opportunities/[id]/plan-agreement` | `opportunity_plan`; the file in storage (a replaced file is deleted) | none | `opportunity.plan.agreement`, `.agreement.file`, `.agreement.download` |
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
| Create a proposal from an opportunity and a template | `/proposals/new` · `app/proposals/actions.ts` `createProposalAction` | the same. Counts against the plan's proposals-a-month limit | optional: `proposal_bootstrap` **charged**; background `compliance_automap` **charged** | `proposal.create` |
| Build or rebuild the outline from Section L | Overview · `bootstrapProposalAction` → `lib/proposal-bootstrap.ts` | `proposal_section` (adds, updates, and **deletes empty sections the outline no longer asks for**) | `proposal_bootstrap` **charged** | `proposal.bootstrap` |
| Edit the overview and the win themes | `updateProposalAction`, `updateWinThemesAction` | `proposal` | none | `proposal.update`, `proposal.win_themes.update` |
| Move the proposal's stage | `advanceProposalStageAction` | `proposal.stage` | none | `proposal.advance_stage` |
| Delete a proposal | `deleteProposalAction` | deletes the proposal and its sections | none | `proposal.delete` |
| File the proposal into the knowledge base | Overview · `harvestProposalToCorpusAction` | `knowledge_artifact` and candidates (part 3) | `knowledge_extract`, `embedding` **not charged** | `proposal.harvest` |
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
| Get two versions and pick one | `generateSectionDraftABAction` | `section_draft_signal` | `section_draft` **charged twice** | none |
| Draft every empty section in the background | `startAutoDraftAction` → job `section_auto_draft` | `proposal_section`, versions before and after; over existing text the draft lands as tracked changes | `section_draft` **charged** per section; 200 drafts a day per company | `proposal.auto_draft.start`, `proposal.section.auto_draft` |
| Web research with numbered sources | runs only as the first step of the background draft · job `proposal_research` | `proposal_research_source` (each run replaces the last) | `develop_research` **charged**; up to 5 web searches reserved from the monthly allowance; Anthropic only | `proposal.research.run` |
| Research rail: company knowledge, uncovered requirements, the customer's own phrases | `researchForSectionAction` (40 calls in 10 minutes per person) | nothing | one embedding, not charged | none |
| Search the Brain for a section | `brainSuggestForSectionAction` | nothing | one embedding, not charged | none |
| Chat with AI about a section; slash commands; @mentions | `POST /api/ai/chat` (streamed) · `lib/section-chat.ts` | `section_chat_message` | `section_chat` **charged**; 30 an hour per section | **none** for an AI turn |
| Team notes in the thread; clear the thread | `app/proposals/[id]/sections/ai/chat-actions.ts` | `section_chat_message`, `section_chat_read` (clearing deletes the messages and the attachments) | none | `section_chat.note`, `.notes_to_model`, `.clear` |
| Attach a file to the chat; save it to Knowledge | same file (5 files a section) | `section_chat_attachment`, `knowledge_artifact` | text extraction; an embedding on save | `section_chat.attach`, `.detach`, `.attachment.save_to_knowledge` |
| Dictate | the browser's own speech recognition; else `POST /api/ai/transcribe` | nothing (the clip is not kept) | on the server: **charged**; 60 clips an hour | none |
| Health scan of the whole proposal | `runProposalScanAction` (10 an hour); also automatic after saves and by schedule 5 | `proposal_scan_result` | `proposal_scan` / `proposal_scan_background` **charged** | none seen |
| Tone check | in the browser · `lib/tone-check.ts` | nothing | none | none |
| Suggest graphics | `suggestSectionGraphicsAction` | nothing | `graphics_suggest` **charged** | `section.graphics.suggest` |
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
| AI summary of the round | `proposal_review` | `review_summary` **charged** | `proposal.review.summarize` |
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
| Render the PDF from an HTML template | Overview → Export · `app/proposals/[id]/pdf/actions.ts` `renderProposalPdfAction` | `proposal_pdf_render`; the file in storage | none | `proposal.export.render`; `proposal.export.gate_override` when the gate is overridden |
| Render Word from a Word template | `renderProposalDocxAction` | the same | none | `proposal.export.render` |
| Render PDF from the Word template | `renderProposalDocxAsPdfAction` | the same | none | `proposal.export.render` |
| Download a render | `GET /api/proposals/[id]/pdf/[renderId]` | nothing | none | `proposal.export.download` (a read) |
| Record a submission made elsewhere (own email, government portal). Admin, or the proposal's named proposal or capture manager | `/opportunities/[id]/deliver` · `recordSubmissionAction` → `lib/deliver-store.ts` | `proposal_submission`; a kept copy of the file with its SHA-256; both stages → `submitted` | none | `proposal.submission.recorded`; `proposal.submission.gate_override` with the reason |
| Send the submission by email from the platform. Same people | `sendSubmissionAction` → job `submission_send` | the same, status sending → sent or failed | none | `proposal.submission.sent`, `.send_failed` |
| Attach a receipt | `attachReceiptAction` (5 at most) | `proposal_submission` | none | `proposal.submission.receipt_attached` |
| Download a kept file | `GET /api/opportunities/[id]/submissions/[submissionId]/file` | nothing | none | `proposal.submission.download` (a read, with the fingerprint) |
| (Automatic) A government reply is filed on the opportunity | schedule 12 → job `submission_reply_parse` · `lib/correspondence.ts` | `inbound_email`, `opportunity_activity` | `delivery_reply` **charged**; if refused, the reply is still filed | `opportunity.correspondence.received` |
| Read a reply; download its attachment; file an attachment as a solicitation document | `readReplyAction`, `fileReplyAttachmentAction` | `solicitation` when filed | none | `opportunity.correspondence.read`, `.filed` |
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
| AI comparison with the winner | `app/proposals/[id]/outcome/winner-actions.ts` (5 an hour) | `proposal_winner_analysis` | `winner_analysis` **charged**; plan feature `winnerAnalysis` | `proposal.winner_analysis.run` |
| AI view on a protest | `app/proposals/[id]/outcome/protest-actions.ts` (5 an hour) | `proposal_protest_check` | `protest_viability` **charged**; the same plan feature | `proposal.protest_check.run` |
| Draft lessons by hand (admin or Capture); add one (any member); confirm, edit, retire (admin or Capture) | `app/proposals/[id]/outcome/lessons-actions.ts`; `/intelligence/lessons` | `opportunity_lesson` (retired, never deleted) | `lessons_extract` **charged** | `opportunity.lesson.draft`, `.create`, `.confirm`, `.edit`, `.retire` |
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
| `user` | platform | A person: email (unique), password hash, superadmin flag, second-step and recovery state, session version, a pending email change. Disabled by `disabled_at` |
| `user_mfa_factor` | platform | A second factor: an authenticator secret (encrypted) or a passkey |
| `user_recovery_code` | platform | Hashed one-use recovery codes, ten to a batch |
| `account` | platform | NextAuth: a linked Google or Microsoft account |
| `session` | platform | NextAuth's session table. Sessions are signed tokens, so whether anything writes here was not checked |
| `verificationToken` | platform | Email-link tokens (verify 24 hours, reset 1 hour), stored hashed |
| `rate_limit_counter` | platform | The counters behind every rate limit |

### 3.2 Companies, members and plans

| Table | Company? | What it holds |
|---|---|---|
| `organization` | the company itself | Profile: UEI, CAGE, NAICS and PSC codes, socio-economic flags, contract vehicles, past performance, house style, email domains, audit retention days (default 365), ITAR flag. Disabled by `disabled_at` |
| `membership` | yes | A user's role and status in one company; US-person attestation |
| `allowlist` | yes | Pending invitations: email, role, used or revoked, ITAR attestation, platform approval for an outside email domain |
| `organization_model` | yes | The "company model": the platform's written account of what the company does, as an AI draft and as the approved text. One per company |
| `organization_model_version` | yes | Every approved version of it, kept |
| `subscription_tier` | platform | The plans: prices, Stripe price ids, feature switches, quotas |
| `tenant_subscription` | yes (key) | A company's plan, status (trial, active, past due, cancelled, paused), dates, Stripe ids, and per-company overrides (quotas, AI models, AI budget, research) |
| `tier_addon` | platform | Add-ons for sale: AI tokens, a feature, seats, storage |
| `tenant_addon` | yes | An add-on a company holds |
| `tenant_usage_counter` | yes | The monthly meters: AI requests, AI tokens, web searches and others, one row per company, meter and month. Old months are kept |
| `search_pack` | platform | Prepaid web-search packs for sale |
| `tenant_search_credit` | yes (key) | A company's balance of prepaid searches |
| `search_credit_entry` | yes | Every change to that balance (purchase, use, refund), kept |
| `promotion_code` | platform | Discount codes |
| `trial_request` | platform | The request-a-trial queue and what was decided |
| `payment_event` | optional | Every Stripe event received, with its raw payload and whether it was handled |
| `api_token` | yes | API tokens (hash only), expiry, last use. Revoked, not deleted |

### 3.3 Opportunities (Identify to Plan)

| Table | Company? | What it holds |
|---|---|---|
| `opportunity` | yes | A pursuit: agency, stage, dates, value, codes, set-aside, win probability, where it came from, its SAM.gov watch state, its own inbound email address |
| `opportunity_activity` | via opportunity | The timeline: notes, meetings, stage changes, decisions, submissions, correspondence |
| `opportunity_evaluation` | via opportunity | The five-factor bid/no-bid score and its reasoning (one per opportunity) |
| `opportunity_competitor` | via opportunity | Known competitors |
| `opportunity_review_request` | yes | A request to a colleague or an outsider for a bid/no-bid view, by link |
| `opportunity_capability_matrix` | yes | The capability matrix: the questions drawn from the solicitation, the answers, AI suggestions, comments (one per opportunity) |
| `opportunity_report` | yes | Dated, numbered copies of the Matrix and Analysis reports; never overwritten |
| `opportunity_decision` | yes | Each Go, No-Go, Partner or Plan decision with its reason, win probability, coverage and any steps bypassed; never overwritten |
| `opportunity_partner` | yes | A candidate teaming partner for an opportunity and its answers |
| `opportunity_partner_invite` | yes | The partner's 14-day link (hash only) |
| `opportunity_plan` | yes | The response plan: charter and sign-off, teaming agreement, budget, cut-off dates, risks, freeze stamps (one per opportunity) |
| `opportunity_plan_role` | yes | Who is on the plan: role, colour team, RACI |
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
| `sam_notice` | platform | The platform's copy of public SAM.gov notices from the nightly file; a notice is removed 30 days after it leaves the file |
| `sam_notice_load_run` | platform | Each nightly load (kept 180 days) |
| `inbound_address` | yes | A company's bid-alert email address |
| `inbound_email` | yes | Each email received: headers, kind (bid alert, proposal reply, other), attachments |

### 3.5 Solicitations and compliance

| Table | Company? | What it holds |
|---|---|---|
| `solicitation` | yes | An uploaded or fetched RFP, RFI or RFQ: the file, its text, the Section L and M summaries, the extracted requirements and key dates. Amendments hang under their parent |
| `solicitation_document` | yes | Companion files (PWS, SOW, CDRL, attachments) with their own text and requirements |
| `solicitation_qa` | yes | Government questions and answers, and which requirements they touch |
| `solicitation_assignment` | yes | Who holds which role on a solicitation |
| `solicitation_review` | yes | The AI review of a solicitation (one per solicitation) |
| `solicitation_capability_matrix` | yes | An older matrix: each requirement against the company's evidence, with a win-probability range (see "Found while reading parts 1 and 2") |
| `solicitation_question_set` | yes | AI-drafted clarification questions for the contracting officer |
| `requirement_correction` | yes | A person's correction of an extracted requirement, kept for that company only |
| `compliance_item` | via proposal | A row of the compliance matrix: the requirement, its status, owner, linked section, the AI pre-check |
| `compliance_item_evidence` | yes | Evidence linked to a requirement |
| `compliance_seed_dismissal` | yes | Requirements a person dismissed, so re-seeding skips them |

### 3.6 Proposals (Develop and Deliver)

| Table | Company? | What it holds |
|---|---|---|
| `proposal` | yes | A proposal: stage, managers, win themes, the outline plan, scan state |
| `proposal_section` | via proposal | A section: its text (plain and as an editor document), kind, status, page limit, due date |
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
| `proposal_review` | via proposal | A colour-team round (pink, red, gold, white gloves, green): status, verdict, checklist, AI summary, meeting |
| `proposal_review_assignment` | via review | A reviewer on a round and their verdict |
| `proposal_review_section_assignment` | via review | Which sections a reviewer covers |
| `proposal_review_comment` | via review | Reviewers' comments |
| `proposal_review_checklist_item` | via review | A reviewer's tick on a checklist line |
| `proposal_outcome` | yes | Won, lost, no-bid or withdrawn; award value, reasons, the winner |
| `proposal_debrief` | yes | The government debrief |
| `proposal_winner_analysis` | yes | The AI comparison with the winner |
| `proposal_protest_check` | yes | The AI view on whether a protest has grounds |

### 3.8 Knowledge base and the Brain

| Table | Company? | What it holds |
|---|---|---|
| `knowledge_entry` | yes | A reusable piece of knowledge: a capability, past performance, a person, boilerplate; tags, outcome label, quality score, and its embedding for search by meaning. Archived by `archived_at` |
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
| `ai_call_log` | yes | Every AI call: feature, model, prompt version, tokens, time taken, result. Kept 90 days by default, then deleted nightly |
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

- The secret is compared as a plain string (`auth !== expected`), not
  in constant time (for example `src/app/api/cron/scout/route.ts:22-38`).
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

| Kind | Started by | What it does | AI feature |
|---|---|---|---|
| `solicitation_parse` | Uploading or importing a solicitation; an emailed bid; the amendment watch | Reads the file, extracts sections L and M, requirements and dates; re-matches Q&A | `solicitation_extract` |
| `solicitation_document_parse` | Adding a companion document | The same for one companion file | `solicitation_extract` (not confirmed per call) |
| `section_auto_draft` | "Draft" on a proposal | Drafts one section. Over existing text it saves a version first and lands the draft as tracked changes. 200 drafts a day per company | `section_draft` |
| `proposal_research` | The same button, when research is on | Gathers public web sources for the proposal; the searches are reserved against the monthly allowance first | `develop_research` (with web search) |
| `proposal_harvest` | Recording an outcome; a submission | Files the finished proposal into the library | `knowledge_extract`, `embedding` (neither takes an AI request) |
| `knowledge_artifact_extract` | Adding a file to the library | Extracts and indexes its text | `knowledge_classify`, sometimes `image_ocr`, `embedding` |
| `inbound_email_parse` | The `inbound-mail` schedule | Reads a bid-alert email and turns each bid into a Scout find | `inbound_bids` |
| `submission_reply_parse` | The `inbound-mail` schedule | Reads a government reply to a submission | `delivery_reply` |
| `sam_notice_files` | Importing from SAM.gov; adding a Scout find | Fetches the notice's attached files | none itself (queues `solicitation_parse`) |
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
   month's tokens have reached the cap. A refusal is recorded.
4. Refuse a request with documents if the provider cannot read them.
5. Limit the answer length to what the model allows; add the
   quoted-material rule to the system prompt.
6. Call the provider (with retries; then once with the fallback
   provider, if any).
7. For structured answers, check the shape and repair small faults.
8. Record the call in `ai_call_log`.
9. Add the tokens used to the company's monthly meter.

What the doorway does **not** do: it does not check who is signed in
(the caller has already), it does not count the AI *request* (the
caller does, see 5.3), it has no off switch of its own, and it does not
work out money.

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

The code holds no price list. The only money figure is on the platform
staff's usage screen (`/admin/usage`): one blended rate,
`AI_COST_PER_MTOK`, default **$9 per million tokens** (the code's note:
Sonnet at $3 in and $15 out), applied as

`(input − 0.9 × cache reads + 0.25 × cache writes + output − 0.5 × batched) ÷ 1,000,000 × rate`.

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
| Fast | `knowledge_classify`, `image_ocr`, `ebuy_extract`, `gsa_extract`, `inbound_bids`, `delivery_reply`, `opportunity_triage`, and the two embedding features |
| Standard | `opportunity_brief`, `pipeline_brief`, `section_chat`, `solicitation_extract`, `solicitation_review`, `solicitation_structure`, `knowledge_extract`, `capability_matrix`, `capability_questions`, `capability_suggestions`, `company_model`, `lessons_extract`, `question_generator`, `compliance_preflight`, `compliance_automap`, `loss_intelligence`, `partner_rank`, `partner_rate`, `plan_charter_draft`, `review_preflight`, `review_summary`, `brain_answer`, `onboarding_assist`, `graphics_suggest`, `analysis_report`, `develop_research` |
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
| **Browserless** | Turning an HTML export into PDF | No PDF from an HTML template | The key travels in the web address of the request |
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
| Encryption keyring | `FORGE_SECRET_KEYS` (encrypts companies' SAM.gov keys and authenticator secrets; without it the second sign-in step is off) |
| Sign-in | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_MICROSOFT_ENTRA_ID_ID`, `AUTH_MICROSOFT_ENTRA_ID_SECRET`, `AUTH_MICROSOFT_ENTRA_ID_ISSUER`, `AUTH_MICROSOFT_ENTRA_ID_TENANTS`, `AUTH_URL`, `SIGNUP_MODE`, `MFA_ENFORCEMENT`, `MFA_PREVIEW_BYPASS_CODE`, `WEBAUTHN_ORIGIN`, `WEBAUTHN_RP_ID`, `WEBAUTHN_EXTRA_HOSTS` |
| AI | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_MODEL_FAST`, `ANTHROPIC_MODEL_STRONG`, `AI_PROVIDER`, `AI_FALLBACK_PROVIDER`, `AI_MODEL_ROUTING`, `AI_BATCH_NIGHTLY`, `AI_DEFAULT_MODEL`, `AI_COST_PER_MTOK`, `AI_CALL_LOG_RETENTION_DAYS`, `OPENAI_API_KEY`, `OPENAI_EMBEDDING_MODEL`, `EMBEDDING_PROVIDER`, `TRANSCRIPTION_API_URL`, `TRANSCRIPTION_API_KEY`, `TRANSCRIPTION_MODEL`, and the `AZURE_OPENAI_*` and `VLLM_*` families |
| Files | `R2_BUCKET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `STORAGE_PROVIDER`, `UPLOAD_TRANSPORT`, `UPLOAD_SIGN_CONTENT_LENGTH`, `UPLOAD_ALLOWED_ORIGINS`, `UPLOAD_MAX_FILE_MB`, `UPLOAD_PARSE_SCALE`, `UPLOAD_DAILY_GB_PER_ORG` |
| PDF | `BROWSERLESS_API_KEY`, `BROWSERLESS_BASE_URL`, `CLOUDCONVERT_API_KEY`, `PDF_PROVIDER`, `DOCX_PDF_PROVIDER` |
| Email | `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_ADDRESS`, `EMAIL_DELIVERABILITY_CANARY`, `INBOUND_EMAIL_DOMAIN`, `INBOUND_MAILBOX`, `MS_GRAPH_TENANT_ID`, `MS_GRAPH_CLIENT_ID`, `MS_GRAPH_CLIENT_SECRET` |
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
- **Production.** No workflow applies migrations. The new version
  applies them itself at start-up, after taking a Neon snapshot when
  `NEON_API_KEY` is set. **Destructive statements** (dropping a table,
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

## Found while reading parts 1 and 2

To be carried into section 8 (part 3). Each is a statement of what the
code does, not a judgement of how urgent it is. Session 34 and the
owner decide what becomes a backlog item.

**Security and separation**

1. **No security headers.** No Content-Security-Policy, HSTS,
   X-Frame-Options or X-Content-Type-Options is set anywhere in the
   repository (`next.config.mjs`, `vercel.json`, middleware). Vercel
   may add some on its own; that is not visible in the code.
2. **Uploaded files are not virus-scanned.**
3. **The bid/no-bid review link's token is stored as plain text**
   (`opportunity_review_request.token`); the partner link stores only a
   hash.
4. **A user with two companies cannot choose between them**, and which
   one they get is not fixed by any ordering (`src/auth.ts:24-61`).
5. **The second sign-in step is off whenever `FORGE_SECRET_KEYS` is
   missing.** It is audited, but nothing refuses to start in that
   state.
6. **The schedules' secret is compared as a plain string**, not in
   constant time.
7. **Separation rests on the code and its checks**; the database has no
   row-level security as a second line.

**Documents that disagree with the code**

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

**Unfinished or unreachable**

13. **Amazon Bedrock** is selectable as an AI provider but only throws.
14. **The real-time editing service** is in the repository; whether it
    is deployed cannot be told from the code (6.2).
15. **Two capability matrices exist in the data**:
    `opportunity_capability_matrix` (the one the Evaluate stage uses)
    and the older `solicitation_capability_matrix`. The older one's
    only writer, `runCapabilityMatrixAction`
    (`src/app/(app)/solicitations/[id]/review-actions.ts:406`), is
    called by no screen, only by tests; because it is exported from a
    server-action file it can still be called directly. This is the
    action noted under BL-STAB-14. The older table is still read by
    one live function, the first layer of "suggested answers" (2.2).
16. **`session`** (NextAuth's table) exists although sessions are signed
    tokens.
17. **The proposal outcome reason list** exists as a database type that
    no column uses; reasons are stored as free text.
18. **`opportunity_next_action`**: a comment says one open action per
    opportunity and kind; no database rule enforces it.

**Cost**

19. **No central list in the code says which AI features charge a
    request** (5.3); section 2.0 now lists them as read.
20. **Four pieces of AI work run after the response with no queue
    row** (end of 4.2), so they are lost, not retried, if the server
    stops.
21. **The AI cost shown to platform staff is one blended estimate**
    (5.4), not what the provider bills.

**Found while reading part 2 (section 2)**

*Who may do what*

22. **Almost nothing checks a role** (2.0). Any member can delete an
    opportunity or a proposal, record a decision, sign the charter,
    freeze the plan, move a stage, close a review round, and record an
    outcome or a debrief.
23. **Solicitation roles and plan roles are labels.** They decide who
    is notified; they grant and withhold nothing.

*Stages and decisions*

24. **The bid/no-bid review link moves an opportunity by itself.** An
    outside reviewer's "Bid" takes it from `identified` straight to
    `qualification`, without the decision record, the gap check or the
    notification rules, and the stage update looks the opportunity up
    by its id alone. The public submit action has no rate limit.
25. **The older "Gate decision" panel** lets any member set any stage;
    the reason is required only in the browser, and it is kept in the
    timeline note but not in the audit entry (convention 16).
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

*AI cost*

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

*Audit*

37. **No audit entry for:** an interactive AI draft, an AI chat turn,
    saving, adding or removing a section, turning a solicitation into
    an opportunity, re-reading a solicitation, opening a dated report,
    the loss narrative, a scheduled Scout run, and the pasted readers'
    AI step.
38. **The optional reason for adding a partner** is stored but is not
    in the audit entry.

*Deleting and keeping*

39. **Hard deletes open to any member:** an opportunity, a proposal, a
    solicitation, a section, a timeline note (including a stage-change
    note), a competitor, a partner with its answers, a milestone, a
    saved version (except one made before an AI draft).
40. **A render's 24-hour expiry is written but not enforced.**
41. **When a PDF service is not configured the fallback is silent**: an
    HTML page or an unconverted Word file is stored as the render, and
    an HTML render is served from the platform's own address.
42. **The compliance crosswalk render skips the export gate.**

*Unreachable or duplicated code*

43. **Exported server actions with no caller:**
    `setOpportunityStageAction`, `getReviewStatusAction`,
    `getLatestOpportunityBriefAction`, `listSolicitationQaAction`,
    `listMyAssignmentsAction`, `listProposalSectionsLite`,
    `chatWithSectionAction`, `plainifyAction`,
    `getSectionPlainContent`, `startReviewAndGoAction`,
    `createTemplateAndGoAction`, and `runCapabilityMatrixAction`
    (item 15). Each is still callable directly.
44. **`src/lib/pipeline.ts`** is imported by nothing (an older
    nine-stage model).
45. **Parallel code paths:** three drafting entry points over one
    engine; two solicitation parsers with the same branches copied;
    two health-scan runners; two near-identical pasted readers; the
    redirect-only addresses `/opportunities/scout`, `/new`,
    `/import/*`, `/solicitations`, `/solicitations/new`.
46. **A comment that disagrees with the code, and a reused label:**
    the solicitation review's note says a re-run clears the matrix
    and questions (it keeps them); key-date and Q&A notices are stored
    under the "role assigned" notification kind.
47. **Public pages without a rate limit:** the partner link (load and
    save) and the review link's submit.
