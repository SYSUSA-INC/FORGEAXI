# ForgeAXI platform map

What the platform does today and how it is put together.

- **Read at:** commit `11fa8637` on `main`, 2026-12-02.
  Checked again at `712be869` (PR #549): no table, scheduled job, AI
  gateway or gate changed between the two.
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
| 1 | 1 The platform in one page · 3 Data · 4 Background jobs · 5 AI · 6 Outside services and secrets · 7 Quality gates | written (this version) |
| 2 | 2 Every function, by lifecycle stage (Identify to Measure) | to come |
| 3 | 2 continued (customer relations, platform intelligence, operations, administration, sign-in, billing) · 8 Overlaps, retired code and gaps | to come |

Section 8 will collect every overlap and gap in one place. Until it is
written, the ones found while reading part 1 are listed at the end of
this file under "Found while reading part 1".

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
| `scout_profile` | yes (key) | A company's Scout settings: keywords, extra NAICS codes, focus agencies, whether Scout learns from decisions |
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
| `solicitation_capability_matrix` | yes | An older matrix: each requirement against the company's evidence, with a win-probability range (see "Found while reading part 1") |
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
| `proposal_harvest` | Recording an outcome; a submission | Files the finished proposal into the library | not read |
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
  lists which features charge and which do not; section 2 will say it
  feature by feature.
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

## Found while reading part 1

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
    and the older `solicitation_capability_matrix`. Which screens still
    reach the older one is for part 2; the older scoring action is
    already noted under BL-STAB-14.
16. **`session`** (NextAuth's table) exists although sessions are signed
    tokens.
17. **The proposal outcome reason list** exists as a database type that
    no column uses; reasons are stored as free text.
18. **`opportunity_next_action`**: a comment says one open action per
    opportunity and kind; no database rule enforces it.

**Cost**

19. **No central list says which AI features charge a request** (5.3).
20. **Four pieces of AI work run after the response with no queue
    row** (end of 4.2), so they are lost, not retried, if the server
    stops.
21. **The AI cost shown to platform staff is one blended estimate**
    (5.4), not what the provider bills.
