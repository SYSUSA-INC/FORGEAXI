# FORGE backlog — Chapter 16+

Comprehensive backlog of every capability captured from the platform
spec discussions. Each item has a stable **BL-N** ID; PR numbers fill
in as items ship. **Start with "State of the backlog" just below:** it
says what is delivered, what is left and what waits on whom. **Hard rule:** every BL ships complete and
production-ready (no scaffolding, no `Coming soon` stubs).

Priority key:
  - **P0** — security / multi-tenant integrity. Always next.
  - **P1** — explicit user spec. Ship in the order listed unless flagged.
  - **P2** — strongly implied by spec but not literally stated.
  - **P3** — nice-to-have; ship after P0–P2 land.

Effort key:
  - **S** — half-day or less
  - **M** — 1–3 days
  - **L** — 1–2 weeks
  - **XL** — 4–6 weeks

---

## State of the backlog

**As of 2026-12-07, `main` at `b1d1c0c`, through PR #608: BL-TENANT-AUDIT part 2d's design merged (PR #608). Part 2d-1 (S-1 for the opportunity's three child tables: `organization_id` on `opportunity_activity`, `opportunity_competitor` and `opportunity_evaluation`, backfilled, NOT NULL, CASCADE, with the fill-and-check trigger; every read and write of them scoped; the public review link writes no activity on another company's opportunity; the isolation check now reads a function to its real body and watches tables that gain the column by `ADD COLUMN IF NOT EXISTS`, which surfaced two unscoped writes, now fixed; migration 0208, applied automatically at deploy) built in PR for `claude/tenant-audit-2d1` (session FORGE AXI 64). Next: part 2d-2 (the five review tables), 2d-3, 2d-4, then the BL-FILE-ACCESS design, then BL-STAB-15 parts 4b to 6. Before that, as of 2026-12-07, `main` at `45d97fc`, through PR #607: BL-TENANT-AUDIT part 2c-3 shipped (PR #607, merged 2026-12-07; no migration). Part 2d's design (S-1: `organization_id` on the ten child tables, backfilled from the parent, NOT NULL, CASCADE, with a trigger that fills it from the parent and refuses another company's; four parts, 2d-1 to 2d-4, migrations 0208 to 0211; `docs/design/BL-TENANT-AUDIT_PART2D_S1.md`) written in PR #608 (session FORGE AXI 64). Next: part 2d-1 (the three opportunity child tables), then 2d-2 to 2d-4, then the BL-FILE-ACCESS design, then BL-STAB-15 parts 4b to 6. Before that, as of 2026-12-07, `main` at `007be51`, through PR #606: BL-TENANT-AUDIT part 2c-2 shipped (PR #606, merged 2026-12-07; migration 0207 applied automatically at deploy). Part 2c-3 (a partner grant belongs to the person's account, not to whoever holds the address, and deleting an account closes its partner grants, C-11; the isolation check sees aliases of tenant tables and raw SQL writes, T-4; no migration) built in PR #607 (session FORGE AXI 64). Next: 2d (S-1, design first), then the BL-FILE-ACCESS design, then BL-STAB-15 parts 4b to 6. Before that, as of 2026-12-06, `main` at `f28a9ab`, through PR #605: BL-TENANT-AUDIT part 2c-1 shipped (PR #605, merged 2026-12-06; no migration). Part 2c-2 (the staff audit log: every platform-wide action and cross-company read by ForgeAXI staff recorded, whether or not the staff account has a company, C-14, C-15; migration 0207, applied automatically at deploy) built in PR #606 (session FORGE AXI 63). Next: part 2c-3 (C-11 partner grants by user id, T-4 checker blind spots), then 2d (S-1, design first), then the BL-FILE-ACCESS design, then BL-STAB-15 parts 4b to 6. Before that, as of 2026-12-05, `main` at `2bbb8fa`, through PR #604: BL-TENANT-AUDIT part 2b-2 shipped (PR #604, merged 2026-12-05; no migration). Part 2c-1 (hygiene: the public review link scoped by its own company and submitted once, C-9; a super admin cannot make a partner user a team member, C-10; six unaudited changes audited, C-16; member actions audit only what changed, C-17; no migration) built in PR #605 (session FORGE AXI 63). Next: part 2c-2 (C-11 grants by user id, C-14 a record of super admin actions with no environment, C-15 super admin reads, T-4), then 2d (S-1, design first), then the BL-FILE-ACCESS design, then BL-STAB-15 parts 4b to 6. Before that, as of 2026-12-05, `main` at `2d2ca6f`, through PR #603: BL-TENANT-AUDIT part 2b-1 shipped (PR #603, merged 2026-12-05; no migration). Part 2b-2 (every single-table read of a tenant table checks its organization or says why not, enforced by the isolation check; three AI features check the proposal before spending a limit; three saves never overwrite another company's row; Stripe add-ons and plans matched only within the paying company; no migration) built in PR #604 (session FORGE AXI 62). Next: part 2c (hygiene), then 2d (S-1, design first), then the BL-FILE-ACCESS design, then BL-STAB-15 parts 4b to 6. Before that, as of 2026-12-05, `main` at `c743924`, through PR #602: BL-TENANT-AUDIT part 2a-2 shipped (PR #602, merged 2026-12-05; migration 0206 applied automatically at deploy). Part 2b-1 (every join of a tenant table also checks the joined table's organization, and the isolation check fails a join that does not; no migration) built in PR #603 (session FORGE AXI 62). Next: part 2b-2 (the per-statement read rule, the AI limits after the ownership check, L-1, L-2, L-5, L-6, L-105), then 2c and 2d, then the BL-FILE-ACCESS design, then BL-STAB-15 parts 4b to 6. Before that, as of 2026-12-05, `main` at `79b034b`, through PR #601: BL-TENANT-AUDIT part 2a shipped (PR #601, merged 2026-12-05; no migration). Part 2a-2 (R-5: storage reads only under the organization's own keys and the HTML render sandboxed; R-8: the invite link shows no state before its token matches, review-link tokens stored as a sha-256; migration 0206, applied automatically at deploy) built in PR #602 (session FORGE AXI 61). Next: parts 2b to 2d, then the BL-FILE-ACCESS design, then BL-STAB-15 parts 4b to 6. Before that, as of 2026-12-05, `main` at `7aba23c`, through PR #600: BL-TENANT-AUDIT 2026-12 part 1 shipped (PR #600, merged 2026-12-05; no migration). Part 2a (the cron secret compared in constant time by one helper, fixed error messages from the cron routes, the AI streams and the collab token, one-use tokens spent by one statement, per-address limits on forgot-password and limits on reset-password, the reset and verification emails sent after the response; no migration) built in PR #601 (session FORGE AXI 61). Next: part 2a-2 (R-5 storage key checks, R-8 invite token first and hashed review-link tokens, with a migration), then parts 2b to 2d, then the BL-FILE-ACCESS design (owner: "After all security steps"), then BL-STAB-15 parts 4b to 6. Before that, as of 2026-12-05, `main` at `89c6573`, through PR #599: BL-ACCESS-REQUEST complete (phase 4 shipped, PR #598, merged 2026-12-05; migration 0205 applied automatically at deploy; PR #599 recorded it). The quarterly BL-TENANT-AUDIT re-run, part 1 (`docs/audits/10-multi-tenant-firewall-2026-12.md`: PASS, no cross-tenant leak; the nine P2 findings fixed: partner users kept out of the team's pickers and checks, removal closes their grants, the ITAR attestation for partner users, owner/lead/reviewer ids checked against the team; no migration) built in PR #600 (session FORGE AXI 60). Next: BL-TENANT-AUDIT part 2 (the P3 hardening), then BL-STAB-15 parts 4b to 6. Before that, `main` at `c911b3a`, through PR #597: BL-WIN-MAP shipped (PR #597, merged 2026-12-05; migration 0204 applied automatically at deploy). BL-ACCESS-REQUEST phase 4 (partner colleague request links: "Invite a colleague" in the Partner workspace, the colleague's form, the request routed to the customer's admins by the link, Approve gives the Partner role for that opportunity; migration 0205, applied automatically at deploy) built in PR #598 (session FORGE AXI 59); with it BL-ACCESS-REQUEST's design is fully built. Next: the BL-WIN-MAP later part (offered), the quarterly BL-TENANT-AUDIT re-run (due 2026-12), BL-STAB-15 parts 4b to 6. Before that, `main` at `3f59119`, through PR #596: BL-NAV-DASHBOARD and BL-DASHBOARD-VISUAL shipped (PR #596, merged 2026-12-05; no migration). BL-WIN-MAP ("Where you win" on the Dashboard: bids, wins, win rate and value won by market, buyer and state, with a state map; a Market and State on every opportunity, guessed and editable; migration 0204, applied automatically at deploy) built in PR #597 (session FORGE AXI 58). Next: BL-ACCESS-REQUEST phase 4. Before that, `main` at `7687a0c`, through PR #595: BL-ACCESS-REQUEST phase 3b shipped (PR #595, merged 2026-12-05; migration 0203 applied automatically at deploy). BL-NAV-DASHBOARD (the Command Center renamed Dashboard at the top of the menu, the full opportunities list off the menu since it lives under Pipeline, Pipeline first under Opportunity Management; no migration) built in PR #596 (session FORGE AXI 58). Next: BL-ACCESS-REQUEST phase 4. Before that, as of 2026-12-05, `main` at `066ca37`, through PR #594: BL-ACCESS-REQUEST phase 3a shipped (PR #594, merged 2026-12-05; migration 0202 applied automatically at deploy). Phase 3b (the Partner workspace's page per opportunity: the partner's own capability questions to answer, the files ticked "Shared with partners", their own people; the tick box on the opportunity's Attachments; migration 0203, applied automatically at deploy) built in PR #595 (session FORGE AXI 58). Next: phase 4 (partner colleague request links). Before that, as of 2026-12-04, `main` at `8413401`, through PR #593: BL-PIPELINE-COLUMNS shipped (PR #593, merged 2026-12-04). BL-ACCESS-REQUEST phase 3a (partner users: the Partner role refused by every existing screen and action, per-opportunity grants, Make partner user on the Partners tab, admins make them and teammates ask an admin, a partner-user allowance on each plan that a super admin sets per customer, and the Partner workspace listing the shared opportunities; migration 0202, applied automatically at deploy) built in PR #594 (session FORGE AXI 57). Next: phase 3b (the Partner workspace's three parts and "Shared with partners" on documents), then phase 4. Before that, through PR #592: BL-REVIEW-PAGE shipped (PR #592, merged 2026-12-04). BL-PIPELINE-COLUMNS (Source, Customer, Issue date and Close date in labelled columns on the Pipeline page's stage lists; Source is SAM.gov or the portal linked to the notice, "Uploaded document", or the name of the person who entered it; no migration) built in PR #593 (session FORGE AXI 56). Next: BL-ACCESS-REQUEST phases 3 and 4. Before that, through PR #591: BL-EXTRACT-FIELDS shipped (PR #591, merged 2026-12-04). BL-REVIEW-PAGE (the Information Review and Validation page, `/pipeline/review`: Review opens it; Move to pipeline at the top and bottom; Open the original; what was read; the already-in-pipeline warning; no form on Create, "No document? Enter the opportunity by hand" and New opportunity open it empty; no migration) built in PR #592 (session FORGE AXI 55). Next: BL-PIPELINE-COLUMNS (Source, Customer, Issue date and Close date on the pipeline's stage lists), then BL-ACCESS-REQUEST phases 3 and 4. Before that, BL-CREATE-UPLOAD ✅ complete (part 1, PR #589; part 2, PR #590, merged 2026-12-04). BL-EXTRACT-FIELDS (every opportunity field read from any RFP, RFI, RFQ or Sources Sought, kept with the document and filled into the review form; migration 0201, `solicitation.extracted_details`, applied automatically at deploy; live accuracy 107 of 108 fields on six sample documents) and the owner's new labels (Analyze, Review, Move to pipeline) built in PR #591 (session FORGE AXI 55). Before that, through PR #589: BL-CREATE-UPLOAD part 1 (the reading: long requirement lists read, the details kept when the requirements cannot be, form hints that cannot be taken for values), shipped (PR #589, merged 2026-12-04); part 2 (an upload on Create is stored, not read, and listed under Uploaded documents with Analyze / Add to pipeline, which reads it in the background with the ribbon, then Ready to check; migration 0200, the `solicitation_read` job kind, applied automatically at deploy) built in PR #590 (session FORGE AXI 54). Next: BL-ACCESS-REQUEST phases 3 and 4. Before that, through PR #588: BL-TRIAL-SAME-REPLY (the Request-a-trial form answers every address the same; an address at an existing customer is emailed instead), shipped (PR #588, merged 2026-12-04). BL-CREATE-UPLOAD part 1 (the reading: long requirement lists read, the details kept when the requirements cannot be, form hints that cannot be taken for values) built in PR #589; part 2 (the upload list and Analyze in the background) next. Before that, through PR #587: BL-UPLOAD-CORS (uploads on www.forgeaxi.com failed: the R2 bucket's CORS rule refused the site; fixed by the owner in Cloudflare, "upload works"; the message now names Operations → Background jobs → File storage), shipped (PR #587, merged 2026-12-04). Before that, through PR #586: BL-ACCESS-REQUEST phase 2c (reminders at 3 days, expiry at 14, the 90-day prune), shipped (PR #586, merged 2026-12-04). Before that, through PR #585: BL-ACCESS-REQUEST phase 2b part 2 (held requests for the platform admins, one owner per domain, "Request access to my company" signed in), shipped (PR #585, merged 2026-12-04); Before that, through PR #584: BL-OPP-OVERVIEW-LAYOUT, a new owner request (the opportunity Overview with the critical information on top: Opportunity details top left; Next action, Attachments and the capability matrix top right; the pursuit brief, Analyze and the questionnaire side by side under both columns), shipped (PR #583 and PR #584, merged 2026-12-04). Before that, through PR #582: BL-ACCESS-REQUEST phase 2b part 1 (the Users page's Requests tab, Approve with a role and Reject with a reason, the admins' inbox item and email, 30 requests a day per environment, and the "No account? Request access" links on sign-in and sign-up; migration 0199, the `access_request` notification kind, applied automatically at deploy), shipped (PR #582, merged 2026-12-04). Next: BL-CREATE-UPLOAD (owner, 2026-12-04), then BL-ACCESS-REQUEST phases 3 and 4, then BL-STAB-15 parts 4b to 6. Before that, through PR #581: BL-ACCESS-REQUEST phase 2a, company access requests (the public Request access form, the confirmation link and the routing by email domain; migration 0198, `access_request`, applied automatically at deploy), shipped (PR #581, merged 2026-12-04). Before that, through PR #580: BL-ACCESS-REQUEST phase 1, one environment per session (a person in more than one environment chooses one after signing in, works only there, and switches by signing in again; the session ends when they are removed from it), shipped (PR #580, merged 2026-12-04), with migration 0197 (`user.last_organization_id`). Migration 0197 applied on production, owner 2026-12-04 ("database in sync"). Before that, through PR #579: BL-PIPELINE-FLOW is complete (PRs #574 to #579). Before that, through PR #578: BL-PIPELINE-FLOW part 2a, every document attachment of an opportunity at the top of its page (a PDF or a picture opens in a new tab, any other file downloads, each open audited), shipped (PR #578); part 2b, below the attachments the Evaluate work in the owner's order (Analyze, the capability matrix, the pursuit brief, the document review, the questionnaire), built in PR #579; with it BL-PIPELINE-FLOW is complete. A new owner request, BL-PIPELINE-FUNNEL-H (the Pipeline page's funnel horizontal and slim: entered on the left with its count and full value, each stage's count and value, won on the right, the value submitted against the value entered, and selected : submitted : won), shipped (PR #577). BL-PIPELINE-FLOW part 1 (Add to pipeline lands on the Pipeline page and the find leaves Scout; each stage lists its first five opportunities with the button to the next stage and See all) shipped (PR #575); after a move the opportunity stays on the Pipeline page under its new stage, marked "Moved to Evaluate", and no-bids are under Canceled pursuit (PR #576); part 2a, every attachment at the top of the opportunity, built (above). Migration 0196 applied on production (owner, 2026-12-03, session 47). The owner's request BL-PIPELINE-FLOW was recorded in PR #574. Earlier, through PR #572 (BL-ACCESS-REQUEST's design approved by the owner with two changes: switching environments asks for the password and the second step again; a rejected person always sees the reason; and BL-SCOUT-PORTAL-LOGIN's design, approved by the owner 2026-12-03, its answers recorded in PR #573). PR #571 (BL-STAB-15 part 4a) merged; migration 0196 applied.  Migrations 0192 to 0195 applied on production (owner, 2026-12-03). BL-AI-COST is complete (PR #559). BL-STAB-15's design, `docs/design/BL-STAB-15_BACKGROUND_AI.md`, approved by the owner 2026-12-03 (PR #560); part 1, Analyze and the capability matrix Build in the background, shipped (PR #561); part 2a, the pursuit brief, Suggest answers, the document review and the questionnaire, shipped (PR #562); part 2b, the charter draft and the pipeline brief, shipped (PR #563); part 2c, the answers shown in place as plain requests, shipped (PR #564); part 3a, a proposal's Build outline, Scan now and Mine into Brain and a round's debrief in the background, shipped (PR #565); part 3b, the exports and a new proposal's outline in the background, shipped (PR #566); BL-SCOUT-REJECTED shipped (PR #567); part 3c, the Outcome tab's AI in the background, shipped (PR #568); part 3d shipped (PR #569).** Checked
against the merged pull requests and the code, not against the entries'
own wording. If the date or the sha here is old, check `git log` before
trusting a status below, and correct this section in the same PR.

### The plan

FORGE II (owner, 2026-11-01; `docs/FORGE_II_REQUIREMENTS.md`) makes the
product follow the proposal lifecycle: **Identify → Evaluate → Capture →
Plan → Develop → Deliver → Measure**. BL-NAV-LIFECYCLE builds it in
phases 0 to 9: the menu (0), one phase per stage (1 to 7), the partner
portal (8) and the pipeline's stage names (9). Beside it run four
standing tracks: **BL-STAB** (problems the owner found in testing, P0),
**BL-AIX** (the AI platform's next generation, parked behind BL-STAB),
**Scout** (finding opportunities: the BL-SCOUT-* entries) and the
**platform and quality gates** (BL-QC-*, tenancy, billing, sign-in).

### Delivered

| Track | What shipped | PRs |
|---|---|---|
| The original backlog, BL-1 to BL-23 | All of it, except the two BL-9 items under "Left" | #102 to #334 |
| Quality gates, BL-QC-* | Every gate; BL-QC-neon lacks its operator configuration | #146 to #310 |
| Tenancy and environments | BL-TENANT-AUDIT (v1 and the 2026-09 re-run), BL-TENANT-DRIFT, BL-ENV-SEP's code | #210, #211, #216, #261, #262, #266 |
| Billing and plans | BL-17 Stripe, BL-PACKAGES and add-ons, BL-AUTH-ABUSE trials, the BL-16 API | #212 to #215, #218 to #222, #317 to #326, #333, #334 |
| User feedback, BL-FB-* | All 35 items | #245 to #260, #296 to #316, #327 to #330 |
| AI platform | BL-AI-* (#257), BL-AIP remediation, BL-AIX phases 0a to 2c-1 | #269 to #295, #335 to #358 |
| BL-STAB | 1, 2, 4a, 6, 7, 9, 10 (except 10c), 11, 8a mandatory two-step sign-in, 8b email validation, 3a (the labelling rules, the Q&A, pricing and form document types, filing a batch on the server), 3b (the page: several files, a review list, one button), 16 (Find partners: the NAICS code and the years searched are the user's to change) | #359 to #396, #399, #415, #416, #439 to #448, #450; 3a: PR #515; 3b: PR #516; 16: PR #536 |
| The look | BL-UI-THEME, BL-UI-ENABLENOW, BL-UI-UNIFORM, BL-PIPE-DRILL, BL-PIPE-FUNNEL, BL-PIPE-STAGES | #272, #387, #398, #400 to #413, #417 to #420, #481, #482 |
| BL-VISION-AUTOPILOT phases 1, 3, 4, 5 | BL-CAP-MATRIX, BL-COMPANY-MODEL, BL-LESSONS-LOOP, BL-NEXT-ACTION | #421 to #437 |
| Scout | QUALITY, REACH, AMEND, ONEPAGE, INBOX phases 1 and 2, FILES, BACKFILL, FIT, LEARN, SHOWN | #455 to #462, #468, #475, #490 to #494 |
| Sign-in and identity | BL-MFA-RECOVERY, BL-MFA-ADMIN, BL-OPP-SOURCE, BL-DOMAIN-FORGEAXI phases 1 and 2 | #464, #465, #467, #472 |
| BL-NAV-LIFECYCLE phases 0 to 6 | The menu, Identify, Evaluate, Capture, Plan, Develop, Deliver (migrations 0150 to 0180) | #449, #452, #453, #463 to #510 |
| Test fixes | `tests/isolation/milestones.test.ts` no longer depends on the hour or on midnight UTC | #511 to #513 |
| BL-SCOUT-WHY | "Not for us" asks why (part 1, several reasons at once), and Scout suggests a settings change after the same reason repeats five times, with three leave-out settings (owner, 2026-12-02). The owner may still change the two choices in open decision 28 | #548, #549, #555 |
| BL-SCOUT-REJECTED | Scout's "Set aside" button reads **Reject**, and a **Rejected** tab lists every rejected find with its reasons and who rejected it, with **Add to pipeline** and **Put back** (owner, 2026-12-03). Shipped (PR #567, merged 2026-12-03) | #567 |
| BL-STAB-19 | Scout's finds as a table: headings over their columns, the notice link under the source, an Issued column, "Fit score" (owner, 2026-12-02) | #551 |
| BL-AI-COST | AI use and cost with controls (owner, 2026-12-01): use per person and cost per model, monthly limits per person and per feature, warnings to company admins at 80% and 100%, and every screen saying when a limit refused it. Longer history and CSV export were not asked for again | #556, #557, #558; part 2b: PR #559 |
| BL-STAB-18 | Scout: a find added or set aside stays in its row saying so, "Recently decided" above the finds; Getting started says a NAICS code is missing instead of "Done" (owner, 2026-12-02) | #549 |

### Left: in progress or partly shipped

| Entry | What remains | Waits on |
|---|---|---|
| BL-STAB-13 | The capability matrix against FORGE II (owner, 2026-12-01). 13a, Build no longer fails on a long answer, shipped (PR #528). 13b part 1, the names (capability matrix and required capability, not questionnaire), and the Evaluate row's Capability Matrix button building the matrix as it opens, shipped with the design `docs/design/BL-STAB-13_CAPABILITY_MATRIX.md` (PR #530). 13c, every requirement covered in passes of 40 with no limit of 20 rows, shipped (PR #531). 13d, one table with a column per partner and a Comments column, answers entered on a partner's behalf, Compare leading to the table, shipped (PR #532). 13e, Export to Excel, shipped (PR #533). **Share with partners** on the Capability page, leading to the Partners tab's Invite, shipped (PR #534; owner, 2026-12-02: "I also don't see an option to share with partners"). 13h, the owner's edits to the table (add a row by hand, a visible Edit, take an answer off, row numbers and a pop-up naming the rows missed), shipped (PR #535). 13i, a reference on every row (every section it draws on, each one a button that shows the requirement's text), shipped (PR #538). 13f + 13g, one capability matrix behind every button (the older per-document score screen retired, its buttons replaced by Open the capability matrix), shipped (PR #545). 13b part 2, the Questionnaire (questions to the agency) in its own place on the opportunity beside the agency's answers, shipped (PR #546). Every part is built | Three owner answers, each with a default in the design: an AI request per 40 requirements or one per Build; partners by link or in the table; Excel re-import |
| BL-NAV-OPP-STEPS | The opportunity's eleven tabs as a chevron of steps shown stage by stage and coloured by completion; the Evaluate row's Decide button renamed and pointed at the capability questions (owner, 2026-12-02). The proposal was approved (owner, "yes", 2026-12-02). Built (PR #542; the dots on the lifecycle chevron, PR #543). Left: the Compliance matrix step, which appears once that matrix exists (BL-COMPLIANCE-OPP) | BL-COMPLIANCE-OPP; open owner decision 23 |
| BL-EVAL-ORDER | The Evaluate list: "Expired" for "past due" and questions-to-answer first by response date, built (PR #544). Left: removing an expired opportunity two weeks after its date (owner, 2026-12-02) | Open owner decision 24: what "removed from the system" means |
| BL-EVAL-EXPIRED | An **Expired** section (owner, 2026-12-02; recorded under BL-EVAL-ORDER). Built for Identified and Evaluated (PR #553): an Expired tile on the Command Center and the Opportunities list, an Expired panel on Pipeline → Evaluate and Decide, one shared rule. Nothing deleted by it. Left: the later stages before Submitted | Open owner decision 27: every stage before Submitted, or only these two |
| BL-EVAL-AUTO | The qualification scorecard filled from the capability matrix's answers, still editable, a manual change asking why (owner, 2026-12-02). Not started | The owner's answer on how answers map to the five scores (Open owner decisions, 21) |
| BL-STAB-17 | The Partners tab, "buttons don't work" (owner, 2026-12-02): the circled items are panel headings. Nothing changed | The owner's answer: restyle the headings or leave them |
| BL-STAB-15 | AI work runs in the background (owner, 2026-12-01): while Analyze or a Build runs, a click on another link does nothing until it finishes. Each long action becomes a job, the page stays free, and a ribbon says when it is done | Design written (`docs/design/BL-STAB-15_BACKGROUND_AI.md`, PR #560); design approved by the owner 2026-12-03 with decisions A to D (PR #560); part 1, Analyze and the capability matrix Build in the background with the ribbon, shipped (PR #561); part 2a, the pursuit brief, Suggest answers, the document review and the questionnaire, shipped (PR #562); part 2b, the charter draft and the pipeline brief, shipped (PR #563); part 2c, partner search and rating, the palette, A/B Compare, Suggest graphics, Brain Suggest, loss patterns and the auto-draft poll as plain requests, shipped (PR #564, merged 2026-12-03); part 3a, Build outline, Scan now, Mine into Brain and the round debrief in the background, shipped (PR #565, merged 2026-12-03); part 3b, the PDF, Word and crosswalk exports and a new proposal's outline in the background, shipped (PR #566, merged 2026-12-03); part 3c, the Outcome tab's protest check, competitor analysis and Draft lessons in the background, shipped (PR #568, merged 2026-12-03); part 3d, the compliance pre-flight in the background and auto-map as a plain request, shipped (PR #569, merged 2026-12-03); part 4a, the Scout's Search and "Search every open notice", Getting started's first scout run and the Bid inbox's "Read the bids" in the background, shipped (PR #571, merged 2026-12-03; migration 0196 applied, owner 2026-12-03); parts 4b to 6 next, after BL-ACCESS-REQUEST phase 1 |
| BL-OPP-OVERVIEW-LAYOUT | The opportunity's Overview with the critical information on top (owner, 2026-12-04, session 49): Opportunity details top left with the AI pursuit brief under it; Attachments top right with the capability matrix under it; Next action up too, the rest ordered by what is most critical | ✅ shipped (PR #583 and PR #584, merged 2026-12-04, session FORGE AXI 51) |
| BL-ACCESS-REQUEST | People ask for access instead of waiting for an invitation (owner, 2026-12-03): company people approved by their company's admin by email domain; partner people as limited partner users approved by the customer they choose; one sign-in, one environment per session. Eight choices answered 2026-12-03. Design written and merged (`docs/design/BL-ACCESS-REQUEST.md`, PR #570, merged 2026-12-03); approved by the owner 2026-12-03 with two changes (sign in again on switching; the rejection reason always shown), recorded in PR #572 | Phase 1, one environment per session, shipped (PR #580, merged 2026-12-04; migration 0197 applied automatically at deploy); phase 2a, the Request access form, confirmation and routing, shipped (PR #581, merged 2026-12-04; migration 0198 applied automatically at deploy); phase 2b part 1, the Requests tab, approve and reject, notifications and the sign-in links, shipped (PR #582, merged 2026-12-04; migration 0199 applied automatically at deploy); 2b part 2, held requests for the platform admins, the tenant page's domain check and "Request access to my company" signed in, shipped (PR #585, merged 2026-12-04); 2c, reminders at 3 days, expiry at 14 and the 90-day prune, shipped (PR #586, merged 2026-12-04); phase 3 split in two: 3a, the Partner role, its deny-by-default gate, per-opportunity grants, Make partner user (admins; teammates ask an admin), the plan allowance and the Partner workspace list, ✅ shipped (PR #594, merged 2026-12-05; migration 0202 applied automatically at deploy); 3b, the workspace's page per opportunity (own capability questions, files "Shared with partners", own people) and the tick box on Attachments, ✅ shipped (PR #595, merged 2026-12-05; migration 0203 applied automatically at deploy); 4, partner colleague request links ("Invite a colleague"), ✅ shipped (PR #598, merged 2026-12-05; migration 0205 applied automatically at deploy); ✅ complete |
| BL-WIN-MAP | Show where the customer bids and wins, by market (Federal, State, Education, Higher-Ed, Municipalities…): the federal agencies, the states, the other buyers (owner, 2026-12-05). Seven markets, filled automatically and editable, built right after the Dashboard (owner's choices) | ✅ shipped (PR #597, merged 2026-12-05; migration 0204 applied automatically at deploy). Later: the document read also reads the buyer type and state |
| BL-DASHBOARD-VISUAL | The Dashboard more visually appealing, "something that visualizes things in a much better way"; "bar charts and pie charts, trends"; the list in columns headed Owner, Status, Value, Due, Next Step (owner, 2026-12-05) | ✅ shipped with BL-NAV-DASHBOARD (PR #596, merged 2026-12-05; no migration) |
| BL-NAV-DASHBOARD | Get rid of the Command Center, put the Dashboard at the top in its place and Pipeline first under Opportunity Management, without duplicating what other pages show (owner, 2026-12-05) | ✅ shipped (PR #596, merged 2026-12-05; no migration) |
| BL-UPLOAD-CORS | Uploads fail on the live site (owner, 2026-12-04, session 52): every file added on Create → Start from a document says "The file did not reach storage… an administrator can check Admin → Jobs → File storage", and that menu does not exist | ✅ Uploads fixed 2026-12-04: the live R2 bucket's CORS rule now lists www.forgeaxi.com and forgeaxi.com (set by the owner in Cloudflare, "upload works"); the message's path corrected to Operations → Background jobs → File storage, shipped (PR #587, merged 2026-12-04) |
| BL-CREATE-UPLOAD | Create → Start from a document (owner, 2026-12-04, session 52): no reading on upload; uploaded documents listed, each with "Analyze / Add to pipeline"; the reading survives leaving the page; and the reading itself fixed (it returned nothing for a real RFP) | ✅ complete: part 1 (PR #589) and part 2 (PR #590), merged 2026-12-04 |
| BL-EXTRACT-FIELDS | Read every field the opportunity form has from any solicitation format (owner, 2026-12-04, session 53: "This is critical") | ✅ Shipped (PR #591, merged 2026-12-04; migration 0201), with the owner's new labels: Analyze, Review, Move to pipeline |
| BL-REVIEW-PAGE | The "Information Review and Validation" page (owner, 2026-12-04, session 55): Review opens its own page, the form filled from the document with "Move to pipeline" at the top and bottom, the original document, what was read, an already-in-pipeline warning; no form on Create; an empty page for entering one by hand | ✅ shipped (PR #592, merged 2026-12-04) |
| BL-PIPELINE-COLUMNS | Source, Customer, Issue date and Close date on the pipeline's stage lists (owner, 2026-12-04, session 55): Source is the Scout portal with a link to it, "Uploaded document", or the name of the person who created it by hand | ✅ shipped (PR #593, merged 2026-12-04) |
| BL-TRIAL-SAME-REPLY | The Request-a-trial form gives the same reply to every address (owner, 2026-12-04, "Same reply always"): today an address at an existing customer is told "Your organization (*name*) is already on ForgeAXI", which reveals who the customers are; instead everyone sees the thank-you, and that person is emailed that their company is on ForgeAXI and how to request access | ✅ Shipped (PR #588, merged 2026-12-04): see the entry below |
| BL-STAB-14 | A sweep for older functionality that conflicts with the new (owner, 2026-12-01): the inventory first, for the owner to mark keep, merge or remove | The inventory, then the owner's marks |
| BL-SCOUT-SOURCES | ForgeAXI reads state, local, education and commercial procurement sites itself, with no aggregator in between (owner, 2026-12-01). Planned (PR #527): research R1 to R6, a design S1 to S10, then one PR per piece. Nothing built | The research (the owner runs it in Claude Chat from `docs/design/SCOUT_SOURCES_RESEARCH_PROMPT.md`), then the owner's approval of the design; four open questions in the entry |
| BL-STAB-12 | "Sync from SAM.gov" leaves fields empty (owner, 2026-11-30). 12a, a sync never erases what the company has and says what SAM.gov did not send, shipped (PR #523). 12b: read NAICS codes, designations and contacts from where SAM.gov really puts them | SAM.gov's documentation or one real answer for a UEI (the session's network blocks both) |
| BL-STAB-3 | 3c: the AI check for labels the rules leave weak, and saying which labels are rule-based when AI is off. Waits on one owner answer: whether that check counts against the company's monthly AI requests. (3a, the rules and the server side, is in PR #515; 3b, the page, is in PR #516.) | Nothing; the owner's decisions are recorded (2026-10-21) |
| BL-BRAND-FORGEAXI | The ForgeAXI rebrand (owner, 2026-11-26). The brand standard and the owner's logo artwork are in `docs/brand/` (PR #517). The look (Ice / Midnight colours, Inter, the logo in the product) is in PR #518. The name on every screen shipped (PR #521); emails with the logo shipped (PR #522); AI prompts, reports and PDFs shipped (PR #524); both manuals shipped (PR #525), which completes the name. Left: type sizes and labels to the standard | The vector logo (SVG), in the entry |
| BL-STAB-4b | Each amendment compared with the one before it | Nothing |
| BL-STAB-5 | Contracting officer Q&A uploaded in the format it was released | Nothing |
| BL-STAB-8c | A verified mobile phone | The number can be captured now; the text-message step waits on the owner choosing a provider |
| BL-STAB-8d | Cloudflare in front of the platform | The code side waits on nothing; moving the nameservers is an operator step |
| BL-STAB-10c | A reserve for the shared SAM.gov key | What the quota logs show |
| BL-NAV-LIFECYCLE phase 7 | Measure: R-1 to R-3 | A design document for the owner's review; none exists (`docs/design/PHASE_7_AUTHORING_TEMPLATES_OUTPUT.md` is an older, different "Phase 7") |
| BL-NAV-LIFECYCLE phase 8 | The partner portal: partner accounts, C-8 to C-10, P-6, D-4 for outside reviewers | A design document; none exists |
| BL-NAV-LIFECYCLE phase 9 | Pipeline stages renamed to the lifecycle's stages (L-1). FORGE II and this phase speak of seven; BL-NAV-DECIDE (PR #537) made the lifecycle eight (Decide, between Evaluate and Capture), and Evaluate and Decide share the stored stages Identified and Evaluated, so the renaming needs the owner's word on what those two stored stages are called | Phases 7 and 8 |
| BL-NAV-DECIDE | The Decide step, and a justification for a decision made before the earlier steps are complete, shipped (PR #537). Left: the compliance matrix as a step before the decision (BL-COMPLIANCE-OPP) | BL-COMPLIANCE-OPP |
| BL-COMPLIANCE-OPP | A compliance matrix on the opportunity, before Go/No-Go (owner, 2026-12-02). Designed, not built: `docs/design/BL-COMPLIANCE-OPP.md` | The owner's approval of the design and answers to its six questions (§5); then three PRs |
| BL-VISION-AUTOPILOT phase 2 | Sources beyond SAM.gov and email; keywords FORGE adopts by itself | The owner, through BL-SCOUT-PORTALS |
| BL-SCOUT-INBOX phases 3 and 4 | The company's own domain; dedicated portal readers | 3: nothing. 4: the owner naming the portals and supplying sample alerts |
| BL-9 Slice 2c | The collaboration server deployed and the flag turned on for a pilot company | Operator; the engineering is complete |
| FORGE II rows not yet ✅ | I-6, L-1, L-3, E-12, E-14, C-2, C-11, P-6, D-4, D-6, R-1 to R-3 (🟡); D-8 (⚠️) | See each row in `docs/FORGE_II_REQUIREMENTS.md` |

### Left: planned and not started

| Entry | What it is | Waits on |
|---|---|---|
| BL-PLATFORM-MAP | One document of what the platform does today and how it is put together: every function by lifecycle stage, its data, the AI and outside services it uses and what they cost, the background jobs, how companies are kept apart (owner, 2026-12-02). Approved; documentation only | Written, parts 1 to 3 (PR #550, #552, #554): the platform, its data, its jobs, AI, outside services, the gates, every function, and 110 overlaps and gaps in section 8. None of the 110 is acted on: they wait for the owner to rank |
| BL-SCOUT-ALIGN | Scout asks the company what it pursues (a pursuit profile) and reads a notice's attachments, so a find is tied to the business and not to a code, a set-aside or one keyword (owner, 2026-12-02). Nothing built | The owner's choice of what the profile asks, and whether Scout reads attachments before a find is added (a cost) |
| BL-PIPELINE-FLOW | A find added from Scout leaves Scout and lands on the Pipeline page; beside the funnel each stage lists its first 5 opportunities with a button to the next stage (Identified: Move to Evaluate) and See all; the Evaluate tab shows every attachment at the top, then Analyze, the capability matrix, the pursuit brief, the document review and the questionnaire (owner, 2026-12-03) | Part 1 shipped (PR #575); a moved opportunity is marked "Moved to Evaluate" under its new stage, and a Canceled pursuit heading, shipped (PR #576); part 2a, the attachments at the top of the opportunity, shipped (PR #578); part 2b, the Evaluate work below them in the owner's order, shipped (PR #579). ✅ Complete (PRs #574 to #579) |
| BL-PIPELINE-FUNNEL-H | The Pipeline page's funnel horizontal and slim: entered (count and full value) on the left, each stage's count and value, won on the right; the value submitted against the value entered; selected : submitted : won (owner, 2026-12-03) | Shipped (PR #577) |
| BL-SCOUT-PORTAL-LOGIN | ForgeAXI signs in to the procurement portals a company holds accounts on (state, OSDBU, local, university, any portal URL) with the username and password a company admin saves under Settings, and reads their opportunities into Scout (owner, 2026-12-03). Part of BL-SCOUT-SOURCES; four decisions answered 2026-12-03 | Design approved 2026-12-03 (`docs/design/BL-SCOUT-PORTAL-LOGIN.md`, PR #572): any portal an admin adds; portals per plan, extra as a priced add-on. Built after BL-ACCESS-REQUEST and BL-STAB-15 parts 4b to 6; the owner sets each plan's allowance and the add-on price |
| BL-FILE-ACCESS | A **Team lead** role; a proposal writer's "Shared with partners" waits for a team lead's approval; files such as pricing protected from everyone not authorised (owner, 2026-12-05, answering audit question C-13) | Recorded in PR #600; a design with the owner's choices next (who is a team lead, which files are protected and who authorises them, whether protection covers the team as well as partners) |
| BL-SCOUT-GWAC (I-7) | Task orders from the contract vehicles a company holds | The owner: which vehicles first, API or email, how a company records its vehicles |
| FORGE II C-8, C-9, C-10 | Agreements, templates and e-signature with partners | Phase 8 |
| FORGE II S-5 | Submission to a portal by FORGE | The owner recorded it for later |
| FORGE II M-7 to M-11 | Five menu items | The owner has not placed them |

### Left: parked, or waiting on the owner or an operator

| Entry | What it is | Waits on |
|---|---|---|
| BL-AIX 2c-2 onward | Section L/M verdicts, learning from a company's corrections, structured Section C, the crosswalk, phases 3 to 6 | Owner, 2026-10-08: stabilization first |
| BL-16 API Slice 2c | Outbound webhooks | Owner, 2026-10-04: parked |
| BL-SCOUT-PORTALS | Nothing: the aggregator connectors are dropped (owner, 2026-12-01) and the work moved to BL-SCOUT-SOURCES. BL-SCOUT-INBOX phases 3 and 4 stay under their own entry | — |
| BL-9 Slice 6 | GovCloud | The move to AWS and a federal or CUI customer (2026-10-04) |
| BL-17 Slice 5 | Enterprise wire invoices: built, paused | Launch readiness (2026-06-20) |
| BL-ENV-SEP | Separate production and staging | Operator: `docs/ENVIRONMENTS.md` §10, steps 1 to 9 |
| BL-QC-neon | A database branch per PR | Operator: `NEON_API_KEY`, `NEON_PROJECT_ID` |
| BL-DOMAIN-FORGEAXI phase 3 | support@ and sales@ addresses on forgeaxi.com | The owner naming the addresses |
| BL-TENANT-AUDIT | The quarterly re-run | 2026-12 re-run part 1 (`docs/audits/10-multi-tenant-firewall-2026-12.md`: PASS, 0 P0/P1; the nine P2s, mostly partner users treated as the team, fixed) shipped (PR #600); part 2a (cron secret, error messages, token race, reset limits) shipped (PR #601); part 2a-2 (storage keys, invite and review-link tokens; migration 0206) shipped (PR #602); part 2b-1 (joins check the joined table's organization; checker rule F) shipped (PR #603); part 2b-2 (the read rule G, AI limits after the ownership check, L-1, L-2, L-5, L-6, L-105) shipped (PR #604); part 2c-1 (C-9, C-10, C-16, C-17) shipped (PR #605); part 2c-2 (the staff audit log, C-14, C-15; migration 0207) shipped (PR #606); part 2c-3 (C-11 grants by account, T-4 checker) shipped (PR #607); part 2d (S-1) designed (`docs/design/BL-TENANT-AUDIT_PART2D_S1.md`, PR #608, merged); part 2d-1 (the opportunity children; migration 0208) built in PR for `claude/tenant-audit-2d1`; 2d-2 to 2d-4 next |
| BL-21 | Help content refresh | Rolling; the queue is empty |

### Open owner decisions

Asked and not answered. A merge is not an answer.

1. **The receipt upload:** also inside the Record submission form, or is
   "Attach a receipt" afterwards enough?
2. **Four choices made in phase 6c and never commented on:** every reply,
   out-of-office notices included, emails up to three people; File as a
   document is open to any member; each reply that is not automatic
   spends one monthly AI request; replies filed before #508 keep their
   header-only label.
3. **The Delivered list's reply count:** keep "since your last message",
   or build per-person read tracking (a new table, its own PR)?
4. **What comes next:** answered (owner, 2026-11-21: "BL-STAB first").
   See "Next" below.
5. **Phase 5d:** is the computed style note enough, or is a summary
   written by the model wanted as well?
6. **BL-STAB-8c:** which text-message provider.
7. **BL-SCOUT-GWAC:** which vehicles first. (BL-SCOUT-PORTALS'
   connectors were dropped, owner, 2026-12-01; BL-SCOUT-SOURCES has
   its own four questions.)
8. **BL-AIX (2026-10-04):** CUI or ITAR companies within twelve months;
   logging prompts and responses with consent; a provider key for an
   accuracy job in CI.
9. **The Navy ServiceNow matrix (N5523627Q0003), "24 of 54 requirements
   are covered":** a screenshot of the list under "Show them" (asked
   2026-12-02). The cause is not confirmed.
10. **The Partners tab, "buttons don't work" (BL-STAB-17):** the circled
    items are panel headings; restyle them so they do not look like
    buttons?
11. **Capability matrix:** should the Yes / Partial / No buttons and the
    answer text be two columns?
12. **Capability matrix:** should a partner be invited from the
    Capability page itself, not only from the Partners tab?
13. **Capability matrix:** does the pop-up naming the rows missed belong
    on Save report?
14. **Capability matrix:** an AI request per 40 requirements (shipped)
    or one per Build?
15. **Capability matrix:** re-import of a filled Excel workbook?
16. **Order:** does BL-AI-COST come before BL-STAB-15?
17. **Logo:** SVG masters of the artwork (BL-BRAND-FORGEAXI).
18. **A separate database for previews** (see "Owner and operator steps
    outstanding").
19. **BL-STAB-3c:** when.
20. **BL-COMPLIANCE-OPP:** the design's six questions
    (`docs/design/BL-COMPLIANCE-OPP.md` §5). The owner answered "2-B"
    (2026-12-02) to a question that had two parts (how the list is
    built; what the old proposal screen is called), then, the same
    day: "I need separate screens, but AI runs once and populates
    both". Recorded in the design (§5a): the screens stay separate and
    the build uses AI, run once. Still to confirm: which two screens
    "both" means, and whether the two keep the same name. **Answered
    (owner, 2026-12-02, in session 33): "AI runs and populates both
    the Capability and Compliance Matrix."** So one AI run builds the
    opportunity's capability matrix and its compliance matrix
    together. The design (§2.2, §4, §5a) is to be updated before any
    code; its questions 3 to 6 and the name of the proposal's existing
    Compliance screen are still open.
30. **BL-ACCESS-REQUEST, partner users on each plan:** asked 2026-12-04
    (session 57); the owner answered with a message instead. Started at
    the recommended "same as team seats": Bronze 5, Silver 15, Gold 50,
    Platinum 100, Custom 0 until a super admin sets it. Changeable on the
    plan screen without a release.
29. **BL-SCOUT-WHY part 2, what a suggestion can change:**
    answered by the owner 2026-12-02 (session 37): add the three
    "leave out" settings to Scout (NAICS codes, agencies, set-asides
    we do not qualify for), and suggest after **5** repeats. Built in
    PR #555.
28. **BL-SCOUT-WHY, two choices made in PR #548:** "Not enough time
    to respond" counts as "a good fit, but not now" (in a find's
    favour), and "Other pursuits come first right now" was added to
    that group. Told to the owner 2026-12-02; to change if wrong.
27. **BL-EVAL-EXPIRED, which stages the Expired section covers:**
    built for Identified and Evaluated (PR #553); still open for the
    later stages:
    every stage before Submitted (recommended: a missed date is a
    missed date at any of them, each stays reachable under Expired; a
    proposal still being written also leaves its stage list until the
    date is corrected), or only Identified and Evaluated (later stages
    keep "past due" in place). Taken as decided unless the owner says
    otherwise: expired from the day after the response date; it
    returns by itself when the date moves; nothing is deleted. Asked
    2026-12-02.
26. **BL-SCOUT-ALIGN:** which questions the pursuit profile asks the
    company (session 33 proposed a list, 2026-12-02), and whether Scout
    reads a notice's attachments for its best finds before anyone adds
    them (downloads from SAM.gov and a longer AI review per find: a
    cost to be sized in the design), or only lists and links them.
    Owner, 2026-12-02: "We need to have some kind of company profile
    questionnaire for Scout to determine the best opportunities as a
    starting point that can be enhanced with more searches and
    feedback on those searched opportunities." Taken as decided: the
    profile questionnaire is wanted, and it is a starting point that
    the "Not for us" reasons and later searches refine. Not answered:
    the list of questions as proposed, and the attachments (list
    only, or read).
    Asked 2026-12-02.
25. **BL-SCOUT-WHY, the reasons for "Not for us":** the owner's
    answer of 2026-12-02 ("1- required, 2 suggest, 3 list") reached
    session 33 through session 32, not from the owner directly. Taken
    as decided: a reason is required; after repeats Scout suggests a
    settings change and never makes it by itself. To confirm: that
    "3 list" means the proposed list of reasons unchanged (see the
    entry). Asked 2026-12-02. **Confirmed (owner, 2026-12-02, in
    session 33), with an addition:** see the entry. Approved to build.
24. **BL-EVAL-ORDER, expired opportunities "removed from the system
    after 2 weeks":** what removed means. Close it automatically as No
    bid with the reason "Expired" (it leaves Evaluate, stays under
    Measure with its documents, analysis and matrix, and can be
    reopened), or delete it for good (its documents and the AI work
    paid for go with it, and it cannot be brought back). Also: counted
    from the response date; only opportunities still at Evaluate or
    Decide, or at every open stage. Asked 2026-12-02. Recommended:
    close as No bid, Evaluate and Decide only. **Answered (owner,
    2026-12-02, in session 33): "removed means deleted from the
    system, as we don't want to have unnecessary storage used with
    things that have no value."** So: deleted for good, two weeks
    after the response date. Still to confirm before anything is
    built, because it cannot be undone (asked the same day): that it
    applies only to opportunities still at Evaluate or Decide with no
    decision recorded (never to one that was decided, has a proposal,
    or was won, lost or no-bid); and that the row shows the date it
    will be deleted, with a **Keep** button, for the two weeks before.
    Seven of the owner's nine Evaluate rows were already expired on
    2026-12-02.
23. **BL-NAV-OPP-STEPS, deciding early:** since PR #542 nothing on
    screen leads to the Decision before every capability row has an
    answer (the owner's approved rule: Decide shows only then). The
    early decision with a written justification (BL-NAV-DECIDE) still
    works by the page's address. To decide: leave it so, or add a
    small "Decide early" link on the Evaluate row. Asked 2026-12-02.
    Owner, 2026-12-02: "Don't understand what you are asking: 'decide
    early'". Explained again in plain words the same day; no answer
    yet, so it stays as it is.
22. **BL-NAV-DECIDE, the empty Decide page:** answered (owner,
    2026-12-02: "1 - A"): keep the rule. An opportunity is listed under
    Decide only when every row of its matrix has an answer.
21. **BL-EVAL-AUTO:** how the capability matrix's answers set each of
    the five scores (Financial attractiveness has no plain source in
    the matrix), and whether "the customer's authorized person" means
    the company's own user who answers the matrix. Partly answered
    (owner, 2026-12-02: "3 - C"): all five scores are set from the
    matrix. How each is calculated is still to be agreed: a proposal
    was put to the owner the same day.

### The owner's requests log: what an audit of 2026-12-02 added

The owner (2026-12-02): "Everything I have been asking across sessions
must also be added to the backlog… every single thing." Sessions FORGE
AXI 1 to 31 were read on 2026-12-02: 150 messages typed by the owner,
50 distinct asks, complaints or decisions. 32 were recorded already;
the 18 below were missing or partly recorded, and are recorded here or
in the entry named. **Not read:** the first minute of sessions 3, 4, 5,
6, 7, 11, 12, 14, 17, 19, 20, 23, 25 and 27; screenshots; sessions not
titled "FORGE AXI n" (among them the one that shipped PRs #504 to
#510). From 2026-12-02 on, rule 6 of "How to keep this current" keeps
the log complete as it goes.

| Date (session) | The owner's words | What it was | Where it stands |
|---|---|---|---|
| 2026-11-07 (1) | "establish a mandatory rule to continuously assess the session … token liability"; "add to the rule to automatically start a new session" | A standing process rule | Done: `AGENTS.md`, "Session token discipline (mandatory)" |
| 2026-11-07 (2) | "why are we moving base, why not committing to the same base" | A complaint about a PR's base branch being changed | Process since: every branch starts from `main` and every PR targets `main` |
| 2026-11-08 (3) | "I need to have a comprehensive backlog and sprint plan, so that we know what is developed and what is left"; "Start Sprint 1" | A backlog that shows delivered and left, and a sprint plan | Partly: "State of the backlog" shows delivered and left; the first sprint's work shipped as BL-UI-UNIFORM (PRs #481, #482). **No sprint plan exists**: the work is ordered under "Next", not in sprints |
| 2026-11-08 (5) | "I need to establish a session naming rule: … FORGE AXI<session #>" | Every session is titled "FORGE AXI n" | Followed in every handoff; written into `AGENTS.md` by PR #540 |
| 2026-11-08, 11-09 (2, 6) | "error going to site"; "google says this"; "here is report"; "done all of that" | forgeaxi.com would not open (a TLS handshake failure; security vendors flagging the new domain); the owner filed the vendors' reviews | The owner's step, done by the owner. Not in BL-DOMAIN-FORGEAXI before now |
| 2026-11-09 (8) | "why can't you start FORGE AXI 9 … you have been doing it" | A session could not start its successor | The rule (2026-11-07) says a session starts the next one itself; when the tool refuses, the handoff is written to a file and sent to the owner |
| 2026-11-11 to 11-16 (13, 16) | "can we lock it up so that every session we don't have to do it" | A permanent permission to attach the repository, so no session has to ask | **Open.** It is a setting of the cloud environment, not of this repository; not done from here |
| 2026-11-16 (16) | "how much did Claude search cost us? Research should not be limited to .gov; tenants should be given the option … budget … by the tenant … credit card … some tokens with the subscription" | Research beyond .gov, a budget each company sets, search packs by card, some searches with the plan | Built and recorded (BL-NAV-LIFECYCLE phase 5b). **Not answered in the backlog:** what web search had cost up to that day |
| 2026-11-17 (18) | "forge repo is named to FORGEAXI" | The repository was renamed | Done by the owner: `SYSUSA-INC/FORGEAXI` |
| 2026-11-17 (23) | "i need more explanation of your questions, what do they entail" | Open questions must be explained in plain terms | A standing rule; written into `AGENTS.md` by PR #540. Said again on 2026-12-02 ("don't understand the question; can you explain") |
| 2026-11-26 (25) | "come to $0 free plan if not … move away from Neon to a cheaper solution"; "so it is your problem … i am paying the price" | The database bill: the free plan, or a cheaper database | The free plan, the 823 branches and the cause are recorded under "Owner and operator steps outstanding". The cheaper-database fallback was not looked into; the owner said later "Don't worry about Neon Database, all taken care of" |
| 2026-12-01 (27) | "I don't see the branding being implemented" | A complaint after the rebrand PRs | The look and the name had shipped (PRs #518, #521); the page seen was from before the deploy. Recorded under BL-BRAND-FORGEAXI only as shipped work until now |
| 2026-12-02 (29) | "The current capability matrix layout is confusing; can we change it to a simple table with a Question Section and an Answer Section, each with YES, PARTIAL, and NO" | The matrix as one simple table | Shipped as BL-STAB-13d (PR #532). Still open: whether the buttons and the answer text become two columns (Open owner decisions, 11) |
| 2026-12-02 (30) | "this screen should remain editable, but it should be automatically updated…" | The scorecard fills from the capability matrix | BL-EVAL-AUTO |
| 2026-12-02 (30) | "For all pop-ups we have mentioned, now or in the future, the data should be captured in the audit log…" | A standing rule | BL-AUDIT-POPUPS; `docs/ENGINEERING_STANDARDS.md` §2 |
| 2026-12-02 (31) | "Everything I have been asking across sessions must also be added to the backlog…" | A standing rule | Rule 6 of "How to keep this current"; `AGENTS.md` convention 13 |
| 2026-12-02 (31) | "You added Decide, but there is nothing under it…" | The empty Decide page | BL-NAV-DECIDE, follow-up; Open owner decisions, 22 |
| 2026-12-03 (44) | "migration 0192 and 0193 applied" | The owner synced the part 3a and 3b migrations on production | Done |
| 2026-12-03 (44) | "0194 and 0195 applied" | The owner synced the part 3c and 3d migrations on production | Done |
| 2026-12-03 (44) | "merged" (PR #568, confirmed on GitHub) | BL-STAB-15 part 3c merged | Shipped (PR #568) |
| 2026-12-03 (44) | "currently, users are added by invitation only. What if additional company users want access and submit a request online, or a partner has additional users who request access?…" | Access requests: company people by email domain, partner people by the environment they choose, one person in several environments kept apart | BL-ACCESS-REQUEST; the four choices answered the same day; the design is next |
| 2026-12-03 (44) | "please make sure everything is documented in the backlog as we have a rule in place for that" | Restated the standing rule (convention 13) | This row, and BL-ACCESS-REQUEST, recorded in PR #569 |
| 2026-12-03 (44) | "can you accewss this portal and download opportunities https://mvendor.cgieva.com/Vendor/public/AllOpportunities.jsp" | A one-time read of Virginia's eVA vendor portal | Run by a helper session from session 44, which gives the owner the result; a recurring Scout source for eVA is BL-SCOUT-SOURCES' own work. Recorded in PR #570 |
| 2026-12-03 (44) | "2 or 3" (relayed by session 44) | The eVA portal forbids automated reading (robots.txt); the owner chose asking the portal's owner for permission (2) or an official public listing (3) | Session 44 drafts the permission request; a helper checks eva.virginia.gov and data.virginia.gov. BL-SCOUT-SOURCES. Recorded in PR #570 |
| 2026-12-03 (44) | "merged" (PR #569, confirmed on GitHub) | BL-STAB-15 part 3d merged | Shipped (PR #569) |
| 2026-12-03 (45) | Four multiple-choice answers on access requests: "Same reply always", "Link from a teammate", "Keep both", "Remind, then expire" | BL-ACCESS-REQUEST decisions 5 to 8 | Recorded in the entry; the design written in PR #570 |
| 2026-12-03 (45) | merged (PR #570, confirmed on GitHub) | BL-ACCESS-REQUEST's design merged (not an approval) | Merged (PR #570) |
| 2026-12-03 (44) | "EVA doesn't have an API, but we do have usernames and passwords for many of these sites. Can we add functionality to our ForgeAXI where, under the customer's settings page, the customer admin has the ability to add different state-level portals, OSDBU sites, Local Portals, University Portals, or any procurement portal URLs and their associated username and passwords for these portals, and ForgeAXI can log in to extract the data?" (relayed to session 46 by sessions 44 and 45) | Portal sign-ins: BL-SCOUT-PORTAL-LOGIN, under BL-SCOUT-SOURCES; four decisions answered (customer confirms; built readers + AI; ask a person for codes; after access requests) | Recorded in PR #571; design next |
| 2026-12-03 (46) | "Approve with changes" (asked: approve the access-request design as written, with changes, or not yet) | BL-ACCESS-REQUEST design approval | Asked the changes as choices (next rows) |
| 2026-12-03 (46) | "Still waiting on you: which changes you want to the access-request design - what do you need, i thought we had a process to ask questions" | The session asked an open question instead of multiple choice (convention 15) | Asked as four choices at once; recorded |
| 2026-12-03 (46) | "merged" (PR #573, confirmed on GitHub) | The portal sign-in design's approval merged | Merged (PR #573) |
| 2026-12-03 (46) | Two annotated screenshots (Scout's Finds with Add to pipeline and Not for us highlighted; the Pipeline page's funnel with a list beside each stage): "few layout changes are going to be happening along the way. When on the Scout page, we click on "Add to Pipeline"; I think it should move to the pipeline page we have dedicated for pipeline, as it makes it less confusing and people know where anything that is moved to pipeline is. Keeping the image on the left, we can have the opportunities on the right as a list, with a button. When I have a yellow-highlighted box, it has a button, "Move to Evaluate." Once a person clicks "Move to Evaluate," it should move to the Evaluate tab where we can have the Analyze, Capability Matrix," | BL-PIPELINE-FLOW | Recorded in PR #574; asked the rest as choices (next row) |
| 2026-12-03 (46) | "Move to the Pipeline page as I have requested; anything that has been added to the pipeline should be moved to the Pipeline page and should not be on the Scout Page anymore"; "Next step on every stage"; "First 5, then 'See all'"; Evaluate: "We need to ensure that, on the Evaluate page, all document attachments downloaded as part of the opportunity or added to it are available at the top of the page, so a person can open and review them as needed to compare information and provide additional feedback." with Pursuit brief, Document review, Questionnaire | BL-PIPELINE-FLOW decisions 1 to 4 | Recorded; built first in session 47 |
| 2026-12-03 (46) | merged (PR #572, confirmed on GitHub) | The access-request approval and the portal sign-in design merged | Merged (PR #572) |
| 2026-12-03 (46) | Portal sign-ins: "I thought we were making this part of the admin settings where an admin can input credentials and URL for portals…"; "This should be based on their plan; each plan should have some allowance. The super admin should also be able to edit each plan and add additional portals if the customer wants more (for a price that we can determine)."; "Any company admin"; "Approve" | BL-SCOUT-PORTAL-LOGIN decisions 5 to 8: any portal an admin adds; portals per plan plus a priced add-on; any admin types a code; design approved | Design updated in PR #573; the per-plan allowances and the add-on price are the owner's to set |
| 2026-12-03 (46) | "571 merged" (PR #571, confirmed on GitHub) | BL-STAB-15 part 4a merged; migration 0196 to apply | Shipped (PR #571) |
| 2026-12-03 (46) | "Sign in again"; "Always shown"; "No AI at first"; "As designed"; then "Approved with these" | BL-ACCESS-REQUEST decisions 9 to 13: switching asks for the password and second step again; a rejected person always sees the reason; partners get no AI at first; phases as designed; approved | Design updated in PR #572; phase 1 next |
| 2026-12-03 (46) | merged (PR #574, confirmed on GitHub) | BL-PIPELINE-FLOW recorded | Merged (PR #574) |
| 2026-12-03 (47) | "Yes, it's applied" (asked: has the database update that came with PR #571 been applied to production) | Migration 0196 applied on production | Recorded under "Owner and operator steps outstanding" |
| 2026-12-03 (47) | merged (PR #575, confirmed on GitHub) | BL-PIPELINE-FLOW part 1 merged | Shipped (PR #575) |
| 2026-12-03 (47) | With a screenshot of Pipeline → Evaluate: "When the opportunity is moved from Pipeline to Evaluate, it lands on the Evaluate page when one can click on the opportunity as we do today to go in depth in the opportunity." | BL-PIPELINE-FLOW decision 5 | Read first as opening Pipeline → Evaluate; refined by decision 6 (next rows) in PR #576 |
| 2026-12-03 (47) | "So the process is Scout --> Pipeline --> Evaluate" | BL-PIPELINE-FLOW: the owner's statement of the flow (Scout's Add to pipeline → the Pipeline page → Move to Evaluate → Pipeline → Evaluate, where the opportunity opens) | Confirmed in chat: built that way by PRs #575 and #576 |
| 2026-12-03 (47) | "When you move an opportunity from Pipeline to Evaluate, the opportunity label shows "Moved to Evaluate" but stays listed in the pipeline, as it is still part of the pipeline"; then, asked as choices: "Shows under the phase where the opportunity is, as the opportunity moves between phases. If it is dropped at a later stage, we may have to create another heading only on the pipeline page "Canceled Pursuit."" and "The pipeline page should link to the opportunity, whatever stage it is in: Evaluate, Decide, Qualified, Capture, Developed, Submitted, Closed - Won" | BL-PIPELINE-FLOW decision 6: stay on the Pipeline page, the row under its current stage marked Moved to Evaluate, a Canceled pursuit heading for no-bids | Built in PR #576 |
| 2026-12-03 (47) | "576 merged" (PR #576, confirmed on GitHub) | Moved to Evaluate and Canceled pursuit merged | Shipped (PR #576) |
| 2026-12-03 (47) | With a reference "Horizontal Funnel" slide and an annotated screenshot of the Pipeline page: "Can we change the funnel to a horizontal layout, as shown in the image I provided at the top of the page? Slim and nice-looking as a visual dashboard centered on the page and doesn't consume too much real estate on the page. I would like the funnel to show the number of opportunities that entered the funnel on the Left, demonstrating the total number of actual opportunities in the pipeline. We also need to update the number of opportunities at each stage of the funnel as they move through the funnel. As we develop the opportunity and add dollar value to the opportunity, we need the funnel update itself to show the total value of the pipeline on the left and the value of the opportunities in the pipeline at each stage, and finally the value of what was submitted to give us a ratio between start and actual delivery; then once we win, we update the platform and it then also gives us a win ratio between how many were selected, how many were submitted, and how many were actually won." | BL-PIPELINE-FUNNEL-H (new) | Asked two choices (next row); built in PR #577 |
| 2026-12-03 (47) | "Full value (Recommended)"; "Reached Qualified (Recommended)" (asked: which dollar value the funnel shows; what counts as selected) | BL-PIPELINE-FUNNEL-H decisions 1 and 2 | Built that way |
| 2026-12-03 (47) | merged (PR #577, confirmed on GitHub) | BL-PIPELINE-FUNNEL-H | Shipped (PR #577) |
| 2026-12-03 (48) | (none new; session 48 took up BL-PIPELINE-FLOW part 2 with the defaults told to the owner in session 47: attachments at the top of the opportunity's page, PDFs and pictures open in a new tab, files only inside an emailed bid later) | BL-PIPELINE-FLOW part 2a | Built in PR #578 |
| 2026-12-04 (48) | "Link to pr 578" | PR #578's link | Given in chat |
| 2026-12-04 (48) | "Always provide link to pr" | Process rule: every message that names a pull request gives its link (https://github.com/SYSUSA-INC/FORGEAXI/pull/N) | Followed from session 48; to be carried in every session handoff |
| 2026-12-04 (48) | merged (PR #578, confirmed on GitHub) | BL-PIPELINE-FLOW part 2a | Shipped (PR #578); part 2b built in PR #579 |
| 2026-12-04 (48) | merged (PR #579, confirmed on GitHub) | BL-PIPELINE-FLOW part 2b; BL-PIPELINE-FLOW complete | Shipped (PR #579) |
| 2026-12-04 (49) | (none new; session 49 took up BL-ACCESS-REQUEST phase 1 as approved 2026-12-03 with decision 9, "Sign in again") | BL-ACCESS-REQUEST phase 1 | Built in PR #580 |
| 2026-12-04 (49) | merged (PR #580, confirmed on GitHub) | BL-ACCESS-REQUEST phase 1 | Shipped (PR #580) |
| 2026-12-04 (49) | "database in sync" (typed in session 49 after PR #580 merged; relayed to session 50) | Migration 0197 on production | Applied on production (owner, 2026-12-04); recorded in PR #581 |
| 2026-12-04 (49) | "Need changes to this page. Opportunity details: move it up to where the orange bar is, between the orange lines. Attachments section moves to where the yellow highlight is, between the yellow lines. Capability Matrix: Pink goes under the Attachment Section. AI Pursuit brief moves below Opportunity details. I want the critical information on top, easily visible to the eye, and then the underlying information" (typed in session 49 with a marked-up screenshot; relayed by session 49 via session 50) | The opportunity's Overview layout | BL-OPP-OVERVIEW-LAYOUT; built in PR #583 (session 51) |
| 2026-12-04 (49) | "i think you can put next action also up, arrange the rest with teh critical information on top" (relayed by session 49) | BL-OPP-OVERVIEW-LAYOUT | Decision: Next action at the top of the right column, the rest ordered by how critical; built in the same PR |
| 2026-12-04 (49) | "ok, lets see how it looks" (relayed by session 49) | BL-OPP-OVERVIEW-LAYOUT | Screenshots (wide and phone) sent with the PR link (session 51) |
| 2026-12-04 (51) | "This is good; the only change I will suggest is that the bottom 3 boxes be AI Pursuit Brief, Analyze, and Questionnaire. I suggest making them horizontal" (with the screenshot marked in purple) | BL-OPP-OVERVIEW-LAYOUT | Built in PR #584 (PR #583 had merged): the three side by side under both columns |
| 2026-12-04 (51) | merged (PR #583, confirmed on GitHub) | BL-OPP-OVERVIEW-LAYOUT | Shipped (PR #583) |
| 2026-12-04 (50) | "Doesn't the database get automatically updated" (asked: has migration 0197 been applied on production?) | Migration 0197 on production | Answered in chat: yes, the app applies every pending non-destructive migration itself at its first start after a deploy (unless auto-apply is switched off); 0197 only adds a column, so it was applied when PR #580 deployed; Admin → Migrations shows it. Recorded in PR #581 |
| 2026-12-04 (50) | "Same reply always (Recommended)" (asked: the trial form tells anyone typing an address at an existing customer that the company is on ForgeAXI; follow the access form's same-reply rule?) | The Request-a-trial form | BL-TRIAL-SAME-REPLY, recorded in PR #581; built after BL-ACCESS-REQUEST phase 2b |
| 2026-12-04 (50) | merged (PR #581, confirmed on GitHub) | BL-ACCESS-REQUEST phase 2a | Shipped (PR #581); migration 0198 applied automatically at deploy |
| 2026-12-04 (51) | (none new; session 51 took up BL-ACCESS-REQUEST phase 2b as designed and approved 2026-12-03, decision 10 "Always shown") | BL-ACCESS-REQUEST phase 2b part 1 | Built in PR #582 |
| 2026-12-04 (51) | merged (PR #582, confirmed on GitHub) | BL-ACCESS-REQUEST phase 2b part 1 | Shipped (PR #582); migration 0199 applied automatically at deploy |
| 2026-12-04 (51) | "Where si the section where we are supposed to add portal url, username and password to get opportunity data, what section is it under" | BL-SCOUT-PORTAL-LOGIN | Answered in chat: not built yet; the approved design puts it under **Settings → Portals**, a new tab beside Integrations for company admins; phase 1 is queued after BL-ACCESS-REQUEST and BL-STAB-15 parts 4b to 6 |
| 2026-12-04 (51) | merged (PR #584, confirmed on GitHub) | BL-OPP-OVERVIEW-LAYOUT | Shipped (PR #583 and PR #584) |
| 2026-12-04 (52) | (none new; session 52 took up BL-ACCESS-REQUEST phase 2b part 2 as designed and approved 2026-12-03) | BL-ACCESS-REQUEST phase 2b part 2 | Built in PR #585 |
| 2026-12-04 (52) | "585 merged" | BL-ACCESS-REQUEST phase 2b part 2 | Confirmed on GitHub; shipped (PR #585) |
| 2026-12-04 (52) | (none new; session 52 took up BL-ACCESS-REQUEST phase 2c as designed, decision 8 "Remind, then expire") | BL-ACCESS-REQUEST phase 2c | Built in PR #586 |
| 2026-12-04 (52) | "When I am trying to create a new opportunity manually and add documents, I get errors on all documents when trying to upload … First why are we getting errors? Second, I don't see any menu item Admin → Jobs → File storage on our menu" (with a screenshot) | Uploads on the live site; the message's menu path | BL-UPLOAD-CORS: answered (the R2 CORS rule must list www.forgeaxi.com; operator step recorded); the path corrected in PR #587 |
| 2026-12-04 (52) | "www.forgeaxi.com"; "Never tried before" (asked: which address, and had uploads ever worked there) | BL-UPLOAD-CORS | The live bucket's CORS rule, not the network |
| 2026-12-04 (52) | "can you please provide detailed instructions, as i dont see R2"; a screenshot of Check storage (CORS 403, origin not in AllowedOrigins); "R2_ACCOUNT_ID - is a secret and I can't see it"; "done"; "upload works" | BL-UPLOAD-CORS | Step-by-step instructions given in chat (the account ID and bucket read from the upload address); the owner set the CORS rule; uploads work |
| 2026-12-04 (52) | merged (PR #587, GitHub event) | BL-UPLOAD-CORS | Shipped (PR #587) |
| 2026-12-04 (52) | (none new; session 52 took up BL-TRIAL-SAME-REPLY as decided 2026-12-04, "Same reply always") | BL-TRIAL-SAME-REPLY | Built in PR #588 |
| 2026-12-04 (52) | "when I create this manual opportunity and upload a document, it automatically starts analysis; I don't want that … listed with a button next to each one that says 'Analyze/Add to Pipeline' … If I move away from the page, I lose it. Our document parsing is completely wrong right now" (with a screenshot and the RFP) | Create → Start from a document | BL-CREATE-UPLOAD: findings recorded (the read failed and dropped the fields it had; the grey hints looked like data) |
| 2026-12-04 (52) | "Read, then check (Recommended)" (asked: what the Analyze / Add to pipeline button does) | BL-CREATE-UPLOAD | Decision recorded; built next |
| 2026-12-04 (52) | merged (PR #586, GitHub event) | BL-ACCESS-REQUEST phase 2c | Shipped (PR #586) |
| 2026-12-04 (53) | merged (PR #588, confirmed on GitHub) | BL-TRIAL-SAME-REPLY | Shipped (PR #588); its last commit (the BL-CREATE-UPLOAD entry) landed after the merge and was carried into PR #589 |
| 2026-12-04 (53) | (none new; session 53 took up BL-CREATE-UPLOAD as decided 2026-12-04, "Read, then check", the reading first) | BL-CREATE-UPLOAD part 1 | Built in PR #589 |
| 2026-12-04 (53) | merged (PR #589, GitHub event) | BL-CREATE-UPLOAD part 1 | Shipped (PR #589) |
| 2026-12-04 (53) | "uploaded the Denver Water RFP, it works" | BL-CREATE-UPLOAD part 1 | Post-merge check passed on the live site (PR #589) |
| 2026-12-04 (53) | "It is not about Denver water, we will have RFP/RFI/etc. coming in all different formats, so we need to have an ability to extract maximum information to populate the fields we have. This is critical, we need this capability working well" | Reading a document into the opportunity's fields | BL-EXTRACT-FIELDS: recorded (relayed by session 53); next after PR #590 |
| 2026-12-04 (54) | (none new; session 54 took up BL-CREATE-UPLOAD part 2 as decided 2026-12-04, "Read, then check") | BL-CREATE-UPLOAD part 2 | Built in PR #590 |
| 2026-12-04 (54) | merged (PR #590, GitHub event) | BL-CREATE-UPLOAD part 2 | Shipped (PR #590) |
| 2026-12-04 (55) | "Yes, use it (Recommended)" (asked: whether to measure the read's accuracy per field with the live AI on sample documents, using the environment's evaluation key, under $1) | BL-EXTRACT-FIELDS | Done: about $0.25 over two runs; scores in the entry |
| 2026-12-04 (55) | "I want to change the labels 1. Analyze/Add to Pipeline - change it to Analyze; this is where the uploaded document gets analyzed 2. Check and Add to Pipeline - Change it to Review 3. When the person opens the Review page and validates the information for correctness, on that page we should have a button 'Add to Pipeline' what do you think" | Create's uploaded documents | Agreed; built in PR #591, with "Ready to check" → "Ready to review" to match (BL-EXTRACT-FIELDS) |
| 2026-12-04 (55) | "On this page, there should be no form. The customer sees the form when they click Review and are taken to a New page we have to create called 'Information Review and Validation.' This page shows the fully and correctly populated form with a button on top that Says 'Move to pipeline.' Should there be any other functionality on this page? Question for you." (with a screenshot crossing out "Or fill in by hand" on Create) | The review page | New entry BL-REVIEW-PAGE; "Move to pipeline" used in PR #591; the page is next |
| 2026-12-04 (55) | "Open the original (Recommended), What was read (Recommended), Already in pipeline warning (Recommended), Button at the bottom too" (asked: what else the review page should have) | BL-REVIEW-PAGE | Decision recorded; built next |
| 2026-12-04 (55) | "A link to an empty review page (Recommended)" (asked: where entering an opportunity by hand goes once the form leaves Create) | BL-REVIEW-PAGE | Built in PR #592 |
| 2026-12-04 (55) | merged (PR #591, GitHub event) | BL-EXTRACT-FIELDS | Shipped (PR #591) |
| 2026-12-04 (55) | "Another Change on this Page: 1. Source is where we got it from- if it came from Scout, then we put where Scout found it (SAM.gov, or other portal name with link to that portal). it it was manually created then we have teh name of the person who" (with a screenshot of the stage funnel marked Source, Customer, Issue Date, Close Date); "i am not done with instructions"; "yes you understood what i meant" | The pipeline's stage lists | New entry BL-PIPELINE-COLUMNS |
| 2026-12-04 (55) | "Review page first (Recommended)" (asked: which of the review page and the pipeline columns comes first) | BL-REVIEW-PAGE, BL-PIPELINE-COLUMNS | Order recorded |
| 2026-12-04 (55) | merged (PR #592, GitHub event) | BL-REVIEW-PAGE | Shipped (PR #592) |
| 2026-12-04 (56) | (none new; session 56 took up BL-PIPELINE-COLUMNS as decided 2026-12-04) | BL-PIPELINE-COLUMNS | Built in PR #593 |
| 2026-12-04 (56) | merged (PR #593, GitHub event) | BL-PIPELINE-COLUMNS | Shipped (PR #593) |
| 2026-12-04 (57) | "Each invitation should be approved by the admin of that customer, not platform admin. I assume Platform Admin you mean Super Admin. The Super Admin approves the initial customer admin and then the customer admin takes over all management of the customer instance" (asked: should a partner-user invitation wait for a platform admin?) | BL-ACCESS-REQUEST phase 3a | No platform hold; the customer's admin approves. Built in PR #594 |
| 2026-12-04 (57) | "We should have an allowable quota for each package, not a free one. The Super Admin should be able to adjust that quota or allow for a free allowance" (asked: does a partner user take a seat?) | BL-ACCESS-REQUEST phase 3a | A partner-user allowance per plan, set per customer by a super admin. Built in PR #594 |
| 2026-12-04 (57) | "Admins only (Recommended)"; then "Although it is Admins only (Recommended), but the company user submits a request by inviting a partner user, the partner user doesnt get teh invite until teh admin approves it" | BL-ACCESS-REQUEST phase 3a | Admins make partner users; teammates ask and an admin approves first. Built in PR #594 |
| 2026-12-04 (57) | (no answer: a message instead) to "What should each plan include to start with?" | BL-ACCESS-REQUEST phase 3a, Open owner decisions 30 | Recommended values used (Bronze 5, Silver 15, Gold 50, Platinum 100, Custom 0); open for the owner |
| 2026-12-04 (57) | "Once you are done, can we look at the backlog? I want to see what we need to prioritize" | The backlog | Answered in chat after PR #594 opened: ready to build (partner users 3b and 4, the quarterly tenant audit, BL-STAB-15 parts 4b to 6, BL-SCOUT-PORTAL-LOGIN, BL-STAB-14), waiting on the owner (BL-COMPLIANCE-OPP's six questions, decisions 21, 24, 26 to 28, 30, BL-STAB-17), operator steps, parked |
| 2026-12-05 (57) | "Finish partner users (Recommended)" (asked: what comes after PR #594: finish partner users, the security audit, the background-AI parts, or portal sign-in) | BL-ACCESS-REQUEST phases 3b and 4 | Next, in that order; then the order in "State of the backlog" |
| 2026-12-05 (57) | merged (PR #594, GitHub event) | BL-ACCESS-REQUEST phase 3a | Shipped (PR #594) |
| 2026-12-05 (58) | "Does Command Center Menu item serve any purpose" | The Command Center (the home page) | Answered in chat: it is the home page after sign-in (Getting started until setup is done, admin nudges, Next actions, the stage tiles that open the filtered Opportunities list, recompetes, win-probability movers, the next deadline). Offered to slim it or merge it with Pipeline if the owner finds it redundant; nothing changed |
| 2026-12-05 (58) | merged (PR #595) | BL-ACCESS-REQUEST phase 3b | Shipped (PR #595) |
| 2026-12-05 (58) | "How about we get rid of the command center and move the dashboard to the top in its place, and move the pipeline up as the first menu item under Opportunity Management - your thoughts" (a marked-up screenshot of the menu) | BL-NAV-DASHBOARD | Asked what the new top item opens; owner: "Merge both into one page" |
| 2026-12-05 (58) | "We actually have most of the stuff that is in Command Center under dfashboard and Pipeline, so we dont need to duplicate things" | BL-NAV-DASHBOARD | The merged page keeps only the Command Center panels no other page shows. Built in PR #596 |
| 2026-12-05 (58) | "Can we make the dashboard more visually appealing, something that visualizes things in a much better way" | BL-DASHBOARD-VISUAL | Asked which charts the owner wants before building; follows PR #596 |
| 2026-12-05 (58) | "I am not asking you to change anything on the pipeline page; just merge the dashboard and Command Center. What I said is that some items in Pipeline are in Command Center (the list of opportunities). We don't need to show that list again on the dashboard, as it already lives in Pipeline" (sent twice; the answer to the charts question) | BL-NAV-DASHBOARD, BL-DASHBOARD-VISUAL | PR #596 reworked: the Dashboard is the Command Center's page, renamed, without the list; the Pipeline page untouched |
| 2026-12-05 (58) | "Also arrange the dashboard; make it really visually pleasing and something that attracts the eye and conveys the message", with a marked-up screenshot of the opportunities list asking for aligned columns headed Owner, Status, Value, Due, Next Step | BL-DASHBOARD-VISUAL | Built in PR #596 (folded into it: the same screen): the Dashboard's charts, and the list in those columns |
| 2026-12-05 (58) | "There are so many great dashboard examples; I am sure you can do an amazing job with bar charts and pie charts, trends, etc." | BL-DASHBOARD-VISUAL | Bars (pipeline by stage, proposals by stage), a donut (value by stage), a 12-month trend, a 90-day deadline timeline and the win rate. Built in PR #596 |
| 2026-12-05 (58) | merged (PR #596) | BL-NAV-DASHBOARD, BL-DASHBOARD-VISUAL | Shipped (PR #596) |
| 2026-12-05 (58) | "Remove this; Dashboard is a Dashboard, not part of Opportunity Management" (a screenshot of the "Opportunity Management" label above the Dashboard's title) | BL-NAV-DASHBOARD | The label removed; a page header's label is now optional. In PR #597 |
| 2026-12-05 (58) | "Some examples: maybe we can add one more thing to the dashboard- Federal, States, Education, Higher-Ed, Municipalities, etc. As opportunities progress, ForgeAXI can show the customer the federal agencies they are submitting proposals to and where we are winning. Similarly, on the state side, which state they are submitting to and where they are winning, and similarly for other verticals. This data will help teh customer see where they are succeeding and maybe focus more on those areas to increase their footprint... your thoughts" (with six example dashboards) | BL-WIN-MAP | Answered with a plan; asked three questions; owner: "Seven markets (Recommended)", "Automatic, editable (Recommended)", "Right after the Dashboard (Recommended)". Built in PR #597 |
| 2026-12-05 (58) | merged (PR #597) | BL-WIN-MAP, BL-NAV-DASHBOARD | Shipped (PR #597) |
| 2026-12-05 (59) | (none new; session 59 took up BL-ACCESS-REQUEST phase 4 as designed, decision 6 "Link from a teammate", and session 57's "Finish partner users (Recommended)") | BL-ACCESS-REQUEST phase 4 | Built in PR #598 |
| 2026-12-05 (59) | merged (PR #598) | BL-ACCESS-REQUEST phase 4 | Shipped (PR #598) |
| 2026-12-05 (60) | (none new; session 60 took up the quarterly BL-TENANT-AUDIT re-run, due 2026-12, as handed over) | BL-TENANT-AUDIT 2026-12 | Part 1 built in PR #600 |
| 2026-12-05 (60) | merged (PR #599; marked ready and merged by the owner) | The record of PR #598 and BL-ACCESS-REQUEST complete | Merged (PR #599) |
| 2026-12-05 (60) | "We need to create a team lead role, the proposal writer should need team lead approval to share files. We also need to protect some files, such as ones that have pricing from anyone unless authorized" (asked: who may tick "Shared with partners" on a file: editors only, admins only, or anyone as today) | BL-FILE-ACCESS (new) | Recorded in PR #600; until it is built, sharing stays as it is; a design with questions next |
| 2026-12-05 (60) | merged (PR #600) | BL-TENANT-AUDIT 2026-12 part 1 | Shipped (PR #600) |
| 2026-12-05 (61) | (none new; session 61 took up BL-TENANT-AUDIT part 2, the P3 hardening, as handed over) | BL-TENANT-AUDIT 2026-12 part 2a | Built in PR #601 |
| 2026-12-05 (61) | merged (PR #601) | BL-TENANT-AUDIT 2026-12 part 2a | Shipped (PR #601); part 2a-2 built in PR #602 |
| 2026-12-05 (61) | "After all security steps" (asked: when to write the BL-FILE-ACCESS design: after part 2a-2 (recommended), right now, or after all of BL-TENANT-AUDIT part 2) | BL-FILE-ACCESS | The design follows BL-TENANT-AUDIT parts 2a-2 to 2d; recorded in PR #601 |
| 2026-12-05 (61) | merged (PR #602) | BL-TENANT-AUDIT 2026-12 part 2a-2 | Shipped (PR #602); migration 0206 applied automatically at deploy |
| 2026-12-05 (62) | (none new; session 62 took up BL-TENANT-AUDIT part 2b as handed over) | BL-TENANT-AUDIT 2026-12 part 2b-1 | Built in PR #603 |
| 2026-12-05 (62) | merged (PR #603) | BL-TENANT-AUDIT 2026-12 part 2b-1 | Shipped (PR #603) |
| 2026-12-05 (62) | "have we implemented teh new dashboard, i dont se it"; then "i dont see dashboard"; with a screenshot, "this is not the latest version of it"; asked whether to rework the Dashboard for the data the company has, see a full-page sample, or keep it: "Keep it as it is" | BL-DASHBOARD-VISUAL | Answered in chat: the live Dashboard is the version built in PR #596 and PR #597; the pictures shown in session 58 used sample data with values, wins and markets, which the company's real opportunities do not have yet, so the value, outcome and market panels are empty. Kept as it is (owner's choice) |
| 2026-12-05 (62) | (none new) | BL-TENANT-AUDIT 2026-12 part 2b-2 | Built in PR #604 |
| 2026-12-05 (62) | merged (PR #604) | BL-TENANT-AUDIT 2026-12 part 2b-2 | Shipped (PR #604) |
| 2026-12-05 (63) | (none new; session 63 took up BL-TENANT-AUDIT part 2c, hygiene, as handed over) | BL-TENANT-AUDIT 2026-12 part 2c-1 | Built in PR #605 |
| 2026-12-06 (63) | merged (PR #605) | BL-TENANT-AUDIT 2026-12 part 2c-1 | Shipped (PR #605) |
| 2026-12-06 (63) | (none new) | BL-TENANT-AUDIT 2026-12 part 2c-2 | Built in PR #606 |
| 2026-12-07 (63) | merged (PR #606) | BL-TENANT-AUDIT 2026-12 part 2c-2 | Shipped (PR #606); migration 0207 applied automatically at deploy |
| 2026-12-07 (64) | (none new; session 64 took up BL-TENANT-AUDIT part 2c-3 as handed over) | BL-TENANT-AUDIT 2026-12 part 2c-3 | Built in PR #607 |
| 2026-12-07 (64) | merged (PR #607) | BL-TENANT-AUDIT 2026-12 part 2c-3 | Shipped (PR #607) |
| 2026-12-07 (64) | (none new; the handover's next step: design part 2d first) | BL-TENANT-AUDIT 2026-12 part 2d | Design written in PR #608 |
| 2026-12-07 (64) | merged (PR #608) | BL-TENANT-AUDIT 2026-12 part 2d design | Merged; part 2d-1 next |
| 2026-12-07 (64) | (none new) | BL-TENANT-AUDIT 2026-12 part 2d-1 | Built in PR for `claude/tenant-audit-2d1` |
| 2026-12-02 (31) | "change the Description of the Acronym … to 'ForgeAXI — Framework for Optimized Response Generation & Execution'" | The line under the name | Shipped (PR #539) |

### Owner and operator steps outstanding

None of these can be confirmed from the repository; each stays here
until someone says it is done.

- **Before a real send from Deliver:** verify the inbound subdomain
  (`INBOUND_EMAIL_DOMAIN`, for example bids.forgeaxi.com) in Resend as a
  sending domain. Until then every real send is refused.
- **Migrations:** sync 0151 to 0181 on `/admin/migrations`, in order.
  0192 to 0196 were applied (owner, 2026-12-03: "migration 0192 and
  0193 applied"; "0194 and 0195 applied"; 0196: "Yes, it's applied",
  session 47).
- **Neon's free plan (owner, 2026-11-26):** the owner deleted the
  snapshot branches and moved the project to the free plan, which
  suspends the database when its monthly compute runs out. PR #520
  makes the frequent jobs fire together every 15 minutes so the
  database can sleep; watch the usage meter on Neon's Billing page for
  the first weeks, and move to the paid minimum before real customers
  (the free plan keeps only hours of restore history).
- **Neon (found 2026-11-26):** the project held 823 branches, all
  `auto-migrate-…` snapshots left by the product's own start-up code
  (fixed in PR #519). Delete them on the Neon console's Branches
  page (**Clean up branches**; keep `main`). Also for the bill: compute
  is fixed at 1 CU and never sleeps (set autoscaling from 0.25 with
  scale to zero), and pull-request previews share the production
  database (the Vercel connection is "All Environments" with no
  preview branch): give Preview its own `DATABASE_URL` on one shared
  `preview` branch.
- **Phase 6 has not been exercised for real.** Nothing in it has been
  clicked through in a browser, no real email has been sent or received,
  the `delivery_reply` prompt has never run against a real model, and
  the reply headers (In-Reply-To, References) are confirmed from the
  mail library's types only.
- **Once by hand, with the `CRON_SECRET` bearer:** `/api/cron/style-notes`
  and `/api/cron/partner-invites`.
- **Before web research or search packs go live:** web search enabled
  for the Anthropic organization in the Claude Console; `charge.refunded`
  added to the Stripe webhook endpoint's events; the #500 checklist run
  in Stripe test mode.
- **`AWARDS_INTEL_ENABLED=1`** in Vercel, for partner search and the
  agency history.
- **The bid inbox:** the Exchange and Microsoft Graph setup in
  `docs/ADMIN_MANUAL.md` §3.7.
- **The Evaluate upload failure:** the bucket's CORS and a network check
  (Admin → Jobs → File storage).
- **Scout thresholds** (`src/lib/scout-fit.ts`, `scout-learn.ts`,
  `scout-logic.ts`) are untuned defaults, awaiting one company's run
  note.
- **BL-STAB-8a rollout:** raise `auth.session_epoch` at release and set
  `SIGNUP_MODE=invite_only` in production.
- The operator rows in the table above: BL-ENV-SEP, BL-QC-neon, BL-9
  Slice 2c, the BL-STAB-8d nameservers.

### Phase 6 known limits

True on `main` and not scheduled:

- a send whose job dies with its instance three times stays "Sending…";
- a retry by hand is a new row;
- a receipt cannot be removed, and adding one is read-then-write;
- filing a reply is not transactional;
- inbound mail is not routed by In-Reply-To, and `routeReply` may tie a
  later reply to an answer row;
- replies filed before #508 are not re-read;
- an answer does not quote the message it answers;
- Pipeline → Deliver counts replies "since your last message", not per
  person, and its sign-off line counts colour teams only.

### Next

**BL-STAB first** (owner, 2026-11-21). The remaining BL-STAB items come
before phase 7, Measure:

1. **BL-STAB-3** (3a in PR #515, 3b the page in PR #516; then 3c the AI check);
2. **BL-STAB-4b**, each amendment compared with the one before it;
3. **BL-STAB-5**, Q&A uploaded in the format it was released;
4. **BL-STAB-8c** and **8d** after those: 8c's text-message step waits on
   the owner choosing a provider, 8d's nameserver move is an operator
   step, and 10c waits on the quota logs.

**Phase 7, Measure** follows. It needs a design document for the owner's
review before any code.

**BL-BRAND-FORGEAXI** (owner, 2026-11-26: "rebrand the platform and
introduce the logo") is being built now, ahead of BL-STAB-3c, because
the owner asked for it directly.

Also offered and not asked for: a one-line fix for the flaky
`tests/isolation/partner-invite.test.ts:82`, as its own PR.

### How to keep this current

1. Every PR that ships backlog work updates **this section and its own
   entry** in the same PR: move the row from "Left" to "Delivered", and
   change the date, the sha and the PR number in the first line.
2. **Never write "this PR"** in a status, nor "next PR", "in review" or
   "in its own PR". They are stale the moment the PR merges. Write the
   PR number once the PR is open, or "PR for `<branch>`" until then.
3. Every `### BL-…` entry has a `**Status:**` line under its heading.
4. A decision the owner has not answered stays under "Open owner
   decisions" until the owner answers it in words.
5. Shipped entries are kept, with their status corrected. Nothing is
   deleted.
6. **Everything the owner asks is written here** (owner, 2026-12-02:
   "Everything I have been asking across sessions must also be added to
   the backlog so that our development log is comprehensive and has
   everything we are discussing, changing, modifying, enhancing- I mean
   every single thing"). In the session it is said, each request,
   complaint, change, enhancement and decision goes into its entry with
   the owner's words and the date: under the BL entry it belongs to, or
   a new entry when it has none. That holds when it is small, when it
   is answered in chat, when it is declined and when it is only a
   question. A question asked of the owner goes under "Open owner
   decisions" the day it is asked.
7. **What was built is written as what the platform now does** (owner,
   2026-12-02, session 34: "please make sure we have a rule in all our
   sessions to capture all of them in the backlog to ensure we know
   exactly what we developed and what functions the platform has, so
   that if we need to rearchitect it, we have a strong architectural
   document"). An entry for shipped work says the screens it changed,
   the data it keeps, the outside services it calls and what they
   cost, and any older function it replaced or retired. From the day
   `docs/PLATFORM_MAP.md` exists (BL-PLATFORM-MAP), the same PR
   updates it.

---

## Shipped log, 2026-06 to 2026-11

The table that used to head this file as "Active priorities
(2026-06-16)", kept as history with its statuses corrected on
2026-11-20. It is not the list of what is active: that is the section
above.

| # | Item | Priority | Effort | Status |
|---|---|---|---|---|
| 1a | **BL-ENV-SEP** docs — Dev/staging/prod separation runbook | P0 | M | ✅ shipped (PR #210); operator setup pending |
| 1b | **BL-ENV-SEP** code — Runtime env-marker guard + non-prod banner | P0 | M | ✅ shipped (PR #216) — refuses to boot when env label and DB marker disagree |
| 2 | **BL-TENANT-AUDIT** — Multi-tenant data firewall comprehensive audit | P0 | L | ✅ shipped (PR #211) — PASS with documented exceptions |
| 3a | **BL-PACKAGES Slice 1** — AI token cap enforcement at gateway | P1 | M | ✅ shipped (PR #212) — gateway + 5 server-action callers |
| 3b | **BL-PACKAGES Slice 2** — Migrate 7 lib-helper AI callers | P1 | M | ✅ shipped (PR #213) — 100% tenant AI paths token-capped |
| 3c | **BL-PACKAGES Slice 3** — Super-admin usage panel: per-tenant token consumption | P1 | M | ✅ shipped (PR #214) |
| 3d | **BL-PACKAGES Slice 4** — Public pricing page | P1 | M | ✅ shipped (PR #215) — checkout came with BL-17 (PR #220 to #222) |
| 3e | **BL-PACKAGES add-ons Slice 1a** — À la carte catalogue (`tier_addon`), tenant grants (`tenant_addon`) raising the AI token cap / unlocking features, super-admin management | P1 | M | ✅ shipped (PR #317) |
| 3f | **BL-PACKAGES add-ons Slice 1b** — Tenant picker on `/settings/billing` with Stripe Checkout; webhook records / ends grants with their Stripe subscription | P1 | S | ✅ shipped (PR #318) |
| 3g | **BL-AUTH-ABUSE Slice 1** — Super-admin delete / bulk purge of bot and spam accounts; name rules and self-service bot checks at sign-up | P1 | M | ✅ shipped (PR #319) |
| 3h | **BL-AUTH-ABUSE Slice 2a** — Trial mechanics: 14-day trial, AI pauses at expiry while editing carries on, banner, platform-admin start / extend / convert | P1 | S | ✅ shipped (PR #320) |
| 3i | **BL-AUTH-ABUSE Slice 2b** — Public Request-a-trial form, platform-admin approval into a trial workspace | P1 | M | ✅ shipped (PR #321) |
| 3j | **BL-16 apiAccess** — Workspace API tokens (Settings → API access) and the read-only `/api/v1` API (opportunities, proposals), gated by the `apiAccess` flag | P1 | M | ✅ shipped (PR #322) |
| 3k | **BL-16 customTemplates** — The flag gates template authoring (create / edit / Word upload / mode switch); existing templates stay usable | P1 | S | ✅ shipped (PR #323) |
| 3l | **BL-PACKAGES add-ons Slice 2a** — Add-ons billed on the plan's own Stripe subscription (one invoice), prorated quantity changes and removal | P1 | M | ✅ shipped (PR #324) |
| 3m | **BL-PACKAGES add-ons Slice 2b** — Seats and storage as add-on kinds; add-ons on the public pricing page | P1 | S | ✅ shipped (PR #325) |
| 3n | **BL-PACKAGES add-ons Slice 2c** — Reports page (win rates, stage funnel, monthly trend, CSV) behind a new `advancedReporting` flag | P1 | M | ✅ shipped (PR #326) |
| 3o | **BL-FB-GEN-VOICE Slice 3** — House style per proposal volume; Voices tab comparing two authors on a proposal | P3 | M | ✅ shipped (PR #327) |
| 3p | **BL-FB-X-CRM Slice 4** — Nightly refresh of the agencies teams have contacts at; contact list CSV export | P3 | S | ✅ shipped (PR #328) |
| 3q | **BL-FB-X-COLOR-TEAM Slice 4** — A round's own reminder cadence; reminder preview on the review page | P3 | S | ✅ shipped (PR #329) |
| 3r | **BL-FB-CHAT-MULTI Slice 3** — Presence: who else has a section open, in the section header | P3 | S | ✅ shipped (PR #330) |
| 3s | **BL-21 help refresh (October 2026 pass)** — What's new in the user manual, FAQ for the new features, migrations 0104–0112 table in the admin manual | P3 | S | ✅ shipped (PR #331) |
| 3t | **BL-16 API Slice 2a** — Platform admins view and revoke a tenant's API tokens (one or all, with a reason); OpenAPI 3.1 document at `/api/v1/openapi.json` | P2 | S | ✅ shipped (PR #333) |
| 3u | **BL-16 API Slice 2b** — Section text over the API: `GET /api/v1/proposals/{id}/sections/{sectionId}` (final view, plain + HTML) | P2 | S | ✅ shipped (PR #334) |
| 3v | **BL-16 API Slice 2c** — Outbound webhooks (signed POSTs on opportunity / proposal events, delivery log, retries) | P2 | M | ⏸ parked (owner, 2026-10-04: BL-AIX first) |
| 3w | **BL-AIX Phase 0a** — Requirement integrity: requirements differing by a number or qualifier are no longer merged away; Sections L / M located where they really are; not-applicable rows kept out of AI prompts. Ships the 2026-10 assessment and the BL-AIX program | P0 | M | ✅ shipped (PR #335) |
| 3x | **BL-AIX Phase 0b** — Truth in the learning signals: FORGE AI's suggestions judged apart from people's (not imitated); word-weighted AI acceptance; draft retention by surviving phrases, graded after review; AI text kept out of voice profiles | P0 | M | ✅ shipped (PR #336) |
| 3y | **BL-AIX Phase 0c-1** — Background scans no longer stall behind proposals whose plan lacks the scan; the section draft becomes a library a background job can call | P0 | S | ✅ shipped (PR #337) |
| 3z | **BL-AIX Phase 0c-2** — Auto-draft runs on the server: durable job per section, survives closing the dialog, never writes stub text, snapshots and tracked suggestions over existing text, [CONTINUE] on a cut-off draft, queues a scan | P0 | M | ✅ shipped (PR #338) |
| 3aa | **BL-AIX Phase 0d-1** — Quoted documents are data, never instructions (gateway rule + fence-safe quoting); Section M given to the red-team pre-review; amendments join their parent's opportunity | P0 | S | ✅ shipped (PR #339) |
| 3ab | **BL-AIX Phase 0d-2** — "Not everything was read" banner when the requirement sweep fell short (migration 0114); compliance rows a team deletes aren't brought back by re-seeding | P0 | S | ✅ shipped (PR #340) |
| 3ac | **BL-AIX Phase 1a** — Provider calls get deadlines (150 s answer, 60 s first streamed byte, 30 s embeddings) and retries with backoff on 429 / 529 / 5xx and dropped connections | P0 | S | ✅ shipped (PR #341) |
| 3ad | **BL-AIX Phase 1b** — A prompt version on every AI feature, recorded on every call; a hash-lock test fails when a prompt changes without its version | P0 | S | ✅ shipped (PR #342) |
| 3ae | **BL-AIX Phase 1c** — Golden-eval holdout: nothing from a case's own proposal reaches the drafter, copies of the winning text are dropped, and each case records how much still leaked | P0 | S | ✅ shipped (PR #343) |
| 3af | **BL-AIX Phase 1d** — Uncited claims: a sentence stating a hard figure the drafter wasn't given and citing nothing is flagged [NEEDS CITATION], with or without sources | P0 | S | ✅ shipped (PR #344) |
| 3ag | **BL-AIX Phase 1e-1** — Extraction gold set: storage (migration 0115) and the `/admin` screens to add a public SAM.gov RFP by notice ID and review its requirements, page limits and Section M factors | P0 | M | ✅ shipped (PR #345) |
| 3ah | **BL-AIX Phase 1e-2** — AI-drafted gold annotations: the whole RFP read in windows, findings proposed for the expert, duplicates and rejected items never re-proposed, resumable | P0 | M | ✅ shipped (PR #346) |
| 3ai | **BL-AIX Phase 1e-3** — Extraction accuracy run: the live sweep and review over every approved gold document, scored for requirement recall and precision, page-limit capture and Section M factors and order, per prompt version | P0 | M | ✅ shipped (PR #347) |
| 3aj | **BL-AIX Phase 1f** — Provider fallback: an outage on the active AI provider moves the call once to `AI_FALLBACK_PROVIDER`; a per-model capability table clamps output length and keeps attached documents away from providers that cannot read them | P0 | S | ✅ shipped (PR #348) |
| 3ak | **BL-AIX Phase 1g-1** — Prompt caching: the proposal-wide solicitation context leads every section draft as a cached prefix, the chat keeps its context cacheable from turn to turn, and `ai_call_log` records cache reads and writes (migration 0118) | P0 | S | ✅ shipped (PR #349) |
| 3al | **BL-AIX Phase 1g-2** — Nightly work at half price: the nightly scout's triage goes out as one Message Batch per tenant and the jobs cron applies the results, each request logged and metered like a live call (migration 0119) | P0 | M | ✅ shipped (PR #350) |
| 3am | **BL-AIX Phase 1h-1** — Brain retrieval check: sections of a tenant's own won proposals searched the way the drafter searches (and by their mapped requirements), scored by whether their winning text comes back — recall @1/3/8 and MRR per ranking revision (migration 0120) | P0 | M | ✅ shipped (PR #351) |
| 3an | **BL-AIX Phase 1h-2** — Draft judge: a rubric judge scores every golden-eval draft 1–5 (compliance, evaluation fit, specificity, clarity, overall) without the winning text; the organization's experts rate the same drafts and the panel reports whether the judge agrees with them (migration 0121) | P0 | M | ✅ shipped (PR #352) |
| 3ao | **BL-AIX Phase 1i-1** — Current Claude models: the gateway sends each generation the request it accepts (no forced tool calls on Opus 5.5 / Sonnet 5.5 / Fable 5.1, no temperature where rejected, room for default thinking, refusals surfaced as errors); defaults unchanged until the evals decide | P0 | S | ✅ shipped (PR #353) |
| 3ap | **BL-AIX Phase 1i-2** — Candidate-model eval runs: the extraction accuracy check (any model id, platform admins) and the golden eval (listed Claude models, org admins; drafter only, the judge held fixed) run on a chosen model without changing any default; the model is stored on the run (migration 0122) | P0 | S | ✅ shipped (PR #354) |
| 3aq | **BL-AIX Phase 2a** — Solicitation structure and requirement provenance: the text is split by its headings (UCF Sections B–M, attachments, numbered paragraphs) before the sweep, windows follow the parts and say which, and every requirement records its page, part and paragraph and whether the document says it word for word; the accuracy check reports the word-for-word share | P0 | M | ✅ shipped (PR #355) |
| 3ar | **BL-AIX Phase 2b** — Sections L and M as structured data: dedicated passes read Section L (volumes with page limits, format and submission rules) and Section M (award basis, factors in order with importance and subfactors), each item quoted and located; shown on the solicitation page, fed to the outline bootstrap, scored by the accuracy check (migration 0123) | P0 | M | ✅ shipped (PR #356) |
| 3as | **BL-AIX Phase 2c-1** — Verify and correct: a screen per solicitation where the team confirms, edits or rejects each extracted requirement against the document text around it, or adds one the extraction missed; verdicts are kept as tenant-only labelled data, re-applied on re-parse, and a rejected clause reaches no reader (migration 0124) | P0 | M | ✅ shipped (PR #357) |
| 3at | **BL-AIX Phase 2c-1 review fixes** — from two adversarial review rounds of PR #357: a verdict follows the extracted wording (holds across re-parse, merges and deleted documents), image and scanned-PDF re-parses keep verdicts, a rejection carries across an opportunity's amendments (loader, diff, radar, verify screen, bulk confirm), and verify-screen state fixes | P0 | S | ✅ shipped (PR #358) |
| 3au | **BL-STAB-1** — Solicitation parses no longer fail on a malformed answer: the gateway decodes lists sent as JSON text, the front matter no longer asks for a requirement list (the full-text sweep owns them), fields degrade one by one, key dates are saved, validation errors say what was wrong in production | P0 | S | ✅ shipped (PR #359) |
| 3au-2 | **BL-STAB-1 review fixes** — the requirement sweep reads each entry on its own (kinds in any wording, a bad entry dropped, not the window), a window too short to split is read twice, batch repairs logged, union-safe decoding, stale docs | P0 | S | ✅ shipped (PR #360) |
| 3av | **BL-STAB-2** — No upload size cap: files go from the browser straight to storage (presigned, tenant-scoped), on every upload path | P0 | L | ✅ shipped (six phases; 2a shipped in PR #361, #362 and #363; 2b shipped in PR #364; 2c shipped in PR #365 and #368; 2d-1 shipped in PR #369; text files read as 0 bytes fixed in PR #374; 2d-2 (the upload sweep) shipped in PR #389; 2d-3 (GSA attachments) shipped in PR #390; 2e-1 (knowledge corpus) shipped in PR #391; 2e-2 (one storage meter, Office zip checks) shipped in PR #392; 2f-1 (files removed on delete, Word templates) shipped in PR #393 and #394; 2f-2 (chat attachments) shipped in PR #395; 2f-3 (contacts import in parts, paste guards; the last phase) shipped in PR #396) |
| 3aw-0 | **BL-STAB-9** — The AI document review (BL-23) fails with "requirements / capabilityAreas / evaluationFactors: expected array, received undefined": the review builds on the parse, a cut-off AI answer says so (every feature), the matrix scores in windows | P0 | M | ✅ shipped (9a PR #366, 9b PR #367) |
| 3aw | **BL-STAB-7** — A company admin sets the company's own SAM.gov API key (encrypted, tested on save); SAM.gov errors in plain words | P0 | L | ✅ shipped: 7a #370, 7b #371, 7c #372, 7d #373, 7e #388 |
| 3aw-1 | **BL-STAB-10** — Import from SAM.gov ignored the keyword (NAICS 541519 + "ServiceNow" listed unrelated award notices): FORGE checks the keyword itself, open notice types by default, one row per solicitation, honest counts; the scout's keyword finds are confirmed | P0 | M | ✅ shipped: 10a (PR #375); 10b (PR #376 to #383, and 10b-4 in PR #385); 10d (PR #385); 10e (PR #386). 10c (a reserve for the shared key) waits on what the quota logs show |
| 3aw-2 | **BL-STAB-11** — The platform admin home, a tenant's admin page and a tenant's activity page failed with a server error ("malformed array literal") once a cross-domain invite was waiting or anyone had acted in the tenant: a list was handed to Postgres where an array was expected; `inArray` now, and a test stops the shape coming back | P0 | S | ✅ shipped (#399) |
| 3ax | **BL-STAB-3** — New Solicitation takes several files at once; FORGE classifies each and files it | P0 | M | 🔄 3a (the labelling rules, three new document types, filing a batch on the server) in PR #515; 3b (the page: several files, a review list, one button to file them) in PR #516; 3c the AI check queued |
| 3ay | **BL-STAB-4** — Several amendments uploaded in one go | P0 | S | 🔄 4a (several at once, numbers from file names) shipped (PR #368); 4b (each diffed against the one before) queued |
| 3az | **BL-STAB-6** — Several companion documents uploaded in one go, each typed from its file name, straight to storage | P0 | S | ✅ shipped (PR #369, with BL-STAB-2d-1) |
| 3bd | **BL-PIPE-DRILL** — The pipeline's In window, Active, Win rate and Pipeline value tiles, and each funnel stage, open the opportunities behind them (owner, 2026-10-13); one rule set (`pipeline-drill.ts`: window, views, weighted value) makes the numbers and the lists, so a count equals its list, a rate its won and lost, a total its sum; the stage picked shows its count, the way back keeps the window and view | P1 | S | ✅ shipped (#387) |
| 3be | **BL-UI-ENABLENOW** — FORGE takes the EnableNow design system's look: its colours (supporting colours included), Host Grotesk and Geist Mono, hairline cards, its buttons and radius, the diamond mark, its dark theme (owner, 2026-10-21) | P1 | M | ✅ shipped (#398) |
| 3be-1 | **BL-BRAND-FORGEAXI** — the ForgeAXI brand replaces the EnableNow look: Ice / Midnight colours, Inter, the ForgeAXI logo, then the name in the product's words and type sizes to the standard (owner, 2026-11-26) | P1 | L | 🔄 the standard recorded (PR #517); the look (PR #518); the name on every screen (PR #521); emails with the logo (PR #522); prompts, reports and PDFs (PR #524); both manuals (PR #525); the type sizes follow, on hold (owner, 2026-12-01: Scout first) |
| 3bf | **BL-UI-UNIFORM** — One accent, readable ink and status tones, no leftover chrome; palette moved to `theme.colors` so stock Tailwind hex cannot leak (owner, 2026-10-22) | P1 | M | ✅ shipped: A (#400, #401), B (#402), C1–C10, D (emails), the manuals and the Command Center pass (#400–#417); C11 tables (#481); C12 secondary actions as links, one button scale, boxed rows onto hairlines (#482) |
| 3bg | **BL-PIPE-FUNNEL** — The pipeline as a clickable funnel: one tapering segment per stage from Identified to Won, width = how many reached the stage, the conversion between stages, the win rate and a way into lessons from lost bids (owner, 2026-10-24) | P1 | S | ✅ shipped (#418, #419) |
| 3bh | **BL-VISION-AUTOPILOT** — FORGE learns each customer's business and, step by step, owns more of the proposal lifecycle: scouts every publishing site, prioritises with reasons, builds a capability matrix on request, and feeds lessons from every outcome into the next proposal (owner vision, 2026-10-24) | P1 | XL | 🔄 phases 1 (BL-COMPANY-MODEL), 3 (BL-CAP-MATRIX) and 4 (BL-LESSONS-LOOP) shipped; phase 5 (BL-NEXT-ACTION) shipped; phase 2 partly delivered through the Scout work (#458 to #462, #492); connectors for other portals are BL-SCOUT-PORTALS |
| 3bi | **BL-PIPE-STAGES** — Opportunity stages renamed to the reference funnel's (Identified · Evaluated · Qualified · Captured · Developed · Submitted · Closed-Won · Archived); Writing merges into Developed; Lost and No bid stay apart under Archived (owner, 2026-10-24) | P1 | S | ✅ shipped (#420) |
| 3bj | **BL-CAP-MATRIX** — Capability matrix as a questionnaire: FORGE drafts the questions from the RFP/RFI's requirements, the customer answers them, and the answers give a coverage score, say whether a partner is needed, and feed PWin (owner, 2026-10-24; design for approval) | P1 | M | ✅ shipped: A #422, B #423, C #424, Qualified list coverage (#425); design approved 2026-10-25 |
| 3bk | **BL-COMPANY-MODEL** — FORGE's own account of what the company does (capabilities with evidence, what it does under each NAICS, customers, differentiators, gaps, partners, derived keywords), drafted from the profile, the Brain, outcomes and confirmed questionnaires, approved by a person, kept current, and read by the scout, the questionnaire and the drafter (BL-VISION-AUTOPILOT phase 1) | P1 | L | ✅ shipped: design #426, 1a #427, 1b #428, 1c readers (#429) |
| 3bl | **BL-LESSONS-LOOP** — Lessons from every outcome as a record FORGE keeps per opportunity: drafted from the outcome, the debrief, the winner analysis and the reviews, confirmed by a person, read back by the drafter, the evaluation tab and the pursuit brief, and shown closing the loop when a later bid that applied one is won (BL-VISION-AUTOPILOT phase 4) | P1 | L | ✅ shipped: design #430, 4a #431, 4b #432, 4c the loop (#433) |
| 3bm | **BL-NEXT-ACTION** — FORGE proposes the next action for every pursuit at every stage (rules over the pursuit's state, with the reason and where to do it), prepares the preparable ones overnight (outline, questionnaire, compliance map, section drafts as tracked insertions, health scan) for a person to accept, and shows what was done with its proposals (BL-VISION-AUTOPILOT phase 5) | P1 | L | ✅ shipped: design #434, 5a #435, 5b #436, 5c preparing ahead (#437) |
| 3bn | **BL-SCOUT-GWAC** — GWACs as a Scout source: bring in task orders from the contract vehicles a company holds (GSA MAS, OASIS+, Alliant, SEWP and the like) | P2 | L | ⏳ queued (owner, 2026-11-03): not started; shown as *soon* on the Scout source bar until it is built |
| 3bo | **BL-SCOUT-QUALITY** — Scout stops filling the page with junk: one card per solicitation, the keyword weighed by where and how often it appears, a score earned from zero and kept current, only what the AI recommends shown, unreviewed finds held apart | P0 | M | ✅ shipped (PR #455) |
| 3bp | **BL-SCOUT-REACH** — Scout misses opportunities in the company's own codes: keywords are an exact-phrase filter, and only the first 100 notices per NAICS code are read, with no word when more were cut off | P0 | S | ✅ shipped (PR #456, owner chose: keywords rank) |
| 3bq | **BL-SCOUT-AMEND** — The amendment watch: every open opportunity's solicitation is checked daily on SAM.gov; new amendments and documents are filed on the opportunity, the response date follows a new amendment, and the owner and assigned team are told | P0 | M | ✅ shipped (PR #457) |
| 3br | **BL-SCOUT-ONEPAGE** — Scout as one page (FORGE II, footnote 3): a source bar, one search bar for the nightly scout, one compact results list for every source with Add to pipeline on each row | P0 | M | ✅ shipped (PR #458, the frame; PR #459, eBuy and GSA email rows) |
| 3bs | **BL-SCOUT-PORTALS** — Enterprise portals as Scout sources: state portals, primes' supplier portals, commercial aggregators (owner's picks, 2026-11-06) | P1 | L | 🟡 the email route shipped as BL-SCOUT-INBOX (#460 to #462; owner, 2026-11-06); connectors to other portals wait on the owner's choice |
| 3bt | **BL-SCOUT-INBOX** — The company's bid email address: portals mail FORGE directly (no forwarding), each email received, read, and its bids made Scout finds | P0 | L | ✅ phase 1 (receive, Bid inbox; #460); ✅ phase 2 (read bids into finds; #461) and the Exchange mailbox (#462); ⏳ not started: 3 the company's own domain; 4 dedicated portal readers |
| 3bu | **BL-SCOUT-BACKFILL** — Scout's first run (and a button) reads everything still open in the company's codes, not three days: a year back, paged past 1,000, the best 500 kept. Then BL-SCOUT-FIT (capability fit from the company model, no keyword-only junk) and BL-SCOUT-SHOWN (show more by default, found-vs-shown counts) | P0 | M | A ✅ #490; C ✅ #492 (BL-SCOUT-FIT); C2 ✅ #493 (BL-SCOUT-LEARN); D (BL-SCOUT-SHOWN) ✅ #494; all shipped (owner, 2026-11-10: no wider NAICS/PSC net — relevance first) |
| 3bc | **BL-STAB-8** — Security gates: mandatory MFA, email validation on every way in, verified mobile phone, Cloudflare in front of the platform | P0 | L | 🔄 8a-0 shipped (#415, #416, #439, #440); 8a design approved (#441); 8a-1 #442; 8a shipped (#441–#445); 8b design #446; 8b-1 #447; 8b-2 #448; 8b-3 change of address #450, closing 8b; then 8c, 8d |
| 3ba | **BL-STAB-5** — Contracting officer Q&A uploaded in the format it was released (Word, Excel, PDF, text), read into question/answer pairs, with suggestions for the response | P0 | M | ⏳ queued (BL-STAB-2 has shipped; not started) |
| 3bb | **BL-AIX Phase 2c-2 onward** — L/M verdicts, per-tenant extraction learning, structured Section C, crosswalk, amendment propagation, SAM.gov attachments, Phases 3–6 | P0 | XL | ⏸ parked (owner, 2026-10-08: stabilization first, BL-STAB) |
| 4 | **BL-9 Slice 2b** — SectionsClient wires collab editor | P1 | M | ✅ shipped (PR #217) |
| 5 | **BL-9 Slice 2c** — Deploy Hocuspocus to Fly + flip collab flag for pilot tenant | P1 | M | ⏳ operator deploy not done; the engineering is complete |
| 6 | **BL-9 Slice 2d** — Server-side body_doc projection writeback (Yjs → ProseMirror JSON on store-debounce) | P2 | S | ✅ shipped (PR #224) |
| 12 | **BL-9 Slice 3** — Y.Map-based track changes (TcInsert/TcDelete marks + sidebar + recording toggle) | P1 | M | ✅ shipped (PR #226) |
| 13 | **BL-9 Slice 4** — Comment threads (commentAnchor mark + Y.Map threads + sidebar + reply/resolve flow) | P1 | M | ✅ shipped (PR #227) |
| 14 | **BL-10 Phase C-2** — Corpus tree (kind > tag) + drag-drop reclassification + tag manager | P2 | M | ✅ shipped (PR #228) |
| 15 | **BL-15 Phase B-3b** — Super-admin assume-identity flow (session table + cookie + write-block middleware + banner) | P1 | M | ✅ shipped (PR #229) |
| 16 | **BL-19 Phase 2** — Runtime cross-tenant isolation tests (Vitest harness + 2-tenant fixture + 10 isolation assertions + CI job) | P0 | M | ✅ shipped (PR #230) |
| 17 | **BL-16 tests** — Runtime tests for subscription gates (ensureFeature / enforceQuota / refundQuota across 17 assertions) | P0 | S | ✅ shipped (PR #231) |
| 18 | **BL-12 / BL-20 tests** — Runtime tests for audit-log helpers + auth-denied audit + per-tenant retention pruning | P0 | S | ✅ shipped (PR #232) |
| 19 | **BL-15 Phase B-3b tests** — Runtime tests for assume-identity (start/end actions + getActiveImpersonationSession + cookie + audit) | P0 | S | ✅ shipped (PR #233) |
| 20 | **BL-17 tests** — Runtime tests for Stripe webhook (signature, idempotency, dispatch, dunning email, error path) | P0 | S | ✅ shipped (PR #234) |
| 21 | **BL-PACKAGES tests** — Runtime tests for `completeForTenant` token cap (pre-check, post-record, provider failure, unlimited tier, multi-tenant) | P0 | S | ✅ shipped (PR #235) |
| 22 | **BL-9 Slice 5a** — Suggestion mode + view mode (3-mode picker in toolbar, owner-gated accept/reject, non-owner forced to suggest) | P1 | M | ✅ shipped (PR #236) |
| 23 | **BL-9 Slice 5b** — Version snapshots (per-section snapshot table, manual + auto-stage-transition triggers, restore + delete, sidebar UI) | P1 | M | ✅ shipped (PR #237) |
| 24 | **BL-9 Slice 5c** — Snapshot diff viewer (per-row Diff button → modal showing word-level diff vs. current via jsdiff) | P1 | M | ✅ shipped (PR #238) |
| 25 | **BL-15 Phase B-3c** — Runtime isolation status check (per-tenant probe runner + result table + admin UI) | P0 | S | ✅ shipped (PR #239) |
| 26 | **BL-9 Slice 5b/5c tests** — Runtime tests for snapshot create/list/restore/delete + getBody + auto-snapshot on stage transition | P0 | S | ✅ shipped (PR #240) |
| 27 | **BL-15 B-3c tests** — Runtime tests for the isolation status check runner + list action | P0 | S | ✅ shipped (PR #241) |
| 28 | **BL-ITAR-TAG** — ITAR-restricted org flag (gates new invites on admin US-person attestation; superadmin toggle) | P2 | S | ✅ shipped (PR #242) |
| 7 | **BL-17 Slice 1** — Payment provider research + ADR | P1 | S | ✅ shipped (PR #218) — decision: **Stripe** |
| 8 | **BL-17 Slice 2** — Stripe schema + webhook plumbing | P1 | M | ✅ shipped (PR #219) |
| 9 | **BL-17 Slice 3** — Checkout flow (`/settings/billing` → Stripe Checkout → tier provisioning) | P1 | M | ✅ shipped (PR #220) |
| 10 | **BL-17 Slice 4** — Customer portal + dunning email + tier-flip on webhook | P1 | M | ✅ shipped (PR #221) |
| 11 | **BL-17 Slice 5** — Enterprise wire-invoice flow | P1 | M | ✅ shipped (PR #222) — paused pending launch readiness |

### BL-ENV-SEP — Dev/staging/prod environment separation
**Priority:** P0  ·  **Effort:** M  ·  **Status:** 🟡 code guards shipped (PR #216: `_forge_env` marker that refuses to boot on mismatch + non-prod banner; PR #262: `staging` recognised by the marker check, marker readout + relabel affordance on `/admin/migrations`, production destructive-migration acknowledgement)  ·  operator setup pending (Neon project split, staging Vercel project, `release` branch, deploy gate — `docs/ENVIRONMENTS.md` §10 checklist)

Before the first paying customer onboards, production must be isolated from staging/dev so a developer error cannot touch real customer data. Operator runbook in `docs/ENVIRONMENTS.md`; production-deploy gate in `docs/PRODUCTION_DEPLOY_GATE.md`. The code-side guards are in; what remains is the one-time operator setup the runbook walks through.

### BL-TENANT-AUDIT — Multi-tenant data firewall audit
**Priority:** P0  ·  **Effort:** L  ·  **Status:** ✅ v1 shipped (PR #211, `docs/audits/06-multi-tenant-firewall-2026-06.md`, PASS)  ·  ✅ 2026-09 quarterly re-run + CI gates (PR #261, `docs/audits/07-multi-tenant-firewall-2026-09.md`, PASS)  ·  🚧 2026-12 quarterly re-run: part 1 (the report and the P2 fixes) ✅ shipped (PR #600, merged 2026-12-05; no migration): `docs/audits/10-multi-tenant-firewall-2026-12.md`, PASS; part 2a (R-1, R-2, R-4, R-6, R-7) ✅ shipped (PR #601, merged 2026-12-05; no migration); part 2a-2 (R-5, R-8) ✅ shipped (PR #602, merged 2026-12-05; migration 0206); part 2b-1 (joins: L-3, L-103, C-7, C-12, and the checker's join rule) ✅ shipped (PR #603, merged 2026-12-05; no migration); part 2b-2 (the per-statement read rule T-3, AI limits L-104/J-1, L-1, L-2, L-5, L-6, L-105) ✅ shipped (PR #604, merged 2026-12-05; no migration); part 2c-1 (hygiene: C-9, C-10, C-16, C-17) ✅ shipped (PR #605, merged 2026-12-06; no migration); part 2c-2 (C-14, C-15: the staff audit log) ✅ shipped (PR #606, merged 2026-12-07; migration 0207); part 2c-3 (C-11, T-4) ✅ shipped (PR #607, merged 2026-12-07; no migration); part 2d (S-1) designed in `docs/design/BL-TENANT-AUDIT_PART2D_S1.md` (PR #608, merged 2026-12-07): the column on the ten child tables in four parts, 2d-1 (opportunity children, 0208), 2d-2 (review tables, 0209), 2d-3 (`compliance_item`, 0210), 2d-4 (`proposal_section`, 0211); part 2d-1 (the opportunity children, migration 0208) built in PR for `claude/tenant-audit-2d1` (session FORGE AXI 64); 2d-2 next.

**Part 2d-1, as built (PR for `claude/tenant-audit-2d1`, migration 0208 `opportunity_children_org`, applied automatically at deploy).**
- **Data:** `organization_id` (uuid, NOT NULL, FK `organization` ON DELETE CASCADE) on `opportunity_activity`, `opportunity_competitor`, `opportunity_evaluation`, backfilled from the opportunity; an index `(organization_id, opportunity_id)` on each. Function `forge_org_from_opportunity()` and a `BEFORE INSERT OR UPDATE OF organization_id, opportunity_id` trigger on each table: an empty company is filled from the opportunity (code from the previous deployment keeps working while a deploy overlaps), a different one is refused (`check_violation`). The first triggers in the schema.
- **Writes:** the activity inserts (`evaluation-actions.ts`, the opportunity review request and token verdict, create, eBuy and GSA import, solicitation convert, `opportunity-stage.ts`, `plan-freeze-store.ts` (its `note()` helper takes the company), `deliver-reply.ts`, `deliver-store.ts`, `amendment-watch.ts`, `correspondence.ts`), the competitor insert, update and delete, the activity delete, and the evaluation upsert (`setWhere` on the company) name the company.
- **The review link (C-9 follow-up):** the public review submit wrote its verdict on the opportunity the request row named even when it was not the row's company's (C-9 had scoped the stage move only). It now loads the opportunity in the row's company first and writes no activity otherwise. Found by the new trigger.
- **Reads:** `briefs.ts`, `loss-intelligence.ts`, `next-action-state.ts`, `opportunity-analysis.ts`, `opportunity-steps-store.ts`, `pwin.ts` (its history helper takes the company) and the Activity, Competitors and Evaluation pages check the company in each statement. `evaluationRollup` takes the five scores only.
- **Isolation check:** `extractExportedFunctions` matched the first `{` after `function name(`, so a function whose parameters open with an object type on a later line was read as its parameter block: its body escaped the function rules and rule E (30 more actions, 2 API routes and 7 library functions are now checked). Fixed by matching the parameter list and skipping braces inside the return type. Two writes it surfaced, both after a scoped load, now carry the company: `approveCandidateAction` (`knowledge_extraction_candidate`) and `acceptInvite` (`allowlist` consumed). Also: a table gaining `organization_id` by `ALTER TABLE … ADD COLUMN IF NOT EXISTS` was not watched; fixed (96 tables, the firewall check's count).
- **Screens:** none changed. **Outside services:** none. **Replaced:** scoping these three tables through the opportunity only.
- **Tests:** `tests/isolation/tenant-audit-2026-12-part2d1.test.ts` (4 cases: the trigger fills, the trigger refuses on insert and on a change of opportunity, the actions store the company, another company's evaluation is untouched; all fail on `main`, the last only because the column is missing there); the C-9 test in `-part2c.test.ts` also asserts no activity lands on the other company's timeline (fails with the old submit). `pwin.test.ts` and `opportunity-source-backfill.test.ts` insert with the company.
- **Docs:** PLATFORM_MAP §1.3 (the checks; child tables) and §3.3 (the three tables); the audit report §3.2.

**Part 2d, design (PR #608, merged 2026-12-07).** `docs/design/BL-TENANT-AUDIT_PART2D_S1.md`: the ten child tables (`opportunity_activity`, `_competitor`, `_evaluation`, `proposal_section`, `compliance_item`, and the five `proposal_review*` tables) gain `organization_id`, backfilled from the parent, NOT NULL, `ON DELETE CASCADE`, an index leading with it, and a trigger per parent kind that fills it from the parent when an insert leaves it empty (code from the previous deployment keeps working while a deploy overlaps) and refuses a value that differs from the parent's. Each part brings its tables under every isolation and firewall rule, so the same PR scopes every read and write: the 15 writes by bare id, the two upserts (`setWhere` on the company), about 200 reads. Four PRs by family, one migration each (0208 to 0211). No visible change; no outside service.

**Part 2c-3, as built (PR #607, no migration).**
- **C-11, grants by account:** `opportunity_partner_member` rows are given to an address (the person may have no sign-in yet) and become the account's: `findPartnerGrant` and `listPartnerWork` (`src/lib/partner-users.ts`) take the person (`{ userId, email }`), fill `user_id` on this environment's rows still keyed by the address, then match by `user_id` only; a row with no account yet matches the address. When only an address is known (the colleague request's "already working on it" check), the account that owns it is looked up first. `revokeAllPartnerGrants` (C-1) closes the account's rows and the ones still waiting under its address. Callers: `requirePartnerOpportunity`, the Partner workspace page, `access-requests.ts`, `partner-request-links.ts`. Checked by hand and left on the address because their input is an address: `requestPartnerUser`, `grantColleagueRequest` (the duplicate check, which the live-row unique index on opportunity + address also enforces), `teamConflict`, `grant()` (already sets `user_id` for an existing account)
- **Deleted accounts:** `user_id` empties when an account is deleted (`ON DELETE SET NULL`), which would hand the grant back to the address. `revokeGrantsOfDeletedAccounts` closes the deleted accounts' active and asked-for grants in every environment after a super admin deletes one account or purges unverified ones (`src/lib/account-hygiene.ts`); audited `partner_user.revoke_all` with `reason: "account_deleted"` in each company's log and the staff log; the count goes in the `user.delete` / `user.purge_unverified` entry. Residual: a grant whose account was deleted before this change still matches its address; it needs the address to be made a partner user in that environment again by an admin
- **T-4, isolation check:** `scripts/check-isolation.mjs` watches `alias(tenantTable, "x")` as the table in every rule (reads, joins, writes, components); new rule H: a sql`` INSERT / UPDATE / DELETE naming a tenant table (by SQL name or `${table}`) must name `organization_id`, or carry an `isolation:` comment. Today: 3 raw writes, all scoped; no alias of a tenant table. Proved on a planted file (an aliased read and join, two unscoped raw writes, one explained) before removing it
- **Screens:** none changed. **Data:** `opportunity_partner_member.user_id` now filled on first match (the column existed, migration 0202). **Outside services:** none. **Replaced:** matching grants by address alone.
- **Tests:** `tests/isolation/tenant-audit-2026-12-part2c3.test.ts` (3 cases, all fail on `main`); three existing partner tests pass the person instead of an address.
- **Docs:** ADMIN_MANUAL (deleting an account closes its partner grants); PLATFORM_MAP (partner grants by account); the audit report §3.2 (C-11, T-4).

**Part 2c-2, as built (PR #606, migration 0207 `staff_audit_log`, applied automatically at deploy).**
- **Data:** `staff_audit_log` (`staffAuditLogs`): actor, email snapshot, action, resource, `target_organization_id` (no foreign key, so it outlives a deleted company), metadata, ip, user agent, time. No `organization_id`: not a tenant table. Never pruned. Indexes on time and on target company + time.
- **`src/lib/staff-audit.ts`:** `recordStaffAudit` writes the staff row always and, when given a company, the same entry to that company's `audit_log` (the behaviour before); `recordStaffRead` adds `category: "read"`. Best-effort like `recordAudit`. `readRequestContext` in `audit-log.ts` is now exported for it.
- **C-14:** the sites that skipped the audit or wrote only a log line when the staff account had no company now call `recordStaffAudit`: `admin/actions.ts` (super admin flag, disable, force reset, MFA reset, end all sessions, delete a company with `targetOrganizationId`), `admin/jobs`, `admin/migrations`, `admin/tiers/[id]`, `admin/promo-codes`, `admin/errors`, `admin/gold-set`, `admin/sam-notices`, `admin/samgov-keys` (re-encrypt), `admin/access-request-actions`, `lib/account-hygiene.ts`, `lib/addons.ts`. New audits: `cert_registry.pull`, `.import`, `.refresh`, `.retention.update` (`admin/sba-8a`).
- **C-15:** staff reads recorded: `platform.audit_log.list` and `.export` (with the filter and row count), `platform.admin_portal.view`, `platform.usage.view`, `tenant.view_admins` (also in that company's log). Not in scope: per-read records while staff are inside a company (impersonation); the filter dropdowns of the platform audit log, loaded with its list.
- **Screens:** none; the staff log has no screen yet (offered, not asked). **Outside services:** none. **Replaced:** the deploy-log lines for staff actions with no company.
- **Tests:** `tests/isolation/tenant-audit-2026-12-part2c2.test.ts` (4 cases, all fail on `main`).
- **Docs:** ADMIN_MANUAL §3 (the staff audit log; `tenant.view_admins`); PLATFORM_MAP §2.15's platform audit-log row and the engineer note, §3 Data (`staff_audit_log`), §8.7 items 90 (fixed), 91 and 92; the audit report §3.2.

**Part 2c-1, as built (PR #605, no migration).**
- **C-9, the public review link** (`src/app/(app)/opportunities/[id]/review/actions.ts`, `submitOpportunityReviewAction`): after the token lookup, the request update, the opportunity read, the auto-advance update and the sender's notification read all check the request row's `organizationId`; the claim is one `UPDATE … WHERE completed_at IS NULL RETURNING`, so a second submission of the same link is refused ("This review has already been submitted.") and audited once. The `.isolation-allow.json` reason for the function says so.
- **C-10** (`src/app/(app)/admin/orgs/[id]/users/actions.ts`, `superadminChangeMemberRoleAction`): the tenant admin's guard, a partner user keeps the Partner role; a person who is not a member is refused.
- **C-16, audits added:** `opportunity.create_from_solicitation` (`convertToOpportunityAction`, which now also refreshes the Dashboard and returns a fixed error message, not the exception's), `proposal.section.add` / `proposal.section.remove`, `knowledge_artifact.accept_kind_suggestion`, `knowledge_artifact.classification_backfill` and `knowledge_entry.quality_backfill` (one row per run with its counts).
- **C-17, audit only what matched:** `changeMemberRoleAction`, `setMemberStatusAction`, `removeMemberAction`, `revokeInviteAction` and their four super admin mirrors use `RETURNING` and refuse ("That person is not a member of this environment." / "That invitation was not found.") with no audit row when nothing matched; `decidePartnerRequest`'s rejection likewise. `removeMemberAction`'s unused admin-count read is gone.
- **Screens:** none changed; the messages above are new. **Data:** none new. **Outside services:** none. **Replaced:** nothing.
- **Tests:** `tests/isolation/tenant-audit-2026-12-part2c.test.ts` (7 cases; C-9's cross-organization case, C-10, C-16 and both C-17 cases fail on `main`).
- **Docs:** ADMIN_MANUAL §2.3b (the super admin keeps a partner a partner) and §4.1 (only what happened is recorded; the new audit actions); PLATFORM_MAP's review-link row and §8.7 items 37, 92 and 93; the audit report §3.2.  ·  next quarterly re-run due 2026-03

**2026-12 re-run, part 2b-2 as built (session FORGE AXI 62):** each
finding re-checked against `main` at `2d2ca6f` (files and lines found by
a read-only sweep, then verified by hand).
- **Screens changed:** none. A Stripe event whose customer is not bound
  to exactly one company changes no plan and no add-on (Admin Manual
  §6.9).
- **Data kept:** no change; no migration.
- **Audit:** no change (an audit row about a person with no session
  company yet now goes to an active membership, the oldest).
- **Code:** L-104/J-1: `runWinnerAnalysis`, `runProtestCheck` and
  `runProposalScan` select the proposal by organization before the
  feature gate, the quota and the rate limit, and key the limit
  `<feature>:<org>:<proposal>`; the compliance auto-map and pre-flight
  keys carry the organization too. L-1: `firstWorkspaceOf` takes an
  active membership, oldest first. L-2: `getAiFeatureBreakdown`'s tenant
  is required (`null`, every tenant, only on the superadmin usage page).
  L-5: `setWhere` on the organization in the upserts of
  `markSectionChatRead`, `buildCapabilityQuestions` and
  `rateGoldenDraft`. L-6: `syncStripeAddonSubscription` takes the tenant
  the webhook resolved from the customer binding and matches only its
  grants; `planOwnerOf` likewise. L-105: `selectViews` applies the
  organization and section itself. T-3: `check-isolation.mjs` rule G:
  every `.from(t)` of a tenant table in an action, route or library file
  checks `t.organizationId` in the same statement or carries an
  `// isolation: <reason>` comment (747 reads; two gained the predicate,
  `mergeSolicitationDocumentsAction` and `getSectionSignals`; 20 carry a
  reason: superadmin views, cron sweeps, public tokens, condition lists
  that start with the organization). Comments are blanked before rules
  F and G read a statement, so a comment never counts as the check.
- **Outside services and cost:** none (Stripe calls unchanged).
- **Replaced:** proposal-keyed AI limits spent before the ownership
  check; the optional tenant argument; first-match Stripe lookups.
- **Tests:** `tests/isolation/tenant-audit-2026-12-part2b2.test.ts`
  (another company's proposal id is refused by all three AI features
  before any limit is spent; a disabled membership is skipped) and a
  case in `tests/isolation/addons.test.ts` (another tenant, or none,
  cannot end an add-on). All three fail on `main`. The L-5 guards sit
  behind ownership checks that no request can pass for another company,
  so they are covered by the type check, not a runtime test.

**2026-12 re-run, part 2b-1 as built (session FORGE AXI 62):** the
joins, re-swept against `main` at `c743924` statement by statement
(the report counted 42; the sweep found 55 joins of a tenant table whose
statement never checked that table's own organization).
- **Screens changed:** none. A row whose foreign key points into another
  company now matches nothing instead of bringing that company's title,
  agency or description into the read.
- **Data kept:** no change; no migration.
- **Audit:** no change.
- **Code:** 53 joins in 38 files (actions, libraries and three server
  components) now carry `eq(joined.organizationId, base.organizationId)`
  in the join condition; the two review reads in the review actions that
  join a review to its proposal check `proposals.organizationId` in the
  WHERE. `scripts/check-isolation.mjs` rule F: every join of a tenant
  table in an action, route, library or component file must check that
  table's `organizationId` in the join condition or the same statement
  (`teamMemberWhere` counts for `memberships`); no allow-list, since the
  predicate is always correct. It checks 168 joins.
- **Outside services and cost:** none.
- **Replaced:** foreign-key-only join conditions.
- **Tests:** `tests/isolation/tenant-audit-2026-12-part2b-joins.test.ts`
  (a lesson of one company pointing at another's opportunity and
  proposal returns none of their titles; a proposal pointing at another
  company's opportunity reads no customer voice; the company's own rows
  read as before). Two of the three fail on `main`. Rule F was checked by
  restoring one file's old joins: the gate fails on both.

**2026-12 re-run, part 2a-2 as built (session FORGE AXI 61):** each
finding re-checked against `main` at `79b034b`.
- **Screens changed:** an invite link that is wrong, revoked or already
  used opens "Invitation not found" with "If you have already accepted
  it, sign in; otherwise ask your admin to resend it." (the "already
  used" and "awaiting approval" pages now need the link's token too);
  a proposal's HTML render opens in a sandboxed view (no script runs).
- **Data kept:** `opportunity_review_request.token` holds the sha-256
  (hex) of the link's token; migration 0206 hashes the existing rows
  (idempotent, not destructive; links already sent keep working).
  `EXPECTED_LATEST_MIGRATION` is 0206.
- **Audit:** no change.
- **Code:** R-5: `isKeyInOrg` before every storage read in the render
  download, `recordSubmissionAction`'s render copy, `readSubmissionFile`,
  the correspondence reply and attachment reads and the submission send
  job; `getVerifiedObject` for the teaming-agreement download and the
  submission file download (uploaded receipts checked against their
  upload record); the HTML render served with `Content-Security-Policy:
  sandbox` and `nosniff`. R-8: `inviteLanding` (`src/lib/invite-landing.ts`,
  moved out of the sign-up page) checks the token first;
  `reviewTokenHash` in the review actions; the page's stale isolation
  allow-list entry removed, the review entries' reasons updated.
- **Outside services and cost:** none.
- **Replaced:** the prefix `startsWith` checks; the plain-text review token.
- **Tests:** `tests/isolation/tenant-audit-2026-12-part2a2.test.ts` (a
  render row pointing at another organization's object, or with `..`,
  refused; the HTML render sandboxed; the download paths use the shared
  checks; a review link found by its raw token only; migration 0206
  hashes an old token, twice safely, and the link still opens; an
  invite shows nothing without its token). Five of the seven fail on
  `main`; the two invite tests exercise the new function only.

**2026-12 re-run, part 2a as built (session FORGE AXI 61):** each
finding re-checked against `main` at `7aba23c` before the fix.
- **Screens changed:** none visible, except the reset page's limits:
  **Forgot password?** allows three emails an hour per address (and five
  per IP, as before) and setting the new password ten tries an hour per
  IP and per address ("Too many attempts. Try again later."). The reset
  and verification emails go out just after the page answers.
- **Data kept:** no new table or column; new `rate_limit_counter` keys
  `forgot-password:email:*`, `reset-password:ip:*`, `reset-password:email:*`.
- **Audit:** no change (none of these routes audits).
- **Code:** `src/lib/cron-auth.ts` (`verifyCronAuth`, `sameSecret`: both
  sides hashed and compared with `timingSafeEqual`), used by all 17 cron
  routes in place of 17 copies of `auth !== expected` (R-1);
  `scripts/check-isolation.mjs` recognises it as the cron gate. The cron
  routes answer "Cron run failed; see logs." (and `solicitation-key-dates`
  names only the parts that failed), the AI chat and draft streams "…
  failed. Try again in a moment.", the collab token "Could not start the
  editing session."; the detail goes to the log (R-2).
  `consumeTokenDetailed` in `src/lib/tokens.ts` spends a token with one
  `DELETE … RETURNING` (R-6). `forgot-password` and
  `resend-verification` do the account lookup and the email in
  `runInBackground` after answering, so the timing is the same either
  way; the limits fail closed (R-4, R-7).
- **Outside services and cost:** none new (Resend as before).
- **Replaced:** the 17 inline cron checks.
- **Tests:** `tests/isolation/tenant-audit-2026-12-part2a.test.ts` (the
  helper's three answers; every cron route uses it and returns no
  `err.message`; the AI and collab routes neither; racing consumptions
  (the shared test pool does not reproduce the race, so this guards
  the behaviour, not the race); an expired token refused and removed;
  forgot-password's fourth request from a new IP refused; reset-password's
  eleventh refused).

**2026-12 re-run, part 1 as built (session FORGE AXI 60):** five read-only
sweeps over `main` at `89c6573` (API routes, the server libraries in two
halves, actions and pages, the schema and allow-lists): 0 P0, 0 P1, 9 P2,
45 P3; no cross-tenant read or write. The new risk is inside a tenant:
the Partner role gave outsiders an active membership that older code
took for "the team".
- **Screens changed:** the opportunity's Partners tab, in an
  ITAR-restricted environment, shows "I confirm this person is a US
  person" under **Make partner user** and behind **Approve** (C-2);
  every person picker (opportunity owner, proposal leads, reviewers,
  mentions, plan roles, notification rules, AI caps, contact owners)
  leaves partner users out (C-3); an owner, lead or reviewer from
  outside the team is refused with "Choose a person on your team." (C-4,
  S-2); **Resend verification** on the signed-out sign-in and
  verify-email pages works again (R-9, it was never on the signed-out
  allow-list).
- **Data kept:** no new table or column. A partner grant now carries the
  US-person attestation onto the `membership` or the `allowlist`
  invitation (existing `us_person_attested` columns); removing a member
  sets their `opportunity_partner_member` rows to `revoked` (C-1).
- **Audit:** `partner_user.revoke_all` (the person, the reason, the
  opportunities closed); `partner_user.grant` / `.approve` carry
  `itarRestricted` and `usPersonAttested`.
- **Code:** `src/lib/team-members.ts` (`teamMemberWhere`,
  `teamMemberIds`, `notTeamMembers`); `revokeAllPartnerGrants` in
  `src/lib/partner-users.ts`, called by `removeMemberAction` and
  `superadminRemoveMemberAction`; org predicates added to the
  parent-first reads in the outcome and brain actions, `protest-check`,
  `winner-analysis`, `proposal-scan-run`, `companies` and
  `createProposalAction` (C-5, C-6, L-100 to L-102, C-8).
- **Gates:** `scripts/check-isolation.mjs` fails on an allow-list entry
  that no longer excuses anything (T-1); six stale entries removed and
  the `admin/**` reason corrected (T-2).
- **Outside services and cost:** none.
- **Replaced:** "active membership" as the definition of the team.
- **Tests:** `tests/isolation/tenant-audit-2026-12.test.ts` (removal
  closes grants; ITAR refusal and storage; partner users out of pickers;
  a foreign owner refused; the signed-out allow-list).
- **Tracked for part 2:** the report's §3.2 (S-1, a NOT NULL
  `organization_id` on ten child tables; the cron secret compared in
  constant time; error bodies; token races; rate limits; R2 key checks;
  FK-only joins; the per-statement read rule in the checker; hygiene).
- **For the owner:** C-13, who may tick "Shared with partners" (today
  any role, a viewer included); R-3, the open sign-up form naming the
  company (already on the open list).

**2026-09 re-run (PR #261):** the codebase grew from 14 to 20 API routes
and 32 to 43 tenant-scoped tables since June, and Phases A–C moved most
DB reads into `src/lib` server-only modules that the static checker
never inspected. This pass (a) widens `scripts/check-isolation.mjs` to
API route handlers, server-only libs and pgvector statements, (b) adds
`scripts/check-tenant-firewall.mjs` asserting NOT NULL + CASCADE FK +
leading org index + schema parity for every tenant-scoped table
(follow-ups #1 and #3 from the June report), and (c) re-audits all four
surfaces into `docs/audits/07-multi-tenant-firewall-2026-09.md` with
fixes in the same PR.

Comprehensive audit of every server action, API route, server-component DB query, and admin path for `organizationId` scoping. We have `npm run check:isolation` covering server actions today, but the audit covers cases the static checker can't see:
- API route handlers (not server actions)
- Server components fetching data without going through a tenant-gated helper
- Admin / superadmin paths that intentionally cross tenants (must be allow-listed with a documented reason)
- DB-level guarantees: every `organization_id` column has a NOT NULL constraint + an index covering tenant-scoped queries

Deliverable: `docs/audits/06-multi-tenant-firewall-2026-06.md` with findings + a remediation PR for each hole.

### BL-FILE-ACCESS — a team lead role, approval to share, protected files
**Priority:** P1  ·  **Effort:** M–L  ·  **Status:** ⏳ recorded (PR #600); design after all of BL-TENANT-AUDIT part 2 (owner, 2026-12-05: "After all security steps")

Asked 2026-12-05 (session FORGE AXI 60). The audit (BL-TENANT-AUDIT
2026-12, C-13) found that any role, a viewer included, can tick "Shared
with partners" on an opportunity's file. Asked who should be allowed,
the owner answered: "We need to create a team lead role, the proposal writer should need team lead approval to share files. We also need to protect some files, such as ones that have pricing from anyone unless authorized".

Three parts, each needing the owner's choices before it is built:
1. **A Team lead role** beside admin, capture, proposal, author,
   reviewer, pricing and viewer: what else a team lead may do, and
   whether it is per environment or per opportunity.
2. **Sharing with partners needs approval.** A proposal writer's tick
   becomes a request a team lead approves (or rejects with a reason,
   audited per convention 16) before the partner sees the file; who
   may share without approval (team leads, admins).
3. **Protected files.** A file can be marked protected (pricing first):
   only people authorised see or open it, on the team as well as
   partners; who marks it, who authorises, and whether pricing files
   are protected automatically.

### BL-TENANT-DRIFT — schema.ts ↔ SQL mirror + drizzle-kit push guard
**Priority:** P2  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #266)

Found by the 2026-09 firewall re-run
(`docs/audits/07-multi-tenant-firewall-2026-09.md`, schema F-10): eight
index and column details exist only in `drizzle/*.sql` and not in
`src/db/schema.ts` — the `knowledge_artifact_chunk` and
`solicitation_assignment` indexes, the protest-check org index and
`timestamptz` columns, the `section_draft_signal` section FK, the
`knowledge_artifact` partial unique + outcome-label indexes, the
`payment_event` / `tenant_subscription` partial indexes, and the
`vector(1536)` column types. Harmless while migrations are applied from
the SQL files, but `npm run db:push` would compute a diff from
`schema.ts` and drop every one of them. Deliver: mirror them into
`schema.ts` index callbacks (`.where(sql\`…\`)` for partials,
`{ withTimezone: true }`, the FK); put `db:push` / `db:generate` behind
an explicit confirmation wrapper so the SQL-file pipeline stays the
single write path; optionally a `scripts/check-schema-drift.mjs` that
diffs `pg_indexes` against both sources in CI.


**Delivered:**
- `src/db/schema.ts` now declares everything the SQL created: the
  `knowledge_artifact_chunk` artifact/org indexes and its `ivfflat`
  cosine index (`.using("ivfflat", …op("vector_cosine_ops")).with({lists:100})`),
  `solicitation_assignment` solicitation/user indexes, the
  `protest_check_org_idx` plus `timestamptz` on `proposal_protest_check` and
  `solicitation_document`, the `section_draft_signal.section_id` FK to
  `proposal_section`, the `knowledge_artifact` outcome-label index and the
  partial unique `knowledge_artifact_proposal_harvest_unique` (expression +
  `.where`), the `knowledge_entry` outcome-label index, and `.where()` on the
  four `payment_event` / `tenant_subscription` partial indexes. Both
  `embedding` columns use a `vector1536` `customType` so the declared SQL type
  is `vector(1536)` while the JS type stays the string every call site uses.
- `scripts/drizzle-kit-guard.mjs`: `db:push`, `db:generate`, `db:migrate`
  refuse to run unless `FORGE_ALLOW_DRIZZLE_KIT=1`, with the reason printed.
- `scripts/check-schema-drift.mjs` (`check:drift`, in the isolation CI job and
  `check:all`): static parity of index names, UNIQUE flag and partial-ness
  between `drizzle/*.sql` (net of DROP/RENAME) and `schema.ts`, both
  directions; exceptions in `.schema-drift-allow.json`. Tested in
  `tests/ai/schema-drift.test.ts`.
- No SQL change: the database already has all of this. The PR carries the
  `schema-no-migration` label for the coupling gate.
### BL-STAB — Stabilization: issues from the owner's testing (2026-10-08)
**Priority:** P0  ·  **Effort:** XL (one PR per issue or phase)  ·  **Status:** ✅ BL-STAB-1 shipped (PR #359, #360) · ✅ BL-STAB-2 shipped (2a in PR #361 to #363, 2b in PR #364, 2c in PR #365 and #368, 2d-1 in PR #369, the R2 size fix in PR #374, the upload sweep 2d-2 in PR #389, GSA attachments 2d-3 in PR #390, knowledge corpus 2e-1 in PR #391, storage meter and zip checks 2e-2 in PR #392, deletes and templates 2f-1 in PR #393 and #394, chat attachments 2f-2 in PR #395, contacts import and paste guards 2f-3 in PR #396) · ✅ BL-STAB-9 shipped (PR #366, #367) · 🔄 BL-STAB-4 (4a shipped in PR #368) · ✅ BL-STAB-6 shipped (PR #369) · ✅ BL-STAB-7 shipped (7a in PR #370, 7b in PR #371, 7c in PR #372, 7d in PR #373, 7e in PR #388) · ✅ BL-STAB-10 shipped (10a in PR #375, 10b in PR #376 to #383 and #385, 10d in PR #385, 10e in PR #386; 10c, a reserve for the shared key, waits on the quota logs) · ✅ BL-STAB-11 shipped (PR #399) · 🔄 BL-STAB-8 (8a shipped in PR #415, #416 and #439 to #445; 8b shipped in PR #446 to #448 and #450; 8c verified mobile phone and 8d Cloudflare not started) · 🔄 BL-STAB-3 (3a in PR #515, 3b in PR #516; 3c queued) · ⏳ 4b and 5 not started

The owner began testing the shipped features end to end (2026-10-08):
"here are some initial problems that we need to address before we move
forward, put everything else in backlog for now. Lets get what we have
working first before we advance more." And on how: "I don't want you
[to] bandage them but actually address them with long term use in
mind. Bandage will come off but a true fix will stay."

**Rules for this list:**
- New development (BL-AIX 2c-2 onward, BL-16 API Slice 2c) waits until
  this list is done. New issues the owner reports are added here.
- Each issue is fixed at its root cause, which the entry records.
  Workarounds that hide a failure are not accepted.
- One PR per issue, in the order below unless the owner reorders.

**Issues:**

- **BL-STAB-1 — A solicitation parse fails.** ✅ shipped (PR #359);
  review fixes ✅ shipped (PR #360).
  - **Symptom:** The OED RFP (.docx) showed "Failed · failed after 1
    attempt". The parse error was "AI response didn't match the
    expected shape (requirements: Invalid input)."
  - **Root causes:**
    1. **A redundant list.** The text front-matter call also asked
       for a ranked list of up to 50 requirements, though the full-text
       sweep reads every window for them and replaces that list. A long
       nested list is the part of a tool answer a model most often
       returns malformed; here it came back as JSON text instead of a
       list.
    2. **All-or-nothing validation.** One bad field failed the whole
       parse.
    3. **A useless error.** zod's English messages live in a module
       its package marks as free of side effects, so production
       bundles drop it. Every validation error in production read just
       "Invalid input", with no expected or received type.
    4. **Key dates never saved.** They were not in the schema, so
       validation stripped them and no text parse ever saved key dates.
  - **Fix:**
    - **Gateway, every structured AI feature** (`decodeNestedJson` in
      `src/lib/ai.ts`):
      - A list or object sent as JSON text is decoded against the tool
        schema the model was shown, before validation.
      - It is decoded only where the schema expects a list or object
        and allows no string, so free text is never touched.
      - Decoded paths are logged with the feature and model.
    - **Text parses:** the front matter (`solicitationFrontMatterSchema`)
      asks for metadata, Section L/M summaries and key dates only. The
      requirements come from the sweep alone. If every sweep window
      fails, the parse fails with the reason; it is not saved as a
      document with no requirements.
    - **Field-by-field fallback.** Each field degrades on its own: a
      missing or malformed value becomes empty, null or "other". Key
      dates and vision-read requirements drop only the entries that
      cannot be read. The tool schema still shows the model every
      field's type and allowed values.
    - **Key dates are saved** from text parses.
    - **Error text that survives production** (`src/lib/zod-issues.ts`):
      when zod's message is the bare fallback, the issue is described
      from its own fields ("requirements: expected array, received
      string"). Used by the gateway, `parseAiJson`, and the
      notification-rule, promo-code and tier forms.
    - `solicitation_extract` prompt version 2026-10-08.1.
  - **Tests:**
    - `tests/ai/structured-repair.test.ts`: decoding, free text left
      alone, the OED shape, prose answers, field fallbacks, the tool
      schema the model sees, and issue descriptions without zod's
      messages.
    - `tests/isolation/solicitation-provenance.test.ts`: the production
      answer shape end to end, front matter without requirements, key
      dates kept, and a sweep with every window failing.
  - **Review fixes** (an adversarial review of PR #359: three reviewers,
    each finding put to a skeptic; four upheld, two refuted but fixed
    as cheap hardening). ✅ shipped (PR #360).
    - **The sweep reads each requirement on its own.** Since the sweep
      is now the only source of a text document's requirements, its
      schema got the same treatment as the front matter: one entry with
      `"kind": "Must"` or `"ref": null` no longer rejects the window
      (and, for a one-window document, the parse). Kinds and the
      document and key-date types are shown to the model as their
      allowed values but read in any wording and mapped in code
      (`requirementKindOf`, `choiceOf`); an entry without text is
      dropped on its own.
    - **A window too short to split** (under 8,000 characters, so every
      short RFQ, amendment and companion document) is read once more
      when its answer is unreadable, as a longer window is split and
      re-read.
    - Decoding repairs on the Batches API path (nightly scout triage)
      are logged like live ones (`logRepairs`).
    - Decoding leaves a value alone where a union has several list or
      object branches, rather than guessing which one the model meant.
    - `describeZodIssue(issue, undefined)` now reports "received
      undefined" (an explicit `undefined` used to read as "no input").
    - The admin manual and `extraction-eval.ts` no longer say intake
      keeps the sweep only when it beats the front pass.
    - `solicitation_extract` prompt version 2026-10-08.2.
    - Tests: `tests/ai/structured-repair.test.ts` (lenient entries and
      types, union branches, explicit undefined) and
      `tests/isolation/solicitation-provenance.test.ts` (a one-window
      RFQ with odd entries parses; a short window's unreadable first
      answer is read again).
- **BL-STAB-2 — Attachments capped at 1 MB.** ✅ shipped (PR #361 to
  #396; phases below).
  - **Symptom:** Larger files are refused. The owner: "we cannot have
    the 1MB cap on any attachments, as some can be much larger".
  - **Root cause (corrected after reading Next 14.2's action handler):**
    every upload is posted through a server action. Next applies its
    1 MB `bodySizeLimit` to a multipart action only as the size of each
    text field, so files are really capped by Vercel's request body
    limit, about 4.5 MB; the 1 MB limit stops non-file action bodies
    such as the contacts import text. Raising either setting would only
    move the cap, never remove it.
  - **Fix (designed by three independent proposals — security-first,
    simplicity-first, operability-first — scored by two judges; the
    operability design won, with grafts from the other two):**
    - The browser uploads straight to R2 with a short-lived presigned
      PUT, signed with a server-chosen type and the declared size, to a
      key the server builds from the organisation and a random id.
    - A tenant-scoped upload ledger (`file_upload`) records every key
      the server signs; the server checks each stored file (size, type,
      the first bytes) before a typed action claims it, crash-safe
      without transactions; parses read from storage through the
      existing durable jobs.
    - Limits become policy: a per-file cap (500 MB default), per-tenant
      storage and daily ingress, and per-format read budgets (a file
      too big to read is kept and says so).
    - Covers every upload path; dictation stays a deliberate exception
      (4 MB audio, never stored).
  - **Design of record:** `docs/design/BL-STAB-2_DIRECT_UPLOADS.md`
    (data model, every file and signature, security checks in order,
    per-path conversion, limits, operator steps, tests, phasing).
  - **Phases** (one PR each, in order):
    - **2a — storage verbs and a readiness check.**
      - ✅ Part 1 shipped (PR #361): SigV4 presigned URLs
        (`presignUrl`, checked against the AWS query-string example) and
        storage `head` / `delete` / `presignPut`.
      - ✅ Part 2 shipped (PR #362): `storage.ts` is server-only; every read and
        write carries the object's ETag; ranged reads (`getRange`); a
        deadline that also covers reading the body (30 s + 2 s per MB,
        at most 4 min; it used to end when the headers arrived); the
        memory cache on `globalThis` (route handlers and server actions
        are separate module copies); `UPLOAD_SIGN_CONTENT_LENGTH=0`
        lever; `uploadTransport` and `memoryStorageRefused`.
      - `storage-diagnostics.ts` and **Admin → Jobs → File storage**:
        a server probe (credentials, presigned upload, whether R2
        enforces the signed size and type, the bucket's CORS rule per
        origin) and a browser self-test that uploads 1 KB exactly as a
        user's file will travel. Audited `admin.storage.probe` /
        `admin.storage.self_test`.
      - Browser helpers: `putWithProgress` (XHR with progress) and
        `upload-client-logic.ts` (failure classes, backoff, smoothed
        progress, messages).
      - Settings → Integrations shows File storage; the boot check logs
        an error when production or staging run on memory storage.
      - Admin manual: per-environment buckets, the CORS rule, the
        lifecycle rule, the egress host, the check.
      - Tests: the R2 upload-link vectors (from an independent SigV4
        implementation) and tamper cases, the R2 adapter against a
        mocked fetch (including a stalled body hitting its deadline),
        the client logic, the probe in memory mode.
      - ✅ Follow-ups shipped (PR #363): the adversarial review of PR #362 could not
        run (the reviewers hit the account's weekly spend limit, which
        resets 2026-10-10), so the PR was reviewed by hand. Two fixes:
        a download without a `content-length` now gets the longest
        deadline instead of the shortest; and the browser self-test no
        longer reports success when the file arrived but the browser
        could not read storage's answer (real uploads would fail), and
        names the CORS rule instead.
    - **2b — the upload ledger** (dark launch: nothing calls it yet).
      ✅ shipped (PR #364).
      - Migration 0125 `file_upload` (tenant-scoped; five indexes, one
        partial for the sweeper), mirrored in `schema.ts`.
      - `upload-policy.ts` (pure, browser-safe): purposes and their
        formats, per-file limits (`UPLOAD_MAX_FILE_MB`), transient vs kept,
        what each may be filed as; display-name sanitising (control and
        text-direction characters, separators, leading dots, 255 bytes);
        server-chosen content types; server-built keys and
        `isKeyInOrg`; link lifetimes.
      - `upload-verify.ts` (pure): what the first bytes show (PDF, zip,
        images, text; programs, HTML, SVG, older Office files refused).
      - `uploads.ts`: intent (environment, file, rate, per-user caps,
        daily volume per organization, signed link), complete (exact
        size, signed type, first bytes; rejects delete the object),
        claim / finish / release / fail (one conditional UPDATE each, the
        record id allocated up front so a retried claim reuses it, a
        claim stuck over 2 minutes taken over), peek for batches,
        cancel, reserved bytes. Audited.
      - `uploads/actions.ts`: request (refused while impersonating;
        templates need an org admin and the feature; diagnostics need a
        platform admin), complete, cancel.
      - Tests: `tests/ai/upload-policy.test.ts` (pure) and
        `tests/isolation/uploads.test.ts` (Postgres: the full path, each
        refusal, concurrent claims, another organization or user locked
        out, cancel, reserved bytes).
    - **2c — new solicitations and amendments upload straight to
      storage** (the owner's main path), with per-file progress, retry
      and cancel. ✅ shipped (PR #365). Run the readiness check on
      production, staging and a preview before relying on it; the
      `UPLOAD_TRANSPORT=proxy` lever covers a failing CORS rule.
      - Browser: `uploadFile` (link → PUT with progress, retry with
        backoff, one link renewal, check), `useUploadQueue` (several at
        a time, retry, cancel, a leave-page warning) and `UploadQueue`
        (progress bar, speed, time left).
      - Server: `createSolicitationFromUploadAction` replaces the
        multipart `uploadSolicitationAction` (parent checked before the
        claim; record id from the claim; a repeat files nothing new;
        audit carries the upload id); the parse reads from storage.
        Re-parse checks the file with a HEAD instead of downloading it.
      - Parse jobs read through `loadUploadBytes`: the key must be the
        job's organization's, the size is checked against the format's
        read budget before any download (`parseBudgetBytes`,
        `UPLOAD_PARSE_SCALE`), the file must match its check (size and
        ETag, `getVerifiedObject`), and an older binary Office file gets
        a clear message. Companion-document parses use it too.
      - `PUT /api/uploads/[uploadId]`: uploads through the app for the
        memory fallback and the `UPLOAD_TRANSPORT=proxy` lever (type and
        length checked before the body is read).
      - `maxDuration = 300` on the new-solicitation and solicitation
        pages. The amendments panel's status colours moved to theme
        tokens.
      - Tests: `tests/ai/upload-policy.test.ts` (read budgets, pickers)
        and `tests/isolation/uploads-solicitation.test.ts` (filed once
        and parsed from storage; amendment parent checks; a changed,
        oversize or foreign file refused at parse; through-the-app
        checks before reading).
    - **2c follow-ups (post-merge review, 2026-10-08).** ✅ shipped (PR #368, with
      BL-STAB-4a); every item below is fixed there, with tests. A review of PR #365 found these; each was verified by
      tracing the code:
      - **The upload queue gets stuck when a server action throws.**
        `useUploadQueue.run` has no try/finally, so the item stays in
        "uploading"/"saving", its concurrency slot is never freed (New
        Solicitation runs one at a time, so every later file waits), and
        leaving the page keeps warning. Fix: try/finally; a thrown action
        becomes a failed row with Retry.
      - **Retry after a filing failure uploads the file again** under a
        new upload, leaving the checked one unused. Fix: retry re-files
        the stored upload (the claim is idempotent).
      - **Cancel during "Checking" or "Saving" does nothing**; the record
        is still created. Fix: honour the signal before the check and the
        filing; no Cancel once filing has started.
      - **Leaving the page inside the app** gives no warning, and the
        upload's `router.push` later pulls the user back. Fix: no
        navigation after the form unmounts.
      - **Memory storage on a Vercel preview without R2:** the upload is
        accepted, then the filing (another instance) finds no bytes and
        the parse fails with a misleading "re-upload". Fix: refuse uploads
        with memory storage on any Vercel deployment, with a message that
        names the missing R2 setup.
      - **Proxy mode, a lost PUT response:** the retried PUT gets 409 and
        the client cancels (deletes) the upload it had stored. Fix: on 409
        ask for the upload's state (complete is idempotent).
      - **Re-parse reports any storage error as "no longer in storage".**
        Fix: tell "not found" from "storage unreachable".
      - **The parse reads the whole object before comparing its size and
        ETag** with the ledger. Fix: HEAD first.
      - **Smaller:** the browser size check and the "up to" label ignore
        `UPLOAD_MAX_FILE_MB` (and the label shows 524.3 MB for 500 MiB);
        the new-solicitation page still says "25 MB cap per PDF in v1";
        a file dropped while an upload runs is discarded silently;
        AmendmentsPanel's per-file number map; the "too large to read"
        wording near the budget and for images; legacy keys with a
        backslash in the file name; the progress bar's accessible value;
        two docs claims (who can open File storage; `UPLOAD_PARSE_SCALE`
        and images); two tests that would pass if the ETag or
        size-before-download guard broke.
    - **2d-1 — companion documents upload straight to storage, several
      at once (with BL-STAB-6).** ✅ shipped (PR #369).
      - `addSolicitationDocumentFromUploadAction` replaces the multipart
        `addSolicitationDocumentAction` and its 25 MB cap: the parent is
        checked before the claim (a wrong parent leaves the upload
        usable), the document is recorded under the claim's id and the
        upload's key (a retry returns the same document), an unknown
        type is filed as "other", the parse reads from storage, and the
        audit carries the upload id.
      - Re-parse checks the file with a HEAD instead of downloading it,
        and tells storage that can't be reached from a file that is gone.
      - The panel moves onto the upload queue (two at a time, progress,
        retry, cancel) and its colours onto theme tokens; a failed parse
        shows its reason.
      - Tests: `tests/isolation/uploads-documents.test.ts` (filed once
        and parsed from storage; unknown type; foreign parent refused
        before the claim; Re-parse unreachable vs gone) and the type
        guesses in `tests/ai/upload-policy.test.ts`.
    - **2d-fix — text files read as 0 bytes on R2.** PR #374.
      - **Symptom (owner, 2026-10-10, first production R2 setup):**
        Check storage was green, but Test from this browser said
        "Storage answered 200, and holds 0 bytes instead of 1024".
      - **Root cause:** FORGE's requests to R2 let fetch offer gzip/br.
        Cloudflare's edge compresses text answers of about 50 bytes or
        more and drops their Content-Length, and `head()` read the
        missing length as 0. The file had arrived whole: R2 enforces the
        signed size. Every `.txt` / `.csv` upload over about 50 bytes
        would have been rejected as a size mismatch and deleted (PDF,
        Office and image types aren't compressed). Check storage used a
        16-byte file, too small to be compressed, so it never saw this.
      - **Fix:** every R2 request asks for the bytes as stored
        (`accept-encoding: identity`, unsigned). `head()` never turns a
        missing or re-encoded length into 0: it asks for the size with a
        one-byte range read (Content-Range), else fails. Check storage
        uses a 1 KB text file, and the browser self-test names a
        read-back error instead of saying the file is gone.
      - **Tests:** the identity header, the range fallback (206, an empty
        object's 416, no size at all), and the real fetch against a
        stand-in edge that compresses like Cloudflare; mutation-checked.
    - **2d-2 — abandoned uploads cleaned up by the jobs cron.** ✅ shipped
      (PR #389).
      - **The sweep (`sweepUploads`, in the jobs cron; 60 + 15 + 165 s):**
        expired `pending` and day-old `stored` uploads are failed and
        deleted — unless a record holds the file (a save that landed but
        reported an error put the claim back), which is finished instead;
        a filing still `claiming` after 30 minutes (longer than any
        request) is finished when its record holds the file, else failed
        once the day to retry is over; due objects are deleted with
        backoff on failure; rows are pruned 90 days after their object
        (migration 0131 indexes `purged_at`). Every change holds only if
        no other request changed the row meanwhile. Never deleted: a file
        a record keeps (also excluded by the query, not only by its null
        `purge_after`), or a key that isn't the one FORGE built for that
        upload. A record the sweep finishes first gets the parse its
        filing never queued (`queueMissingParse`; never a second one); if
        that fails, the row waits for the next tick.
      - **Claims hardened (adversarial review):** `finishClaim` sets
        `claimed` and clears `purge_after` in one statement (in two, a
        claim finished at the end of its day could look due for
        deletion); `finishClaim` / `releaseClaim` / `failClaim` take the
        claim's own `claimedAt`, so a slow request never undoes or
        finishes a claim a retry took over; the new-solicitation and
        companion-document actions queue the parse before finishing the
        claim, so a filing that dies in between is never left unparsed,
        and a retry of a filing whose parse already ran doesn't parse it
        again.
      - **Second review (9 of 15 upheld):** the sweep queued the parse
        after marking the filing finished, so a failed queue was never
        retried — now before; the rerun double parse above; a browser PUT
        could outlive its link and land after the sweep's delete,
        leaving a file nothing tracks — the browser now stops a PUT 10
        minutes after its link expires (counted from when the link was
        issued; the sweep deletes at 15); the tests below.
      - **Tests:** `tests/isolation/uploads-sweep.test.ts` — each
        transition; a retry, a late finish and a late check landing
        between the sweep's read and write; a put-back claim whose record
        holds the file, its parse queued once, and a failed queue retried
        next tick; a dead filing's record parsed, an already parsed one
        not again; a slow request's late release or finish after a
        takeover; a record holding another file; transient re-delete; no
        second delete; kept files and rewritten keys never deleted;
        delete backoff; pruning; the row cap.
        `tests/isolation/uploads-solicitation.test.ts` — a retry after a
        parse ran doesn't parse again; one after a refused save does.
        `tests/ai/upload-client-logic.test.ts` — the PUT's time limit.
        Fourteen guards mutation-checked: each, broken, fails a test.
      - **Split out (diff cap):** GSA paste attachments upload straight
        to storage — built and reviewed with this phase, shipped as 2d-3.
    - **2d-3 — GSA attachments upload straight to storage.** ✅ shipped
      (PR #390; built and reviewed with 2d-2, split out for the diff cap).
      - `createOpportunityFromGsaAction` takes a typed object with
        `uploadIds` instead of multipart files (five of 25 MB inside one
        request → 20, each up to the upload policy's limit). Every id is
        checked (`peekStoredUploads`, which now names each file) before
        anything is created; one that can't be filed is named with its
        reason while the opportunity is still created.
      - Each attachment is filed on its own (`fileAttachment`, never
        throws): claimed, recorded as a solicitation under the claim's
        id, its parse queued, then the claim finished. An insert error
        puts the claim back (with its stamp); an attachment an earlier
        attempt saved stays on its opportunity with its parse ensured;
        the opportunity is audited either way.
      - The parses run one after another in one background run
        (`runDurableBatch`) that starts no job after two minutes; the
        jobs cron runs the rest without losing an attempt to a killed
        instance.
      - The page uploads each file as it is picked (progress, retry,
        cancel), creates only once every file is up, locks the list once
        Create is pressed, marks each file filed or not filed, and names
        the files it couldn't file (the `?attachmentsSkipped=` count it
        used to pass was read by nothing). Cancel pressed while a file is
        being checked now cancels it on screens with no filing step; a
        stored, unfiled file removed from any upload list is deleted at
        once. 300 seconds per request.
      - **Review of PR #390 (5 of 14 upheld):** removing a stored upload
        from a list (a cancel) could delete the file of a record whose
        save landed but reported an error — `cancelUpload` now never
        touches a file a record holds (the sweep finishes that filing);
        a GSA attachment whose insert landed with its answer lost was
        shown "not filed" (adding it again would duplicate it) — it is
        now filed; the batch-budget test no longer depends on the clock
        (`runDurableBatch` takes one). Both guards mutation-checked.
      - **Third review of 2d-2's fixes (6 of 8 upheld), fixed here:**
        two sweeps at once (a duplicate cron delivery) could each queue a
        parse — the database now keeps one open job per record (migration
        0132: a partial unique index; existing duplicates failed with a
        note) and `enqueueJob` inserts ON CONFLICT DO NOTHING, which also
        closes the old double-click race; a retry that re-created a
        record the user had deleted skipped its parse — now any record
        the request created is parsed; a retry started late in a link's
        life failed as "too slow" — it now gets one fresh link; the PUT
        limit runs on a monotonic clock; the 15-minute window is one
        shared constant (`PENDING_GRACE_MS`) the browser's limit derives
        from. Tests: a failed queue on a dead claim retried next tick;
        two concurrent sweeps and two concurrent enqueues yield one job;
        a re-created record parsed; the intent's window; `uploadFile`'s
        time limit, cancel and renewal with a stubbed XHR
        (`tests/ai/upload-client.test.ts`). Seven more guards
        mutation-checked.
      - **Tests:** `tests/isolation/gsa-attachments.test.ts` — the same
        person's upload from another organization named while the
        opportunity is created; files linked and parsed in order in one
        run; an already-filed file named; a file an earlier attempt saved
        left on its opportunity with its parse queued; one failed insert
        named and put back while the rest are filed and audited; the
        batch's budget; over 20 refused before anything is created. Five
        guards mutation-checked.
    - **2e-1 — knowledge corpus uploads straight to storage; extraction
      as a durable job.** ✅ shipped (PR #391).
      - `createKnowledgeArtifactFromUploadAction` replaces the multipart
        `uploadKnowledgeArtifactAction` and its 50 MB cap: the upload's
        claim fixes the artifact id (a retry returns the same artifact),
        the storage limit is checked before anything is saved (a refused
        upload is put back, ready to retry), the batch's kind, tags and
        outcome are kept, and the audit carries the upload id.
      - Text extraction (`extractAndIndex`, moved unchanged to
        `src/lib/knowledge-artifact-extract.ts`) runs as a
        `knowledge_artifact_extract` job (migration 0133): the file is
        read within its read budget from the verified stored copy, a
        reported failure is final for the job, and the jobs cron retries
        a run that died. The job is queued before the claim is finished;
        the upload sweep queues it for a knowledge filing that died.
        Re-extract checks the file with a HEAD (storage unreachable vs
        gone) and queues the job.
      - The Import corpus page stages files, then uploads them three at a
        time on the shared upload list (progress, retry, cancel) with the
        batch's settings; 300 seconds per request.
      - **Review (8 of 11 upheld; duplicates merged):** a read the upload
        sweep queued (the batch's choice unknown) skipped Auto-detect — it
        now classifies as a suggestion only, never over a chosen kind; a
        retry whose artifact an earlier attempt saved was counted against
        the storage limit twice — it isn't checked again; Re-extract
        promised a page that updates itself — the page now refreshes while
        the read runs (and holds Run extraction meanwhile); the upload
        list's header counted cancelled and waiting files as uploading;
        the admin manual named the deleted action. Tests: the retry paths
        (read only if never read; no second count) and Auto-detect applied
        vs suggested. Five guards mutation-checked.
      - **Final review of #390 (2 of 6 upheld), fixed here:** `enqueueJob`
        could throw when its insert lost to a job that finished before it
        was read back — it now reads and inserts again (three passes); the
        browser's upload limit stopped counting while a laptop slept — it
        now takes whichever of the two clocks has run longer. Both
        mutation-checked.
      - **Tests:** `tests/isolation/knowledge-uploads.test.ts` — saved
        once with kind, tags and outcome and read from storage; the
        auto-detected kind; another organization's upload refused; the
        storage limit (upload put back); over the read budget (no
        download) and Re-extract; storage unreachable vs gone; a died
        filing's read queued by the sweep. Five guards mutation-checked.
    - **2e-2 — Office zip checks; one storage meter across every file
      type, checked when an upload starts.** ✅ shipped (PR #392).
      - **Owner's decision (2026-10-15):** count every file (design §15
        question 2), after the usage query and plans for any company
        without one.
      - **The meter** (`getStorageBytesUsed`) sums knowledge files,
        solicitation and companion-document files with a stored copy,
        Word templates and uploads in progress (reservations, which moved
        next to it); a filed upload counts once. `createUploadIntent`
        checks it for quota-counting purposes before a byte is sent (code
        `storage_quota`); the knowledge action's own check is gone (it
        would count a file twice). A workspace with no plan is told so.
        The admin organization page shows the same total.
      - **The Office zip check** (`locateCentralDirectory`,
        `readZip64Eocd`, `inspectZipDirectory`) runs in `completeUpload`
        for .docx, .xlsx and .pptx with two ranged reads: password
        protection, the Office marker parts, at most 20,000 parts, 512 MB
        a part and 1 GB in all, and a 1,000× ratio above 10 MB; refused
        as `zip_rejected` with a plain reason; a storage error is
        retryable.
      - **Review (7 of 15 upheld), fixed here:** a Word file whose main
        part isn't word/document.xml (Word Online, the Open XML SDK) was
        refused — any word/ part now counts (xl/workbook.xml stays, the
        Excel reader needs it; any ppt/ part for PowerPoint); bytes
        appended after the end record were refused as damaged — the last
        end record that fits is taken, as zip readers do; real
        password-protected Office files are OLE2, not zips — the
        first-bytes check names them; a retry after a check that couldn't
        run re-sent the file and reserved it twice — the upload is handed
        back and Retry checks it again; a pending upload stopped counting
        when its link expired though it could still land — it counts until
        the sweep would fail it; tests for a file past the tail read, ZIP64
        entries and end records, appended bytes; the admin table's meter.
        Eight more guards mutation-checked.
      - **Tests:** `tests/ai/upload-verify-zip.test.ts` (real files,
        comments, each refusal, ZIP64, the messages; fixtures from
        `tests/helpers/zip-fixtures.ts`) and
        `tests/isolation/storage-quota.test.ts` (the meter counts every
        file and upload once, per organization; the limit at intent; no
        plan; a bomb, a password and a storage error at upload). Upload
        tests give their organizations a plan (`withUploadPlans`). Nine
        guards mutation-checked.
    - **2f-1 — files removed from storage when their record is deleted;
      Word templates upload straight to storage.** ✅ shipped (PR #393;
      its review fixes in PR #394).
      - `releaseStoredFile` / `releaseStoredFiles`: an upload-ledger file
        is marked `released` (`deleted` / `replaced`) and the sweep deletes
        it, after checking no record still holds it (a release that raced
        a save is reverted); a pre-ledger file is deleted at once,
        best-effort, unless another record names it; a key outside the
        organization is refused; a row mid-claim is left alone.
      - Wired into `deleteSolicitationAction` (the whole amendment tree,
        to any depth, and every companion document; a not-found answer
        and the missing `solicitation.delete` audit),
        `deleteSolicitationDocumentAction`, `deleteKnowledgeArtifactAction`
        (not found answered, not audited) and `clearTemplateDocxAction`.
        Archives keep files.
      - Templates (design §6 E): `attachTemplateDocxFromUploadAction`
        replaces the multipart `uploadTemplateDocxAction` (25 MB, ~4.5 MB
        on Vercel → 50 MB): the claim names the template, so an upload
        filed for one template can't be attached to another
        (`claimUpload` now matches a named record on repeats and
        takeovers); the file is read back verified; a file that can't be
        opened as a .docx is refused and deleted (`scanDocxForVariables`
        reports `unreadable`); the template update is a compare-and-swap
        on the previous file, and the previous file is released before
        the claim is finished, never the one just attached. Renders read
        the template through `getVerifiedObject`, and their template
        lookups are now scoped to the company. The editor uses the shared
        upload list; 300 seconds per request.
      - **Tests:** `tests/isolation/storage-release.test.ts` (a three-level
        amendment tree with a document and a pre-ledger file; the sweep
        deleting released files but not a held one; another record's or
        organization's key never deleted; a released upload can't be
        filed again) and `tests/isolation/template-uploads.test.ts`
        (attach, scan, replace, repeat, a retry whose save landed, two
        tabs, another template's upload, a damaged .docx, clear). Nine of
        ten guards fail a test when broken; the tenth (not releasing the
        file just attached) is backed by the release never touching a row
        mid-claim, which the retry test covers.
      - **Review (5 of 11 upheld), fixed in PR #394** (#393 was merged
        before they were pushed): a filing that finished
        after its record was deleted, cleared or replaced kept its file for
        good (the delete skipped the row mid-claim) — `finishClaim`, and
        the sweep's promotions, now release a kept upload no record holds;
        a document or amendment filed between a solicitation delete's look
        and the delete was cascaded without its file — every delete of a
        solicitation, document or knowledge file now also releases that
        kind's uploads whose records are gone (`releaseOrphanedClaims`,
        which also clears files left by deletes made before PR #394); a
        template save that landed but reported an error is now kept, and
        any file an earlier attempt left on a template is released at its
        next replace or clear (`releaseSupersededTemplateFiles`); the
        Word/HTML switch is held while a Word file uploads; a test for an
        upload mid-claim for another template. Six more guards
        mutation-checked.
      - **Follow-ups:** purge a deleted organization's storage prefix;
        reconcile pre-ledger objects a failed delete left behind; render
        files left behind when a proposal is deleted.
    - **2f-2 — chat attachments upload straight to storage; a test keeps
      any file out of a server action.** ✅ shipped (PR #395).
      - `attachChatDocumentAction({ sectionId, uploadId })` replaces the
        multipart action (20 MB on paper, ~4.5 MB on Vercel → the chat
        policy's 50 MB). `attachChatUpload` checks the section before
        claiming; a refusal about the conversation (the five-document
        limit, storage that can't be reached) puts the upload back; a file
        with no readable text, over the chat's read budget (checked before
        any download, and in the browser before the upload) or changed
        since its check is failed and deleted; otherwise the text is kept
        and the file deleted at once. A retry returns the attachment it
        saved (the claim's id; a saved row is found before the limit is
        counted; the insert does nothing on conflict), with one
        `section_chat.attach` audit, which now carries the `uploadId`. The
        ledger's content type is used, so a .csv attaches. The panel shows
        the upload's progress, stops it when the panel closes and deletes
        an upload that won't attach. The sections page gets 300 seconds.
      - Save to Knowledge records the text's size on the artifact, not the
        deleted file's: the storage meter counts what is kept (a 50 MB PDF
        would otherwise count 50 MB for a few kilobytes of text).
      - `tests/ai/no-files-through-server-actions.test.ts`: no
        `"use server"` file takes a `File`/`Blob` or reads a body's bytes
        (it flags the old chat action); only the dictation and upload-proxy
        routes read a body as a file, each pinned under Vercel's 4.5 MB.
        AGENTS.md: convention 11 and a "don't flag" line.
      - **Tests:** `tests/isolation/chat-uploads.test.ts` (attach, file
        deleted, retry, .csv, another tenant's section, purpose and
        person, the five-document limit, no text, over budget without a
        download, a swapped file, storage down, a retry after a save that
        died, Save to Knowledge's size); pure limits and the browser
        check in `tests/ai/chat-attachments.test.ts`.
      - **Review (9 of 17 upheld, all fixed here):** a save that landed
        but reported an error after it (the read-back, the audit, finishing
        the claim) was put back and the person told to retry, which
        attached the file twice — a landed save now counts as saved, and a
        refusal racing a retry that saved it does too; a lost answer made
        the panel delete the upload and point at a reopen that doesn't
        reload — it now asks again with the same upload (never attached
        twice), waits while another request is still reading it (`busy`
        from `claimUpload`), and says when to reload; a file that arrived
        but went unchecked is checked again, not deleted under a "retry"
        message; the browser checks against the server's read budgets
        (`UPLOAD_PARSE_SCALE` applies; they were the unscaled ones); a
        full list is reloaded before refusing a sixth (a teammate may have
        removed one), and a chip already removed elsewhere goes; an image
        gets the format refusal, not "attach a shorter excerpt"; the
        no-files test parses the code (a "/*" in a string hid code after
        it) and catches `as File`, unions, generics and `.bytes()`;
        AGENTS.md now says what the test can't see (a form entry handed to
        a helper) and asks reviewers to flag it. 22 guards
        mutation-checked.
    - **2f-3 — contacts import parsed in the browser and sent in parts;
      pasted text measured before it is sent; the last phase.** ✅ shipped
      (PR #396).
      - Contacts: the file (up to 50 MB, was cut silently at 2,000,000
        characters and then refused above ~1 MB by the request limit) is
        read and parsed in the browser and never sent.
        `findImportDuplicatesAction` gets only name, agency and email
        (replacing `previewContactImportAction`, which took the text);
        the rows are written in parts of at most 600 KB
        (`chunkByBytes`), each re-checked and audited on its own with
        `importId`, `part` and `parts`; an import that stops part-way
        continues from the failed part (a part sent twice adds nobody
        twice, and one that was saved answers with what it did). A file
        of more than 500 people says where reading stopped, so the rest
        can be a second import (it was cut without a word); people listed
        twice count once; the CSV parse stops there. UTF-16 exports are
        read (with their byte-order mark); control characters are
        stripped (a NUL made the insert fail); at most 100 skipped lines
        are listed.
      - Pasted text (`src/lib/action-body.ts`: `pasteRefusal`,
        `TEXT_ACTION_MAX_BYTES`, `PASTE_MAX_CHARS`): GSA and eBuy email
        pastes, pasted Q&A, gold-set text, the SBA 8(a) CSV paste and
        knowledge entries are measured in the browser first. GSA and eBuy
        send only the 50,000 characters an opportunity keeps. Pasted Q&A
        over 200,000 characters is refused (answers past the cut were
        dropped); gold-set text that would pass 2,000,000 characters is
        refused (it was cut and reported as added); a team note over
        4,000 characters is refused in the chat (it was cut on save); the
        research rail sends the 60,000 characters it reads. The parse and
        create calls answer a lost connection with a message.
      - Deliberate exceptions, each under Vercel's 4.5 MB request cap and
        pinned by the no-files test: dictation (4 MB of audio, never
        stored) and the upload proxy (4 MB on Vercel).
      - **Tests:** `tests/ai/action-body.test.ts` (measuring, refusals,
        parts, a worst-case 500-contact import under the limit),
        `tests/ai/crm-import-logic.test.ts` (the 500-contact cut said and
        not read past; control characters),
        `tests/isolation/crm-import.test.ts` (the duplicate check per
        tenant; tampered rows re-checked; a part's audit),
        `tests/isolation/solicitation-qa.test.ts` and
        `tests/isolation/gold-set.test.ts` (refused, not cut).
      - **Review (6 of 16 upheld, all fixed here):** a UTF-16 export no
        longer parsed (`Blob.text()` reads UTF-8 only; `decodeImportFile`
        follows the byte-order mark); "more than 500 contacts" showed for
        exactly 500 and a trailing footer line, and counted people listed
        twice (the parse now counts each person once and names the line
        where reading stopped); a resent part whose answer was lost
        reported its own people as duplicates (it now answers with its
        recorded counts, found by `importId` and `part`); the gold-set
        refusal advised splitting text that could never fit (the limit is
        the document's: `goldTextRefusal` says how much still fits); the
        summary rows omitted 2f-3.
- **BL-STAB-10 — Import from SAM.gov ignores the keyword.** ✅ shipped: 10a
  (PR #375), 10b (PR #376 to #383, #385), 10d (PR #385), 10e (PR #386); 10c open.
  - **Symptom (owner, 2026-10-10):** NAICS 541519 + "ServiceNow" listed 10
    award notices and a sources sought, none about ServiceNow.
  - **Root cause:** SAM.gov's public search has no keyword parameter (only
    `title`), so FORGE's `q` was ignored; FORGE then kept every notice
    whose description it hadn't read (a BL-STAB-7a review fix, on the
    false premise that SAM.gov had matched them). No notice type was sent;
    each amendment is its own notice; "total" was the filtered count.
  - **10a (shipped, PR #375):** FORGE checks the keyword itself — a match only in a
    title, agency or description it read (30 reads a search, 10 on a
    company key; the rest "not checked", never a match), across every
    notice of a solicitation. One SAM.gov request per NAICS code (10 at
    most), no `q`; open types by default; one row per solicitation (an
    awarded one isn't listed as open); SAM.gov's total in the results
    line. Import: type chips, match badges with the passage, "Check 10
    more", missing descriptions read on import (also from Scout). GSA
    vehicle chips filter. Scout keyword finds are confirmed title matches.
  - **Owner's retest (2026-10-10):** 7 codes + "Servicenow, ITSM,
    Enterprise Service Management" found 0: the commas were read as AND
    of five words, and only 30 of ~180 descriptions were read. Owner
    decisions: comma-separated items mean any of them, each a phrase;
    a FORGE-wide store of SAM.gov's public descriptions; each result
    shows the keywords and NAICS codes it matched.
  - **10b (design of record: research, three designs, a judge and a
    critic):** SAM.gov publishes every active notice with its full
    description as a public nightly CSV (no key, no request limit, about
    210 MB). One PR at a time:
    - **10b-0 (shipped, PR #376):** the public `/api/samgov/health` probe made one
      shared-key request per call, so anyone could use up the key's daily
      limit: now the same answer for 60 s per server, at most one live
      probe per 30 minutes across servers (a counter that fails open is
      not a turn), the last answer kept in `platform_setting` and
      returned marked `cached`.
    - **10b-1 (shipped, PR #377; review fixes shipped, PR #378 — two-letter
      acronyms aren't flagged, a quoted number isn't "split", a keyword
      that is also a picked vehicle counts once, "but not …" / "none of …"
      labels, plain wording for searches with no codes and for failed
      title searches):** a comma or semicolon list means any of its
      items, each a phrase (up to 10; `+`/`-` apply to the whole search;
      risky items named); a live "Any of: …" line under the box; each
      result lists the keywords it mentions and where, and the searched
      NAICS codes that found it; with no codes, one title search per item
      (five at most) counted once; a truncated SAM.gov answer still says
      so; saved scout keywords are phrases.
    - **10b-2a (shipped, PR #379):** a nightly copy of the public file in a
      platform table (`sam_notice`, migration 0129, no company data): a
      streaming Windows-1252 CSV reader (`sam-notice-csv.ts`, pure) and
      the only writer (`sam-notice-load.ts`) — conditional download, only
      changed rows written, gone rows marked on a whole file and purged
      after 30 days, cut or malformed files never mark anything gone —
      run by `/api/cron/sam-notices` at 04:20, 06:20 and 08:20 UTC.
    - **10b-2b (shipped, PR #380; review fixes PR #381):**
      `/admin/sam-notices` — what the copy holds by state (gone notices
      counted apart), the file's date from the last good run (red after
      48 h), the last 14 runs, **Run load now**, the two switches
      (`sam_notice.load`, `sam_notice.reads`, the second honoured from
      10b-3) and a spot-check of 13 stored notices against SAM.gov on the
      shared key (three a day, counted only when SAM.gov is asked; counts
      only, compared as letters and digits).
    - **10b-3 (shipped, PR #382; review follow-up PR #383):** searches read the copy first
      (`sam-notice-store.ts`, SELECT by id, 5 s limit, any failure or the
      `sam_notice.reads` switch falls back to live reads):
      - a match in any notice of the solicitation counts; only the latest
        notice's whole description decides "doesn't mention it";
      - an excluded term in the latest notice's text rules it out, and
        an earlier notice's hit waits until the latest is known clear;
      - stored text is HTML-escaped (a literal `<` is never a tag), and
        a keyword glued to a neighbouring word there (paragraphs run
        together) leaves the notice to a live read;
      - live reads only for notices posted since the file, link-only
        ones and text the copy can't settle;
      - results carry a 400-character `preview` apart from
        `description`, so a failed copy read never saves a preview; the
        import and the scout take whole text from the copy, else live
        (`descriptionsFor`); Check more reads live first;
      - the results line counts unchecked notices posted after the
        copy, and a copy over 48 h old is named in the warning;
      - store failures log the driver's code only (never the ids).
      - follow-up (#383): a stored text decides only where reading its
        possible seams apart (`unglued`: capital before a capitalised
        word, all-caps runs, plural ends, long terms outside common
        prefixes and endings) gives the same answer (`matchStored`);
        tag-shaped markup only and numeric entities in `plainText` /
        `readableText`; the recompete radar sees the copy's text; the
        scout's keyword fit reads across line breaks.
    - **10b-4 (shipped, PR #385):** log the key's remaining requests from the
      gateway's rate-limit headers (`x-ratelimit-limit`,
      `x-ratelimit-remaining`, `retry-after`; digits only), only on
      replies to FORGE's own key: `[samgov] quota` once per credential,
      `[samgov] quota low` under a tenth of the limit; numbers, endpoint,
      key source and timing only. A shared-key reserve waits for what
      these logs show (10c).
  - **10d (PR #385, with 10b-4) — the scout finds what both its keywords and codes
    ask for.** Owner's report (2026-10-13): with keywords "Enterprise IT
    modernization, ServiceNow, Digital Transformation" and four IT codes,
    the scout listed a data-collection notice under NAICS 518210 and a
    research BAA under 541715 — the organization's own codes, matching no
    keyword. The scout searched every notice in its codes unfiltered, plus
    three keywords as separate title searches across SAM.gov (either one),
    with the organization's codes ahead of the Scout page's (so those could
    be cut at 10) and labelled codes sent as-is. Owner's decisions: both
    must match, the Scout page's codes first, stale finds cleared.
    - One search over the codes (`scoutCodes`: Scout page first, then the
      organization's, labels read as codes, 10 at most, the rest named),
      keeping notices that mention any of all ten keywords
      (`scoutKeywordQuery`: each a phrase, `-word` excludes from every
      find); title or FORGE's copy of the descriptions, no live reads.
    - Each run deletes waiting finds that no longer fit (`staleReason`:
      past due, another code, no keyword), never decided ones,
      watchlisted awards, or what the run's search kept or couldn't
      settle; a find FORGE can't judge yet is kept.
    - Review fixes: the keyword a find was kept for is stored
      (`matched_keyword`, migration 0130), so a find matched through an
      earlier notice or its agency isn't cleared while the keyword is
      still searched; past-due notices are never found; what FORGE's copy
      can't settle is read live within the key's budget; labelled codes
      take the 6-digit code or are named, never guessed; generic
      keywords are flagged; a decision made while a run clears its find
      is kept.
  - **10e (shipped, PR #386) — the scout's AI triage judges scope, not codes.**
    Owner's report (2026-10-13): an EPA SBIR BAA under NAICS 541715 was
    triaged "Pursue · 75%" because the code was in the list and the
    set-aside fit; the triage saw only keywords, codes and set-asides,
    never what SYSUSA does. The snapshot now carries the capability
    statement (Getting started's, tagged `capability-statement`) and up
    to three other capability entries, and the matched keyword; the
    prompt says scope decides, NAICS and set-aside alone never make a
    pursue, out of scope is a skip, and without capabilities or a
    readable scope the answer is watch at most (version 2026-10-13.1).
    The card says "75% sure" (the AI's confidence, not a chance of
    winning); a run with no capability statement says so in its note.
    - The run note names the codes searched and how many finds were
      cleared; the Scout page's labels say the rule.
- **BL-STAB-9 — The AI document review fails on a real
  solicitation.** ✅ shipped (9a PR #366, 9b PR #367).
  - **Symptom (owner, 2026-10-08):** Solicitation page → "BL-23 AI
    document review" → Initiate review shows "Review failed: AI
    response didn't match the expected shape (requirements: expected
    array, received undefined; capabilityAreas: expected array,
    received undefined; evaluationFactors: expected array, received
    undefined)". (An earlier note here read this as "every other field
    passed"; it did not: the message showed only the first three of
    eight problems.)
  - **Root cause (reproduced byte for byte through the real gateway
    with a mocked provider):**
    - `aiRunSolicitationReview` asked one answer, capped at 4,000 output
      tokens, to re-extract up to 50 requirements (five fields each),
      Sections L and M, the evaluation factors and five more fields
      from a 100,000-character excerpt. A real RFP's full answer is
      about 5,000-6,000 tokens; the requirement list alone is about
      four-fifths of it. The answer was cut off while writing the
      requirement list, after the summary and Sections L and M.
    - The gateway never read the provider's stop reason on structured
      answers, so a cut-off answer was validated as if finished and
      failed as a "shape" error. `ai_call_log` had no stop reason, so
      it could not be seen afterwards.
    - `describeZodIssues` showed only the first three problems, which
      made eight missing fields look like three.
    - The review re-extracted what the parse already holds: the
      whole-document requirement sweep (BL-STAB-1), the structured
      Sections L and M (BL-AIX 2b) and the team's verdicts (2c-1). The
      capability matrix (50 cells in 4,000 tokens) and the question
      generator (25 questions in 3,000) had the same limit coming.
  - **Fix:**
    - **Every AI feature:** a structured answer that stopped at its
      output limit fails with "The AI's answer was cut off at its N-token
      output limit before it finished" (`applyStopReason` in `ai.ts`),
      unless the caller handles partial answers (`acceptTruncated`: the
      parse's requirement sweep, which splits the window, and its front
      matter, whose fields fall back one by one). Every call logs its
      stop reason (`ai_call_log.stop_reason`, migration 0126). Shape
      errors say how many more problems there were.
    - **The review builds on the parse** (`review-basis.ts`): the
      verified requirement list (rejected clauses left out), the
      structured Sections L and M and factors (else the parse's L/M
      summaries). Requirement ids come from the extracted wording, so a
      clause keeps its id across a re-parse or a reorder. The model is
      asked only for a summary, period and place of performance,
      set-aside, certifications and flagged questions, in 2,000 tokens,
      with fields that fall back one by one. The review waits for a
      finished parse. The panel says when a review no longer matches the
      parse (stale) or predates this change (legacy).
    - The extraction accuracy run scores the Section L/M passes intake
      stores instead of calling the review.
    - Tests: `tests/ai/review-basis.test.ts` (pure) and
      `tests/isolation/solicitation-review.test.ts` (Postgres, mocked
      provider: the owner's failure now reads "cut off" and is logged
      with its stop reason; the review is built on the parse and waits
      for it; another organization's solicitation is refused).
  - **Phases:**
    - **9a — the gateway and the review** (above). ✅ shipped (PR #366).
    - **9b — the capability matrix and the question generator.** ✅ shipped (PR #367).
      The matrix still asks one 4,000-token answer for every cell, and
      the review now hands it the whole verified list (up to 400), so a
      long RFP's matrix stops with the "cut off" message until then. The
      fix: score 20 requirements per answer (four at once after the
      first, which warms the prompt cache with the knowledge corpus),
      split a cut-off window in two, ask for PWin in its own small
      answer, start windows for 170 seconds and finish the rest with
      **Score remaining** (cells kept by requirement id, which the
      review now keeps stable, so re-running the review keeps the
      matrix); the question generator reads at most 60 requirements,
      mandatory first, with 6,000 output tokens for its 25 questions,
      dropping a malformed question rather than the set. Built and
      tested alongside 9a; it ships as its own PR to keep each under
      1,500 lines. Tests: the matrix scores 45 requirements in windows
      of 20, re-reads a cut-off window in halves, and a window that
      fails twice is finished by Score remaining, which re-scores only
      the missing ones; re-running the review keeps the matrix; a
      malformed cell or question is dropped, not the answer.
- **BL-STAB-7 — SAM.gov sync fails with an invalid key, and there is
  nowhere to set one.** ✅ shipped: 7a (PR #370); 7b (PR #371, follow-up PR #384); 7c shipped (PR #372); 7d shipped (PR #373); 7e shipped (PR #388).
  - **Symptom:** Import from SAM.gov and Settings → SAM.gov sync show
    "SAM.gov 401: `<html><body><h1>API_KEY_INVALID</h1>…`". The owner:
    "there has to be a place where the company admin can update their
    API key".
  - **Root cause:** the key gateway answers a bad key as HTML or
    `{"error":{"code"}}`; `friendlySamError` read only SAM.gov's own JSON
    and showed the rest raw (`samgov.ts:303`). One platform key serves
    every company. The key was appended to any link in SAM.gov's payload
    with no host check, and thrown fetch errors (which can carry the URL
    and key) reached users. Loops kept calling after a rejection, and the
    Q&A queue could be blocked by notices or links that never resolve.
  - **7a (shipped, PR #370):** plain messages for every failure class, naming whose
    key failed with SAM.gov's code and HTTP status (`samgov-errors.ts`);
    the key in a credential that never prints it (`samgov-key.ts`); one
    `samGet` sends it only to https api.sam.gov / sam.gov with a deadline
    on every call; a 401/403 on a request without FORGE's key is a
    restricted file, not a dead key; loops stop at the first rejection;
    the Q&A queue skips what can never be read; a dead shared key reaches
    /admin/errors; importing a company from SAM.gov is audited.
  - **7b (shipped, PR #371) — the owner's ask:** a company admin pastes the
    company's key on **Settings → Integrations**; FORGE tests it with one
    SAM.gov search and saves it only if SAM.gov recognises it (5 tests
    per company and 10 per user an hour). It is stored as AES-256-GCM
    ciphertext bound to the company (`secret-box.ts`, keyring
    `FORGE_SECRET_KEYS`, refused on previews; migration 0127), never
    shown again, audited with the last four only, and used for Import,
    company search and sync, Getting started, the scout and Check SAM.gov
    now (description lookups capped at 25 per search on a company key);
    the shared key is the fallback. Presence checks are per company and
    never decrypt; messages point to Settings → Integrations; impersonating
    platform admins see it read-only.
    - **Follow-up (PR #384), the owner's report "That doesn't look like a
      SAM.gov API key":** the key box no longer invites browser or
      password-manager suggestions (it was a "new password" field), has a
      **Show** toggle, and a paste is cleaned up (invisible characters,
      quotes, a "Public API Key:" label, a key wrapped onto two lines); a
      refusal says what is wrong — too short, too long, symbols, more than
      the key — never any part of what was pasted.
  - **7c (shipped, PR #372):** the 8(a) registry, monthly cert refresh, gold set
    and public health probe use FORGE's shared key only, through the same
    guarded SAM.gov client, with operator wording. The cert refresh moved
    to the server-only `src/lib/cert-refresh.ts`: it was exported from a
    `"use server"` module with no auth check, so any signed-in browser
    could call it as a server action and spend the shared key. It now
    stops after a key, quota or SAM.gov-down answer (the rest are "Not
    pulled", with the reason), stops starting pages after 35 s so it ends
    inside the cron's 60 s, records a cut-short type as "partial", and
    starts each run with the type whose last complete pull is oldest. `sba-8a.ts` stays pure
    (client components import it). The health probe gained a 10 s
    deadline; `/api/samgov/entity` is removed; a source scan pins which
    code may use which key.
  - **7d (shipped, PR #373):** SAM.gov's answers update the company key's
    status (rejected, refused, request limit, accepted), only for the key
    the call used (the write is guarded by its ciphertext), audited as
    `settings.samgov_key.rejected` / `.accepted` (the request limit is
    status only). The daily Q&A check moved to its own cron
    (`/api/cron/solicitation-qa`, 300 s): each company on its own key,
    one notice per company in turn, every attempt stamped
    (`qa_attempted_at`, migration 0128) so failing notices rotate to the
    back; a company whose key fails is skipped for the rest of the run,
    a rejected key is not called again until it is replaced, a dead
    shared key leaves companies with their own key polled, three SAM.gov
    failures in a row end the run, and no poll or download starts past
    the budget. The scout stops using the shared key once it fails.
    Import, Scout, the Q&A panel and Settings → Integrations say when the
    company's key is rejected, refused or over its limit (Import no
    longer searches on arrival then).
  - **7e (shipped, PR #388):** `/admin/samgov-keys` — platform admins see
    every company's own key (last four, SAM.gov's last answer, who set it,
    which keyring entry holds it, readable or not), remove one with a
    reason recorded in the company's audit log, and re-encrypt every key
    on an older keyring entry to the first one after a rotation (rows
    written only if unchanged since read; unreadable and damaged ones
    counted, not touched). Review fixes: Remove deletes only the key the
    page showed (last four + when it was set); each key is test-decrypted
    so a mistyped keyring value shows as "doesn't decrypt with this entry"
    and re-encryption counts it apart, with the advice to restore the
    value rather than remove keys.
- **BL-STAB-8 — Security gates for a platform holding sensitive
  data.** 🔄 8a ✅ (#415, #416, #439 to #445), 8b ✅ (#446 to #448, #450); 8c, 8d not
  started (added 2026-10-08; owner, 2026-10-21: next after BL-STAB-2).
  - **Ask (owner):** "We need to enforce some security gates for
    signup, MFA mandatory, Email validation, mobile phone validation,
    and Cloudflare implementation to ensure we are protecting the
    platform as sensitive data is going to be hosted".
  - **Today:**
    - **Email:** self sign-up sends a verification link, and password
      sign-in refuses an unverified account (`src/auth.ts`). Invites
      and trial approvals mark the address verified when the emailed
      link is used. Sign-up already has bot checks (honeypot, fill
      time, disposable-domain block; BL-AUTH-ABUSE Slice 1) and
      domain-scoped membership (BL-AUTH-DOMAIN).
    - **MFA:** none.
    - **Mobile phone:** users have no phone number at all (only the
      organisation record has one).
    - **Cloudflare:** the site is served by Vercel directly; nothing
      sits in front of it.
  - **Plan (one PR per slice; design reviewed before building):**
    - **8a — mandatory MFA:** an authenticator-app code (TOTP, RFC
      6238) with one-time recovery codes, enrolled at first sign-in and
      required on every sign-in for every user; the session carries the
      MFA result and nothing in the app opens until it is done; passkeys
      as a stronger option; an admin reset that is audited.
    - **8b — email validation everywhere:** a verified address required
      on every way in (sign-up, invite, trial approval), re-verification
      when an address changes, and a deliverability check (the domain
      receives mail) at sign-up.
    - **8c — mobile phone validation:** a required mobile number in
      E.164 form, verified by a one-time SMS code through an SMS
      provider, re-verified when changed, and used for account recovery.
    - **8d — Cloudflare in front of the platform:** proxied DNS for the
      site; WAF managed rules; rate limits on sign-in, sign-up, password
      reset and trial requests; bot management; Turnstile on the public
      forms, checked on the server; the Vercel origin accepts only
      Cloudflare's traffic (a secret header checked in middleware); the
      client IP taken from Cloudflare only behind it; security headers
      (HSTS, a Content-Security-Policy that includes the R2 upload host,
      frame-ancestors).
  - **Owner decisions (2026-10-08):**
    - **Order:** right after BL-STAB-2c (the main upload path), before
      the remaining upload phases.
    - **Second factors:** authenticator app (TOTP with recovery codes),
      passkeys / security keys (WebAuthn), and SMS codes to the
      verified mobile.
    - **SMS provider:** decided later. 8c captures and validates the
      number (E.164) now; the SMS step plugs in once a provider is
      chosen, and SMS as a second factor waits for it.
    - **Cloudflare:** an account exists, but sysgov.com's DNS is
      elsewhere; moving the nameservers to Cloudflare is an operator
      step. The code side (Turnstile, origin lock, headers) is built
      meanwhile.
  - **Owner decisions (2026-10-21), for 8a:**
    - **Rollout:** every session ends once at release; everyone signs in
      again with their password and sets up an authenticator before
      anything opens, so an old or stolen session cannot enrol.
    - **Google / Microsoft sign-ins** also need FORGE's own second
      factor (every user).
    - **Lost authenticator and recovery codes:** a platform superadmin
      resets the MFA with a written reason; the person is emailed, every
      session ends, and they enrol again at the next sign-in.
    - **Sessions:** signed out after 8 hours without use and after 24
      hours at most (today they last 30 days and renew on every use).
  - **Owner decisions, round 2 (2026-10-23), for 8a:**
    - **Passkeys:** an optional second factor beside the authenticator
      app, and required for platform superadmins.
    - **Preview deployments:** the same MFA rules as production, with a
      preview-only test bypass code so testers can get past the second
      step.
    - **Emergency off-switch:** an environment variable
      (`MFA_ENFORCEMENT=off`) skips the second step. Each sign-in under
      it writes an audit row, and a banner shows while it is on.
    - **OAuth:** no linking by email alone (a Google/Microsoft sign-in
      links only to an account it is already attached to, or through an
      invite); Entra is restricted to an allow-list of tenants; sign-up
      is `invite_only` in production (`SIGNUP_MODE`).
    - **Between password and second step:** the pending session lasts 10
      minutes; 5 wrong codes lock the sign-in for 15 minutes.
    - **Emails:** only the superadmin reset emails the person (with the
      written reason). No emails for adding or removing a factor, for
      recovery codes, or for new devices in 8a.
    - **Factors:** up to 3 per user (authenticator apps and passkeys
      together) and 10 single-use recovery codes, regenerated on demand.
  - **8a-0 foundations (shipped: #415, #416, #439, #440):** the fixes below ship as small
    PRs ahead of the MFA work. Done: `safeRedirectTarget` rejects
    backslashes (`/\evil.com`) and is now plain UTF-8 with a test
    (#415). Password sign-in is rate-limited per email (10 per 15
    minutes) and per IP (60 per 15 minutes), and `enforceRateLimit` has a
    `failClosed` option the sign-in limits use (#416). Google / Microsoft
    sign-ins follow `decideOAuthSignIn` (`src/lib/oauth-policy.ts`, run in
    `callbacks.signIn` before the adapter links or creates anything): an
    attached provider account signs in; a same-address account is linked
    only through a pending approved invite, never by the address alone; a
    stranger gets an account only through an invite or `SIGNUP_MODE=open`,
    so invite-only mode no longer creates and deletes; a disabled person
    is refused on a first link; Entra sign-ins must come from
    `AUTH_MICROSOFT_ENTRA_ID_TENANTS` or the issuer's tenant; the sign-in
    page names each refusal (#439). An invite link accepted on the
    sign-up form no longer rewrites an existing account's password and
    name: `acceptInvite` (moved to `src/lib/invite-accept.ts`) refuses
    with 409 before the token is spent and the account's next sign-in
    accepts the invite; a self-service sign-up for an unverified account
    changes nothing and re-sends the verification email, so nobody can
    seed the password the inbox's owner then verifies into (#440).
    Ending open sessions on disable or password reset shipped with
    8a-2 (#443, the session version).
  - **Found while mapping (2026-10-21), to fix with or before 8a:** in
    invite-only mode a password user's first Google/Microsoft sign-in
    deletes their account (Auth.js fires `createUser` on the link-by-email
    path); a disabled user gets in on a first Google/Microsoft link, and
    disabling or resetting a password does not end open sessions;
    Google/Entra link to an existing account by email alone and Entra
    accepts any tenant; accepting an invite overwrites an existing
    account's password and self sign-up can overwrite an unverified one;
    password sign-in has no rate limit and the limiter fails open;
    `safeRedirectTarget` lets `/\evil.com` through.
  - **8a-2 delivered (#443):** `src/lib/session-policy.ts` (pure,
    tested: the claims, `evaluateSession` with the 8-hour idle, 24-hour
    absolute and 10-minute pending limits and the end of pre-policy
    tokens, `touchSession`, `needsRecheck`, `mfaEnforcement` with the
    env switch and the no-keyring case, `previewBypassCode`,
    `gateRedirect`); `auth.config.ts` (edge: `session.maxAge` 24 h, the
    limits on every request, `authorized` sends a pending session to
    `/sign-in/verify` or `/sign-in/enrol` with the callback); `auth.ts`
    (sign-in sets the claims from the user's enrolment, session version
    and the platform epoch `auth.session_epoch`; an `update` turns the
    session to ok only when the store carries the pass marker for the
    token's pending id; once a minute the store is re-read and a
    disabled user, a moved session version or epoch ends the session;
    `auth.mfa.bypassed` audited when enforcement is off); migration 0141
    (`mfa_pass_pid`, `mfa_pass_at`); `getSessionUser` refuses pending
    sessions, `getPendingSession` and `requireAuthOrPending` for the gate;
    `/sign-in/verify` (the code box, the lockout counting wrong codes only
    through `peekRateLimit`, the preview code, audit
    `auth.mfa.verified`, a low-recovery-codes detour to Security) and
    `/sign-in/enrol` (the Security panel at first sign-in; confirming the
    first code passes the step); `MfaOffBanner`; disabling a user and a
    password reset bump `session_version`.
  - **8a-1 delivered (#442):** migration 0140 (`user_mfa_factor`,
    `user_recovery_code`, the three `user` columns); `src/lib/mfa.ts`
    (pure: code normalisation, recovery-code generation and shape, the
    otpauth URI, `verifyTotp` with a one-step window and replay
    protection, tested); `mfa-store.ts` (status, begin and confirm an
    authenticator with the secret encrypted under purpose `mfa_totp`,
    the QR as SVG, recovery codes minted at the first confirmation and
    on demand, remove, `verifyUserCode` for the gate and the sensitive
    changes); Settings → **Security** (nav in both lists) with the
    three actions, each code attempt behind the fail-closed limiter
    (5 per 15 minutes per user), audit `user.mfa.{enrol, remove,
    recovery_regenerate}`; packages `otplib` 13.6 and `qrcode` 1.5.
  - **8a design (approved as proposed, #441).** Four PRs, each under 1,500
    lines, manuals in each. Packages: `otplib` (TOTP), `qrcode` (the
    enrolment QR as SVG), `@simplewebauthn/server` and
    `@simplewebauthn/browser` (passkeys, 8a-3).
    - **The record.** `user_mfa_factor` (id, user_id, kind `totp` |
      `passkey`, label, the TOTP secret encrypted with the secret box
      under a new purpose `mfa_totp` with the user id as context, the
      passkey's credential id, public key, counter and transports,
      created_at, last_used_at); `user_recovery_code` (user_id,
      code_hash, used_at; ten per batch, hashed like passwords); on
      `user`: `mfa_enrolled_at`, `session_version` (default 1) and
      `mfa_reset_at`. A platform setting `auth.session_epoch` ends every
      session at once. No secret or code is ever stored in clear.
    - **8a-1 — factors and enrolment.** Settings → **Security** (every
      user): add an authenticator (QR and the text key, verified with a
      first code before it counts), name it, remove it (a current code
      required); recovery codes shown once at the first enrolment and on
      **Regenerate** (a current code required), downloadable as text; up
      to three factors. Audit `user.mfa.{enrol, remove,
      recovery_regenerate}`. Pure and tested: the TOTP window (one step
      either side, a code never accepted twice), code normalisation, the
      recovery-code format and hashing.
    - **8a-2 — the gate.** The JWT carries `mfa` (`pending` | `ok`),
      `amr` (how the second step passed), `sv` (the user's session
      version), `epoch`, `iat` and `lastActive`. After the password or
      OAuth step the token is pending; the middleware's `authorized`
      sends a pending session to `/sign-in/verify` (or to
      `/sign-in/enrol` when the user has no factor yet) for every path
      but those two, sign-out and `/api/auth`, so nothing in the app
      opens before `mfa: ok`. The pending token dies after 10 minutes;
      five wrong codes lock the sign-in for 15 minutes (the fail-closed
      rate limit, keyed by user); a recovery code counts as the second
      step and is burned. Sessions end after 8 hours without use and 24
      hours at most (`lastActive` refreshed on use; both checked in the
      JWT callback). Disabling a user, resetting their password or the
      superadmin MFA reset bumps `session_version`, so every open session
      of theirs ends at its next request; raising `auth.session_epoch`
      ends everyone's (the release step). `MFA_ENFORCEMENT=off` skips the
      second step, writes `auth.mfa.bypassed` per sign-in and shows a
      banner to everyone; `MFA_PREVIEW_BYPASS_CODE` is accepted as a code
      only when `VERCEL_ENV=preview`. Google / Microsoft sign-ins take
      the same second step.
    - **8a-3 — passkeys** (#444). Register and sign in with WebAuthn
      (platform and roaming authenticators) as a second factor beside
      the authenticator app, within the three-factor cap:
      `@simplewebauthn/server` and `/browser` v9 (the versions
      next-auth's peer range accepts), the credential on the
      `user_mfa_factor` row, one five-minute challenge per user on
      `user.webauthn_challenge` (migration 0142), the relying party from
      the app's own host (`WEBAUTHN_ORIGIN` / `WEBAUTHN_RP_ID` to
      override). Settings → Security and the enrol page offer **Add a
      passkey** when the browser can; the Second step offers **Use a
      passkey** when one exists (`amr: passkey`, the shared lock). A
      platform superadmin must hold one: with none, sign-in stops at the
      enrol page with the app option hidden, and the server refuses to
      pass the step on an app alone. Verified end to end with a virtual
      authenticator (Playwright CDP).
    - **8a-4 — the reset, the rollout and the manuals** (#445).
      SuperAdmin → Platform users → **Reset MFA…** with a written reason
      (10–500 characters): every factor and recovery code removed, the
      enrolment and any pending pass marker cleared, `session_version`
      bumped so every session of theirs ends, the person emailed the
      reason and who did it (`sendMfaResetEmail`), audit
      `user.mfa.reset`; refused for your own account and off for one
      with no factor (a **2-step** pill marks the enrolled). The
      **Sessions** panel's **End every session…** raises
      `auth.session_epoch` with a reason (audit `auth.sessions.end_all`).
      The release runbook is Admin Manual §7.9; §2.10, §7.3 and §7.8
      updated; User Manual §1.3 and §1.6 updated. 8a-3 passkeys shipped in
      #444.
    - **Open points for the owner:** (1) the name the authenticator app
      shows (proposed: "FORGE (sysgov.com)" with the user's email);
      (2) no "remember this browser" option, since every sign-in needs
      the second step (proposed: none, as decided on 2026-10-21);
      (3) the 24-hour limit ends a session mid-edit (proposed: a notice
      15 minutes before; the editors already autosave); (4) SMS as a
      factor waits for the provider (as decided), so 8a ships with the
      authenticator app and passkeys.
  - **8b design (proposed 2026-11-01; approved by merging #446).**
    What is true today, from the code. **Password sign-in** refuses an
    account whose address is unverified (`authorize`). **Self-service
    sign-up** emails a verification link (24 hours) and refuses
    disposable inboxes; nothing checks that the domain receives mail.
    **Google / Microsoft** sign-ins need the provider's own
    `email_verified`, but the FORGE row of an account the provider
    created keeps `emailVerified` empty (the adapter never sets it), so
    the address is "verified" only by the provider's word and nothing
    in FORGE ever asks. **An invitation** marks the address verified
    the moment it is accepted, and so does **Forgot password** and the
    superadmin's **Reset password**: right when the link travelled
    through the inbox, wrong when an admin used **Copy link** (email
    not configured, or a bounce) and handed it over some other way: the
    account then carries an address nobody proved. **Trial approval**
    is an invitation, so the same. **Changing an address** has no path
    at all (no profile page edits it; a superadmin cannot either).
    **Deliverability** is the disposable-domain list and, for trial
    requests, the public-mailbox list; a typo'd or dead domain is
    accepted and the verification email bounces silently.
    - **The rule:** no session for an unverified address, whoever
      created the account and however they sign in; a link that did
      not travel through the inbox proves nothing; the address is
      checked for deliverability before an email is ever sent to it;
      a changed address is a new address.
    - **8b-1 — the gate** (#447). Shipped as designed with one
      simplification: the "went by email" flag lives on the token row
      alone (`verificationToken.sent_by_email`, set by `markTokenSent`
      when the invite, reset or verification email actually went; read
      by `consumeTokenDetailed`), so no `allowlist` column was needed.
      `acceptInvite` and `/api/reset-password` verify the address only
      from an emailed link and otherwise send the verification email;
      the credentials provider refuses an unverified address with the
      one revealing code (`unverified_email`, only after a right
      password) and the sign-in page offers **Resend verification**
      (`/api/resend-verification`: 3 per address, 10 per IP, an hour,
      fail closed, neutral reply); the jwt callback refuses any provider
      a session for an unverified row; OAuth stamps the opened account;
      migration 0143 backfills accounts holding a provider link. Verified
      end to end: wrong password generic, right password → the message
      and the resend, the limiter's fourth call 429, and sign-in after
      verification reaching the second step. Original plan:
      The jwt sign-in callback refuses a
      user whose `emailVerified` is empty, for every provider; the
      sign-in page says so (`unverified_email`) with a **Resend
      verification** link, rate-limited per address (3 per hour, fail
      closed) and answering the same whether the address exists. The
      adapter's `createUser` event stamps `emailVerified` for a
      provider-verified Google / Microsoft address (the policy already
      refused it otherwise). The invitation and the password-reset
      token learn whether they went by email (`allowlist.email_sent_at`,
      a `sent_by_email` flag on the token row; one migration): a link
      that was emailed verifies the address on use, as today; a link
      that was copied does not, and acceptance (or the reset) sends the
      verification email and the sign-in page explains the one more
      step. The register route's invite path returns `verified` only
      when it is true. The unverified-purge keeps its 7-day rule and
      its "alone in every workspace" guard, so an invitee who never
      verified is not deleted from under a workspace.
    - **8b-2 — deliverability** (#448). Shipped as designed, with one
      addition: a canary. A domain that comes back "no such domain / no
      records" is refused only when the resolver can also find
      `sysgov.com` (`EMAIL_DELIVERABILITY_CANARY` overrides); a resolver
      that finds nothing, as in a sandbox without DNS, gives no verdict
      and the address goes through, logged. Refusal at `/api/register`
      (self-service) and `/api/trial-request`; a warning (`domainWarning`
      on `InviteResult`, shown in amber under the link) on the tenant and
      superadmin invite actions, on Onboard a new organization and on a
      trial approval; the audit row carries `domainDeliverable`. Unit
      tests with a stubbed resolver cover MX, null MX, A / AAAA fallback,
      SERVFAIL and timeout as unknown, the canary, the cache and that
      unknown is never cached. Original plan: `src/lib/email-deliverability.ts`:
      a domain receives mail when it has an MX record, or, with none,
      an A/AAAA record (RFC 5321 §5.1); `dns.promises` with a 3-second
      budget, the verdict cached in memory for an hour per domain; a
      timeout or a server failure is **fail-open** (the person is not
      locked out by a DNS wobble; logged), NXDOMAIN or no records is a
      refusal. Applied at self-service sign-up and at the trial request
      ("That domain does not receive email. Check the spelling."),
      before the verification email is sent, after the existing
      disposable / public-mailbox rules. At **invite creation** (tenant
      admin and superadmin) a dead domain is a warning on the form with
      the invite still allowed (the admin may know better), recorded on
      the audit row. Unit-tested with a stubbed resolver; a tiny
      runtime test against a known domain is skipped offline.
    - **8b-3 — change of address** (#450). Shipped as designed:
      `src/lib/email-change.ts` (pure rules, tested), `email-change-store`
      (the pending change on the user row, migration 0144; a 24-hour
      `change-email` token keyed by the new address; `confirmEmailChange`
      moves the address, stamps it verified, clears the pending change
      and bumps `session_version`, refusing spent, stale, cancelled or
      taken), `requestEmailChangeAction` (sign-up rules plus the
      deliverability check, a current code via the shared limiter, the
      two emails, audit `user.email.change_requested`),
      `cancelEmailChangeAction`, the **Email address** panel on Settings →
      Security, and `/confirm-email` (no session needed; audit
      `user.email.change`, the old address told). User Manual §1.6,
      Admin Manual §2.10. Original plan: Settings → Security gains
      **Change email**: the new address (validated and deliverability-
      checked), a current second-step code, then a verification link to
      the new address (24 hours, one pending change per user on the
      user row: `pending_email`, `pending_email_token_at`; one
      migration); the old address is told, with who and when, and that
      nothing changes until the new one is confirmed. On confirmation
      the row's `email` moves, the old address is kept on the audit row
      (`user.email.change` with both addresses), every other session of
      the person ends (`session_version`), Google / Microsoft links stay
      (they are keyed by provider id, not address), and pending
      invitations to the old address are left for an admin to re-issue.
      A superadmin gets no edit of a person's address: the person does
      it, or the superadmin invites the new address.
    - **Not in 8b:** SMS or phone (8c); Turnstile and the public-form
      rate limits at the edge (8d); a bounce webhook from Resend
      (worth a later ticket: mark the address undeliverable and show
      the admin).
    - **Open points for the owner:** (1) an invitee who got a copied
      link must now verify before the first sign-in: proposed yes, the
      one-time cost is a click, and the alternative is an account on an
      unproven address; (2) a dead domain at invite creation: proposed
      a warning, not a refusal; (3) the change-of-address flow asks for
      the second step: proposed yes, since it moves the account's
      recovery channel; (4) existing accounts with an empty
      `emailVerified` (Google / Microsoft sign-ups from before 8b): the
      release backfills the stamp for accounts that hold a provider
      link, because the provider verified them; the rest are asked at
      their next sign-in.
- **BL-STAB-3 — New Solicitation accepts one file.** 🔄 3a in
  PR #515, 3b (the page) in PR #516; 3c (the AI check) queued. First of
  the remaining BL-STAB items (owner, 2026-11-21: "BL-STAB first").
  - **Ask:** Upload several files at once; FORGE decides what each is
    and how to file it.
  - **Fix:**
    - Multi-file upload.
    - A classification pass labels each file: base solicitation,
      amendment, Q&A, PWS/SOW or other attachment, pricing sheet, form.
      The label comes with a confidence and the evidence for it.
    - The user confirms or changes the labels, then each file is filed
      and parsed on its own path.
  - **Owner decisions (2026-10-21):**
    - **Order:** after BL-STAB-8 (see below).
    - **Amendments** in a batch are filed as child solicitations, as
      Add amendment does: each has its own parse, number and dates, is
      compared with the base, and joins the base's opportunity. They
      are filed after the base, in number order.
    - **Q&A files, pricing sheets and forms** get their own companion
      document types. Pricing sheets and forms are stored and readable
      but not swept for requirements. Q&A answers are read into the Q&A
      panel with today's reader and are removed with their file;
      BL-STAB-5 improves the reader.
    - **Labels** come from rules first: the file name plus text signals
      (Sections L/M, SF-30/SF-1449 headers, Q&A markers, price
      columns), each with a quoted line as evidence. An AI check runs
      only when the rules are weak or disagree. Without AI, the label
      says it is rule-based. The user confirms every label before
      anything is filed.
  - **3a — the rules and the server side (PR #515).**
    No change to the New Solicitation page yet.
    - `solicitation-file-classify.ts` labels one file: base
      solicitation, amendment, Q&A, PWS, SOW, CDRL, J attachment, RFP
      (additional volume), pricing sheet, form or other. The label
      carries a confidence, up to three quoted lines as evidence, the
      amendment number (from the name, else the SF 30 header) and a
      `weak` mark when the rules are thin or the name and the text
      disagree. A file whose text cannot be read before filing (an
      image, a scan, one over 40 MB) is labelled from its name and says
      so.
    - `classifyUploadedFileAction` reads a stored upload and returns its
      label without claiming it. `fileSolicitationBatchAction` files a
      confirmed batch: the base, then the amendments under it in number
      order, then the rest as companion documents. Each file goes
      through the same path a single upload takes, so each is audited
      and parsed on its own, and sending the batch again files only what
      is missing. If the base cannot be filed, nothing else is.
    - Migration 0181: the companion types **Q&A**, **Pricing sheet** and
      **Form**, offered in the Companion documents panel too, and
      `solicitation_qa.source_document_id` (answers go with their file).
      Pricing sheets and forms are stored with their text and never
      sent to AI. A Q&A file is read with the paste reader; with no
      question/answer pairs found it shows as failed with the reason.
    - **Choices made here, for the owner to overrule:** a batch needs
      exactly one base solicitation, and where several files read as
      one the surest is kept and the others become "RFP (additional
      volume)"; a batch holds at most 25 files; a Q&A file is not swept
      for requirements (its answers refine requirements instead);
      answers read before the base is parsed are matched to its
      requirements when its parse finishes.
  - **3b — the page (PR #516).** Create → Start from a document
    (`UploadSolicitationForm`, not its "opportunity" mode) takes several
    files. One file behaves as before. Several open
    `SolicitationBatchReview`:
    - Each file goes to storage with `uploadFile()` (three at a time),
      is labelled with `classifyUploadedFileAction`, and the set is
      settled on one base. A row shows the name, the size, a label
      select, "Rule-based" with the confidence, the quoted evidence,
      the note when the text was not read, an amendment-number field
      for an amendment, a brass "Not sure" mark for a weak label, and
      Remove (which deletes the stored copy).
    - **File N files** is off, with the reason shown, until every file
      is uploaded and read, none has failed and exactly one is the
      base. It calls `fileSolicitationBatchAction`, then goes on as one
      file does. Files that could not be filed show why, with a retry
      that sends the batch again and a way on without them.
    - The row logic is pure and tested
      (`src/lib/solicitation-batch-review.ts`): a label the person
      chose always wins, and a file they mark as the base outranks the
      suggested one, which becomes "RFP (additional volume)".
    - **Choices made here, for the owner to overrule:** pressing the
      button is the confirmation of every label (there is no tick per
      row); a weak label is marked but does not block filing; more
      files can be added during review but not after filing has begun.
  - **3c — the AI check** for labels the rules leave weak. ⏳ queued;
    one question for the owner first: does the check count against the
    company's monthly AI requests?
  - **3c — the AI check** for labels the rules leave weak, saying which
    labels are rule-based. ⏳ queued.
- **BL-STAB-4 — Amendments one at a time.** 🔄 4a shipped (PR #368).
  - **Ask:** Upload several amendments in one go.
  - **4a — several at once (shipped, PR #368):** Add amendment takes several files;
    each row reads its amendment number from the file name
    (`amendment-name.ts`: "Amendment 0003", "Amd 02", "Mod 2", "A0002",
    "P00003"), editable before upload; they upload two at a time and
    each is filed under the solicitation with its number and parsed.
  - **4b — each amendment diffed against the one before it** (ordered by
    number and date) instead of only against the base. ⏳ queued.
- **BL-STAB-6 — Companion documents one at a time.** ✅ shipped (PR #369,
  with BL-STAB-2d-1).
  - **Ask:** Upload several companion documents in one go, to compare
    against.
  - **Fix:**
    - The companion-documents picker takes several files. Each staged
      row gets a type read from its file name (`document-type-name.ts`:
      "PWS", "Statement of Work", "SOO", "CDRL", "DD 1423",
      "Attachment J-3", "J1", "Amendment", "SF30", "RFP", "Volume";
      else "Other"), editable before the upload starts; a file the
      server would refuse is marked on its row and skipped.
    - They upload two at a time, straight to storage with no size cap,
      and each is filed with its type and parsed; its requirements are
      merged as before.
- **BL-STAB-5 — Q&A in the format the contracting officer released
  it.** ⏳ not started (BL-STAB-2, which it waited on, has shipped).
  - **Ask:** Accept Word, Excel, PDF or text. FORGE should make sense
    of it and give suggestions based on the Q&A.
  - **Fix:**
    - Text is read from any of those formats; spreadsheets are read
      row by row.
    - Question/answer pairs are found by layout and by an AI pass.
    - Each answer is matched to the requirements it changes, and
      compliance rows are flagged (as BL-FB-SOL-QA does today).
    - Suggestions say what the response should change because of each
      answer.
- **BL-STAB-11 — Superadmin pages fail with "malformed array literal".**
  ✅ shipped (PR #399).
  - **Found (2026-10-21):** loading every page in both themes for the
    colour review. `/admin/orgs/[id]/activity` failed for any tenant with
    activity; `/admin` and `/admin/orgs/[id]` failed whenever a
    cross-domain invite was waiting for approval from someone whose
    domain another tenant owns.
  - **Cause:** both pages looked names up with
    `` sql`${column} = ANY(${values})` ``. Drizzle does not bind a
    JavaScript array as a Postgres array: it writes one parameter per
    element in parentheses, so Postgres received `= ANY(($1))` (or
    `ANY(($1, $2))`) and rejected it on the first element.
  - **Fix:** `inArray(column, values)` in both places, which renders
    `in ($1, $2)`, and `false` for an empty list.
  - **Guard:** `tests/ai/sql-array-binding.test.ts` reads every `sql`
    template in `src` and fails on an `ANY(${…})` or `ALL(${…})` whose
    operand is not a column of a schema table (an array column such as
    `knowledgeArtifacts.tags` is the one correct use). It also pins how
    Drizzle renders both shapes, so a Drizzle upgrade that changes it
    shows up there.

- **BL-STAB-12 — "Sync from SAM.gov" leaves fields empty.**
  🔄 12a (a sync never erases) shipped (PR #523); 12b (read everything
  SAM.gov sends) waits on SAM.gov's real answer.
  - **Found (owner, 2026-11-30):** "When SYNC from SAM.gov - all data
    is not populated, we have missing fields". After a sync of SYSUSA's
    UEI, the name, address, CAGE, contact name and title and SBA 8(a)
    were filled; phone, email, primary NAICS, the NAICS list, Small
    business, SDB, WOSB and HUBZone were not.
  - **Certain, from the code:** the sync wrote every field SAM.gov did
    not send as blank, so it also erased whatever the company had typed
    there.
  - **12a (PR #523):** a blank from SAM.gov is "not sent": the field
    keeps what the company has, a designation is switched on by a sync
    and never off, and the line under the button names what SAM.gov did
    not send (`samSyncPatch`, `samSyncMessage` in
    `src/lib/onboarding-logic.ts`; the audit entry records the list).
    Getting started's "Pull from SAM.gov" runs the same code.
  - **12b, not started, and not to be built on belief:** why the fields
    are missing. `normalizeSamEntity` (`src/lib/samgov.ts`) reads NAICS
    from `coreData.naicsInformation` and designations from
    `sbaBusinessTypeList` only. Session 27 believes, and could not
    check (open.gsa.gov and api.sam.gov are blocked from the session's
    network), that NAICS codes are under `assertions.goodsAndServices`,
    that WOSB and SDB are in `businessTypeList`, that "small business"
    is per NAICS code, that one code in `mapSbaCodeToFlag` ticks the
    wrong box, and that SAM.gov gives no phone or email to an ordinary
    API key. It needs the documentation or one real answer for a UEI
    (asked of the owner 2026-12-01), then tests that pin that shape.
    The same parsing feeds company search, company sync and import.

- **BL-STAB-13 — The capability matrix does not deliver what FORGE II describes.**
  🔄 13a (Build no longer fails on a long answer) shipped (PR #528). 13b
  part 1 (the names) and the Evaluate button building the matrix
  shipped (PR #530), with the design
  `docs/design/BL-STAB-13_CAPABILITY_MATRIX.md`. 13c shipped (PR #531).
  13d shipped (PR #532). 13e shipped (PR #533). 13f and 13g shipped
  (PR #545). 13b part 2 shipped (PR #546): every part is built.
  - **Shipped in PR #538 (13i).** Owner, 2026-12-02, of rows where
    only some had a reference: "it would be better to include one for
    all questions so people can easily relate to them and refer to the
    original document… Some questions may have references in multiple
    sections… we should list all those sections. Also, if possible,
    make the reference a clickable hyperlink that opens a pop-up window
    showing the actual rfp/rfq text." The build prompt numbers each
    requirement ([R1], [R2], …) and the model cites numbers, since a
    section reference is not unique and can be empty; each row keeps
    its `sources` (reference, kind, text) and lists every distinct
    section; a reference is a button that opens the requirement's text
    as ForgeAXI extracted it (not a page image); standing rows say
    "standing: not from the document"; the Excel export lists a row's
    own sources; the count of requirements in no row is made
    requirement by requirement when rows have sources. A matrix built
    earlier gets clickable references at once (everything under that
    section); a row of it with no reference gets one on a Rebuild (one
    AI request per 40 requirements; answers carry over). Prompt
    `capability_questions` 2026-12-02.1. **Not tested with a real AI
    provider:** it is not shown that the model cites every requirement
    on a real solicitation. A row added by hand has no reference.
  - **Shipped in PR #535 (13h).** Owner, 2026-12-02, after seeing the
    table: "1. Questions should be editable 2. I should be able to add
    questions 3. If I select an answer ... I should be able to unselect
    it ... if I missed answering any questions, I should see a pop-up:
    missed question # XX". (1) Rewording was already there (click the
    text) but nothing said so: each row now has **Edit**. (2) **Add a
    required capability** under the table: wording, area, weight; the
    row is marked *added by hand*, counts in coverage, goes to partners
    with the rest, and a rebuild keeps it with its answers
    (`keepAddedRows`). (3) Pressing the selected answer again takes it
    off (`clearCapabilityAnswerAction`). Rows are numbered; the tab
    lists the unanswered numbers, and **Save report** opens a pop-up
    naming them, with *Save anyway* and *Go back and answer*. The
    pop-up is on Save report because the matrix has no other "finish"
    step: OPEN (owner) if it should appear somewhere else. Row numbers
    are not yet on the partner's page or in the Excel export. NOT in
    this PR, from the same message: the Partners tab's search criteria
    made editable (next), and the owner's note that the circled
    "buttons" on the Partners tab do not work (they are section
    headings, not buttons).
  - **Shipped in PR #534.** Owner, 2026-12-02: "I also don't see an
    option to share with partners." Sharing was only on the Partners
    tab (add the partner, Invite). The Capability page now has a
    **Share with partners** button that opens the Partners tab; it
    replaces the small "Add a partner to give it a column" link. It
    does not send anything by itself. OPEN (owner): is the button
    enough, or should a partner be picked and invited from the
    Capability page. Also OPEN from the same message: whether the
    answer buttons and the answer text should be two columns, once the
    owner has seen the table of PR #532; and a Build on a real
    opportunity covered 24 of 54 requirements (the owner's screenshot),
    cause not known: the list under "Show them" is needed.
  - **Shipped in PR #533 (13e).** **Export to Excel** on the Capability
    page (`GET /api/opportunities/[id]/capability-matrix`,
    `src/lib/capability-matrix-xlsx.ts`): sheet 1 the table in the
    samples' layout (area headings, a row per required capability, a
    column per company, Comments), sheet 2 the requirements behind each
    row and those in no row. Every value is written as text, never a
    formula. No AI request; each download is a read row in the audit
    log. Export only: a filled workbook is not read back (the OPEN
    question's default). The workbook includes our own answers and
    comments; there is no partner-safe variant. The file was read back
    with exceljs in a test; it was not opened in Excel itself.
  - **Shipped in PR #532 (13d).** The Capability page is one table:
    rows under area headings, a column for the company (the scored
    answer, unchanged, so coverage and PWin are untouched), a column
    per partner on the opportunity that is not declined, and a Comments
    column (one note per row, ours, never sent to a partner). A user
    can enter or clear a partner's answer on its behalf
    (`enterPartnerAnswer`); the cell says who entered it, the partner's
    status and submitted time do not move, and the partner's own link
    keeps the note only on an answer it left as entered. "Gaps only"
    (`?show=gaps`) keeps the rows answered No or Partial. Partners →
    Compare no longer holds a second table: it gives each partner's
    counts, a link to the table filtered to gaps, and the AI rating;
    the "partner answered" notification opens the table. Migration
    0183 adds `opportunity_partner.answers_entered_by` and
    `opportunity_capability_matrix.row_comments` (additive,
    idempotent). **A fault found and fixed:** a rebuild re-numbers the
    rows and partners' answers are stored by row number, but nothing
    moved them, so after a rebuild a partner's answer could be read
    against a different capability (so could the AI rating). A rebuild
    now moves them with their rows by the rule our own answers follow,
    and says how many were kept and dropped. Matrices rebuilt before
    this are not repaired: there is no record of which row an answer
    was given to. Not built: partners editing the shared table (the
    OPEN question; the emailed link stays), any limit on the number of
    partner columns (the table scrolls sideways), and the partner's
    link does not say which of its answers we entered. Seen in a
    browser only with sample data on a page made for the purpose (then
    removed); not seen signed in.
  - **Shipped in PR #531 (13c).** A Build reads every parsed
    requirement, 40 per AI call, three calls at a time
    (`capabilityBatches`; before, one call read at most 150 and kept at
    most 20 rows). Rows from different calls that say the same thing
    are merged, areas are grouped. The page states how many
    requirements are covered and lists those in no row. Cost: one
    monthly AI request per 40 requirements, shown on the button; a
    failed part is retried once, then refunded and reported. With no
    parsed solicitation the notice's description is read (1 request);
    the attachments' own text is NOT read yet. A rebuild keeps an
    answer by text or by identical requirement references. The
    Capability page now allows 300 seconds (it had no limit set, so the
    platform default applied; whether that default ever cut a build
    short is not known). Prompt version `capability_questions`
    2026-12-01.3. Not tested against a real AI provider: the session
    has none. OPEN (owner): keep per-batch charging or one request per
    Build.
  - **Shipped in PR #530.** Every screen, email and message says
    capability matrix and required capability; the standing rows and
    the AI's rows are statements, not questions (prompt version
    `capability_questions` 2026-12-01.2; a matrix built before keeps
    its wording until rebuilt). **Capability Matrix** on a Pipeline →
    Evaluate row, and **Build the Capability Matrix** on the Evaluation
    tab, open the Capability page with `?build=1`, which builds at once
    when there is no matrix (one AI request, refunded on failure).
    Internal names (the table, the audit actions, the AI feature keys)
    are unchanged. Not done here: the limit of 20 rows, the older
    per-document matrix under Documents & AI review (still there, still
    called "Create capability matrix"), and "question sets" renamed to
    Questionnaire.
  - **Found (owner, 2026-12-01):** on a Navy solicitation with three
    parsed documents, **Capability → Build questionnaire** answered "AI
    returned an unexpected format. Try again." and built nothing. The
    owner had first pressed the older **Capability matrix** button under
    Documents & AI review on the Overview, which builds a different,
    per-document matrix and showed nothing where it was expected.
  - **The owner's definitions (2026-12-01), which the product must use.**
    The **capability matrix** is what the RFP, RFI or Sources Sought
    requires of a bidder, extracted into a table: "what capabilities
    are required to win the opportunity. The customer then evaluates
    themselves against the capability metrics to assess if they have
    all the necessary skills, knowledge, and resources... and if they
    don't, then this is where they will send it to partners." The
    **questionnaire** is a different thing: "a questionnaire we need to
    develop to ask the agency... a clarification of requirements that
    we either don't understand, need additional clarification on, or
    may have multiple interpretations of", sent to the agency, whose
    answer is the Q&A it releases. The Capability page today calls the
    capability matrix a "questionnaire" ("Build questionnaire", "No
    questionnaire yet") and words each row as a question: that is
    wrong and is 13b.
  - **The owner's samples** (five workbooks, 2026-12-01): rows grouped
    by area, one required capability per row, a column per company
    (ours and each partner's), answers as Yes, No or a sentence, a
    comments column, 15 to 60 rows, kept in Excel.
  - **13a (PR #528), the failure.** Certain from the code: the AI's
    whole answer was refused if any one line broke a limit (a 21st
    line, more than 12 requirement references on a line, an area label
    over 40 characters, a line under 8 characters), and a long
    solicitation makes that likely; an answer cut off at the output
    limit was refused the same way with the same message. Not
    confirmed: which of these hit the owner's opportunity (the reason
    is in `ai_call_log.parse_error` for that call; no session can read
    production). Now the answer is accepted and each line trimmed to
    the limits (`buildQuestionSet`), the output limit is 4,000 tokens
    (it was 2,500), and the two failures have their own messages. A
    failed build still refunds the AI request.
  - **13b. Names.** The Capability page says "capability matrix" and
    "required capability" throughout, never "questionnaire"; partner
    invitations and the partner page follow. "Questionnaire" is kept
    for the questions to the agency (today "question sets" under
    Documents & AI review, AI feature `question_generator`), which
    gets its own place on the opportunity, linked to the Q&A the
    agency releases (`solicitation_qa`). **Part 2 shipped in PR #546.**
    A **Questionnaire** step under Evaluate (optional: no colour, it
    does not hold up Decide) opens a page with, per document, the
    questions to send beside the answers the agency released. Generate
    there spends one AI request per document, as it always did. The
    button under the opportunity's Documents & AI review is now **Open
    the questionnaire**. The document's own page keeps the same list
    and its Generate button, renamed "questionnaire" (a document with
    no opportunity has no other place); it is one stored list shown in
    two places, not two features. No migration. NOT built: marking
    which questions were sent, or tying an answer to the question that
    asked it. Not seen behind sign-in; rendered with sample data.
  - **13c. Comprehensive.** Every requirement is covered, grouped by
    area, with no ceiling of 20 lines, drafted in several passes so
    nothing is cut off; from whatever the opportunity has (a parsed
    solicitation, else the notice text and its attachments), with a
    plain message when there is nothing to read. Each pass spends one
    AI request; the design states how many a 200-requirement document
    costs.
  - **13d. One table.** A column for the company and one per partner,
    each cell an answer and a short comment, filled in place by a
    writer, a capture lead or a partner. Yes / Partial / No stays the
    scored answer, so the coverage score and PWin keep working. OPEN:
    whether partners keep the emailed link (no account) or edit the
    shared table.
  - **13e. Excel.** Export in the layout of the owner's samples. OPEN:
    re-import of a filled workbook.
  - **13f. One capability matrix.** The older per-document matrix under
    Documents & AI review (`solicitation_capability_matrix`, AI feature
    `capability_matrix`) is folded into this one or removed; see
    BL-STAB-14. **Shipped in PR #545.** Under Documents & AI review,
    on the opportunity and on a document's own page, the Create /
    Re-build / Score remaining buttons and the strong / partial / gap
    list are replaced by **Open the capability matrix**, a link to the
    Capability page that starts no AI request. Nothing is deleted from
    the database: the stored scores still feed Suggest answers. NOT
    done, and said so in the design (§7, "As built"): Build does not
    run the older scoring (it would add an AI request per 20
    requirements to every Build), so documents reviewed from now on
    have no such scores; and the scoring code stays in the codebase,
    reached by no screen, for the BL-STAB-14 inventory to settle
    (delete it, or have Build use it). Not seen in a browser behind
    sign-in; rendered with sample data only.
  - **13g. Every "Capability Matrix" button leads to it** (owner,
    2026-12-01, of the button on Pipeline → Evaluate: "when I click
    Capability Matrix, it should result in the capability matrix we
    discussed above"). The button on each Evaluate row, the one under
    Documents & AI review and any other open the one capability matrix
    of 13b to 13e, and "Needs matrix" on that page counts that matrix.
    **Shipped in PR #545**: the two buttons under Documents & AI
    review were the last that led elsewhere. The Evaluate row's button
    and "Needs matrix" already read the one matrix (PR #530, #542).

- **BL-AI-COST — An admin dashboard for AI usage and cost, with controls.**
  ✅ designed and answered (session 37, 2026-12-02); part 1 built (PR #556); part 2, limits, built (PR #557); part 3, warnings, built (PR #558); part 2b, the quiet fallbacks, built (PR #559). Longer history and CSV export were not asked for again and are not built.
  - **Asked (owner, 2026-12-01):** "an admin dashboard component to
    monitor AI token usage and costs. The admin should be able to
    control the amount of token usage/cost for running their company's
    proposal shop."
  - **What exists already (read from the code, 2026-12-01), which this
    extends and must not duplicate:** Settings → AI engine has a
    monthly budget in tokens and in requests (it can only lower the
    plan's cap; the gateway refuses calls past it: a hard stop), meters
    that turn "Approaching" at 80%, tokens per day and a per-feature
    table of calls, tokens, errors and refusals; `/admin/usage` shows
    the platform owner every company's use with a dollar estimate at
    one flat rate (9 dollars per million tokens, `AI_COST_PER_MTOK`).
    `ai_call_log` records feature, model and tokens per call, kept 90
    days; it has no user and no cost.
  - **Missing:** cost in dollars from a price per model (with cached
    and batch prices); a budget in dollars; use per person; limits per
    feature or per person; a warning before the hard stop and an email
    or inbox notice at a threshold; months of history beyond 90 days;
    CSV export.
  - **Asked and answered (owner, 2026-12-02, session 37)**, three
    choices put in plain words:
    - Money figure: "Requests, not dollars (Recommended)". Company
      admins see use in AI requests and tokens against their plan's
      monthly allowance, no dollars; the platform owner sees the real
      provider cost in dollars per company, priced per model (with
      cached and batch prices) instead of one flat rate.
    - Per person: "Per person too (Recommended)". The dashboard shows
      use per person, and an admin can give one person a monthly cap.
      Needs who made each AI call recorded; calls before that show as
      "not recorded".
    - Warnings: "Company admins, inbox+email (Recommended)". At 80% and
      100% of the monthly limit every company admin gets an inbox
      notice and an email, once a month per threshold; a person who
      reaches their own cap is told why on the screen they are using.
  - **Design (session 37), in three PRs, each under the size limit:**
    - **Part 1, see who uses what:** `ai_call_log.user_id` (additive
      migration; the signed-in person of the request, read once at the
      AI gateway; none for scheduled work such as the nightly Scout,
      shown as "Scheduled work"). Settings → AI engine gains "Use per
      person this month" (requests and tokens, for company admins).
      `/admin/usage` prices each call by its model (Sonnet 4.6: $3 in,
      $15 out per million tokens; Haiku 4.5: $1 and $5; cache reads a
      tenth of the input price, cache writes 1.25 times, batch half),
      the flat `AI_COST_PER_MTOK` rate kept only for a model not in the
      table. No new AI or outside-service cost.
    - **Part 2, limits:** a monthly request cap per person and per
      feature, set by a company admin on Settings → AI engine, enforced
      at the gateway like the company cap (a refused call is logged as
      today), audited when changed.
    - **Part 3, warnings:** at 80% and 100% of the company's monthly
      limit, an inbox notice and an email to every company admin, once
      per month per threshold (stored so it is not sent twice).
    - Longer history than 90 days and CSV export: not asked for again;
      left for later unless the owner wants them.
  - **Part 1, built (PR #556).**
    - **Screens:** Settings → AI Engine, new "Use per person" table for
      company admins (requests, share, tokens, refused at the limit;
      a line for scheduled work); `/admin/usage` (platform owner):
      the company and feature cost columns are priced per model.
    - **Data:** migration 0187, `ai_call_log.user_id` (nullable, set
      null when the person is deleted) and an index; additive and
      idempotent. The gateway reads the signed-in person once per call
      (best effort: none outside a request).
    - **Outside services and cost:** none new; no AI request.
    - **Replaced:** the flat $9-a-million estimate on `/admin/usage`,
      now kept only for a model not in the price table.
    - **Tested:** unit tests of the pricing (model, cache, batch,
      unknown model); database tests of use per person (refusals
      apart, scheduled work, own company only) and cost per company and
      per feature. Seen in a signed-in browser on a local copy: a real
      request (Build the model, stub AI) was recorded against the person
      who clicked, and the table showed it with sample rows; screenshot
      sent. **Not tested:** `/admin/usage` in the browser (its cost
      reader is covered by a database test); real provider tokens;
      production data.
  - **Part 2 design (session 38, 2026-12-02), limits:**
    - **Stored** in the subscription's settings field beside the
      company budget (`custom_overrides.aiCaps`: `everyone`, `people`
      by person, `features` by AI feature), so no migration, as the
      budget had none.
    - **What counts:** a request is one AI call recorded this calendar
      month (UTC) that was not itself refused: the same number the "Use
      per person" table shows. Counted from `ai_call_log` with the
      existing indexes, only when a cap applies to the call.
    - **Whose cap:** a person's own cap if set, otherwise the cap for
      everyone if set, otherwise none. A person's own cap may be higher
      than the everyone cap (for a heavy user). The company's limit
      still applies on top. Scheduled work (no person) is never stopped
      by a person cap; a feature cap covers every call of that feature,
      scheduled work and batches included.
    - **Refused:** at the gateway, after the company check, before any
      provider call; logged as `quota_refused` as today. The person is
      told in plain words whose limit it is, the number, that it resets
      on the 1st, and that a company admin can change it.
    - **Screen:** Settings → AI Engine, a "Monthly limits" panel for
      company admins: a cap for everyone, a cap per member (with their
      requests so far), a cap per AI feature (with its requests so far).
      Blank means no cap.
    - **Audited:** `ai_engine.person_cap.update` (a person, or everyone)
      and `ai_engine.feature_cap.update`, each with before and after.
    - **No new outside service or cost;** a refused request costs
      nothing.
  - **Part 2, built (PR #557).**
    - **Screens:** Settings → AI Engine, new "Monthly limits" panel
      for company admins (a limit for everyone; each member with their
      requests so far and their own limit; each AI feature in use or
      limited, with "Show all AI features"). The message a person sees
      when a limit refuses them ("You have used your 200 AI requests for
      December, the monthly limit your company admin set for you. It
      resets on 1 January; …"; a feature's own wording likewise).
    - **Data:** `tenant_subscription.custom_overrides.aiCaps`; no
      migration. Refusals are `ai_call_log` rows with `quota_refused`
      and "person cap N reached" or "feature cap N reached".
    - **Outside services and cost:** none new. A refused request makes
      no provider call.
    - **Also fixed:** four AI actions let a refusal at the gateway escape
      as an unexplained error and kept the request counted: Build the
      company model, Suggest capability answers, Draft lessons, and a new
      proposal's outline from the solicitation. They now give the request
      back and say why. (The company token cap refused the same way
      before; it is fixed for these four as well.)
    - **Read from the code, not changed (follow-up, part 2b):** some
      screens fall back quietly when the AI is refused, so a person at a
      limit sees a fallback rather than the limit message: Ask the Brain
      (answers from the top source), compliance preflight ("0
      assessed"), compliance auto-map ("no usable mappings"), Suggest
      graphics and review summary (rule-based versions), Run the Scout
      now ("N errors"), Build capability questions, the opportunity
      analysis, reading a bid email, the onboarding proposal, and the
      new-proposal form, which does not show why the template outline
      was used. The most used screens show the message already: section
      drafting and chat, the proposal scan, the pursuit brief, partner
      ranking and rating, the charter draft, the protest check, the
      winner analysis.
    - **Tested:** unit tests of the caps (which apply, what changed,
      the messages); gateway tests against Postgres (a person's limit,
      the limit for everyone and a person's own limit replacing it, a
      feature's limit covering scheduled work, scheduled work never
      stopped by a person's limit, the other company unaffected,
      refusals not counted); database test of saving (other companies'
      members dropped, one audit entry per change with before and after,
      clearing). Seen in a signed-in browser on a local copy: the panel
      with sample use, saving limits, and a person over their limit of
      1 pressing Build the model and reading the message; screenshots
      sent. **Not tested:** production data; the other refusal paths in
      the browser.
  - **Part 3 design (session 38, 2026-12-03), warnings:**
    - **When:** the company's monthly limit is the cap the gateway
      enforces (the plan's, lowered by the company budget), in tokens
      and in requests, each checked on its own; an unlimited one is
      never warned about. After every AI call the gateway completes
      (live and batch), and when it refuses one at the company cap,
      it compares this month's use with each cap: at 80% it sends
      "approaching", at 100% "reached". If one call jumps past both,
      only "reached" is sent.
    - **To whom and how:** every active company admin gets an inbox
      notice (new kind `ai_usage_threshold`, linking to Settings → AI
      Engine) and an email through the existing sender (Resend). The
      notice records whether its email went (`email_sent_at` or
      `email_error`).
    - **Once a month per threshold:** a new table `ai_usage_alert`
      (company, month, tokens or requests, 80 or 100, when sent and to
      how many admins) with one row allowed per company, month, measure
      and threshold. The row is claimed first, so two calls at the same
      moment cannot both send.
    - **Audited:** `ai_engine.usage_alert.sent` (measure, threshold,
      use, cap, number of admins), by the system.
    - **Cost:** at most four emails a company a month on the existing
      email service; no AI cost. A check reads two counters only when
      the company has a limit, and writes only when a threshold is
      first crossed.
    - **Migration 0188:** the table and the new notice kind; additive.
  - **Part 3, built (PR #558).**
    - **Screens:** the inbox (Notifications) shows the new kind "AI
      limit" to company admins; the same notice goes by email. No
      settings screen changed.
    - **Data:** migration 0188, table `ai_usage_alert` (one row per
      company, month, measure and threshold, with the use, the cap and
      how many admins) and the inbox kind `ai_usage_threshold`;
      additive and idempotent.
    - **Outside services and cost:** the existing email service
      (Resend), at most four emails a company a month; no AI cost. A
      company with no limit (unlimited plan, no budget) does no extra
      work; one with a limit reads two usage counters after each AI
      call.
    - **Replaced:** nothing; the "Approaching cap" meter on Settings →
      AI Engine stays as it was.
    - **Tested:** unit tests of when a warning is due and its wording;
      tests against Postgres: 80% then 100% each sent once, to both
      admins and not to a member; a jump past the limit sends only
      "reached"; another company hears nothing; the gateway sends the
      warning after the call that crosses 80%; one audit entry each.
      Seen in a signed-in browser on a local copy: an admin's inbox
      with an 80% token warning and a reached request limit;
      screenshot sent. **Not tested:** a real email (no email key
      locally); production data.
  - **Part 2b, built (session 39, 2026-12-03; PR #559):
    every screen says when a monthly limit refused it.** The eleven
    screens listed under part 2 as falling back quietly now show the
    limit's own message. No owner decision was needed: it carries out
    the answer already given ("a person who reaches their own cap is
    told why on the screen they are using").
    - **Screens:** those with a version that needs no AI keep it and
      show the message beside it: Ask ForgeAXI (⌘K; "AI limit reached ·
      quoted source"), Suggest graphics, the review's AI summary, and
      Getting started's proposed setup. Those without stop and show it:
      compliance pre-flight ("stopped part-way", or the message alone
      when nothing was assessed), compliance auto-map (the suggestions
      made before the limit, or the message), Build capability matrix
      (the message, or appended to the build note), Analyze, reading a
      bid email (the email is marked "Not read: …" as at the company
      cap), and Run the Scout now ("Triage stopped: …" in the run note,
      the rest counted as skipped, not as errors). The new-proposal
      form, when the outline could not be read from the solicitation,
      now says why and offers **Open the proposal** instead of opening
      it silently.
    - **Data:** none new; no migration. Compliance pre-flight's audit
      entry gains `stoppedByLimit` when a limit stopped it.
    - **Outside services and cost:** none new. A refused request makes
      no provider call and is given back as before.
    - **Replaced:** the generic fallbacks' wording on these screens
      when the cause is a limit ("0 assessed", "no usable mappings",
      "could not be read", "N errors", "the analysis could not be run").
      Other failures keep their wording.
    - **Tested:** tests against Postgres with the gateway refusing as a
      person's limit does: Ask the Brain quotes its source and carries
      the message, Suggest graphics and the onboarding proposal keep
      their rule-based versions and carry it, compliance auto-map
      returns it; the request is given back. The related suites (206
      files, 1,401 tests) pass. **Not tested:** the screens in a
      browser (each change is a message shown in an existing notice
      line); the review summary, pre-flight, capability build,
      analysis, bid email and Scout paths beyond type checks and their
      existing tests.

- **BL-STAB-14 — Sweep the platform for older functionality that conflicts with the new.**
  📋 planned (owner, 2026-12-01); the inventory first, nothing removed.
  - **Ask:** "why is older functionality still there when we are making
    changes? So do a full platform sweep and identify older
    functionalities. Any older functionality that conflicts with new
    functionality should be removed or updated to integrate with the
    new functionality. There are many older functionalities we are
    still retaining and using, so they should not be impacted."
  - **14a. The inventory**, as a document under `docs/design/` for the
    owner to mark: every place where two screens, buttons or AI
    features do the same job or carry the same name, with for each
    what it does, where it is reached from, whether data exists in it,
    and a proposal: keep, merge into the newer one, or remove. Known
    already: the two capability matrices (BL-STAB-13f: the older screen
    is retired by PR #545, its scoring code is still there, unreached:
    delete it or have Build use it); the question
    sets under Documents & AI review against the Q&A panel; the
    Evaluation tab's five scores against the Capability page's
    coverage score; the old pipeline stage names against the lifecycle
    stages (BL-NAV-LIFECYCLE phase 9); Getting started's proposed
    target agencies against the Scout's focus agencies.
  - **14b. The removals and merges**, one PR each, only what the owner
    marked, each saying what happens to data already stored and
    updating both manuals. Nothing is removed on a session's own
    judgement.

- **BL-STAB-15 — AI work runs in the background; the page is never held.**
  📋 planned (owner, 2026-12-01). **Design written (2026-12-03):**
  `docs/design/BL-STAB-15_BACKGROUND_AI.md` (PR #560), for the owner's approval. It reuses the
  `background_job` rows and `runInBackground`; each long button starts a
  job and returns at once, a plain read (not a server action) reports
  status, a ribbon in the app shell and an inbox notification say when it
  is done. **Decisions (owner, 2026-12-03, answered as multiple choice):** A —
  "Ribbon + bell" (no email); B — "Retry once automatically" (a job that
  dies part way runs once more, a second AI request; refunded and
  reported if that fails too); C — "Everyone sees it" (only the starter
  gets the ribbon); D — "Analyze + matrix first". Also asked (owner,
  2026-12-03): "Can you ask the above questions like a multiple choice
  questions where I can select options, makes it quicker and we keep
  moving" — owner questions now go as multiple choice. **Design approved (owner, 2026-12-03):** "Approved, start part 1";
  the owner also asked that PRs be watched for checks and comments.
  - **Part 1 — shipped (PR #561, merged 2026-12-03):** Analyze and the
    capability matrix Build run as background jobs; the ribbon and the
    inbox notification for every AI job. *Screens:* the opportunity's
    Analysis tab (the button reads "Analyzing…" with who started it and
    when), the Capability tab (Build no longer says "stay on this page"),
    a ribbon at the top of every page in the app shell, the inbox.
    *Data:* migration 0189: `background_job_kind` gains
    `opportunity_analysis` and `capability_matrix_build`,
    `notification_kind` gains `ai_job_finished`, `background_job` gains
    `result` (the ribbon's words and link, never AI text) and `seen_at`;
    audit `ai_job.started`. *Outside services and cost:* none new; the
    same AI calls as before, plus at most one more AI request when a
    run fails or dies (decision B); a small indexed read every 4 seconds
    per person, only while one of their jobs runs. *Replaced:* the
    server actions `runAnalysisAction` and
    `buildCapabilityQuestionsAction`, which held the page, by
    `startAnalysisAction` and `startCapabilityBuildAction`; the status
    endpoint `/api/ai-jobs` is new; the Analysis page's time limit rises
    from 2 to 5 minutes so a retry fits. *Not yet:* the other buttons
    (parts 2 to 6); "Draft N sections" still polls with a server action
    (its polls are short; part 2 moves it to the same read).
  - **Part 2 is split in three** (session FORGE AXI 41, 2026-12-03, to keep
    each PR under 1,500 lines): **2a** Evaluate's buttons; **2b** the
    charter's "Draft with ForgeAXI", partners "Rate the N partners", the
    pipeline brief and loss patterns; **2c** group 2's partner, palette
    and Develop-panel buttons, and the auto-draft dialog's polling.
  - **Part 2a — shipped (PR #562, merged 2026-12-03):** the pursuit
    brief's "Generate brief" / "Regenerate", the capability matrix's
    "Suggest answers", the document review's "Initiate review" (on the
    solicitation and under the opportunity's Documents & AI review) and
    "Generate questionnaire" (on the solicitation and on the
    Questionnaire tab) run as background jobs with the ribbon. *Screens:*
    the opportunity's Overview (brief panel), Capability tab, Documents
    & AI review, Questionnaire tab, and the solicitation page's AI
    document review; each button reads "Starting…" then its running
    words, with who started it and when underneath. *Data:* migration
    0190: `background_job_kind` gains `opportunity_brief`,
    `capability_suggest`, `solicitation_review` and
    `solicitation_questions`; the review and the questionnaire are keyed
    by the solicitation, so both screens show one run; audit
    `ai_job.started` (resource type `solicitation` for those two).
    *Outside services and cost:* none new; the same AI calls, plus at
    most one more request when a run fails (decision B); the Questionnaire
    tab's time limit rises to 5 minutes. *Replaced:* the server actions
    `generateOpportunityBriefAction`, `suggestCapabilityAnswersAction`,
    `runSolicitationReviewAction` and `runQuestionGeneratorAction`, which
    held the page, by `startOpportunityBriefAction`,
    `startCapabilitySuggestAction`, `startSolicitationReviewAction` and
    `startQuestionGeneratorAction`; the review's work moved from the
    page's action file (`review-actions.ts`, renamed) to
    `src/lib/solicitation-review-run.ts`, and the remaining actions to
    `review-job-actions.ts`. What a run would refuse (a document not
    parsed, a questionnaire before its review) is said at the click.
    *Not tested in a browser* (stub mode locally); tests:
    `tests/isolation/ai-background-jobs-part2.test.ts` (renamed in 2b).
  - **Part 2b — shipped (PR #563, merged 2026-12-03):** the charter's "Draft with
    ForgeAXI" (Plan tab) and the pipeline brief's "Generate brief" /
    "Regenerate" (Intelligence) run as background jobs with the ribbon.
    *Screens:* the Plan tab's charter panel (the link reads "Drafting…"
    with who started it underneath; the panel shows the draft when it is
    done) and the Intelligence page's pipeline brief. *Data:* migration
    0191: `background_job_kind` gains `charter_draft` and
    `pipeline_brief`; the pipeline brief's job is keyed by the
    organization's own id (resource type `organization`; any other id is
    refused). *Outside services and cost:* none new; the same AI calls,
    plus at most one more request when a run fails; the Plan tab's and
    Intelligence's time limits rise to 5 minutes. *Replaced:*
    `draftCharterAction` and `generatePipelineBriefAction` by
    `startCharterDraftAction` and `startPipelineBriefAction`. *Not
    tested in a browser* (stub mode locally).
  - **Reclassified, for the owner (session FORGE AXI 41, 2026-12-03):**
    design §5 put partners "Rate the N partners" and loss patterns
    "Explain patterns" in group 1 (a job with the ribbon), but neither
    result is stored: the rating and the narrative are shown in place
    and gone on reload. By the design's own rule they are group 2 (a
    plain request, no job), unless their results are kept. Left out of
    2b and put to the owner as a question; 2c builds whichever is chosen.
    Options asked: 1 "Free the page" (a plain request like the rest of
    2c; recommended), 2 "Save it, with ribbon" (store the latest rating
    and narrative; a migration), 3 "Leave as is". **Answered (owner,
    2026-12-03, multiple choice, asked again by session FORGE AXI 42):**
    "Free the page (Recommended)". Both buttons are built in part 2c
    (PR #564) as plain requests; their results stay unkept.
  - **Part 2c — shipped (PR #564, merged 2026-12-03):** design §5's
    group 2 on the partner, palette and Develop-panel buttons: the
    answer is shown in place and not stored, so no job and no ribbon;
    each button asks with a plain request (a route handler) instead of
    a server action, and the page is no longer held while it runs.
    *Screens:* an opportunity's Partners tab ("Rank the best 10 with
    ForgeAXI", "Search only", "Find more"), the ⌘K palette (the record
    search as you type, and "Ask the Brain"), and a proposal section's
    AI panel ("A/B Compare", "Suggest graphics", the Brain "Suggest"),
    the partner comparison's "Rate the N partners" and Intelligence →
    Losses "Explain patterns" (owner's choice above), plus the "Draft N
    sections" dialog's progress poll. Nothing on them
    looks different. *Data:* none; no migration. *Outside services and
    cost:* none new and no extra AI cost: the same calls as before.
    *Routes (new):* `POST /api/opportunities/[id]/partner-search`,
    `GET`/`POST /api/palette`, `POST /api/sections/[id]/assist` (tool
    `ab`, `graphics` or `brain`), `POST /api/opportunities/[id]/partner-rate`,
    `POST /api/intelligence/loss-narrative`,
    `GET /api/proposals/[id]/auto-draft`.
    Each answers 401 when signed out, then runs the same gated function
    the server action ran (sign-in, the organization from the session,
    the record's organization check, the AI limits, the question limit,
    the audit entries), so nothing about who may do what changed.
    *Replaced:* the screens' calls to `rankPartnersAction`,
    `searchPartnersAction`, `paletteSearchAction`, `askBrainAction`,
    `generateSectionDraftABAction`, `suggestSectionGraphicsAction`,
    `brainSuggestForSectionAction`, `ratePartnersAction`,
    `generateLossNarrativeAction` and `autoDraftProgressAction`; the
    functions stay as the routes' gated entry. The palette's record
    search was not named in §5; it moved too, since it runs on every
    keystroke and would hold a link clicked from the results. *Not
    tested in a browser* (stub mode locally); tests:
    `tests/isolation/plain-answers.test.ts`. Group 2's import,
    extraction and search buttons follow in parts 4 and 5.
  - **Part 3, split (session FORGE AXI 43, 2026-12-03).** Design §6's
    part 3 (Develop, Compliance and Measure, group 1) is cut in three to
    stay under 1,500 lines: **3a** a proposal's Build outline, Scan now
    and Mine into Brain, and a review's Summarise this round; **3b**
    Create a Draft / Create proposal (the Section L outline at creation)
    and the PDF, Word and crosswalk exports; **3c** Run pre-flight, the
    protest check, the competitor analysis, Draft lessons and the
    lessons drafted quietly when an outcome or debrief is saved.
    **Split again (session FORGE AXI 44, 2026-12-03):** moving the
    pre-flight out of the compliance page's actions file takes some 600
    changed lines on its own, so **3c** is the Outcome tab (the protest
    check, the competitor analysis, Draft lessons and the quiet lessons)
    and **3d** is the compliance pre-flight and auto-map.
    **Reclassified:** compliance "Auto-map N unmapped" keeps nothing
    until the person picks rows and applies them (the suggestions are
    shown in place and gone on reload), so by the design's own rule it
    is group 2, a plain request with no job and no ribbon; it is built
    that way in 3c. Every other part-3 button stores its result.
  - **Part 3a — shipped (PR #565, merged 2026-12-03):** a proposal's
    **Build outline** / **Rebuild outline**, the AI Health Check's
    **Scan now** / **Re-scan**, **Mine into Brain** / **Re-mine**, and a
    review round's **Summarise this round** / **Summarise again** run as
    background jobs with the ribbon. *Screens:* the proposal Overview
    (the Outline from Section L, AI Health Check and Brain mining
    panels: the button reads "Reading Section L…", "Scanning…" or
    "Mining…" with who started it underneath, and the panel shows the
    result when the page refreshes) and a review round's Round debrief
    panel. *Data:* migration 0192: `background_job_kind` gains
    `proposal_outline`, `proposal_scan`, `proposal_mine` and
    `review_summary`; jobs on a proposal are keyed by the proposal's id
    (resource type `proposal`), the debrief by the review's id
    (resource type `proposal_review`, its organization checked through
    its proposal, the proposal's id kept on the job's payload for the
    link). *Outside services and cost:* none new; the same AI calls,
    metered as before (Mine into Brain still takes no AI request and is
    not checked against the plan at the click), plus at most one more
    request when a run fails; the proposal Overview's and a review
    round's time limits rise to 5 minutes. *Replaced:*
    `bootstrapProposalAction`, `runProposalScanAction`,
    `harvestProposalToCorpusAction` and `summarizeReviewAction` by
    `startProposalOutlineAction`, `startProposalScanAction`,
    `startProposalMineAction` and `startReviewSummaryAction`; the scan's
    work moved from the page's server actions into
    `src/lib/proposal-scan-run.ts` (`runProposalScan`,
    `getStoredProposalScan`, `triggerProposalScanIfStale`), with the
    gated entries in `proposals/[id]/proposal-scan-actions.ts`. The round
    debrief's stub-mode and monthly-limit notes now show on the job's
    line under the panel instead of a banner. *Not tested in a browser*
    (stub mode locally); tests:
    `tests/isolation/ai-background-jobs-part3.test.ts`.
  - **Part 3b — shipped (PR #566, merged 2026-12-03):** the Export
    panel's **Generate** / **Download as PDF** (through the Word template
    when there is one), **Download as Word** and **Crosswalk PDF** run as
    background jobs; the ribbon and the line under the buttons offer
    **Download →** when the file is ready (design §5's "Your PDF is ready
    — Download"). **Create proposal** and the Develop tab's **Create a
    Draft** open the proposal at once with the template's outline; the
    outline from Section L is the part 3a outline job in create mode,
    and the compliance matrix's rows are mapped after it, built or not.
    *Screens:* the proposal Overview's Export and Outline from Section L
    panels, the new-proposal form (the button reads "Creating…"; the
    Section L choice says it is built in the background), the Develop
    tab's Create a Draft. *Data:* migration 0193: `background_job_kind`
    gains `proposal_pdf`, `proposal_docx` and `proposal_crosswalk`; the
    outline job's payload carries `mode` and `automap`. *Outside services
    and cost:* none new; the same renders (Browserless, CloudConvert,
    storage) and AI calls; a render that dies is run once more (decision
    B), so at most one more Browserless or CloudConvert call per click.
    The exports call no AI: nothing is checked against the plan at the
    click, but the compliance gate is, and an override's reason is
    audited at the click (`proposal.export.gate_override`). *Replaced:*
    `renderProposalPdfAction`, `renderProposalDocxAction`,
    `renderProposalDocxAsPdfAction` and `renderComplianceCrosswalkAction`
    by `startProposalExportAction`; the export work moved from the
    page's server actions into `src/lib/proposal-export.ts`, with the
    gated entries in `proposals/[id]/pdf/export-actions.ts`; the new
    proposal's inline Section L build and its separate auto-map by the
    outline job (`autoMapNewProposal` in `src/lib/compliance-automap.ts`
    when no outline is asked for). *Changed, found while building it:*
    Create a Draft used to let the AI's proposed win themes in before
    the signed charter's (the outline ran first and the charter's were
    then skipped as "already set"); now the charter's go in first and
    the AI's are used only when there are none. *Not tested in a
    browser* (stub mode locally); tests:
    `tests/isolation/ai-background-jobs-export.test.ts` and the create
    mode case in `ai-background-jobs-part3.test.ts`.
  - **Part 3c — shipped (PR #568, merged 2026-12-03):** the Outcome
    tab's **Run protest check** / **Re-run analysis**, **Run AI
    competitor analysis** / **Re-run AI analysis** and **Draft lessons**
    run as background jobs with the ribbon; the lessons ForgeAXI drafts
    when a won or lost outcome is first recorded, or a debrief is marked
    held, are drafted after the save returns (no ribbon, as before:
    nobody asked for them). *Screens:* a lost proposal's Outcome tab
    (Winner analysis and Protest viability panels: the button reads
    "Starting…" then "Analyzing…" with who started it underneath, and
    the panel loads the stored result again when the job ends) and the
    "Lessons from this bid" list (the button reads "Drafting…"). Saving
    an outcome or a debrief no longer waits for the lessons. *Data:*
    migration 0194: `background_job_kind` gains `proposal_protest`,
    `proposal_winner` and `proposal_lessons`, keyed by the proposal's
    id; results are stored where they were (`proposal_protest_check`,
    `proposal_winner_analysis`, `opportunity_lesson`). *Outside services
    and cost:* none new; the same AI calls and USAspending lookup,
    metered and rate-limited as before (5 an hour per proposal for each
    analysis, 20 lesson drafts an hour per organization), plus at most
    one more AI request when a run dies part way (decision B). The click
    is checked against the plan's AI settings (`protest_viability`,
    `winner_analysis`, `lessons_extract`); Draft lessons still needs the
    Capture or Admin role at the click. *Replaced:*
    `runProtestCheckAction`, `runWinnerAnalysisAction` and
    `draftLessonsAction` by `startProtestCheckAction`,
    `startWinnerAnalysisAction` (`outcome/outcome-ai-actions.ts`, with
    the two read actions) and `startDraftLessonsAction`; the work moved
    from `outcome/protest-actions.ts` and `outcome/winner-actions.ts` to
    `src/lib/protest-check.ts` and `src/lib/winner-analysis.ts`; the
    handlers are in `src/lib/ai-jobs-measure.ts`. *Not tested in a
    browser* (stub mode locally); tests:
    `tests/isolation/ai-background-jobs-measure.test.ts`.
  - **Part 3d — shipped (PR #569, merged 2026-12-03):** the compliance
    matrix's **Run pre-flight** runs as a background job with the ribbon
    (the button reads "Scanning…" with who started it, and the verdicts
    appear on the rows when the page refreshes); **Auto-map N unmapped**
    is a plain request (design §5 group 2: it keeps nothing until the
    person applies the suggestions), so the page is no longer held while
    the AI maps. *Screens:* a proposal's Compliance tab (the Pre-flight
    panel and the Auto-map panel). *Data:* migration 0195:
    `background_job_kind` gains `proposal_preflight`, keyed by the
    proposal's id; the verdicts are stored where they were
    (`compliance_item.ai_assessment`). *Outside services and cost:* none
    new; the same AI calls, one request a run, refunded when nothing was
    assessed, 10 runs an hour per proposal; at most one more request when
    a run dies part way (decision B). The click is checked against the
    plan's AI settings (`compliance_preflight`). *Replaced:*
    `runCompliancePreflightAction` by `startCompliancePreflightAction`;
    the pre-flight moved to `src/lib/compliance-preflight.ts`, its
    handler in `src/lib/ai-jobs-compliance.ts`; the Auto-map panel calls
    `POST /api/proposals/[id]/compliance-automap` (the same gated
    `runComplianceAutoMapAction`) instead of the server action. This
    closes part 3. *Not tested in a browser* (stub mode locally); tests:
    `tests/isolation/ai-background-jobs-compliance.test.ts` and the
    auto-map cases in `tests/isolation/plain-answers.test.ts`.
  - **Part 4a — shipped (PR #571, merged 2026-12-03,
    session FORGE AXI 46):** the Scout tab's **Search** and **Search
    every open notice**, Getting started's **Save to ForgeAXI** with
    **Run the scout now** ticked, and the Bid inbox's **Read the bids**
    run as background jobs with the ribbon. The Scout buttons read
    "Searching…" / "Reading…" with who started it; one search runs at a
    time for a company and a click while one runs joins it; Getting
    started saves the setup at once and starts the first search after
    it. Part 4 is split in two to stay under 1,500 lines: part 4b is
    group 2's import and extraction buttons (eBuy and GSA "Extract with
    AI", the SAM.gov import's "Search" and "Check 10 more", the awards
    and USAspending searches) as plain requests. *Screens:* Pipeline →
    Identify → Scout (the search bar), Enterprise portals (the Bid
    inbox), the Command Center's Getting started panel. *Data:*
    migration 0196: `background_job_kind` gains `scout_run` (keyed by
    the organization's id; the bar's one-off criteria on its payload)
    and `inbound_email_read` (keyed by the email's id); what a run finds
    is stored where it was (`scout_run`, `scout_candidate`,
    `inbound_email`). *Outside services and cost:* none new: the same
    SAM.gov searches and AI calls (`opportunity_triage`, up to 25 a run;
    `inbound_bids`, one an email); at most one more run when a run dies
    part way (decision B). No AI check at the Scout click (a search
    still runs without its AI review when the AI is out); "Read the
    bids" is checked against `inbound_bids`. *Replaced:*
    `runScoutNowAction` by `startScoutRunAction`,
    `readInboundEmailAction` by `startReadBidsAction`;
    `applyOnboardingProposal` no longer runs the scout itself (its
    result loses `scout`; the action starts the job); the `scout.run`
    audit entry is written by the job, `src/lib/ai-jobs-scout.ts`. The
    Command Center allows 5 minutes (`maxDuration`) for the first run.
    *Not tested in a browser* (stub mode locally); tests:
    `tests/isolation/ai-background-jobs-scout.test.ts`,
    `tests/ai/scout-job-logic.test.ts`.
  - **Found (owner, 2026-12-01):** "when I am on the capability page or
    any other page running any of those analysis or questionnaire
    tools, I cannot navigate off the page. I can click on any other
    link, but the page doesn't change. Things should be able to run in
    the background while I am doing other things, and a banner should
    pop up like a ribbon on top of the page when they are completed."
    Seen on an opportunity's Analysis tab while the button read
    "Analyzing... (up to a minute)".
  - **Cause, from how the pages are written (not measured):** these
    buttons call a server action and wait for it inside a React
    transition; Next.js holds further navigation until a running
    server action returns, so a click on another link waits for the AI.
  - **To build.** (a) An inventory of every button that waits on AI or
    another long call (Analyze, the capability matrix's Build and
    Suggest, the pursuit brief's Regenerate, Documents & AI review,
    the charter draft, partner ranking and rating, the scout's Search,
    auto-draft and others). (b) Each starts a job and returns at once:
    the existing durable `background_job` rows where the work must
    survive a restart, `runInBackground` where it need not; the design
    says which, and how soon a job starts (the jobs cron runs every 15
    minutes, too slow on its own for a person waiting). (c) A status
    the page can read, so the button shows "running" on return and on
    any other tab. (d) A ribbon at the top of every page when a job the
    person started finishes or fails, linking to the result, and an
    inbox notification for when they are away. (e) No double start, and
    a failed job refunds its AI request as today.
  - **Design first** (`docs/design/`), for the owner's approval: it
    changes how many AI features start and report.
- **BL-NAV-DECIDE — a Decide step between Evaluate and Capture.**
  ✅ shipped (PR #537), except the compliance matrix as a required step
  (BL-COMPLIANCE-OPP).
  - **Asked (owner, 2026-12-02):** "we are adding a step in our process
    chevron: 'Decide.' This one will add another step to the left menu
    and to the chevron. In this section, we will list the opportunities
    for which the capability matrix has been created. These
    opportunities … will no longer appear under Evaluate but under
    Decide with the Decide button". Then: "for someone to click the
    DECIDE button on the Decide page, all previous steps, such as the
    Capability matrix and the Compliance matrix, should be completed.
    If a person clicks on Decide without these completed and wants to
    move forward, then we need a pop-up with a text field to submit
    justification for bypassing the required steps."
  - **Shipped:** Decide in the left menu and the chevron, at
    `/pipeline/decide`: eight stages, where FORGE II
    (`docs/FORGE_II_REQUIREMENTS.md`) and BL-NAV-LIFECYCLE phase 9 say
    seven. Evaluate and Decide list the same stored pipeline stages
    (Identified, Evaluated); an opportunity is under Decide when its
    capability matrix is complete (built, an answer on every row; the
    owner's answer of 2026-12-02), under Evaluate otherwise.
    No stored stage changes. The chevron on an opportunity lights
    Decide the same way. A Decide row not yet analysed keeps Analyze.
  - **The justification:** the steps checked are: the analysis has
    run, the capability matrix is built, every row has an answer (N/A
    counts). Recording GO, NO-GO or PARTNER with one open shows a
    pop-up naming them and asking why (20 characters at least); the
    server refuses the decision without it. The steps and the
    justification are kept on the decision (migration 0184:
    `opportunity_decision.bypassed_steps`, `bypass_reason`), in the
    Activity note and in the audit log. The pop-up appears on the
    opportunity's Decision panel when the decision is recorded, which
    is where the list's Decide button leads.
  - **Owner's answers (2026-12-02):** "completed" for the capability
    matrix is every row answered; both matrices, when completed, move
    the opportunity to Decide. The compliance matrix joins the rule and
    the steps when BL-COMPLIANCE-OPP exists.

- **BL-COMPLIANCE-OPP — a compliance matrix on the opportunity, before the decision.**
  📋 asked (owner, 2026-12-02); designed in
  `docs/design/BL-COMPLIANCE-OPP.md`, waiting for the owner's approval;
  no code.
  - **Asked:** "We also need a Compliance Matrix; without these two, we
    cannot decide on a Go or a NO-GO. A compliance matrix is what is
    required for submission to be accepted, and what the different
    attachments, documents, etc. are that are required."
  - **What exists:** a compliance matrix on a *proposal*
    (`compliance_item`, `src/app/(app)/proposals/[id]/compliance/`,
    seeded from the solicitation by `src/lib/compliance-seed.ts`), which
    only exists after the decision. A second feature of the same name
    must not be built beside it.
  - **Owner's answers (2026-12-02):** (1) "Two separate ones": the
    opportunity's compliance matrix is its own thing, not the
    proposal's. (2) Completed for the Decide check is "every item
    marked (can meet / cannot meet / N/A)". (3) "Both of them, when
    completed, move the opportunity to the Decide stage. The compliance
    matrix stays active and reappears again before submission at red
    review. At this stage the answers change to Met/Not Met, as there
    cannot be any N/A. Compliance is critical; if 'NOT MET' is
    selected, it should raise a red flag immediately, as the submission
    is noncompliant and may be unacceptable. All noncompliance should
    be remediated before submission, and if the proposal is submitted
    noncompliant, the submitter should provide reasoning for why it was
    submitted noncompliant."
  - **To settle in the design (`docs/design/`, for the owner's
    approval, before code):** how the matrix that "reappears at red
    review" relates to the proposal's existing compliance matrix
    (`compliance_item`: its statuses, owners, evidence and the
    compliance gate in `src/lib/compliance-gate.ts`), since the owner
    wants two and the red-review check must not become a third; where
    the red flag shows; the submission step that asks for the reasoning
    (Deliver, `src/lib/deliver-pipeline.ts`); the AI cost of a build.

- **BL-EVAL-ORDER — The Evaluate list: "Expired", questions first, and expired opportunities removed after two weeks.**
  - **Added (owner, 2026-12-02, session 34, with a screenshot of the
    Opportunities list, Stage 2 · Evaluated, two rows with due dates
    of 11/11/2026 and 10/9/2026 highlighted):** "These ones should be
    purged from the list; maybe create a section for Expired. As soon
    as dates have passed, it moves to expired unless there was an
    amendment that changed the date or the customer changed the date."
    Recorded, not built. Session 34's reading, to confirm with the
    owner before building: an opportunity whose response date has
    passed leaves its stage's list and count and is shown in an
    **Expired** section; if the date is moved to the future (an
    amendment, or an edit) it returns to its stage by itself; nothing
    is deleted by this. Which stages it covers, and how it meets the
    two-week deletion (open owner decision 24), are asked.
  - **Built (BL-EVAL-EXPIRED, PR #553, session 36), for the two
    stages both answers to decision 27 share, Identified and
    Evaluated:**
    - *The rule, in one place* (`src/lib/opportunity-expired.ts`,
      unit-tested): an opportunity is expired from the day after its
      response date while it is at Identified or Evaluated. Days are
      UTC calendar days, because a date typed by hand is stored as UTC
      midnight; so for a team in US Eastern time an opportunity moves
      at 7 pm on its due day. Nothing is stored: it is worked out from
      the date on each page load, so a date moved by an amendment
      (`amendment-watch`) or by an edit brings it back with no further
      step. Widening to the later stages is one list in that file.
    - *Screens changed:* Command Center and Opportunities list: a new
      **Expired** tile; the Stage 1 and Stage 2 tiles and lists no
      longer count or show expired opportunities ("Everything" still
      shows them, the due date red with "expired"); Command Center's
      "Active opportunities" leaves them out. Pipeline → Evaluate and
      Decide: an **Expired** panel under the list. The opportunity's
      own page: a notice at the top saying it is expired and how it
      returns. A tile's "N past due" (now only at Qualified, Captured,
      Developed) uses the same day rule: on the due day it reads "due
      today".
    - *Data kept:* none new; no migration. *Outside services:* none,
      no cost. *Nothing is deleted.*
    - *Replaced:* the "Expired" label and "expired goes last" on the
      Evaluate and Decide rows (PR #544): those rows are now in the
      Expired panel, so there is one version of the idea.
    - *Not changed, said plainly:* Capture, Plan and Develop still say
      "past due" in place (decision 27); the Pipeline funnel and the
      reports still count an expired opportunity at its stage (they
      measure how far opportunities got); Next actions and the
      due-soon emails are untouched.
    - *Seen in a signed-in local browser* with seeded opportunities
      (20 days, 3 days and 1 day past, due today, future, no date):
      all four screens. Not seen on production data.
  🟡 asked (owner, 2026-12-02, with a screenshot of Pipeline →
  Evaluate after PR #542: nine rows, seven "past due"); part 1 built
  (PR #544), the removal waits on the owner (open owner decision 24).
  - **Asked:** "Under Evaluate, we need to organize things better:
    items that are past due should not say 'past due' but 'Expired'
    and should be removed from the system after 2 weeks. We need to
    move the ones where questions need to be answered to the top based
    on due dates; earlier due dates should be on the op" (the message
    ends there; read as "on the top").
  - **Built (PR #544):** on Pipeline → Evaluate and Decide (one list
    component) a passed response date reads "Expired"; the list puts
    first the opportunities whose capability matrix is built with rows
    unanswered, then the rest, each group by earliest response date.
    One pure function with unit tests.
  - **Taken as decided, said to the owner:** an expired opportunity
    goes last in its group, and one with no date after the dated ones:
    the owner's "earlier due dates on top" read literally would put
    every expired row first. The other stage pages (Capture, Plan,
    Develop, Deliver) and the Command Center keep "past due": the
    owner spoke of Evaluate, and a response being written past its
    date is late, not expired.
  - **Not built:** "removed from the system after 2 weeks". It is not
    said whether that means closed or deleted; deleting cannot be
    undone. No code until answered.

- **BL-NAV-OPP-STEPS — The opportunity's tabs become a chevron of steps, and the Evaluate row's button is renamed.**
  📋 asked (owner, 2026-12-02, with four screenshots of the Navy
  opportunity N5523627Q0003); the proposal put to the owner the same
  day was approved ("yes", with no changes); ✅ built (PR #542),
  except the Compliance matrix step, which waits for BL-COMPLIANCE-OPP.
  - **Built (PR #542):** the eleven tabs are replaced by the steps row
    (the old tab row is deleted, not kept beside it). The rules for
    each step's colour are one function with unit tests, and are
    listed in the user manual §5.4. Red is used in two cases only:
    Partners when the decision was PARTNER and no partner is listed,
    and any unfinished step once the response date has passed on an
    open pursuit. A page of a later stage still opens by its address
    and then joins the row marked "later stage" (nothing returns "not
    found"). Similar awards carries no colour (a reference page). A
    screenshot with sample data (light and dark) was sent to the owner
    before the PR was opened. Not seen behind sign-in: the row was
    rendered on a temporary page with sample data, not on a real
    opportunity.
  - **Dots on the lifecycle chevron (owner, 2026-12-02, on the
    screenshot, with a marked-up copy showing a dot on each stage):**
    "like the one you haev done, but i think we need to have teh dots
    next to higher level checron also if anyting has not been
    completed under that stage". ✅ Built (PR #543; PR #542 had merged): on an
    opportunity each reached stage of the chevron that has steps
    carries one dot summing them up (red if any is blocked or overdue,
    green when all are complete, grey when none is begun, orange
    otherwise). Taken as decided from the marked-up copy: a complete
    stage shows a green dot too, not no dot. A second screenshot was
    sent.
  - **A consequence put to the owner (open owner decision 23):** on
    Pipeline → Evaluate the last button no longer opens the Decision
    panel, and on the opportunity the Decision step appears only at
    Decide. Deciding before the matrix is complete (with the written
    justification of BL-NAV-DECIDE) still works, but only by the
    page's address; nothing on screen leads to it.
  - **Approved (owner, 2026-12-02, "yes"), as proposed:** (1) the tab
    row becomes steps grouped by stage, shown only up to the stage the
    opportunity has reached: Evaluate shows Overview, Analysis,
    Capability matrix, Compliance matrix (when it exists) and Partners;
    Decide adds the scorecard and the Decision (today's Evaluation
    tab); Capture adds Competitors and Similar awards; Plan, Develop
    and Deliver add one step each as reached; Activity stays a plain
    link at the right. (2) Each step is coloured by completion: green
    complete, orange partly done, **grey not started**; red only for
    something blocked or overdue (the design standard's meaning, kept).
    (3) Partners shows from Evaluate on. (4) The name stays "capability
    matrix": while rows are unanswered the Evaluate row's button reads
    "Answer capability matrix · 1 of 38" and opens the capability
    questions; **Decide** shows only when every row is answered. (5)
    The lifecycle chevron stays; the steps row sits under it, smaller.
    (6) The row shows "1 of 38 answered", not "Coverage 75%", until the
    matrix is complete. A screenshot goes to the owner before merge.
  - **Asked:** "when I click on the yellow-highlighted area [the row's
    title], it takes me to the solicitation page. On this page, the
    green-highlighted section [the tabs Overview … Activity] is
    confusing, as many of these elements should not appear until their
    relevant stage. Convert it into a chevron, and the stages that are
    fully completed should be green, partially completed orange, and
    not completed red. Only show the chevron relevant up to that stage,
    and as the proposal moves to the next stage, add the relevant
    chevron stage in green as well. But if I click the pink-highlighted
    'Decide,' it takes me to a different page... which is confusing
    again. Instead of 'Decide,' I think it should say 'Capability
    Assessment,' which takes you to the capability questions so that
    the customer can answer them. Also, I think this … chevron that you
    are going to build needs to be restructured [the eleven tabs
    listed]… your thoughts".
  - **Seen in the screenshots:** the Navy opportunity is under Evaluate
    with 37 of 38 capability rows unanswered, which is why Decide is
    empty (the follow-up below); its row shows "Coverage 75%" from the
    one row answered, and a **Decide** button.
  - **Points raised with the owner (not decided):** the design system
    gives "not started" a grey and keeps red for blocked, lost or
    mandatory, so red for a step not yet begun changes that standard;
    Partners is needed during Evaluate (the capability matrix has a
    column per partner, and PARTNER is a decision), so it cannot wait
    for Capture; Competitors, Similar awards and Activity are reference
    pages, not steps; "Capability Assessment" would be a third name
    beside "capability matrix", the owner's own term.

- **BL-NAV-DECIDE, follow-up — "there is nothing under it".**
  📋 reported (owner, 2026-12-02, after PR #537 deployed, with a
  screenshot of Pipeline → Decide showing 0 opportunities); nothing
  changed; waiting on the owner (Open owner decisions, 22).
  - **Reported:** "You added Decide, but there is nothing under it; we
    should have our current test opportunity under it. Navy one, as
    that was in the decide phase".
  - **What the code does:** Decide lists an opportunity only when its
    stage is Identified or Sources sought **and** its capability matrix
    is built with an answer on every row (the owner's rule of
    2026-12-02). Otherwise it is under Evaluate, or under Capture or
    later once a Go or Partner decision is recorded. Which of these
    holds for the Navy opportunity is not confirmed: no session can see
    production data.

- **BL-EVAL-AUTO — The qualification scorecard fills itself from the capability matrix.**
  📋 asked (owner, 2026-12-02, to session 30, relayed); not started; a
  mapping to propose first.
  - **Asked,** of the Evaluation tab's Qualification scorecard (five
    sliders: Strategic fit, Customer relationship, Competitive posture,
    Resource availability, Financial attractiveness; a rollup score, a
    Rationale box, Save evaluation): "this screen should remain
    editable, but it should be automatically updated based on the
    answers provided by the customer's authorized person to the
    Capability Matrix questions. If anyone wants to alter the score
    manually, we will display a pop-up asking why we are modifying it
    and capture the information in the log."
  - **Where:** `src/app/(app)/opportunities/[id]/evaluation/page.tsx`,
    `EvaluationForm.tsx`, table `opportunity_evaluations`. Not yet read
    for this work.
  - **Not settled (Open owner decisions, 21):** which matrix answers
    move which score. No mapping is to be invented silently: a short
    proposal first.
  - **To build once settled:** the scores computed from the matrix; a
    manual change opens a pop-up asking why (kept with the evaluation
    and in the Audit Log, per BL-AUDIT-POPUPS).

- **BL-AUDIT-POPUPS — Every justification pop-up is captured in the Audit Log.**
  ✅ a standing rule (owner, 2026-12-02, to session 30, relayed);
  the one gap found is fixed (PR #540).
  - **Asked:** "For all pop-ups we have mentioned, now or in the
    future, the data should be captured in the audit log so we have a
    history of everything and every bypassed process."
  - **Checked 2026-12-02:** the Decide pop-up (PR #537) complies: the
    audit entry `opportunity.decision` carries the steps bypassed and
    the justification. The export gate override and the submission
    gate override comply (`proposal.export.gate_override`,
    `proposal.submission.gate_override`). **Gap:** the capability
    matrix's "rows missed" pop-up on Save report (PR #535). **Save
    anyway** is audited as `opportunity.report.save` with the coverage
    and the row count, but the entry does not say that rows were
    unanswered, nor which.
  - **Fixed in PR #540:** the audit entry `opportunity.report.save`
    of a matrix report now carries how many rows were answered and the
    numbers of the rows left unanswered. The rule is written into
    `docs/ENGINEERING_STANDARDS.md` §2. The BL-COMPLIANCE-OPP and
    BL-EVAL-AUTO pop-ups follow it from the start.

- **BL-STAB-17 — The Partners tab: "buttons don't work".**
  📋 reported (owner, 2026-12-02); nothing changed; waiting on the owner.
  - **Reported:** the owner circled items on an opportunity's Partners
    tab and said the buttons "don't work".
  - **Found:** the circled items are panel headings, not buttons. They
    do nothing when pressed because they are not controls.
  - **Offered, not answered:** restyle the headings so they do not read
    as buttons. Not to be restyled unasked (Open owner decisions, 10).

- **BL-STAB-16 — Find partners: the search criteria are the user's to change.**
  ✅ shipped (PR #536).
  - **Asked (owner, 2026-12-02),** of the sentence at the top of the
    Find partners panel ("Firms under NAICS 541512: contract awards in
    the last 5 years…"): "I want the yellow-highlighted search criteria
    to be editable so that I can customize the search and have broader
    criteria".
  - **Shipped:** a **NAICS code** box, filled with the opportunity's
    code: another six-digit code, or two or four digits (54, 5415) for
    the whole group; and **Awards from**: the last 3, 5 (as before) or
    10 years. Both apply to *Search only* and to *Rank the
    best 10*. A search by a group leaves SAM.gov out and says so,
    because SAM.gov's entity search takes a full code. Nothing is
    stored: the criteria last for the visit, and the opportunity's own
    NAICS code is not changed.
  - **Cost:** per search, as before: one SAM.gov request on the
    company's key for a six-digit code (none for a group), USAspending
    calls (free), and one monthly AI request for *Rank the best 10*.
    People trying several criteria run more searches.
  - **Not done:** the agency, the set-aside and the certification
    registry's rules are not editable; the criteria are not remembered
    between visits.

### BL-AIX — AI platform, next generation (2026-10-04)
**Priority:** P0  ·  **Effort:** XL (phased, one PR per slice)  ·  **Status:** ✅ Phase 0a shipped (PR #335) · ✅ Phase 0b shipped (PR #336) · ✅ Phase 0c-1 shipped (PR #337) · ✅ Phase 0c-2 shipped (PR #338) · ✅ Phase 0d-1 shipped (PR #339) · ✅ Phase 0d-2 shipped (PR #340) · ✅ Phase 1a shipped (PR #341) · ✅ Phase 1b shipped (PR #342) · ✅ Phase 1c shipped (PR #343) · ✅ Phase 1d shipped (PR #344) · ✅ Phase 1e-1 shipped (PR #345) · ✅ Phase 1e-2 shipped (PR #346) · ✅ Phase 1e-3 shipped (PR #347) · ✅ Phase 1f shipped (PR #348) · ✅ Phase 1g-1 shipped (PR #349) · ✅ Phase 1g-2 shipped (PR #350) · ✅ Phase 1h-1 shipped (PR #351) · ✅ Phase 1h-2 shipped (PR #352) · ✅ Phase 1i-1 shipped (PR #353) · ✅ Phase 1i-2 shipped (PR #354) · ✅ Phase 2a shipped (PR #355) · ✅ Phase 2b shipped (PR #356) · ✅ Phase 2c-1 shipped (PR #357) · ✅ 2c-1 review fixes shipped (PR #358) · ⏸ the rest parked (owner, 2026-10-08: stabilization first — see BL-STAB)

Owner's question (2026-10-04): is FORGE a true AI platform or an AI
wrapper? The goal is a platform that reads a solicitation accurately,
learns from every interaction for each organisation, outperforms
anything comparable on the market, and eventually produces proposals
without human intervention. The assessment,
`docs/audits/09-ai-platform-assessment-2026-10.md`, found FORGE
**not a wrapper, not yet a true AI platform**:
- Solicitation understanding 2/5.
- Proposal autonomy low 3/5.
- Learning per tenant 2/5.
- Foundations 2.5/5.
- Measurement 1/5.
- Trust and data governance 1.5/5.

It lists 15 defects with file:line evidence, a target architecture and
the phases below.

**Owner decisions (2026-10-04):**
- BL-AIX before webhooks: API Slice 2c is parked.
- Autonomy comes first for **RFIs and sources-sought** responses.
- **No learning across tenants of any kind**, not even from public
  solicitation text. The isolation boundary is not opened for learning.
  Each tenant's extraction learns only from its own corrections.
- The extraction gold set is **drafted by AI from public SAM.gov RFPs
  and reviewed by the owner's proposal expert**. It is a platform test
  asset used only to measure accuracy. It is never trained on, and no
  tenant data goes into it.
- Still open:
  - serving CUI/ITAR tenants in the next 12 months (sets when the
    GovCloud routing in Phase 6 lands);
  - consent-based prompt/response logging for later preference
    training.

**Phases:**
- **Phase 0 — correctness** (defects 1–11 and 14 in §3 of the report):
  - **0a** — Requirement integrity: ✅ shipped (PR #335).
    - **The duplicate filter no longer merges away distinct requirements.**
      `isSameRequirement` in `requirements-text.ts` replaces the 0.6
      Jaccard rule in every merge and in the compliance seed. Two texts
      count as different when their numbers differ, when each has a
      word the other lacks (a substitution: "Technical" / "Management
      Volume", "Volume I" / "II"), or when the extra words include a
      qualifier ("Top Secret", "weekly", "not"). Otherwise they count as
      the same only when at least 80% of their meaningful words are
      shared. Page limits and clearance levels were being dropped.
    - **Sections L and M are located where they really start.**
      `locateSection` in `solicitation-sections.ts` finds them in Part
      IV of a long Uniform Contract Format RFP, skipping the table of
      contents and cross-references. The front-matter pass (Section
      L/M summaries, key dates) and the solicitation review read the
      beginning plus the located L and M (`frontPassExcerpt`), not the
      first 80k / 100k characters. The outline's Section L window uses
      the same locator.
    - **Rows the team marked not applicable** are no longer sent as
      "MUST address" to the drafter, section chat or AI pre-review.
  - **0b** — Truth in the learning signals: ✅ shipped (PR #336).
    - **Edit learning separates FORGE AI from people.** It reads each
      decision's author, `bulk` flag and word count. FORGE AI's
      accepted text and accept-all decisions no longer become
      `preferredPhrases`; teammates' accept rates count human
      suggestions only.
    - **A new `aiSuggestionAcceptRate`**: the share of FORGE AI's
      suggested text accepted, weighted by words, with accept-all at
      half weight. It reaches the drafter with guidance (draft
      conservatively below about 0.5) and Draft Insights.
      `SECTION_DRAFT_PROMPT_VERSION` 2026-10-04.2.
    - **Draft retention measures something.** It is now the share of
      the draft's four-word runs still present (`shingleRetention` in
      `ai-acceptance.ts`), not any matching word. It is graded only
      once the saved document has no pending tracked changes and the
      draft is at least 30 minutes old; until then the draft stays
      pending and a later save grades it. Draft Insights excludes stub
      drafts.
    - **Voice rebuilds** drop sentences of FORGE AI suggestions the
      author accepted (Improve, Tighten, chat Apply, content blocks),
      not only first drafts.
    - Tests: `tests/ai/ai-acceptance.test.ts`; additions to
      `tests/ai/edit-feedback.test.ts` and
      `tests/isolation/voice.test.ts`.
  - **0c** — Background reliability, in two PRs (the work exceeds the
    1,500-line cap as one):
    - **0c-1** — The scan stall and the draft library: ✅ shipped (PR #337).
      - **The scan-cron stall.** A proposal whose plan lacks the scan
        used to be skipped and left first in the queue; five of them
        stopped background scans for every tenant. Now such a proposal
        clears its flag (the next save sets it again), and one over
        quota waits six hours (`gatedScanAction`).
      - **`runSectionDraft`** (`src/lib/section-draft-run.ts`): the
        non-streaming section draft moved out of the server action so a
        background job can call it without a session. The action is now
        a thin wrapper. Failures carry a `code` ("gated" for plan or
        quota) so callers can tell retryable from final.
      - Tests: additions to `tests/ai/proposal-scan-backoff.test.ts`;
        `tests/isolation/proposal-scan-gating.test.ts`.
    - **0c-2** — Auto-draft runs on the server: ✅ shipped (PR #338).
      - One durable `section_auto_draft` background job per section
        (migration `0113`; `EXPECTED_LATEST_MIGRATION` bumped). While
        the dialog is open it polls, and that keeps the run moving; the
        jobs cron finishes it otherwise. A second click reuses the open
        jobs.
      - **The handler** (`auto-draft-job.ts`):
        - skips a section that gained text after the run was queued;
        - enforces the organization's 200-drafts-a-day ceiling;
        - drafts through `runSectionDraft` with citations;
        - **never writes stub-mode text**;
        - over existing text, snapshots it ("Before auto-draft") and
          lands the draft as FORGE AI tracked changes;
        - appends a [CONTINUE] marker to a draft cut off at the output
          limit;
        - queues a health scan and audits each section.
      - Plan, quota and invalid-section failures fail a job at once; a
        provider error retries with backoff.
      - The browser loop and `autoDraftSingleSectionAction` are gone.
      - Tests: `tests/ai/auto-draft-logic.test.ts` and
        `tests/isolation/auto-draft.test.ts`.
  - **0d** — Trust, in two PRs:
    - **0d-1** — Quoted material, Section M and amendments: ✅ shipped
      (PR #339).
      - **The AI gateway appends `UNTRUSTED_CONTENT_RULE`** to every
        tenant call's system prompt, streaming included
        (`src/lib/prompt-safety.ts`). Text inside fences or
        `<untrusted_document>` tags is used only as the instructions
        say (facts, requirements, examples, style), and anything in it
        that tries to change the task, role, rules or output format is
        ignored.
      - **The ten prompt builders that quote raw documents** (front
        matter, requirement windows, review, scan input, and others)
        go through `fenced`, so a document containing ``` can't close
        the fence and escape it.
      - **Brain answer sources are fenced too**
        (`BRAIN_ANSWER_PROMPT_VERSION` 2026-10-05.1).
      - **The red-team pre-review gets Section M.** Its prompt said
        "scoring against Section M" but never passed it. It now
        receives the solicitation's Section M summary and the
        proposal's Section M matrix rows; without them it says so in
        its summary.
      - **Amendments join their parent's opportunity.** An uploaded
        amendment inherits the parent's opportunity, and converting a
        parent carries amendments uploaded before the conversion. Their
        requirements now reach the loader, the matrix seed, the drafter
        and Q&A flagging. The convert action's own update is now
        org-scoped too.
      - Tests: `tests/ai/prompt-safety.test.ts`, a gateway case in
        `tests/ai/gateway-streaming.test.ts`, and
        `tests/isolation/amendment-link.test.ts`.
    - **0d-2** — What wasn't read; deleted rows stay deleted: ✅
      shipped (PR #340).
      - **Sweep coverage.** Migration `0114` adds
        `extraction_coverage` to `solicitation` and
        `solicitation_document`. The parse records the characters the
        windows covered, the total, failed windows, requirements found
        and kept, or a scanned-document marker.
      - **The coverage banner.** `describeCoverage`
        (`src/lib/extraction-coverage.ts`) turns that into plain
        sentences. The solicitation page shows a "Not everything was
        read" banner above the requirement list, for the solicitation
        and each companion document, that says to upload long parts as
        companion documents.
      - **Deleted rows stay deleted.** Migration `0114` also adds
        `compliance_seed_dismissal`. Deleting a compliance row records
        its normalized text for that proposal, and "Seed from
        solicitation" skips it (exact text or `isSameRequirement`),
        reporting how many it left out. Scoped to the organization and
        proposal.
      - `EXPECTED_LATEST_MIGRATION` is bumped.
      - Tests: `tests/ai/extraction-coverage.test.ts` and
        `tests/isolation/compliance-dismissal.test.ts`.
- **Phase 1 — measure and harden:**
  - **1a** — Gateway resilience: ✅ shipped (PR #341).
    - Every model call (Anthropic, streaming included, Azure OpenAI,
      vLLM) and every embedding call now goes through `fetchWithRetry`
      (`src/lib/http-retry.ts`).
    - **A deadline for the response to start:** 150 s for a whole
      generation, 60 s for a stream's first byte, 30 s for embeddings.
      A hung call fails with a clear error that the gateway records
      and callers refund, instead of being killed by the function limit
      with no ledger row.
    - **Retries:** up to 3 attempts on 408, 409, 425, 429, 5xx and 529
      and on dropped connections, with full-jitter backoff that
      honours `retry-after` (capped at 30 s), inside a 120 s budget. A
      missed deadline is not retried.
    - Tests: `tests/ai/http-retry.test.ts`.
  - **1b** — A prompt version on every feature: ✅ shipped (PR #342).
    - `src/lib/ai-prompt-versions.ts` holds one version per feature that
      sends a prompt. Before this, only 9 of 27 logged one. The gateway records
      it on every `ai_call_log` row when the caller passes none. The old
      per-feature constants are now aliases of this table. The pipeline
      brief gets its own entry instead of borrowing the opportunity
      brief's.
    - `tests/ai/prompt-versions.test.ts` renders every feature's prompts
      from fixed fixtures (`tests/ai/prompt-fixtures.ts`), including the
      quoted-material rule the gateway appends and the output schemas of
      structured calls. It hashes them and compares the result with
      `tests/ai/prompt-versions.lock.json`. A changed hash under an
      unchanged version fails. `UPDATE_PROMPT_LOCK=1` rewrites only the
      entries whose version moved.
    - The section-chat persona and the image-OCR prompt moved into
      `ai-prompts.ts` so the test can render them. Not covered yet: the
      chat's per-section context block, which `prepareSectionChat`
      builds from the database.
    - Tests: `tests/ai/prompt-versions.test.ts`, plus a gateway case in
      `tests/ai/gateway-telemetry.test.ts`.
  - **1c** — Golden-eval decontamination: ✅ shipped (PR #343).
    - Each case is held out (`src/lib/golden-holdout.ts`). By source, the
      drafter skips anything derived from the case's own proposal:
      harvested corpus chunks, tracked-change decisions, its debrief,
      and the section's review comments and pre-flight verdicts.
    - By content, any other excerpt, phrase, comment or debrief note
      that copies the winning text is dropped (20% of its 8-word runs,
      or a verbatim phrase of 4+ words).
    - Each case stores `holdout.leak`, the share of the winner still in
      the prompt, and how many snippets were dropped. The AI Engine
      panel marks held-out runs and shows the leak per case.
    - Not held out: the author's voice profile, which can quote up to
      four short recurring phrases.
    - Tests: `tests/ai/golden-holdout.test.ts` and
      `tests/isolation/golden-holdout.test.ts`.
  - **1d** — Uncited claims: ✅ shipped (PR #344).
    - The citation verifier now also flags sentences that state a hard
      figure (money, percentage, year, a count of 10 or more, a
      contract number, ISO / CMMI / SOC) and cite nothing. It is
      deterministic (`src/lib/uncited-claims.ts`) and runs in citation
      mode even with no sources.
    - Not flagged: figures the drafter was given (`knownText` from
      `prepareSectionDraft`: proposal setup, section brief and text,
      solicitation context, win themes, customer phrases), bracketed
      text, requirement numbers and commitments.
    - The count reaches the panel as `verification.uncited`.
    - Tests: `tests/ai/uncited-claims.test.ts`.
  - **1e** — Extraction gold set (owner's decisions, 2026-10-07: the
    expert reviews in FORGE under `/admin`; accuracy runs happen in the
    app first, with a model-calling CI job later once a provider key for
    CI is approved).
    - **1e-1** — Storage and review screens: ✅ shipped (PR #345).
      - Migration `0115` adds `extraction_gold_doc` and
        `extraction_gold_item`. These are platform tables with no
        `organization_id`: public RFPs only, no tenant data, never
        trained on.
      - **Extraction gold set** under `/admin` (Operations). Add an RFP
        by SAM.gov notice ID: FORGE downloads up to 15 attachments
        (25 MB each) and extracts their text, flagging scans so their
        text can be pasted. Pasted text is the fallback.
      - Review screen: annotations grouped as requirements, page and
        format limits, and Section M factors (ordered, with relative
        importance). Each can be approved, rejected, edited or put back,
        and the reviewer can add their own.
      - Server-side search of the document text, for checking an
        annotation against the RFP.
      - "Approve as gold" needs every annotation decided and at least
        one requirement kept. Any later change reopens the document.
      - Audited as `gold_set.*` under the admin's own organisation.
      - Tests: `tests/ai/gold-set-logic.test.ts` and
        `tests/isolation/gold-set.test.ts`.
    - **1e-2** — AI-drafted annotations: ✅ shipped (PR #346).
      - "Draft annotations with AI" on a gold document reads the whole
        text in 40k-character windows, with no window ceiling (live
        extraction stops at 12). It uses the new `gold_annotate` feature
        (strong model class, prompt `2026-10-07.1`; the prompt-version
        lock gains its entry): every obligation, page or format limit
        and Section M factor, quoted, nothing invented.
      - Each window's findings become `proposed` AI annotations, minus
        anything matching an existing one. That includes rejected ones,
        so a rejection sticks. Factors are numbered after existing
        factors.
      - Progress is saved per window (migration `0116`,
        `extraction_gold_doc.ai_draft`). A call stops starting windows
        after 120 s and the page calls again until done. A closed page
        resumes with Continue; appended text is drafted next; Start over
        re-reads without losing reviewed work.
      - Usage is metered to the acting admin's own organisation. Stub
        mode and approved documents are refused.
      - Audited as `gold_set.ai_draft` and `gold_set.ai_draft_reset`.
      - Tests: `tests/ai/gold-set-logic.test.ts` and
        `tests/isolation/gold-set-draft.test.ts`.
    - **1e-3** — The accuracy run: ✅ shipped (PR #347).
      - **Extraction accuracy** on `/admin/gold-set` runs FORGE's live
        extraction over every approved gold document, exactly as intake
        reads one: the same windows through the same requirement-sweep
        reader (`readRequirementsWindow`, now exported, behaviour
        unchanged), then the solicitation AI review.
      - It scores the result against the expert-approved annotations
        only (`src/lib/extraction-eval-logic.ts`):
        - requirement recall (target 98%) and precision, one-to-one;
        - page and format limits captured by an extracted requirement
          or Section L instruction with the same figures (target 100%);
        - Section M factors found, and the share of found pairs kept in
          the gold order.
      - Results are pooled by item count across documents, with misses
        listed per document.
      - Migration `0117` adds `extraction_eval_run`, a platform table:
        prompt versions (`solicitation_extract`, `solicitation_review`),
        model, a resumable cursor, per-document results and a summary.
        A run steps one window or review at a time inside a 120 s
        budget; the page keeps calling, and Continue resumes.
      - Metered to the acting admin's own organisation; stub mode fails
        the run. Audited as `gold_set.eval.start` and
        `gold_set.eval.finish`.
      - Measures the full-text sweep, which intake then kept whenever
        it found at least as many requirements as the front pass (since
        BL-STAB-1, intake takes every text document's requirements from
        the sweep). Not yet
        scored: factor weights, and the proposal outline's
        per-section page limits.
      - Tests: `tests/ai/extraction-eval-logic.test.ts` and
        `tests/isolation/extraction-eval.test.ts`.
  - **1f — provider fallback and a per-model capability table:** ✅ shipped (PR #348).
    - `AI_FALLBACK_PROVIDER` names a second configured provider
      (`anthropic`, `azure` or `vllm`). It must differ from the active
      one; Bedrock (a stub) and stub mode never count.
    - A tenant call that fails on an outage moves once to the
      fallback. That means 408 / 409 / 425 / 429 / 5xx / 529 after the
      provider's own retries, a missed deadline or a dropped
      connection. A bad request, a refused key or a parse error does
      not move: another provider would repeat it or hide the fault.
    - The fallback runs on its own model for the feature's class
      (vLLM's routing table; Azure's deployment), never the active
      provider's model name.
    - It is skipped when text has already streamed to the user, or
      when the fallback cannot serve the request (tools for a
      structured call, attached documents).
    - `ai_call_log` keeps both calls: the failed one, marked
      "(falling back to …)", and the answering one with its provider.
      A fallback that fails too is logged as "fallback …: …" and its
      error is raised.
    - Capability table (`src/lib/ai-capabilities.ts`): tools,
      documents, streaming and an output ceiling per provider and
      model. Every call's `maxTokens` is clamped to the ceiling.
      Operators can raise Azure's and vLLM's with
      `AZURE_OPENAI_MAX_OUTPUT_TOKENS` / `VLLM_MAX_OUTPUT_TOKENS`
      (defaults 16k or 32k by deployment name, and 8k).
    - A request with attached PDFs or images is refused, and logged,
      when the active provider cannot read them, instead of being sent
      without them. Today's callers already check for Anthropic first.
    - Provider errors carry their HTTP status (`ProviderHttpError`).
      Settings → AI Engine shows the fallback.
    - Tests: `tests/ai/ai-capabilities.test.ts` and
      `tests/ai/gateway-fallback.test.ts`.
  - **1g — caching and batches** (owner's pick after 1f, 2026-10-07),
    in two PRs:
    - **1g-1 — prompt caching:** ✅ shipped (PR #349).
      - The gateway takes a `cachedPrefix` on a message: text other
        calls repeat word for word. Anthropic receives it as its own
        block with a cache marker (at most four breakpoints a request,
        the latest prefixes keeping theirs). Other providers receive it
        in front of the message, where their own prefix caching applies.
      - Section drafts (prompt `2026-10-07.1`): the win themes, the
        Section L / M summaries and the general requirement list are
        the same for every section of a proposal, so they now lead the
        prompt as the cached prefix. The section's brief follows: mode,
        voice, mapped requirements, sources, snapshot. Auto-draft and
        repeated drafts read up to ~9k tokens of shared context from the
        cache.
      - Section chat (prompt `2026-10-07.1`): the current draft moved
        from the system prompt to the newest message. The context
        (already marked for caching) now stays the same between turns
        while the author edits.
      - Telemetry: migration `0118` adds `ai_call_log.cache_read_tokens`
        and `cache_write_tokens`. `input_tokens` now counts every prompt
        token, cached or not; before, Anthropic's cached system prompt
        was left out. Token caps therefore don't depend on cache hits.
        `/admin/usage` shows the cached share per feature and prices
        cache reads at a tenth and writes at 1.25x in its estimate.
      - The golden eval's leak check reads the cached prefix too.
      - Tests: `tests/ai/prompt-caching.test.ts`, plus additions to
        `tests/ai/gateway-telemetry.test.ts`,
        `tests/ai/citations.test.ts` and
        `tests/isolation/section-chat-multi.test.ts`.
    - **1g-2 — the Batches API for nightly work:** ✅ shipped (PR #350).
      - `src/lib/ai-batch.ts` submits one tenant's requests to
        `/v1/messages/batches` (raw HTTP, like the rest of the gateway).
        Each request gets the live call's gate: routing, the trial and
        token-cap refusals (now shared helpers `tenantRoutedModel` /
        `refuseIfOverCap`), the quoted-material rule and the output
        ceiling. Each outcome is logged as its own `batched`
        `ai_call_log` row (variant `batch`, latency 0) and its tokens
        are metered when read.
      - `src/lib/ai-batch-queue.ts` stores the batch (migration `0119`:
        `ai_batch`, tenant-scoped, one organization per batch). The
        five-minute jobs cron runs `collectAiBatches` within a
        60-second budget: check open batches, claim an ended one, apply
        each validated result through the feature's handler under the
        batch's organization, and close it. Failed, expired or unusable
        requests go to the handler's `fail`. A batch unfinished after
        26 hours is given up; a claim whose instance died is reclaimed
        after 15 minutes.
      - First consumer: the nightly scout. A cron run gates each
        candidate (feature, request quota) and submits the lot. The
        candidates show "AI triage queued" (`triage_batch_id`), and the
        run's triaged count is recomputed when the batch is read. A
        failed submit refunds and triages live. **Run scout now**, other
        providers and `AI_BATCH_NIGHTLY=off` stay live.
      - `/admin/usage` prices batched tokens at half and keeps them out
        of the latency figures.
      - Tests: `tests/ai/ai-batch-logic.test.ts` and
        `tests/isolation/ai-batch.test.ts`.
      - Not yet batched: the Brain indexer's extractions (BL-AIP-4b), a
        candidate for a later slice.
  - **1h — retrieval and draft evaluations** (owner's pick after 1g,
    2026-10-07), in two PRs:
    - **1h-1 — the Brain retrieval check:** ✅ shipped (PR #351).
      - Cases are up to 20 sections of the tenant's own won proposals
        already harvested into its Brain (80+ words, round-robin across
        proposals).
      - Each case is searched twice. `drafter` mode uses the drafter's
        exact source query, `draftSourcesQuery`, now shared in
        `src/lib/citations.ts`, with no draft yet. `requirements` mode
        uses the section plus its mapped compliance requirements.
      - A hit is relevant when it carries the section's winning text
        (`copiesGolden`, the golden-eval holdout test).
      - Scores: recall @1/3/8 and MRR per mode, with the misses listed.
        Each run records `BRAIN_RETRIEVAL_VERSION` (new in
        `brain-rank.ts`; bump it on any ranking change) and the
        embedding provider, flagged when stubbed.
      - Migration `0120`: `retrieval_eval_run`, tenant-scoped.
        Settings → AI Engine panel; org admins only; no model call.
        Audited as `ai.retrieval_eval.run`.
      - Tests: `tests/ai/retrieval-eval-logic.test.ts` and
        `tests/isolation/retrieval-eval.test.ts`. The runtime test
        proves a winning text held only in another tenant's Brain is
        never found.
    - **1h-2 — a rubric judge for golden drafts, calibrated against
      expert ratings:** ✅ shipped (PR #352).
      - New `draft_judge` feature (strong class, prompt `2026-10-07.2`;
        the prompt-version lock gains its entry). It scores a draft 1–5
        on compliance, evaluation fit, specificity and clarity, plus an
        overall score and a rationale.
      - It reads only what an evaluator has: the section's instructions,
        its mapped requirements and Section M. It never sees the winning
        text, so it can later judge drafts with no winner.
      - The golden eval now runs the judge on each case and keeps the
        draft text on the case. The action reserves two requests per
        case and refunds unused slots.
      - Migration `0121`: `ai_eval_rating` (tenant-scoped). One rating
        per member per draft (re-rating replaces it), only for a stored
        draft of the organization's own run. Any member may rate;
        audited as `ai.eval.rate`. The judge's scores stay hidden until
        the expert has rated.
      - Calibration is computed over every draft both scored: the share
        within one point, Spearman rank agreement and the mean gap per
        criterion. Verdicts: collecting (fewer than 10), calibrated
        (≥ 80% within one point and ρ ≥ 0.5), disagrees (< 60% or
        ρ < 0.2).
      - Tests: `tests/ai/draft-judge-logic.test.ts` and
        `tests/isolation/eval-ratings.test.ts`.
  - **1i — current models behind the evals** (owner's pick after 1h,
    2026-10-07):
    - **1i-1 — gateway compatibility:** ✅ shipped (PR #353).
      - `claudeSurface(model)` in `src/lib/ai-capabilities.ts` reads the
        Claude family and version from the model id. Requests change
        only for models that need it:
        - Opus 5.5, Sonnet 5.5 and Fable 5.1 reject forced
          `tool_choice`, so they get `auto` (at most one call) and a
          system line naming the tool;
        - `temperature` is left out on Opus 4.7+, Sonnet 5+ and Fable;
        - models that think by default (Opus 5+, Sonnet 5+, Fable) get
          thinking room in `max_tokens` and `effort: low` for short or
          structured calls.
      - Unknown ids and today's defaults (Sonnet 4.6, Haiku 4.5) keep
        their exact request shape.
      - An empty `stop_reason: "refusal"` now throws, and is logged,
        instead of passing as an empty answer.
      - Batches use the same builder.
      - Tests: `tests/ai/claude-surface.test.ts`.
    - **1i-2 — candidate-model eval runs:** ✅ shipped (PR #354).
      - Migration 0122 adds `requested_model` ("" = routed default) to
        `extraction_eval_run` and `ai_eval_run`.
      - **Extraction accuracy (platform admins):** any well-formed model
        id (`cleanModelChoice` in `src/lib/model-choice.ts`) is pinned on
        both the requirement sweep and the review, for every resumed
        step of the run.
      - **Golden eval (org admins):** only the listed models
        (`CANDIDATE_MODELS`), only on the Anthropic provider, and never
        when a platform admin pinned the drafter's model or its class
        (`goldenCandidateRefusal`). The candidate drafts; the rubric
        judge keeps its own routing so its scores compare across runs.
      - The judge's run average shows on the run row once the judge is
        calibrated; before that it is not evidence and would anchor the
        experts still rating.
      - The requested model is in the audit metadata
        (`gold_set.eval.start`, `ai.eval.run`).
      - Tests: `tests/ai/model-choice.test.ts`,
        `tests/isolation/extraction-eval.test.ts` and
        `tests/isolation/golden-eval.test.ts`.
- **Phase 2 — Solicitation Intelligence Engine:**
  - **2a — structure and provenance:** ✅ shipped (PR #355) (owner's pick after
    1i, 2026-10-07). No migration; requirements are JSON, so the new
    fields ride on them.
    - `src/lib/solicitation-segments.ts` (pure) finds the UCF sections
      B–M, appended attachments and numbered paragraphs by rule. It
      skips contents entries, attachment lists, running page headers
      and sentences that merely begin "Section L …". A document
      without that structure stays one segment and is read as before.
    - `planSweepWindows` keeps a part that fits a window whole, packs
      small parts together and labels each window ("Part of the
      document: Section C — …"). When following the parts would need
      more than the 12-window cap, it falls back to the plain cut, so
      coverage never drops.
    - `src/lib/requirement-provenance.ts` (pure) looks for each
      requirement in the text (letters and digits only, so spacing,
      hyphens and line breaks do not matter): `exact`, `partial` (only
      its opening or closing 40 characters) or `none`. A located one
      records its offset, PDF page (`extractPdfText` returns page
      starts; the text is unchanged), part and paragraph.
    - The window prompt now asks for word-for-word quotes
      (`solicitation_extract` `2026-10-07.3`).
    - The solicitation page shows "§C · p. 42 · C.3.2" on each
      requirement, flags **not found in source**, and counts "N of M
      word for word". Coverage stores the counts and the parts found.
    - The accuracy check reads gold documents through the same windows
      and adds a **Verbatim** column.
    - Tests: `tests/ai/solicitation-segments.test.ts`,
      `tests/ai/requirement-provenance.test.ts`,
      `tests/isolation/solicitation-provenance.test.ts`,
      `tests/ai/extraction-eval-logic.test.ts` and
      `tests/isolation/extraction-eval.test.ts`.
  - **2b — Sections L and M as structured data:** ✅ shipped (PR #356) (owner's
    pick after 2a, 2026-10-07).
    - New feature `solicitation_structure` (standard class, prompt
      `2026-10-07.1`, variants `section_l` / `section_m`). At intake,
      one call reads the located Section L and one reads Section M
      (`lmExcerpt`: the 2a segment, else `locateSection`; 48k / 32k
      characters), in parallel. A document without them costs nothing
      extra, and a failed call never fails the parse.
    - L: volumes (name, page limit, contents), format rules and
      submission rules. M: award basis (tradeoff / LPTA), the factors in
      Section M's order with their stated importance and subfactors, and
      the ranking sentence. Every item quotes its clause and is located
      with the 2a locator (`createLocator`): page, section, paragraph,
      or **not found in source**.
    - Stored as `lm_structure` on `solicitation` and
      `solicitation_document` (migration 0123). The solicitation page
      shows **Instructions and evaluation** (the solicitation's own,
      else a companion document's).
    - The outline bootstrap receives the volumes, page limits and
      factor order (`describeLmForOutline`; `proposal_bootstrap`
      `2026-10-07.1`), so section page caps, and with them the page
      budget ring, come from located clauses.
    - The accuracy check runs the same passes: Section M factors (in
      order) are scored from them when found, and Section L volume and
      format quotes count toward page-limit capture.
    - Fixed in passing: companion documents now keep each
      requirement's 2a provenance (their parse rebuilt the list without
      it).
    - Tests: `tests/ai/solicitation-lm.test.ts` and
      `tests/isolation/solicitation-provenance.test.ts`.
  - **2c — verify and correct** (owner's pick after 2b, 2026-10-07):
    - **2c-1 — requirements:** ✅ shipped (PR #357).
      - `/solicitations/[id]/verify` lists every extracted requirement
        (the solicitation's and its companion documents'), what most
        needs a person first ("not found in source", then "in part"),
        each with the document text around it. Per row: Confirm, Edit,
        Reject, or Undo once reviewed. In bulk: confirm all found word
        for word. Below: add a clause the extraction missed.
      - Migration 0124 adds `requirement_correction` (tenant-scoped):
        one verdict per (solicitation, document, extracted wording),
        keeping the original and the corrected clause plus the
        `solicitation_extract` prompt version, as labelled data for
        that organization only.
      - `applyCorrections` (`src/lib/requirement-review.ts`, pure) runs
        on every `mergeSolicitationRequirements`, so verdicts are
        re-applied after any re-parse. It is idempotent (an edit is
        matched by its original wording, kept on the requirement) and
        reversible (no correction means the extracted wording again).
      - `loadOpportunityRequirements` and Q&A matching skip rejected
        clauses, so the matrix seed, the drafter, the chat, the scan
        and the outline do too. Matrix rows already created are not
        changed.
      - Audited as `solicitation.requirement.review`,
        `solicitation.requirement.add` and
        `solicitation.requirement.review_undo`.
      - Tests: `tests/ai/requirement-review.test.ts` and
        `tests/isolation/requirement-corrections.test.ts`.
    - **2c-1 review fixes:** ✅ shipped (PR #358). Two adversarial rounds: a review of
      PR #357 (six dimensions, three skeptics per finding; 24 of 25
      upheld, eight distinct defects), then a review of the fix itself
      (12 of 15 upheld). Resulting design:
      - **A verdict follows the extracted wording** within a
        solicitation, whichever document states it. The merge dedupes
        the extracted clauses (own first, companions in a fixed order),
        then applies verdicts by wording (`mergeWithCorrections`). An
        edit never lets another copy of the old wording back in;
        removing an addition never drops a clause a document states; a
        verdict holds when another copy wins the merge or its document
        is re-parsed or deleted. Undo deletes by wording. Rows stored as
        "added" that carry provenance are treated as extracted.
      - An addition a later extraction finds stays the extracted
        clause, confirmed.
      - Image and scanned-PDF parses now run the merge (they wiped
        verdicts before).
      - **Across an opportunity** (`applyOpportunityVerdicts`): a
        rejection anywhere wins over a confirmation elsewhere; an edit
        carries to unreviewed copies, changing only what it changed. It
        is used by the loader, the amendment diff, the recompete radar,
        the verify screen (carried verdicts shown read-only) and the
        bulk confirm (which skips them).
      - Amendment diff compares extracted wording and leaves out clauses
        rejected on either side. Merge count leaves rejected clauses
        out.
      - Verify screen: stable row keys, the edit form starts from the
        current wording, the add fields lock while saving and clear on
        success, bulk confirm reports the server's count, "Add
        requirements" when nothing was extracted, an all-rejected list
        says so.
      - Tests: `tests/ai/requirement-review.test.ts`,
        `tests/ai/verdict-readers.test.ts` (diff, radar), and
        `tests/isolation/requirement-corrections.test.ts` (image
        re-parse through `parseSolicitationFromBytes` asserting the
        vision write, a companion copy after an edit, an amendment
        repeating a rejected clause, an amendment's bulk confirm).
    - **2c-2 — parked** (owner, 2026-10-08: BL-STAB first): the same for Section L/M items, and the
      organization's own corrections used to improve its own
      extraction (never another tenant's).
  - structured Section C;
  - an L↔M↔C crosswalk;
  - a verify/correct screen whose corrections stay within the tenant;
  - amendment propagation;
  - automatic import of SAM.gov attachments.
- **Phase 3 — Proposal Agent v1:** a durable plan → draft → verify →
  score against Section M → revise → consistency → page-fit pipeline,
  with human gates. Rung A first: RFIs and sources sought.
- **Phase 4 — Tenant Knowledge Graph:** contracts and CPARS, people,
  claims with evidence, themes with win rates, pricing history.
- **Phase 5 — Learning layer v2, per tenant only:**
  - preference memory learned from edits;
  - examples chosen by outcome;
  - an evaluator calibrated on debriefs;
  - a bandit over prompts and models.
- **Phase 6 — Governance and scale:** CUI/ITAR routing, documented
  retention, fair parallel jobs, a FedRAMP path.

### BL-AIP — AI-platform assessment remediation (2026-09-24)
**Priority:** P0  ·  **Effort:** L (phased, one PR per slice)  ·  **Status:** ✅ shipped — assessment report `docs/audits/08-ai-platform-assessment-2026-09.md` + BL-AIP-1 shipped (PR #269); BL-AIP-2 shipped (PR #270); BL-AIP-3 shipped (PR #271); BL-AIP-4 shipped (PR #275); BL-AIP-5 shipped (PR #277); BL-AIP-6 shipped (PR #278); BL-AIP-4b shipped (PR #279); BL-AIP-4c shipped (PR #280); BL-AIP-5b part i shipped (PR #281); BL-AIP-5b part ii shipped (PR #283); BL-AIP-7a shipped (PR #284); BL-AIP-7b shipped (PRs #288, #289, #291); BL-AIP-7c shipped (PR #292); BL-AIP-7d shipped (PRs #293, #294); BL-AIP-6b — the program's last slice — shipped (PR #295)

Five read-only audits (capture & intelligence, solicitations, proposal
development & editor, Brain & AI engine, navigation & admin) of every
route and action, asking of each: is the AI real, is there a learning
loop, is it scaffolding. Verdict in one line: the gateway, PWin, the
drafter's prompt and the outcome loop are real; the surfaces around them
leak signals, several hand-offs are broken, and almost nothing runs
without a click. Remediation ships in priority order below.

**BL-AIP-1 — capture-loop breaks and hygiene** ✅ (PR #269). Every item
was confirmed in code before it was fixed:
- **SAM.gov import silently dropped selections.** The action took notice
  ids and re-ran an unfiltered 30-day / 200-row search to find them; a
  notice picked from a NAICS or keyword search, or a wider window, was
  reported as "skipped". It now takes the rows the user ticked, sanitised
  server-side (`src/lib/sam-import-row.ts`, tested), and audits the batch
  (`opportunity.import`).
- **Gate decisions never fired notification rules; outcomes never moved
  the opportunity.** `setStageWithLogAction` wrote the stage + activity +
  audit but not the BL-13 event, and `setOpportunityStageAction` (which
  did) was unused; `saveOutcomeAction` moved the proposal's stage but left
  the opportunity open, so PWin's prior, loss intelligence, the recompete
  radar and the pipeline win rate saw only proposal-side decisions. One
  write path now: `src/lib/opportunity-stage.ts` (`applyOpportunityStage`:
  stage + activity + audit + `opportunity_won/_lost/_no_bid/_advanced`),
  with the outcome → stage table in `opportunity-stage-map.ts` (tested).
  The unused action is deleted.
- **`listActivities` was exported from a `"use server"` file with no auth
  gate and no tenant scope** — a callable endpoint returning any
  opportunity's timeline. Nothing used it; removed.
- **Capability matrix scored against an alphabetical slice of the Brain.**
  The prompt shows 60 entries; the action sent them ordered by title.
  `src/lib/matrix-knowledge.ts` now leads with `searchBrain` (cosine +
  won/lost boost) results for the solicitation and its requirements and
  fills alphabetically; small corpora behave exactly as before; stubbed
  embeddings fall back to the old order.
- **GSA email-paste attachments were never parsed** (stored `uploaded`
  forever; the opportunity's Documents & AI review never enabled). The
  parse routine moved from the solicitations `"use server"` file into
  `src/lib/solicitation-parse.ts` so both paths run it.
- Hygiene: developer copy ("Magic-link button, 72-hour TTL token") removed
  from the customer-facing review email; "BL-23b" ticket code removed
  from the opportunity panel eyebrow.

**BL-AIP-2 — the hand-offs** ✅ (PR #270). The single highest-impact
defect in the assessment plus its neighbours:
- **Accepted AI text now reaches the editor.** TipTap reads `content`
  once at mount and ignores later prop changes, so "Replace section with
  this", chat "Apply to section", Brain Suggest insert and snapshot
  restore changed page state while the visible text stayed and the next
  Save discarded the AI text. `RichSectionEditor` takes a `docVersion`;
  `SectionsClient` bumps it on every external replacement and the editor
  pushes the document in with `setContent`, version-guarded so the
  editor's own updates never re-apply (no cursor jumps).
- **Server changes are adopted safely.** After a restore (or any refresh
  while there are no unsaved edits) the section adopts the server's
  document; never while dirty unless a restore was explicitly requested,
  so typing is never thrown away by a background refresh.
- **Unsaved-changes guard.** A `dirty` flag drives a `beforeunload`
  prompt and an "unsaved" chip next to the word count; Save clears it.
- **AI runs on what you see.** Improve / Tighten and Chat send the
  editor's live text (`currentBodyPlain`, capped at 60k) to `/api/ai/draft`
  and `/api/ai/chat`; `prepareSectionDraft` and `prepareSectionChat`
  prefer it over the saved body. Passed as a getter so keystrokes do not
  re-render the panel.
- **Pending tracked changes no longer leak.** `resolveTrackedChanges`
  (tiptap-doc.ts, tested) gives the final view — insertions kept,
  deletions removed, emptied blocks dropped — and `projectToPlain` and
  `renderDocToHtml` apply it, so struck text stops appearing in PDF /
  DOCX exports, the plain text the AI and scans read, and word counts.
  `hasPendingTrackedChanges` is available for an export warning
  (BL-AIP-6).
- **Solicitation review panel shows its results.** State is now synced
  from props after each action's `router.refresh()`; a finished review
  no longer reads "Not started" with the matrix and question buttons
  disabled until a full reload.
- **A/B variant B was contaminated:** `draft_alt` received the
  "tightened body" output instruction; it now gets the first-draft one
  (tested).
- **Stub scans no longer spin forever:** the on-demand and cron stub
  paths clear `scan_dirty_since`, so the overview stops showing
  "Background scan running" on every page load and the cron stops
  retrying the same five proposals.
- **Stuck parses are recoverable:** Re-parse (as "Retry parse") appears
  when a solicitation has been "parsing" for more than five minutes;
  stale copy about OCR, storage and "synchronous" parsing corrected.

**BL-AIP-3 — notification engine truth** ✅ (PR #271)

- **The email channel sends.** `notification-email.ts` (pure, tested)
  builds the per-notification and digest emails; the dispatcher inserts
  email deliveries unsent, sends through Resend, then stamps `sent_at`
  or records the error (including a visible "email not configured"
  error when `RESEND_API_KEY` is absent). The materialization cron sends
  one digest email per recipient for batched email rules. Before this
  the channel marked every email delivery "sent" and sent nothing.
- **`acked_at` is written.** Marking inbox rows read (or Mark all read)
  acknowledges the recipient's in-app deliveries sent up to that point
  (`ackCutoff`, tested), so the SLA cron stops breaching and escalating
  notifications the recipient had already read.
- **Test send is scoped and honest.** It fires only the rule being
  tested (`onlyRuleId`) and the notice reports resolved recipients,
  deliveries and emails sent / failed; zero recipients says so.
- **Five trigger kinds now have emitters:** `proposal_advanced`
  (stage change), `membership_invited`, `membership_disabled`,
  `opportunity_due_soon` (daily cron at T-7 / T-3 / T-1, deduped per
  opportunity and horizon, `opportunity-due-soon.ts` tested) and the
  new `proposal_section_assigned` (migrations 0079 + 0080 seed a
  default in-app + email rule per tenant; fires when a section's author
  changes to someone else). The three still without an emitter carry a
  "(not yet active)" label in the rule editor, whose default trigger is
  now one that fires.
- **Hygiene from the audit:** admin "view audit log" links use the
  `tenant` param the page reads (`orgId` was ignored); the Operations
  nav group is visible to all members with admin-only children gated
  individually; the tenant audit log page and actions require org
  admin (they were readable by every member).

**BL-AIP-4 — outcome provenance and Brain indexing** ✅ (PR #275)

- **Outcomes reach the Brain.** Harvest reads `proposal_outcome`, so a
  won proposal lands labelled `won` instead of `none` (the old order
  propagated the label before the artifact existed). Promoted candidates
  inherit the source artifact's outcome and are quality-scored on
  creation; the embed failure that `{ ok: false }` used to hide is now
  logged. Outcome selectors on corpus upload, on each artifact row and
  in the entry editor let a new tenant label historical proposals.
- **`/api/cron/brain-index`** (every six hours, `brain-index-cron.ts`):
  reconciles outcome labels from `proposal_outcome`, embeds artifacts
  that have text but no chunks, re-embeds stub / unknown vectors once a
  live provider is configured (entries now record `embedding_provider`
  / `embedding_model`, migration 0081), embeds curated entries with no
  vector, and auto-extracts candidates from never-mined artifacts
  (feature- and quota-gated per tenant, skipped in stub mode) with
  de-duplication against earlier candidates and curated entries
  (`knowledge-dedup.ts`, tested). Embedding calls are now metered in
  `ai_call_log` under `embedding` / `embedding_query`.
- **Indexes:** the IVFFlat vector indexes built on empty tables are
  rebuilt as HNSW (migration 0082, mirrored in `schema.ts`).
- **Ranking:** `rankBoost` (`brain-rank.ts`, tested) adds artifact kind,
  recency and quality score to the outcome and curated boosts.
- **Scan cron:** failures back off exponentially (5 min → 6 h) and a
  proposal is dropped after five failures (`proposal-scan-backoff.ts`,
  tested; `proposal.scan_attempts` / `scan_next_attempt_at`, migration
  0081); stub mode counts as a skip, not a failure.
- **Durable background work:** `runInBackground` (`background.ts`,
  tested) hands fire-and-forget parses, harvests, remerges and scans to
  Vercel's `waitUntil` so the instance is not frozen mid-flight; the
  nine `void …` sites use it.

**BL-AIP-7a — stored, grounded, graded briefs** ✅ (PR #284)

- **Grounded.** The pursuit brief's snapshot now carries the calibrated
  PWin with its factors and track record (`computePwin`), recompete
  matches with lessons and debrief weaknesses
  (`getRecompeteForOpportunity`), the organization's record at the
  agency and who beat it there (`getCustomerIntelligence`), its loss
  patterns (`getLossIntelligence`) and matching Brain passages
  (`searchBrain`); the pipeline snapshot carries the model track and
  loss intelligence. The prompts tell the model what each block is and
  to prefer the model PWin over the hand-set one, with the reason.
- **Structured.** Both briefs answer through a forced tool
  (`pursuitBriefSchema`: prose + `recommendation` pursue / watch /
  no_bid + `confidence` + key signals + next actions;
  `pipelineBriefSchema`: prose + priorities + risks), tagged
  `BRIEF_PROMPT_VERSION`.
- **Stored.** Every generation is an `ai_brief` row (migration 0088,
  mirrored in `schema.ts`): snapshot, snapshot key, text, take, model,
  prompt version, requester. A recent row with an unchanged snapshot key
  is reused instead of a new call (`briefIsFresh`, 24 h) — the
  in-process five-minute cache is gone. The last brief shows on the
  opportunity overview and on `/intelligence` without regenerating.
- **Fed back and graded.** Readers mark a brief useful / not useful
  (`ai_brief.feedback`, audited). When an opportunity closes
  (`applyOpportunityStage`, gate decision or proposal outcome), every
  ungraded pursuit brief on it is graded against the outcome
  (`gradeRecommendation`, pure, tested: pursue ↔ won, no_bid ↔
  lost / no_bid, watch = inconclusive); the panel eyebrow shows the
  track (right / wrong / hedged and accuracy).
- Runtime-tested (`tests/isolation/briefs.test.ts`): a closed pursuit
  grades its ungraded calls once and only its own tenant's; latest
  brief, track and feedback are per organization.
- Audited: `opportunity.brief.generate`, `pipeline.brief.generate`,
  `ai_brief.feedback`.

**BL-AIP-6b — the rail follows the cursor; review comments resolved in the editor** ✅ (PR #295)

- **Paragraph under the cursor.** `RichSectionEditor` reports the
  plain text of the textblock the selection is in on every selection
  or document change (`onCursorParagraph`); the research rail uses it
  as the paragraph to research while it is still in the text
  (`pickFocus`, pure) instead of the last edited paragraph, and a move
  to a different paragraph of 40+ characters refreshes the lookup on
  the same 2.5 s debounce (`focusMoved`, pure). The group reads "Brain
  passages for the paragraph at your cursor".
- **Review comments in the editor.** The sections page loads every
  open, section-anchored colour-team comment of the proposal
  (`listOpenReviewCommentsBySection`, `src/lib/section-review-comments.ts`,
  scoped review → proposal → organization); each section row shows a
  ✎ count and the expanded section lists them above the AI panel —
  colour, reviewer or **FORGE AI**, the pre-review's severity parsed
  from its body (`parseReviewBody`, pure), text, **Resolve** and a
  link to the review. Resolve goes through `setReviewCommentResolved`,
  now shared with the review page's toggle, audited
  `proposal.review.comment.resolve` with `via: editor | review`, and
  takes the comment out of the drafter's open-comment signals
  (`writing-signals.ts` already read only unresolved ones).
- Unit-tested (`tests/ai/research-signals.test.ts`,
  `tests/ai/review-comments.test.ts`); runtime-tested
  (`tests/isolation/section-review-comments.test.ts`): listing and
  resolve read and write the deciding tenant only; audits carry the
  origin. No migration.

**BL-AIP-7d (part ii) — AI-assisted onboarding from a UEI** ✅ (PR #294)

- **A "Getting started" panel on the Command Center** for org admins
  until the organization has a UEI, its NAICS, scout keywords and a
  capability entry (`onboardingStatus`, pure; `getOnboardingState`).
  Nothing for members; nothing once complete.
- **Step 1 — the registration.** A 12-character UEI pulls the SAM.gov
  entity onto the organization (`applySamGovProfile`,
  `src/lib/onboarding.ts`, now also behind Settings → Sync from SAM.gov;
  audited `settings.samgov_sync` with `via`).
- **Step 2 — a starting setup from the AI.** `proposeOnboarding` sends
  the registration alone to the new `onboarding_assist` feature
  (standard class, `ONBOARDING_ASSIST_PROMPT_VERSION`): a
  capability-statement draft with bracketed placeholders for facts the
  model cannot know, 5–10 scout keywords, up to 5 extra NAICS, 3–6
  target agencies with a reason each. Gated by `aiAutoDraft` and the
  request quota (refunded when unusable); in stub mode or on an
  unusable answer `fallbackProposal` (pure) builds a placeholder from
  the registration. Everything is editable (`sanitizeProposal`, pure:
  caps, de-duplication, NAICS digits only and never a code the
  organization already has).
- **Save.** `applyOnboardingProposal` merges keywords and extra NAICS
  into the scout profile (never replacing), stores the statement as a
  `capability` knowledge entry tagged `onboarding` with the agencies in
  its metadata (quality-scored, embedded best-effort), and optionally
  runs the scout once. Audited `onboarding.assist.generate`,
  `onboarding.apply` (+ `scout.run`). Unit- and runtime-tested
  (`tests/ai/onboarding.test.ts`, `tests/isolation/onboarding.test.ts`:
  deciding tenant only; merge semantics; audits). No migration.

**BL-AIP-7d (part i) — ⌘K: pages, records and Brain answers from one box** ✅ (PR #293)

- **The header search works.** The dead input with the ⌘K badge
  (assessment §5 row 1) is now a button that opens the command palette;
  ⌘K / Ctrl+K opens it anywhere in the app (`CommandPalette`, mounted by
  `AppShell` for every session with a workspace).
- **Go to.** Every page the person's sidebar lists, derived from the
  navigation trees through the same visibility rules (`paletteCommands`,
  pure: admin and platform pages never appear for a member), ranked by
  label prefix → word prefix → substring → group (`rankCommands`).
- **Find.** Opportunities (title, agency, solicitation number),
  proposals, solicitations, companies (name, UEI) and live knowledge
  entries of the current organization by ILIKE, four per kind, most
  recently touched first (`searchWorkspace`, `src/lib/palette-search.ts`;
  wildcard characters neutralised). Debounced from the palette;
  `paletteSearchAction` reads as `requireCurrentOrg()`.
- **Ask the Brain.** Any text of six characters or more can be sent to
  the Brain; a question mark or a question word puts that row first.
  `answerFromBrain` (`src/lib/brain-answer.ts`) takes the six best
  `searchBrain` hits (hybrid, outcome-boosted) as the only sources, the
  new `brain_answer` feature (standard class) writes two to five
  sentences citing them by number (`BRAIN_ANSWER_PROMPT_VERSION`,
  `brainAnswerSchema`), and the panel shows the answer with the cited
  sources as links to the entry or the imported document. Gated by
  `aiAutoDraft` and the monthly request quota (refunded when the model
  returns nothing usable), 60 questions per tenant per hour. In stub
  mode, or when the output fails validation, the top source's excerpt
  stands in and the panel says so. Audited as `brain.answer`.
- Unit-tested (`tests/ai/palette.test.ts`); runtime-tested
  (`tests/isolation/palette.test.ts`): search returns the deciding
  tenant's rows only per kind and skips archived entries; a Brain
  answer is built from the tenant's own sources only and is refused
  without the feature.
- Part ii (own PR): AI-assisted onboarding from a UEI.

**BL-AIP-7c — a real AI Engine control panel** ✅ (PR #292)

- **Every feature, its class, its model.** `/settings/ai-engine` opens
  with the control panel: one row per AI feature (all 21 in
  `AI_FEATURES`) with its default class, the model the gateway will
  request for this tenant (`resolveModelForFeature` with the tenant's
  overrides), where that comes from (tier default / your override /
  pinned by platform) and this month's calls, tokens and errors.
- **Per-feature class override, tenant-owned.** An org admin moves a
  feature to fast / standard / strong from the row; the choice is
  stored as the class name in `customOverrides.aiModels[feature]` and
  the router resolves it through the provider table at call time
  (`isModelClass`, source `tenant_feature_class`), so env model changes
  follow. A literal model set there by a platform admin stays
  read-only for the tenant ("pinned by platform").
- **Monthly budget that really gates.** `customOverrides.aiBudget`
  (tokens / requests per month) is the tenant's own ceiling;
  `getCurrentTier` applies it on top of tier × platform overrides
  (`applyAiBudget`, pure: it can only lower, never raise), so the
  existing token pre-check and request quota refuse calls past it.
  `CurrentTier.platformQuotas` keeps the pre-budget caps for display.
  Type-only schema change (label `schema-no-migration`).
- **Burn-down from the ledger.** Month-to-date tokens and requests
  against the effective cap with the pace so far, the projected
  month-end total and the day the cap is reached at that pace
  (`burnDown`, pure); tokens per day as bars; per-feature usage from
  `ai_call_log` (`getTenantAiUsage`).
- Audited: `ai_engine.routing.update`, `ai_engine.budget.update`.
  Runtime-tested (`tests/isolation/ai-engine-control.test.ts`): routing
  and budget land on the deciding tenant only, a pinned model is
  refused, the budget only lowers and is applied to the effective
  quotas, usage reads the tenant's own ledger rows.

**BL-AIP-7b (part ii) — nightly PWin snapshots and "PWin movers"** ✅ (PR #291)

- **Nightly snapshots.** `/api/cron/pwin-snapshots` at 09:30 UTC
  (`runPwinSnapshotCron`, `src/lib/pwin-nightly.ts`): for every enabled
  tenant with a live opportunity (40 per tick in a time budget), the
  calibrated PWin of each live opportunity (100 per tenant, most
  recently touched first) is computed and frozen as a `pwin_snapshot`
  row with trigger **nightly** when it differs from the last nightly
  row — PWin, confidence or factors (`snapshotChanged`, pure) — or when
  that row is six days old, so every live pursuit has a weekly
  baseline. No migration: `trigger` is a text column; only the
  TypeScript union in `schema.ts` gains the value (PR label
  `schema-no-migration`, the coupling gate's type-only escape).
  `getPwinTrack` (Brier) still reads outcome rows only.
- **Movers.** `listPwinMovers` reads the last week of nightly and
  applied snapshots for the tenant's live opportunities and returns the
  biggest moves (`computeMovers`, pure, tested: latest against the
  oldest inside the window, ≥ 5 points, largest first) with the factor
  changes behind each (`explainMove`: up to two, e.g. "▲ Evaluation:
  rollup 4/5", "▼ Incumbency: no longer applies").
- **Surfaces.** `PwinMoversPanel` on the Command Center (six) and on
  `/intelligence` (ten): from → to with direction, stage, confidence,
  days, agency and the reasons; links to the opportunity; renders
  nothing until two snapshots of a pursuit differ.
- Runtime-tested (`tests/isolation/pwin-nightly.test.ts`): the nightly
  run freezes one row for a live opportunity and skips it while nothing
  moved, per organization; movers come from the organization's own
  rows only and ignore a baseline outside the window; nightly rows
  never enter the Brier track.

**BL-AIP-7b (part i) — the nightly scout** ✅ (engine: PR #288; page: PR #289)

- **Find.** `runScoutForOrganization` (`src/lib/scout.ts`) re-runs the
  tenant's NAICS codes (organization + profile extras) and up to three
  profile keywords against SAM.gov for notices posted in the last N days
  (default 3), and turns watchlisted awards whose period of performance
  ends within 180 days into recompete candidates (`award:<id>`).
  Notices already imported or already seen are dropped (unique per
  organization + notice id).
- **Ground.** Each find is scored 0–100 with named signals (`scoutFit`,
  pure, tested): NAICS match, set-aside eligibility from the
  organization's socio-economic flags, the recompete radar
  (`flagSamResults`), the record at that customer
  (`getCustomerIntelligence`), keyword hits, the due date, the
  watchlist source.
- **Triage.** The ten best-fitting new finds go to the model as a forced
  tool (`scoutTriageSchema`: pursue / watch / skip, confidence,
  rationale, next actions; feature `opportunity_triage`, "fast" class,
  `SCOUT_TRIAGE_PROMPT_VERSION`), grounded in the score, the recompete
  match, the customer record and the team's own history. Gated by
  `aiAutoDraft` + the monthly request quota (refund on failure); skipped
  in stub mode (candidates are still scored).
- **Learn.** `/opportunities/scout` (sidebar: Opportunities → Scout)
  lists new finds fit-first with the scout's take; **Import as
  opportunity** creates the opportunity (stage from the notice type)
  and **Dismiss** remembers it. The decision grades the call
  (`gradeTriage`, pure, tested: import ↔ pursue, dismiss ↔ skip, watch
  inconclusive); the track shows on the page and the newest decisions
  are shown to the next night's prompt (`learningExamples`).
- **Run.** `/api/cron/scout` 09:00 UTC daily (`runScoutCron`: enabled
  tenants with codes or keywords, not scouted in 20 h, 25 per tick in a
  time budget); org admins can **Run scout now** and edit the profile
  (keywords, extra NAICS, days back, on/off). Migration 0089 adds
  `scout_profile`, `scout_run`, `scout_candidate`.
- Audited: `scout.profile.update`, `scout.run`,
  `scout.candidate.import`, `scout.candidate.dismiss`.
- Runtime-tested (`tests/isolation/scout.test.ts`): candidates,
  decisions, the track and the profile are per organization; an import
  creates the opportunity in the deciding organization only and grades
  the call; a decided candidate cannot be decided again.
- Part ii (nightly PWin snapshots + "PWin movers") shipped (PR #291).

**BL-AIP-5b (part ii) — the golden eval set** ✅ (PR #283)

- **Cases.** `listGoldenCases` (`src/lib/golden-eval.ts`) = sections
  (≥ 150 words) of proposals with a won outcome, newest first, per
  organization.
- **Runs.** `runGoldenEval` re-drafts up to five cases with the saved
  body withheld (`prepareSectionDraft` with `currentBodyPlain: ""`),
  tagged `section_draft` / `golden_eval` / `SECTION_DRAFT_PROMPT_VERSION`,
  scores each against the winning text with `golden-score.ts` (pure,
  tested): term coverage 45 %, length fit 20 %, specificity 20 %,
  placeholder-free 15 %, theme coverage reported; stores one
  `ai_eval_run` row (migration 0087, mirrored in `schema.ts`) keyed by
  prompt version + model with per-case results; audited `ai.eval.run`.
- **Where.** **Settings → AI Engine → Draft quality vs. won proposals**
  (`GoldenEvalPanel`): run history with per-case breakdown and **Run
  eval (3 cases)** for org admins (`runGoldenEvalAction`: three quota
  slots reserved up front, refunded for cases that never reached the
  model).
- Documented limit: the Brain may hold the harvested winning text, so
  scores are an upper bound; every prompt version faces the same
  corpus, which keeps runs comparable.
- Runtime-tested (`tests/isolation/golden-eval.test.ts`): only won
  proposals' long sections are cases, per organization; run history is
  per organization.

**BL-AIP-5b (part i) — proposal bootstrap from Section L** ✅ (PR #281)

- **The outline comes from the instructions.** `planProposalFromSolicitation`
  (`src/lib/proposal-bootstrap.ts`, feature `proposal_bootstrap`, strong
  class, `PROPOSAL_BOOTSTRAP_PROMPT_VERSION`) reads the Section L
  summary, the instructions-to-offerors stretch of the document
  (`sectionLWindow`, last marker with text behind it, so a table of
  contents does not win), Section M, the submission / format
  requirements first (`outlineRequirements`) and key dates, and returns
  the sections the instructions ask for in their order with page caps,
  a brief each (`proposal_section.instructions`, migration 0086), the
  stated due date and 1–3 proposed themes grounded in Section M.
  `normalizeBootstrapPlan` (pure, tested) de-duplicates titles, infers
  kinds, bounds page limits and dates.
- **Applied without losing work.** `applyProposalBootstrap` +
  `planSectionsForRebuild` (pure, tested): written sections are never
  removed, empty sections the instructions do not ask for are dropped,
  matching titles take the plan's cap and brief, new ones are inserted
  in the instructed order, written leftovers are ordered after. Themes
  are seeded only when the proposal has none; the opportunity's due
  date only when blank. The plan and what was applied land in
  `proposal.bootstrap` (audited `proposal.bootstrap`).
- **Where.** New-proposal form: **Build the outline from the
  solicitation's Section L** (offered when the opportunity has a parsed
  solicitation with instructions, on by default; runs before the
  compliance auto-map so rows map to the final sections; a failure
  keeps the template and reports why). Proposal overview: **Outline
  from Section L** panel with **Build / Rebuild outline**
  (`bootstrapProposalAction`, gated + metered like a draft). The drafter
  receives `section.instructions` as the section's brief, ahead of
  conventions and pattern guidance.
- **Prompt versions are real.** `SECTION_DRAFT_PROMPT_VERSION` is
  passed on every section-draft call (draft action, streaming route,
  citation verifier) — `ai_call_log.prompt_version` was never populated
  before. Part ii (PR #283) adds the golden eval set that keys on it:
  sections of won proposals re-drafted with the saved body withheld and
  scored deterministically against the winning text, one `ai_eval_run`
  row per run keyed by prompt version + model, run from **Settings →
  AI Engine**.
- Runtime-tested (`tests/isolation/proposal-bootstrap.test.ts`): create
  replaces the seed and keeps the written section; rebuild refreshes
  matches and never overwrites the team's themes or a set due date;
  tenant B cannot apply a plan to A's proposal.

**BL-AIP-4c — background jobs with stuck-row recovery** ✅ (PR #280)

- **Every parse and harvest is a row.** `background_job` (migration
  0085, mirrored in `schema.ts`): org-scoped, `kind` (solicitation
  parse, companion-document parse, proposal harvest), `resource_id`,
  `payload`, `status` queued / running / done / failed, `attempts` /
  `max_attempts` (3), `next_attempt_at`, `started_at` / `finished_at`,
  `error`, `requested_by_user_id`. `runDurable` (`src/lib/jobs.ts`)
  replaces `runInBackground` at the upload, Re-parse, GSA-attachment,
  companion-document add / re-parse, stage-advance and won-outcome
  call sites: it inserts the row (or reuses an open one for the same
  resource, so a double click never runs a parse twice) and starts it
  at once from the bytes in hand — the user waits for nothing extra.
  Claims are conditional updates (`status = 'queued'`), so two
  instances can never run the same row.
- **The cron finishes what died.** `/api/cron/jobs` every five minutes
  (`runJobsCron`): rows still `running` past fifteen minutes are
  presumed dead and re-queued, or failed once their attempts are spent;
  due rows run oldest-first from the stored file bytes, three per tick
  inside a time budget. Handler errors back off 1 → 5 → 15 minutes
  (`jobs-policy.ts`, tested); a `JobPermanentError` (bytes gone, row
  deleted, the parser itself reported a failure) fails the row at once
  and — for the bytes-gone case — marks the solicitation / document
  `failed` with the reason, so "Parsing" no longer sticks forever.
  The companion-document parse pipeline moved to
  `src/lib/solicitation-document-parse.ts` so the cron can call it.
- **Visible.** `/admin/jobs` (superadmin, cross-tenant): state, attempts,
  last error, filters, and **Run due jobs now** (one tick on demand,
  audited `admin.jobs.run_now`) for previews and draining. The
  solicitation page shows the job state next to the parse status
  (`describeJobStatus`).
- Runtime-tested (`tests/isolation/background-jobs.test.ts`): bytes
  gone → permanent failure recorded on the row; open-job reuse; stuck
  recovery + abandonment + same-tick run; harvest with nothing to
  harvest; tenant B cannot claim or see A's jobs.
- **Follow-up (2026-11-03): a fresh job is due at once.** `enqueueJob`
  stamped `next_attempt_at` with the column's `now()` default
  (microseconds, database clock), while every reader asks "due by
  `new Date()`?" at millisecond precision, so a reader in the same
  millisecond as the insert saw the job as not yet due. The auto-draft
  pump kicked right after the enqueue then ran nothing and the job
  waited for the next cron tick; in CI this was the intermittent
  `auto-draft.test.ts` "never writes stub-mode text" failure (`ran: 0`).
  The insert now writes the app's clock, like every other write of the
  column. `runJobsCron` also takes an optional `organizationIds` filter
  (both the stuck sweep and the claim; an empty list touches nothing;
  the real cron leaves it out), and `background-jobs.test.ts` scopes its
  ticks to its own fixture organizations. Tested: a tick limited to one
  organization leaves another's queued and stuck rows alone; 25
  enqueue-then-read rounds all find the job due (this test fails
  without the fix).
- Not moved: the compliance auto-map, review pre-flight and scan
  triggers keep `runInBackground` — scans already have their own
  durable queue (`scan_dirty_since` + backoff + the scan cron), and the
  other two are cheap, idempotent re-computations.

**BL-AIP-4b — Brain follow-ups** ✅ (PR #279)

- **Cloudflare R2 is real.** `R2Storage` (`src/lib/storage.ts`) puts and
  gets objects through R2's S3 API with SigV4 signed by hand
  (`src/lib/aws-sigv4.ts`, tested against the AWS documentation vector)
  — no SDK. With `R2_ACCOUNT_ID` / `R2_BUCKET` / `R2_ACCESS_KEY_ID` /
  `R2_SECRET_ACCESS_KEY` set, solicitation files, companion documents,
  corpus uploads and renders survive redeploys; without them the memory
  provider still runs everything end-to-end.
- **Hybrid Brain search.** `searchBrain` runs a Postgres full-text query
  (`websearch_to_tsquery` over the query's most distinctive terms,
  `lexicalQueryFromText`) beside the vector query and fuses the two
  rankings with reciprocal rank fusion (`brain-rank.ts`, tested), then
  layers the existing boosts. GIN expression indexes in migration 0084
  (mirrored in `schema.ts`). Exact terms — contract numbers,
  certifications, acronyms — now surface even when the embedding misses
  them, and stub-embedding tenants get ranked results instead of noise;
  hits carry `matchedBy`.
- **Harvest as a library with a cron fallback.** The proposal harvest
  moved to `src/lib/proposal-harvest.ts` (action delegates; uses the
  embed / extraction libs directly). `runBrainIndex` gains phase 0:
  submitted / awarded / won proposals with drafted sections and no
  harvest artifact are harvested (3 per run, stub extraction skipped,
  audited with `viaCron`), so a harvest that died with the instance no
  longer keeps a win out of the Brain.

**BL-AIP-6 — AI as a collaborator in the editor** ✅ (PR #278)

- **AI edits are tracked changes.** `applyAsTrackedChanges`
  (`src/lib/tracked-diff.ts`, tested: accept-all yields the rewrite,
  reject-all restores the original, untouched tables / lists / marks
  survive byte-for-byte) aligns the AI's paragraphs to the document's
  blocks, diffs changed blocks word by word and writes the same
  TcInsert / TcDelete marks a human leaves in Suggest mode, authored
  "FORGE AI". Improve / Tighten / Draft-over-content, chat "Apply" and
  Brain "Insert" all go through it (`appendAsTrackedInsertion` for the
  latter); "Replace section" remains a secondary button. The owner's
  accept / reject lands in `section_change_decision` with the AI author,
  so the Draft Insights and edit-feedback loops now measure AI text.
  The editor opens its Track changes panel when AI changes arrive.
- **Research while you write.** `ResearchRail` under the editor: 2.5 s
  after a pause, `researchForSectionAction` (rate-limited, one embedding
  call, `research-rail.ts`) returns Brain passages for the paragraph the
  writer is in (won boost), mapped matrix rows the draft does not cover
  yet and win themes it does not reinforce (lexical coverage,
  `research-signals.ts`, tested), and the last health scan's
  contradictions involving the section. Passages insert as a tracked
  suggestion by FORGE AI.
- **The drafter and chat read what the team learned.**
  `writing-signals.ts`: AI-draft acceptance from `section_draft_signal`,
  open reviewer comments on the section, agency debrief weaknesses and
  winner-analysis gaps (same agency first) — into `patternIntel.
  writingSignals` for the drafter (with prompt rules: resolve comments
  in the text, answer criticisms with evidence, never cite them) and a
  prose block for the chat.
- **AI colour-team pre-review.** `runReviewPreflight`
  (`review-preflight.ts`, feature `review_preflight`) runs in the
  background when a review starts: each drafted section (up to 8) is
  read against its mapped requirements and the win themes for that
  colour and up to three findings plus a verdict land as review
  comments authored FORGE AI (`user_id` null, labelled in the review),
  which the drafter then sees as open comments until resolved. Gated
  by `aiAutoDraft` + request quota, skipped in stub mode, audited as
  `proposal.review.preflight`.

**BL-AIP-5 — requirements-first pipeline** ✅ (PR #277)

- **Intake reads the whole document.** `extractRequirementsFullText`
  (`solicitation-extract.ts`) sweeps the full `rawText` in ~60k-character
  windows (`requirements-text.ts`: `chunkText`, tested) with a prompt
  that asks for every obligation, merges the windows' lists by Jaccard
  de-duplication, and replaces the front-matter pass's ranked sample
  whenever it found at least as much. A window whose answer hit the
  output ceiling (`stopReason`, read for the first time via
  `ai-stop.ts`) or failed to validate is split in two and re-read once.
  Cap 400 requirements per document (was 50 / "25 most important").
- **Companion documents survive.** The merge moved to
  `solicitation-requirements.ts`: the parent's re-parse now re-merges
  companion clauses instead of wiping them, and a deleted document's
  clauses are dropped (they used to persist for good).
- **One loader for every consumer.** `loadOpportunityRequirements`
  unions every parsed solicitation on the opportunity; the drafter,
  section chat, on-demand scan and scan cron all read it instead of
  `.limit(1)` with no ordering.
- **The matrix starts full.** `seedComplianceItemsFromRequirements`
  (`compliance-seed.ts`, runtime-tested for isolation and idempotence)
  runs on proposal creation and behind **Seed from solicitation**;
  categories come from the reference (`categoryFromRef`, tested).
  Auto-map moved to `compliance-automap.ts` and runs in the background
  after seeding, applying high-confidence mappings (audited as
  `proposal.compliance.automap.auto_apply`); the action keeps its gates.
- **Per-section requirements to the drafter verbatim.** Mapped matrix
  rows go first as the section's contract ("address every one"), then
  60 general requirements at 600 characters with an honest total (was
  25 at 300); chat gets the same; the scan sees 60 at 300 (was 20 at
  200).
- **Citations on by default, verified.** `cite` defaults to true in
  the panel, the action, the streaming route and Auto-draft (the one
  path that never cited). `citation-verify.ts` drops markers that name
  no listed source and asks the model, per cited sentence, whether the
  excerpt supports it; unsupported sentences become `[NEEDS CITATION]`
  (`citations.ts` helpers tested). A draft cut at `max_tokens` is
  flagged `truncated` and the panel says so.
- **Hard export gate.** `getComplianceGateStatus` also counts
  `[NEEDS CITATION]` markers per section; PDF / DOCX / DOCX→PDF refuse
  on open rows or markers. `forceExport` is gone: an org admin, the
  proposal manager or a platform admin may pass `override.reason`
  (≥ 10 chars), recorded as `proposal.export.gate_override`.

**Queued slices:** none — BL-AIP-6b was the last slice the assessment
scheduled. §8 of the assessment report describes what the program set
out to deliver; new AI work starts a new ticket.

---

### BL-SCOUT-QUALITY — Scout raises real finds, not every notice that names a keyword
**Priority:** P0  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #455)

**Owner, 2026-11-03:** two cards for one Marine Corps RFI (Amendments 03
and 04), both "Scored · not triaged", fit 65 for a single mention of
ServiceNow: "Our Scout has to be smarter … this is going to make our
platform a junkyard." **Causes found:** the scout knew a notice by its
own id, so each amendment was a new find; the fit score started at 35
and gave the same +10 to a keyword in the title and one passing mention;
the score was frozen at the first run (a find due tomorrow kept its old
number); the AI review covered only the ten best new finds of a run, so
the rest were shown unjudged among the judged ones.

**Shipped (PR #455).** `src/lib/scout-logic.ts`: `keywordStrength` (in
the title or three mentions strong; twice, once in a short notice, or in
an earlier notice of the solicitation moderate; once in a long
description, over 800 characters, or only in the agency's name weak),
`scoutFit` rebalanced to start at zero (keyword +30 / +15 / +3, primary
NAICS +25, another code +15, set-aside +10, recompete won +25, lost +5 or
+10, a win at the agency +10, watchlisted award +15; the penalties as
before), `passingMentionOnly` (a keyword find with only a weak mention
and no recompete or win at the agency is dropped), `solicitationKey`
(letters and digits of the number, 8 or more), `recompeteFromSignals`.
`src/lib/scout.ts`: waiting finds of one solicitation fold into the
latest (`foldWaitingFinds`); a new notice of a solicitation already in
the pipeline raises no find, a decided one stays decided, a waiting one
is replaced in place (`bySolicitation`); every waiting find is
re-scored each run and a now-passing mention removed
(`rescoreWaitingFinds`); the AI review takes the ten best of the new and
the waiting unreviewed finds. Scout tab: **New finds** shows Pursue then
Watch; **Show skipped (N)** reveals the skips; **Not yet reviewed** holds
unjudged finds with the reason (stub mode, plan or quota, queued batch,
waiting their turn). Tests: `tests/ai/scout-logic.test.ts` rewritten for
the formula and the new rules; `tests/isolation/scout-quality.test.ts`
(fold, replace, pipeline skip, passing mentions dropped, re-score, another
tenant untouched).

**Owner decisions:** keep **Show skipped** (2026-11-03). The AI review
stays behind the plan's general AI switch (`aiAutoDraft`, which also
gates chat, the company model and loss intelligence); a separate switch
would be a pricing change.

**Next: BL-SCOUT-AMEND — the amendment watch** (owner, 2026-11-03; ✅ shipped, PR #457). When
the scout, or a daily check of every open opportunity with a SAM.gov
notice, finds a new notice of a solicitation in the pipeline: download
every published attachment (size cap and storage limit as today), file
each as an amendment document under the opportunity's solicitation so
it is read and compared, and notify the opportunity's owner and everyone
assigned to its proposal or review teams, in the app and by email, with
the amendment number, a moved due date and the documents. A new
"Solicitation amended" notification rule ships on by default. Watched:
every open opportunity (not won, lost or no-bid); once Evaluate has the
Go / No-Go decision, a No-Go stops the watch.

---

### BL-SCOUT-AMEND — The amendment watch
**Priority:** P0  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #457)

**Owner, 2026-11-03:** "as the scout runs and finds amendments to any
solicitation that we have decided to go on, it must automatically
download amendments and any other published documents and append them
to the opportunity and notify the team". Decisions: watch every open
opportunity; tell the owner and everyone assigned to its proposal or
review teams.

**Delivered (PR #457):**
- `src/lib/amendment-watch.ts` — `checkOpportunityNotices` asks SAM.gov
  for every notice of the opportunity's solicitation
  (`fetchSamNoticesForSolicitation`, `solnum`, the last year, inactive
  notices included, each checked against the solicitation key), or for
  its own notice when it has no usable number. `planWatch`
  (`src/lib/amendment-watch-logic.ts`, pure) decides which notices are
  amendments (posted after the opportunity's own), which attachments
  are new, which notices the team hears about (posted after the
  opportunity was added; earlier documents are filed quietly) and
  whether the response date moved (the newest amendment not filed yet,
  so a date set by hand changes only with a later amendment). Each new
  file (20 MB cap, ten per check, the plan's storage limit) is stored at
  `org/{org}/solicitation/{id}/{name}` and filed as a solicitation on
  the opportunity (`source = samgov-watch`), an amendment's under the
  opportunity's first solicitation with its number, and its parse is
  queued as a durable job. One record per notice carries the notice ID,
  so the daily Q&A check reads each notice once. Links that can never
  be read are marked seen; the rest wait for the next check. Every
  notice read is remembered, so an amendment is announced and moves the
  date once; a file of it filed on a later check is reported then. A
  person's check refuses to start within five minutes of the last try
  (theirs or the daily run's), so two checks never file the same files.
- The team: the opportunity's owner; its proposals' manager, capture
  lead, pricing lead and section authors; its reviewers; its
  solicitations' assignees; only active members of the organization.
  Told through the rules engine (`solicitation_amended`, a new inbox
  kind), by the default rule seeded per company (0146) or added on the
  first message for a company created later. An activity note and an
  `opportunity.sam_watch` audit row record each filing.
- Daily cron `/api/cron/amendment-watch` at 09:45 UTC (after the scout),
  modelled on the Q&A check: one company at a time in turn, each on its
  key; a failing key skips that company (or every company on the shared
  key); three SAM.gov failures in a row end the run; checks start in the
  first 200 s and no download starts past 260 s. The scout clears an
  opportunity's last check when it sees a new notice of its solicitation,
  so the watch takes it first. **Check SAM.gov now** on the opportunity's
  Documents panel runs one check (the page now allows 300 s).
- Migrations 0145 (two enum values; `sam_watch_seen_links`,
  `sam_watch_notice_ids`, `sam_watch_checked_at`,
  `sam_watch_attempted_at` on `opportunity`) and 0146 (the default rule).
- Tests: `tests/ai/amendment-watch-logic.test.ts` and
  `tests/isolation/amendment-watch.test.ts` (three files filed with the
  amendment under the first solicitation, parse jobs queued, the date
  moved, the owner and proposal manager told and not another
  organization's user, the default rule added, nothing twice, the other
  tenant untouched, a closed pursuit refused, the daily run picking up a
  new file). USER_MANUAL §5.4 Overview, §5.2.1, What's new;
  ADMIN_MANUAL §5.

**Since #463:** a NO-GO in Evaluate stops the watch, as won, lost
and no-bid do (it moves the opportunity to No bid).

---

### BL-SCOUT-REACH — Scout reads every notice in the company's codes
**Priority:** P0  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #456)

**Owner, 2026-11-05:** "you telling me there are only 3 opportunities
that meet our criteria out there on SAM.gov — our Scout seems to be
broken". The nightly run searched four IT codes (541519, 541511, 541512,
541513) over 3 days and kept 3 notices.

**Assessment.** The search itself worked: all four codes answered. Two
rules that came before BL-SCOUT-QUALITY cut the list:
1. **Keywords are a hard filter, matched as exact phrases.** A notice is
   kept only if its title, agency or description contains one of
   "IT consulting", "software engineering", "enterprise IT
   modernization", "ServiceNow" or "Digital Transformation" word for
   word. Notices in the company's own codes that say "IT support
   services" or "application development" are dropped before they are
   scored.
2. **Only the first 100 notices per NAICS code are read**
   (`SAM_LIMIT` in `src/lib/scout.ts`; SAM.gov sends up to 1,000). Busy
   codes such as 541512 can post more than 100 notices in a few days.
   The rest are never seen, and the run note doesn't say so: the search
   reports `truncated`, but the scout ignores it.

The run note also doesn't show the funnel (notices received, open,
mentioning a keyword, kept), so the owner can't tell where the notices
went.

**Owner decision (2026-11-05): keywords rank.** Options were (a) keep
keywords as a filter but match a keyword's words anywhere, (b) every open
notice in the codes is a find and keywords only raise its score, or (c)
keep the exact filter. The owner chose (b).

**Delivered (PR #456):**
- `src/lib/scout.ts`: with NAICS codes and keywords, the search sends no
  keyword query (`rank`); every open notice in the codes is a find
  (source `org_naics`), scored by `scoutFit`, so the keyword weights of
  BL-SCOUT-QUALITY rank it, and the keyword the text gave is stored as
  the find's matched keyword. Excluded words (`-staffing`) still keep a
  notice out, checked against its text at staging. Ranked keywords clear
  no waiting find; codes and the due date still do. With no codes the
  keywords are still the search, as before.
- `SAM_LIMIT` 100 → 1,000 (SAM.gov's maximum per request).
- The run note gives the funnel (`scoutSearchFunnel`, pure): notices
  SAM.gov sent, open solicitations once amendments are folded and awards
  left out, and with keywords as the search how many mention one; it
  says when SAM.gov held more than it sends.
- AI review: 25 finds a run (was 10), never past four fifths of the
  plan's monthly AI requests (`scoutTriageAllowance`, pure; unlimited
  plans unaffected), so the scout can't block drafting or chat; the run
  note says when it held back.
- The Scout tab: finds load in display order (Pursue, Watch, not yet
  reviewed, Skip; best fit first; up to 200), so a long list never cuts
  off an AI recommendation; the header counts every waiting find;
  **Not yet reviewed** opens on the best 20 with **Show all**, and its
  heading gives the true number waiting.
- Tests: `tests/isolation/scout-run.test.ts` (every open notice in the
  codes kept, the keyword match outranks the plain one, the funnel line;
  with no codes the keywords still filter), `scout-quality.test.ts` (a
  passing mention in the company's code is a low-ranked find), and
  `tests/ai/scout-logic.test.ts` for the two pure helpers. USER_MANUAL
  §5.2.1 and What's new.

---

### BL-SCOUT-BACKFILL — Scout reads everything open, not three days
**Priority:** P0  ·  **Effort:** M  ·  **Status:** ✅ shipped (the backfill PR #490; BL-SCOUT-FIT PR #492, design PR #491; BL-SCOUT-LEARN PR #493; BL-SCOUT-SHOWN PR #494)

**Owner, 2026-11-10:** "It brings 3-5 opportunities when thousands are out
there … people want to see opportunities relevant to their capabilities."
**Assessment (code read, `scout.ts`, `samgov.ts`):** the nightly scout only
asked SAM.gov for notices posted in the last 3 days (14 at most) in the
company's exact NAICS codes, one page of up to 1,000 per code. The
thousands on SAM.gov are everything *currently open*, which it never read;
a new tenant saw three days of postings. Relevance was keywords and codes
only. **Owner decisions:** do A (#490); no wider net by PSC or related
NAICS (B: "relevant, not junk to sift through"); do C (capability fit from
the company model) and D (show more by default, found vs shown) next; all shipped (#492 to #494).

**Delivered (A):**
- `fetchSamOpportunities` pages with SAM.gov's `offset` (`maxPages` per
  code, default 1, so every other caller is unchanged); a later page that
  fails keeps what was read and reads as cut off; a key or quota failure
  fails the search.
- `runScoutForOrganization`: a tenant with no earlier run, or `backfill:
  true`, reads a 364-day look-back (SAM.gov's longest range), up to 8
  pages per code, keeps the 500 best-fitting finds (inserted in chunks of
  100) and says so in the run note; a one-off search never backfills.
- The Scout tab: **Search every open notice** (org admins); audit
  `scout.run` carries `backfill`. No migration.
- Tests: `samgov-transport` (paging, cap, partial failure),
  `tests/isolation/scout-backfill.test.ts` (first run pages and caps, the
  next run is the short window, manual backfill, one-off never).

**BL-SCOUT-FIT (C) — delivered (#492, migration 0168).** Design:
`docs/design/BL-SCOUT-FIT.md` (merged, #491; all recommended answers).
`src/lib/scout-fit.ts` (cards, cosine bands, score adjustment; pure),
`loadFitKit` / `scoreCapabilityFit` in `scout.ts` (cards embedded once per
run, finds in batches of 100, in memory, per tenant), new finds and every
waiting find re-banded each run, weak finds out of the AI queue and the
default views and under a **Weak fit** filter with a count, the run note
and `scout_run.weak_hidden`; no model, entries, past performance or wins
means not scored. Tests: `tests/ai/scout-fit.test.ts`, the weak-fit cases
in `tests/ai/scout-logic.test.ts`, `tests/isolation/scout-fit.test.ts`
(two tenants, opposite capabilities).

**BL-SCOUT-LEARN (C2) — delivered (#493, migration 0169).** Design:
`docs/design/BL-SCOUT-FIT.md` §2.8, decisions 10-13, plus the C2 addendum
(which records and reason categories feed it). `src/lib/scout-learn.ts`
(pure): labelled examples from the tenant's own outcomes weighted by how far
they got (dismissed or No-Go negative, a scope No-Go strongest, timing,
teaming and set-aside No-Gos weak; imported weak positive; Capture or Go
positive; partner or plan stronger; won strongest; lost-after-pursuit weak
positive), the guards (off below 20 outcomes or fewer than 5 positive, ±5
until 50, ±10 after), affinity from the five nearest examples, and the
exploration slice. `loadLearnKit` in `scout.ts` embeds the examples once per
run; new finds and every waiting find carry `scout_candidate.affinity` and a
"Learned:" line saying why; `scout_run.learned_from`; the Scout tab shows how
many outcomes it learns from; an org admin switches learning off or resets
what it reads (`scout_profile.learning_enabled`, `learning_reset_at`;
audited `scout.learning.switch` / `scout.learning.reset`; no history
deleted). Per tenant only; no new AI requests. Tests:
`tests/ai/scout-learn.test.ts`, `tests/isolation/scout-learn.test.ts`.

**Delivered (D, BL-SCOUT-SHOWN, #494):** a **Best first** view (key `best`,
first in `SCOUT_LIST_FILTERS`; the existing keys are unchanged): Pursue,
Watch, not yet reviewed and Related finds together, ordered by `fit_score`
alone (it already carries the capability band and the learned affinity), the
AI's skips and the weak fits left out. It is the default unless the AI has
recommended `FEW_RECOMMENDED` (10) or more, so a short Recommended list never
hides the rest of what fits. The Finds header reads "Found N · shown M" with
the weak fits and AI skips counted separately (`scoutFoundShown`, so the
numbers add up; `countNewScoutCandidates` now returns `skipped`). The run
note opens with one line, `scoutDispositionLine`, saying where notices went:
removed from the waiting list (outside the codes and keywords, or past due),
past the response date when read, a keyword in passing, an excluded word,
past the 500-find cap, Weak fit, AI Skip. Counted in the run, so no
migration (still 0169). Tests: `tests/ai/scout-logic.test.ts`,
`tests/isolation/scout-fit.test.ts`.

**BL-NAV-LIFECYCLE progress through #510** (written here; the entry itself is further down). Phase 5b-1a (#496, migration 0171) and 5b-1b (#497, migration 0172) are merged. 5b-2 (prepaid search packs): the design (`docs/design/BL-NAV-LIFECYCLE_PHASE5B2_SEARCH_PACKS.md`, #498) is approved, all recommended (2026-11-17: one pack of 500 searches for $25, no expiry, the tenant's own cap limits plan searches only, a Stripe refund removes unused searches, org admins on auto-draft plans buy, the price lives in FORGE's catalogue). 5b-2a (#499, migration 0173: the balance, the ledger and the draw) and 5b-2b (#500, migration 0174: Checkout, the webhook, refunds, the Billing page) are merged. 5d (learning) is the last part: 5d-1 (#501, migration 0175: the `ai_draft` snapshot, reviewer-edit capture, the kept share through each review) is merged; 5d-2 (#502, migration 0176: the weekly style note per section kind, read by the drafter and shown on the Draft insights panel) is merged, and phase 5 is complete. Phase 6 (Deliver): the design (`docs/design/BL-NAV-LIFECYCLE_PHASE6_DELIVER.md`, #503) is approved, all recommended (2026-11-17). 6a (migration 0177: the Deliver tab, the sign-off gate, the submission record, Record submission) is merged as #504. 6b-1 (migration 0178: the opportunity's own address, Send from FORGE, the `submission_send` job) is merged as #505; real sends need the owner's DNS step: the inbound subdomain verified in Resend. 6b-2 (downloading the kept copy, the receipt upload, extra uploaded files on a send; no migration) is merged as #506; 6c-1 (replies routed and filed, the Correspondence list; migration 0179) is merged as #507; 6c-2 (the AI reading of a reply, File as a document; no migration) is merged as #508. 6d is split in two: 6d-1 (Reply from the portal; migration 0180) is merged as #509; 6d-2 (Pipeline → Deliver's two lists; no migration) is merged as #510, and phase 6 is complete. Phases 7 to 9 have not started.

---

### BL-SCOUT-ONEPAGE — Scout as one page
**Priority:** P0  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #458, the frame; PR #459, eBuy and GSA email rows)

**Owner, 2026-11-06**, quoting FORGE II footnote 3: "a single page that
combines Import from SAM, paste GSA email, paste from eBuy, enterprise
portals, and current and future GWACS … into a one-stop, user-friendly
experience … a button next to each opportunity to add it to the
Pipeline". **Assessment:** the buttons were there (#453), but the page
stacked two experiences (the nightly finds on top, a source picker
about 2,600 px down, each source its own tool) with two SAM.gov search
forms and large cards. **Owner chose:** one source bar, one search bar
that also saves the nightly scout, one compact results list for every
source with Add to pipeline on each row.

**Delivered (PR #458):**
- **Source bar** on top of the Scout tab: All · SAM.gov · GSA eBuy · GSA
  email · Enterprise portals · GWACs (the last two marked *soon*, each
  saying what is coming and opening the source-request form).
  `src/lib/identify-sources.ts` gains GWACs and an All link.
- **All** is the nightly scout under one search bar (keywords, NAICS
  codes, look-back): **Search** runs the scout once with the bar's
  criteria (`runScoutForOrganization({ criteria })`: its finds join the
  list; it clears and re-scores no waiting find; the saved criteria
  stay); **Save as nightly scout** saves them. The last run's note and
  the scout's track sit under the bar.
- **One row for every source** (`src/components/scout/ResultRow.tsx`):
  AI call · title and agency · source · due · fit · actions on one
  line, the reasons, rationale and description opening below. Scout
  finds and SAM.gov search results use it now; the finds filter by
  Recommended, Not yet reviewed, All and Skipped (`filterFinds`, pure).
- **SAM.gov** keeps its precise search (any window to 90 days, words a
  notice must mention, GSA vehicles, notice types), its results in the
  shared rows. Its keyword filters, where the scout's ranks: a search is
  for something specific.
- **eBuy and GSA email in the shared rows (PR #459):** the paste box on
  top (GSA email with its attachments beneath it), the extracted notice as
  one shared row below it, open on its editable fields, with **Add to
  pipeline** on the row; adding keeps you on the Scout page, and the row
  links to the new opportunity (**Open →**; eBuy adds **Paste another**).
  Attachments not filed are named on the row. `ResultRow` gains
  `defaultOpen`. Also fixed: a button carrying both `aur-btn` and
  `aur-btn-primary` (194 of them, across 142 files) turned white on white
  on hover, because the light button's hover rule came later in
  `globals.css`; the primary hover now wins.

---

### BL-SCOUT-AGENCY — Scout: choose the agencies to receive opportunities from
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #526)

**Ask (owner, 2026-12-01):** "Some customers focus on specific agencies,
so we should provide an option to search for opportunities for those
agencies, or, in other words, allow customers to choose which agencies
they want to receive opportunities from."

**Built (PR #526, migration 0182).** `scout_profile.focus_agencies` (up
to 15 names) and `agency_mode`: "prefer" adds 15 points and a reason to
a focus agency's notice; "only" leaves other agencies' SAM.gov notices
out of the finds and says how many in the run's note. Names match
loosely (`focusAgencyOf` in `src/lib/scout-logic.ts`): "Department of
the Army" matches SAM.gov's "DEPT OF DEFENSE · DEPT OF THE ARMY", and a
department covers its components. The Scout's search bar has the two
controls; the list of suggestions is fixed in code. It costs no extra
SAM.gov or AI requests: the filter runs on notices the scout already
downloads, and "only" sends fewer finds to the AI review.

**Not built, to decide if wanted:** pre-filling from the agencies the
Getting-started assistant proposes; filtering the watchlist or portal
emails by agency; removing finds already in the list when a company
switches to "only"; choosing agencies for a one-off Search without
saving.

**Asked with it and open (owner, 2026-12-01):** bringing state, local,
education and commercial opportunities in automatically, as part of the
product and not through each customer's registrations. The owner
chose ForgeAXI's own readers over aggregator feeds: BL-SCOUT-SOURCES.

### BL-SCOUT-SOURCES — ForgeAXI's own state, local, education and commercial sources
*Portals the company holds accounts on, read by signing in with the company's credentials: BL-SCOUT-PORTAL-LOGIN (owner, 2026-12-03).*
**Priority:** P1  ·  **Effort:** XL (a programme: research, a design, then one PR per piece)  ·  **Status:** 📋 planned (owner, 2026-12-01); research first, nothing built

**Ask (owner, 2026-12-01).** "We need to find a more automated way that
is not customer-dependent but part of our system offering." And, on the
aggregators (HigherGov, GovSpend, BidPrime, BidNet and the like): "They
are competitors, not providers or partners. We need to explore how they
got the opportunity data into their platform and do the same for ours.
Dependencies on third parties are a risk, as they can change their
policies or licensing, which can kill our platform. So all capabilities
should be part of our platform. SAM.gov and other government data
portals are exceptions." The owner's examples of sources to read:
`mmp.delaware.gov/Bids/`, Trident Technical College's solicitations
page, `broward.bonfirehub.com`, `nyscr.ny.gov` and, for enterprises,
`supplier.ariba.com`.

**Decided by the owner.**

- **No aggregator feeds or connectors.** This replaces the connector
  proposals in BL-SCOUT-PORTALS (HigherGov, GovWin IQ, GovTribe,
  GovSpend).
- **ForgeAXI reads the original public sources itself.** This reverses
  the earlier position recorded in BL-SCOUT-PORTALS and
  BL-VISION-AUTOPILOT ("no scraping"; "each needs its own adapter and
  terms-of-use check"). The terms check stays; see S2.
- **Platform-level, not per customer.** A source is read once for
  everyone; a customer chooses which states and source types reach its
  Scout.
- **Official government data and APIs are acceptable dependencies.**

**What is known (2026-12-01, from web searches, not from the sites).**
The aggregators describe their own method as crawling public pages,
reading the shared procurement platforms, relationships with agencies
and public-records requests (GovSpend: 1,400+ bid sources and 9,500+
daily scrapers; HigherGov: 60,000+ agencies and thousands of
public-records requests a year). Most agencies publish through a few
shared platforms (Bonfire / Euna, OpenGov, Periscope, PlanetBids,
Public Purchase, Jaggaer, IonWave, Tyler), so one reader per platform
covers many agencies. US courts have held that reading a public page
without signing in is likely not a federal computer crime (hiQ v.
LinkedIn after Van Buren); that does not settle a site's terms of use
or state law. SAP Ariba appears to offer a Discovery API for public
sourcing events through a registered developer application; who may
use it, its terms and its fee are unconfirmed, and most enterprise
events are invitation-only behind a supplier login.

**Asked, 2026-12-03 (session 44).** "can you accewss this portal and
download opportunities
https://mvendor.cgieva.com/Vendor/public/AllOpportunities.jsp" —
Virginia's eVA vendor portal. A one-time read, run by a helper session
from session 44 (whose environment allows `mvendor.cgieva.com`); the
result goes to the owner from session 44, not into the product. Reading
eVA on a schedule as a Scout source is this entry's own work, after the
research and the design below.
**Outcome (relayed by session 44, 2026-12-03):** the portal's
`robots.txt` disallows every path (`User-agent: *`, `Disallow: /`), so
the helper stopped and produced no list. It had made one request to the
page before checking (public, no sign-in; nothing kept). Session 44
offered three ways: (1) the owner exports the page himself, (2) ask the
portal's owner for permission or a feed, (3) an official public listing
that robots allows. The owner, 2026-12-03: "2 or 3". Session 44 is
drafting the permission request (2) for the owner to send; a helper
session, "FORGE AXI 44 (eVA public listings)", is checking
eva.virginia.gov and data.virginia.gov (3), which needs those two hosts
added to the FORGEAXI environment. The lesson for S2 (the reading
rules): check robots.txt before the first request, not after.
**Findings (relayed by session 44, 2026-12-03; the owner approved
adding eva.virginia.gov and data.virginia.gov to the FORGEAXI
environment the same day):**
- **No allowed machine-readable source of open eVA solicitations.**
  Every listing link on eva.virginia.gov leads to mvendor.cgieva.com
  (AllOpportunities.jsp, BusinessExchange.jsp, PublicSearch.jsp), whose
  robots.txt disallows everything. eva.virginia.gov has no robots.txt
  and no RSS, CSV or API; its footer names the Department of General
  Services (DGS), and it does not say who runs cgieva.
- **data.virginia.gov** disallows `/api/` to robots, asks for a
  10-second delay between requests, and puts a bot check on its search
  page. Its sitemap lists only "eVA Procurement Data" by year (2016 to
  2027): past purchases, not open bids.
- **logi.cgieva.com** has spend, supplier, NIGP and catalog reports
  (not checked; not open bids).
- **Way forward:** ask eVA/DGS customer care for a permitted feed or
  written permission. Session 44 gave the owner a draft request. Until
  then, eVA is not read by ForgeAXI.

**Not known, and the first work.** None of the owner's example sites
could be opened from a cloud session (its network blocks them), so for
every source it is still unknown whether the list is public without
sign-in, whether a data endpoint, feed or export sits behind it, what
its robots.txt and terms say, and whether an official API exists and at
what fee.

**Tasks.**

*Research (the owner runs these in parallel in Claude Chat; the session
script is `docs/design/SCOUT_SOURCES_RESEARCH_PROMPT.md`).*

- **R1. The platforms.** Every procurement platform SLED agencies use:
  how its public portals are addressed (for example
  `<agency>.bonfirehub.com`), whether listings are public, any feed,
  export or documented API, its robots.txt and terms on automated
  reading, and how to enumerate the agencies on it.
- **R2. The 50 states, DC and the territories.** Each one's central
  procurement site and any official open-data set of open
  solicitations, with the same facts.
- **R3. Local government and education.** Per state, the largest
  counties, cities, school districts, colleges and universities,
  transit and other authorities: where each posts solicitations and on
  which platform.
- **R4. Enterprise portals.** Ariba, Coupa, Jaggaer, Oracle, Workday
  and the largest primes' and utilities' supplier portals: what is
  public without a supplier login, any official API, its terms and fee.
- **R5. How the competitors collect**, beyond their marketing: public
  statements, job postings, terms, court cases and public-records
  practice.
- **R6. The law.** A lawyer's review of reading public procurement
  pages and showing the listings to customers (terms of use, state
  computer laws, copyright in listings and attached documents). OPEN:
  before building, or before launch.

*Design (one document under `docs/design/`, owner approval before code).*

- **S1. The source registry**: one record per site (owner, state, level,
  platform, address, how it is read, how often, its terms status, last
  read and last failure), platform-wide, managed by platform admins.
- **S2. The reading rules**: respect robots.txt, a named user agent
  with a contact address, a request budget per site, no sign-in and no
  bypassing of access controls, and what to do when a site says no.
- **S3. Platform readers**: one per shared platform, the first chosen
  from R1 by agencies covered and by its terms.
- **S4. The generic reader**: for one-off pages (a college's
  solicitations page): fetch, have the AI extract the solicitations,
  re-read only when the page changes. Its AI cost is the platform's,
  not a customer's; the design must give the cost per site per month.
- **S5. Official data first**: where a government offers an API or an
  open-data set, use it in preference to reading pages.
- **S6. Discovery**: finding procurement pages for jurisdictions not yet
  in the registry and proposing them to a platform admin.
- **S7. A shared store of non-federal notices**, read once and matched
  to every customer's profile, as `sam_notice` is for SAM.gov.
- **S8. Scout for non-federal finds**: a source type per level (state,
  local, education, commercial), a state on every find, a state picker
  and source filter in the Scout's settings, and scoring that does not
  expect federal fields (NAICS, set-asides, agencies).
- **S9. Documents**: fetching a solicitation's attachments where they
  are public, into the existing document parsing.
- **S10. Operations**: an admin page of sources with their health, a
  failed-read alert, and the cost of the programme per month.

*Build order proposed (each its own PR, after the design).* The
registry and reading rules; one platform reader and the generic reader
proven on the owner's four SLED examples; the shared store and Scout's
state picker; discovery; further readers by coverage; commercial last
and only what is public or offered through an official API.

**Open for the owner.**

1. Allow the example hosts in the cloud environment's network settings
   (so a session can inspect and later test against them), or keep all
   site inspection in Claude Chat?
2. The lawyer's review (R6): before building, or before launch?
3. Which states and which enterprise portals first.
4. Whether the customer-registered bid address (BL-SCOUT-INBOX) stays
   as it is beside this, or is retired once coverage is good.

### BL-PIPELINE-FUNNEL-H — the Pipeline page's funnel, horizontal, with values and ratios
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #577, merged 2026-12-03; session FORGE AXI 47).

**Ask (owner, 2026-12-03, session FORGE AXI 47, with a reference
"Horizontal Funnel" slide: an entry bar on the left, stages narrowing to
the right, an arrow out; and the Pipeline page with the vertical funnel
circled and a horizontal one drawn across the top).** "Can we change the
funnel to a horizontal layout, as shown in the image I provided at the
top of the page? Slim and nice-looking as a visual dashboard centered on
the page and doesn't consume too much real estate on the page. I would
like the funnel to show the number of opportunities that entered the
funnel on the Left, demonstrating the total number of actual
opportunities in the pipeline. We also need to update the number of
opportunities at each stage of the funnel as they move through the
funnel. As we develop the opportunity and add dollar value to the
opportunity, we need the funnel update itself to show the total value of
the pipeline on the left and the value of the opportunities in the
pipeline at each stage, and finally the value of what was submitted to
give us a ratio between start and actual delivery; then once we win, we
update the platform and it then also gives us a win ratio between how
many were selected, how many were submitted, and how many were actually
won."

**Decisions (owner, 2026-12-03, asked as choices, the recommended option each time):**
1. **Value — "Full value":** the middle of each opportunity's value
   range as entered, not weighted by PWin (the page's "Pipeline value"
   tile stays weighted).
2. **Selected — "Reached Qualified":** every opportunity that reached
   Qualified and was not decided no-bid.

**Built (PR #577).** Screen changed:
the Pipeline page (`/pipeline`). The vertical funnel with a list beside
each band is replaced by a slim horizontal funnel across the top,
centred (at most 5xl wide, scrolling sideways inside itself on a
phone): **Entered** (count and full value) with an Ice entry bar on the
left; one segment per active stage, Identified to Submitted, in the
stage's colour and narrowing to the right, its name and count now above
and its full value below; **Won** (count and value) after an arrow on
the right. Under it: **Submitted of entered** (the full value that
reached Submitted, submitted, won or lost, against the value entered,
with the percentage) and **Selected : submitted : won** with the share
of submitted won. The stage lists (first five, next-step button, See
all, Canceled pursuit) sit below the funnel, full width. Figures are
never printed on the colour, so they read in both themes. Data kept:
nothing new; `buildFunnelData` adds `value`, `reachedValue`,
`totalValue`, `submittedCount`, `submittedValue`, `selectedCount`,
`wonCount`, `wonValue`; `fullValueOf` (`lib/pipeline-drill.ts`) is the
midpoint `weightedValueOf` already used. Outside services and cost:
none. Replaced: the vertical funnel (BL-PIPE-FUNNEL's drawing; its
counting rules stay).

### BL-PIPELINE-FLOW — from Scout to the Pipeline page, and stage by stage from there
**Priority:** P1  ·  **Effort:** M (two or three PRs)  ·  **Status:** ✅ shipped (PRs #574 to #579, the last merged 2026-12-04): part 1 (PR #575); "Moved to Evaluate" and Canceled pursuit (PR #576); the horizontal funnel (BL-PIPELINE-FUNNEL-H, PR #577); part 2a, every attachment at the top of the opportunity (PR #578); part 2b, the Evaluate work below them in the owner's order (PR #579). Earlier status: 🚧 part 1 shipped (PR #575, merged 2026-12-03); a moved opportunity is marked "Moved to Evaluate" under its new stage, and a Canceled pursuit heading, shipped (PR #576, merged 2026-12-03); the funnel itself is now horizontal (BL-PIPELINE-FUNNEL-H, PR #577); part 2a, every attachment at the top of the opportunity, shipped (PR #578, merged 2026-12-04, session 48); part 2b, the Evaluate work below the attachments in the owner's order, built in PR #579 (session 48), which completes the entry. Recorded in PR #574.

**Decision 5 (owner, 2026-12-03, session 47, in chat with a screenshot of
Pipeline → Evaluate's list):** "When the opportunity is moved from
Pipeline to Evaluate, it lands on the Evaluate page when one can click on
the opportunity as we do today to go in depth in the opportunity."
**Decision 6 (owner, 2026-12-03, session 47), which refines it:** "When
you move an opportunity from Pipeline to Evaluate, the opportunity label
shows 'Moved to Evaluate' but stays listed in the pipeline, as it is
still part of the pipeline"; asked where, as choices: "Shows under the
phase where the opportunity is, as the opportunity moves between phases.
If it is dropped at a later stage, we may have to create another heading
only on the pipeline page 'Canceled Pursuit.'"; and asked whether the
click should open the Evaluate list: "The pipeline page should link to
the opportunity, whatever stage it is in: Evaluate, Decide, Qualified,
Capture, Developed, Submitted, Closed - Won". Built (PR #576): after a
move the person stays on the Pipeline page; the opportunity leads the
list of the stage it is in now, marked **Moved to Evaluate** (Moved to
Qualify, …); every title opens the opportunity; **Canceled pursuit**
under the funnel lists the no-bid pursuits (first five, See all). The
first reading of decision 5, opening Pipeline → Evaluate after the move,
was built and replaced in the same PR before it merged. Asked at the same
time and left unanswered (the owner replied with decision 5 instead):
whether the attachments go on a new Evaluate step of the opportunity or
at the top of its Overview; whether a clicked attachment opens in the
browser (PDFs and pictures) or always downloads (today no attachment can
be opened at all: its name is plain text); and whether files kept only
inside an emailed bid are listed now or later. The owner then summed
it up: "So the process is Scout --> Pipeline --> Evaluate" (2026-12-03).
Part 2 takes the reading
of decision 5 that the opportunity's own page is where one goes in
depth, and says so in its PR.

**Part 2b, built (session 48, PR #579).**
Decision 4's order, on the opportunity's own page under the attachments
(the reading of decision 5 taken in part 2a): **Analyze**, **Capability
matrix**, **Pursuit brief**, **Documents & AI review**, **Questionnaire**,
two to a row on a wide screen (left to right, then down), one column on
a narrow one. Screens changed: the Overview. Analyze shows the latest
Analysis Report's version and date, its PWin and call, the first lines
of its summary, **Open the Analysis Report**, and **Run the analysis**
(again), the same background run as on the Analysis tab (one AI request,
counted as there; the page refreshes when it is done). Capability matrix
shows "N of M answered", how many requirements still need an answer, or
the coverage once all have one, and **Open the capability matrix**; not
built, **Build the capability matrix** (opens the Capability tab and
builds it, one AI request per 40 requirements, as from Evaluate). The
pursuit brief and the document review are the same panels as before,
moved up from the right-hand column. Questionnaire shows how many
clarification questions are drafted and **Open the questionnaire**. The
opportunity details form, the next action, the recompete radar, the PWin
estimate and the customer contacts follow below, as before. The anchor
`#analysis` now lands on the Analyze section. Data kept: nothing new.
Outside services and cost: none beyond the buttons' own AI requests,
unchanged. Replaced: nothing; the empty `#analysis` marker in the
right-hand column is gone (the section carries it). Code:
`opportunities/[id]/EvaluateSections.tsx` (`AnalyzeSection`,
`CapabilityMatrixSection`, `QuestionnaireSection`) and the page's order.

**Part 2a, built (session 48, PR #578).**
Taken as told to the owner in session 47, with no objection: (a) the
attachments go at the top of the opportunity's own page, where one goes
in depth (decision 5); (b) a click opens a PDF or a picture (PNG, JPEG,
GIF, WebP; never SVG) in a new tab and downloads every other file; (c)
files kept only inside an emailed bid (not filed on the opportunity) come
later. Screens changed: the opportunity's Overview opens with an
**Attachments** panel above everything else: each file's name (a link),
then amendment number, "Companion file" for a document stored under a
solicitation, where it came from (SAM.gov, Email, Uploaded), size, date
added, and "Opens in a new tab" or "Downloads"; the first eight, then
**Show N more**; with none, a line saying SAM.gov files arrive once
downloaded and where to add one. Before this, no screen opened or
downloaded a solicitation file at all: names were plain text. Data kept:
nothing new; each open or download writes an audit read,
`opportunity.attachment.read`, with the file's kind, id, name, size and
whether it opened in the browser. A file opens in the browser only when
its name and its first bytes both say PDF or a raster picture; anything
else is sent as plain bytes (`application/octet-stream`, `nosniff`,
`private, no-store`), so nothing a stranger sent is rendered on FORGE's
own address. Another organization, or another opportunity, gets 404;
a file whose bytes are gone, 410. Outside services and cost: the
storage read (R2) only; no AI request. Replaced: nothing. Code:
`lib/opportunity-attachments.ts`,
`app/api/opportunities/[id]/attachments/[kind]/[fileId]/route.ts`,
`opportunities/[id]/OpportunityAttachmentsPanel.tsx`; test
`tests/isolation/opportunity-attachments.test.ts`.

**Part 1, built (session 47, PR #575).**
Screens changed: Scout's **Add to pipeline** (and a pasted eBuy RFQ, a
GSA email whose files were all filed, a SAM.gov search import) now
opens `/pipeline?added=<id>`; the find leaves every Scout list (the
"Recently decided" line became **Recently rejected** and lists
rejected finds only). The Pipeline page keeps the funnel on the left
and, beside each band, lists the stage's first five opportunities in
the window (soonest due first, no date last; the one just added first,
marked **Just added**, and named in a line above the funnel), each with
the next step: **Move to Evaluate**, **Move to Qualify**, **Move to
Capture**, **Move to Develop**, **Mark submitted**; Submitted's
**Record outcome** opens the opportunity (outcomes are recorded there);
**See all N** opens the stage's list when there are more. Data kept:
nothing new; a move is a stage change through `applyOpportunityStage()`
with source `pipeline_move` (timeline note, audit
`opportunity.advance_stage`, rules event), refused when the stage the
page saw is no longer the stored one, so a double click never skips a
stage. Outside services and cost: none; no AI request. Replaced: the
row's "Added to Evaluate · Open · Go to Evaluate" after an add (the
person now lands on the Pipeline page). Code: `lib/pipeline-next.ts`,
`app/pipeline/actions.ts` `movePipelineStageAction`,
`app/pipeline/StageMoveButton.tsx`, `PipelineFunnel.tsx`.

**Ask (owner, 2026-12-03, session FORGE AXI 46, with two annotated
screenshots: Scout's Finds with **Add to pipeline** and **Not for us**
highlighted; the Pipeline page's "Stage funnel" with a box drawn beside
each stage).** "few layout changes are going to be happening along the
way. When on the Scout page, we click on "Add to Pipeline"; I think it
should move to the pipeline page we have dedicated for pipeline, as it
makes it less confusing and people know where anything that is moved to
pipeline is. Keeping the image on the left, we can have the
opportunities on the right as a list, with a button. When I have a
yellow-highlighted box, it has a button, "Move to Evaluate." Once a
person clicks "Move to Evaluate," it should move to the Evaluate tab
where we can have the Analyze, Capability Matrix," (the message ended
there; the rest was asked as choices).

**Decisions (owner, 2026-12-03, asked as choices):**
1. **After Add to pipeline:** "Move to the Pipeline page as I have
   requested; anything that has been added to the pipeline should be
   moved to the Pipeline page and should not be on the Scout Page
   anymore." The click takes the person to the Pipeline page with the new
   opportunity shown at Identified, and an added find no longer appears
   on any Scout list (today it stays, marked added).
2. **Buttons beside the funnel:** "Next step on every stage": Identified
   rows **Move to Evaluate**, Evaluated rows **Move to Qualify**, and so
   on down the funnel, each moving the opportunity to that stage
   (audited, Command Center counts refreshed).
3. **How many per stage:** "First 5, then 'See all'" (See all opens
   that stage's own tab).
4. **The Evaluate tab holds:** "We need to ensure that, on the Evaluate
   page, all document attachments downloaded as part of the opportunity
   or added to it are available at the top of the page, so a person can
   open and review them as needed to compare information and provide
   additional feedback." Below them: Analyze, the capability matrix, the
   pursuit brief, the document review and the questionnaire.

**To build (session 47 reads the code first):** the Scout decide action
and its Finds lists (exclude imported finds; navigate on add); the
Pipeline page (`src/app/(app)/pipeline/page.tsx`: the funnel stays on
the left, the per-stage lists on the right, the move buttons through the
existing stage-change action with its gates and audit); an opportunity's
Evaluate tab (the attachments panel first). Manuals and the platform map
in the same PRs. No migration is expected.

### BL-SCOUT-PORTAL-LOGIN — ForgeAXI signs in to the company's procurement portals
**Priority:** P1  ·  **Effort:** XL (a design, then phases each under 1,500 lines)  ·  **Status:** 📋 planned (owner, 2026-12-03); recorded in PR #571; design written in PR #572 (`docs/design/BL-SCOUT-PORTAL-LOGIN.md`) and **approved by the owner 2026-12-03** (decisions 5 to 8 below); was for the owner's approval before any code. Part of BL-SCOUT-SOURCES.

**Ask (owner, 2026-12-03, session FORGE AXI 44; relayed to session 46
by sessions 44 and 45).** "EVA doesn't have an API, but we do have
usernames and passwords for many of these sites. Can we add
functionality to our ForgeAXI where, under the customer's settings page,
the customer admin has the ability to add different state-level portals,
OSDBU sites, Local Portals, University Portals, or any procurement portal
URLs and their associated username and passwords for these portals, and
ForgeAXI can log in to extract the data?"

**Told the owner in chat (session 44):** feasible. A portal's terms may
forbid automated access even when signed in (eVA's public portal's
robots.txt already says `Disallow: /`). The credentials would be the most
sensitive data FORGE holds: encrypted like the SAM.gov per-company key
(the key id kept outside the database), never shown again, admins only,
every use audited, used only by the reader, never by a person or an AI
chat. Two-step codes, "not a robot" checks and lockouts are never
bypassed. Cost: a headless browser on Browserless (already paid for the
exports) plus AI requests to extract the opportunities, counted against
the customer's AI limits.

**Decisions (owner, 2026-12-03, multiple choice, the recommended option each time):**
1. **Permission — "Customer confirms".** The admin ticks an audited
   confirmation (with their name) that their organization may use
   automated access under that portal's terms. ForgeAXI also refuses a
   portal whose public pages forbid automated reading, unless the admin
   uploads written permission.
2. **Reader — "Built readers + AI".** Hand-built readers for the most-used
   portals (eVA, a few big states, the main OSDBU sites); for any other
   URL an AI-guided browser finds the opportunity list. More AI per read;
   it may need a person to point at the list the first time.
3. **Codes — "Ask a person".** When a portal asks for a one-time code,
   that portal pauses and the admin is alerted in the app; they type the
   code and the read continues. While the portal keeps the sign-in, later
   reads run alone. A "not a robot" check is never bypassed; such a
   portal is marked manual.
4. **Timing — "After access requests".** Designed for the owner's
   approval before any code, after the BL-ACCESS-REQUEST design; BL-STAB-15
   parts 4b to 6 come after it (part 4a, PR #571, was already up when the
   request reached session 46).

**Answered with the approval (owner, 2026-12-03, session FORGE AXI 46):**
5. Which portals: "I thought we were making this part of the admin
   settings where an admin can input credentials and URL for portals that
   can be accessed for pulling opportunity data." Any portal an admin adds
   is read; built readers are a later optimisation only.
6. How many: "This should be based on their plan; each plan should have
   some allowance. The super admin should also be able to edit each plan
   and add additional portals if the customer wants more (for a price
   that we can determine)." A plan quota plus a priced add-on; the
   allowances and price are the owner's to set.
7. Codes: "Any company admin".
8. "Approve".

**The design covers:** the Settings → Portals screen (URL; kind: state /
OSDBU / local / university / other; username and password; the
confirmation; an optional permission upload through `uploadFile()`, never
through a server action); credential storage, rotation and who sees what;
the read schedule and per-portal rate limits; the code prompt and its
expiry; how finds enter Scout (deduplicated with SAM.gov and the other
sources); stopping after one failed sign-in (a password is never
retried) and lockouts; the audit entries (convention 16 for the
confirmation); isolation tests (one company's credentials and finds never
reach another); the cost per read (Browserless minutes, AI requests) and
caps; the manuals; and the phases.

### BL-SCOUT-ALIGN — Scout finds what the company really pursues

📋 planned (owner, 2026-12-02); nothing built, a design first.

- **Asked (owner, 2026-12-02, with a screenshot of two Scout finds,
  the chips "Set-aside you qualify for" and "Your keyword ServiceNow
  is mentioned once, in passing" marked, and the description "SEE
  ATTACHED RFQ AND SOW" highlighted):** "I want to enhance our Scout
  capabilities, as statements like 'set aside you qualify for' or
  'your keyword ServiceNow is mentioned' are not enough to ensure full
  alignment with the company's business. So my first question to you:
  what do you need from the customer to make your search rock-solid
  and ensure every opportunity Scout finds is closely aligned with the
  company's objectives? I know we cannot get to 100% alignment, but
  the closest we can get will be preferred. Secondly, see the green
  highlighted; where are the attachments?"
- **Answered in chat by session 33 (a proposal, NOT approved):** a
  pursuit profile the company fills once and Scout reads: what it
  sells (services, products or both) and what it never bids; contract
  size range; role (prime, subcontractor, either); where it can work
  and whether on site; clearances, certifications and contract
  vehicles held; agencies pursued and avoided; notice types wanted;
  the least time needed to respond; and three to five past wins it
  wants more of. A notice failing a hard limit is kept out; the rest
  shape the fit score and the AI review. BL-SCOUT-WHY's reasons are
  the same facts learned one click at a time, so the two share one
  design.
- **The questionnaire feeds the company model (owner, 2026-12-02,
  session 34):** "I thought we were going to go through a company
  setup questionnaire to build this model with input from the
  customer, in addition to documents from knowledge". So the design
  is one questionnaire whose answers are evidence for Settings →
  Company model (with the Knowledge base), and Scout reads the
  approved model; no separate Scout-only profile. Design first; the
  list of questions is still open owner decision 26.
- **The attachments, read from the code 2026-12-02:** a Scout find
  shows the notice's title (a link to SAM.gov) and its description
  text; Scout neither lists nor reads the attachments. They are
  downloaded and read only after **Add to pipeline** (BL-SCOUT-FILES).
  So a notice whose description is "see attached" is judged on its
  title, code and set-aside alone. Proposed: list the attachments on
  the find, and for the best finds read them before the AI review
  (open owner decision 26, a cost).

### BL-STAB-18 — Scout: a find that was added vanished without a word; Getting started locked with nothing to do
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ built (PR #549)

- **Reported (owner, 2026-12-02, session 34), 1:** "in the Scout
  screen, when I click on an opportunity to 'Add to Pipeline,' it
  disappears from the screen. My question is: where does it go?"
  Session 34 answered from the code that a green strip and "Recently
  decided" show it. **Owner, with three screenshots:** "This is not
  happening. I don't see it anywhere except if I go to the dashboard".
- **Reproduced, not guessed:** in a signed-in browser on a local copy
  with 60 test finds. The strip did render, but at the top of the
  Finds list: adding a find from further down (the list is thousands
  of pixels long) left the strip far above the screen, the row simply
  gone and the next one in its place. After a reload the only trace
  was "Recently decided", collapsed, at the very foot of the page. The
  find did arrive under Pipeline → Evaluate. So the owner was right
  and the first answer described the code, not what a person sees.
- **Built:** a find added or set aside stays in its row, in place,
  reading "Added to Evaluate" with Open and Go to Evaluate (or "Set
  aside" with its reason's group), until the page is reloaded or left;
  the strip at the top is removed (the row replaces it: not two ways
  of saying the same thing); "Recently decided" is above the finds.
  Screen only: no data, no outside service, no AI request.
- **Reported (owner, 2026-12-02), 2, with a screenshot of the Command
  Center's Getting started panel, "Propose a starting setup"
  highlighted:** "What is the purpose of this, as I cannot do anything
  here, what Step 1 needs to be completed". Read from the code: step 1
  read Done on a UEI alone while step 2 was locked for want of a NAICS
  code and said "finish step 1 first". **Built:** step 1 is Done only
  with a UEI and a NAICS code; without codes it says SAM.gov sent none
  and links to Settings; step 2 says the same with the link. Why
  SAM.gov's sync leaves the codes empty is BL-STAB-12b, still open:
  no cause is claimed here.
- **Reported (owner, 2026-12-02), 3, with a screenshot of Settings →
  Company model reading "Drafted 7 capabilities from the evidence.
  Correct anything, then approve." over "No model yet" and a Build
  button:** "Where is the model? ... I don't see anything or any
  clickable link to edit or approve." **Cause, read from the code and
  reproduced:** the page read the stored draft once, when it opened,
  and never again; so a draft just built did not appear until the
  page was reloaded (the draft itself was stored), and a discarded
  draft stayed on screen. **Built:** the draft on screen follows the
  stored one. **Tested:** in a signed-in browser on a local copy,
  the Discard direction, before the fix (the draft stayed) and after
  (it goes, Build returns). **Not tested:** a real Build followed by
  the draft appearing, because the local copy has no AI provider; it
  is the same mechanism. The owner's draft of 7 capabilities should
  already show after a reload of the page.
- **Same message (owner, 2026-12-02):** "I thought we were going to
  go through a company setup questionnaire to build this model with
  input from the customer, in addition to documents from knowledge".
  Not built: today the company model is drafted from the profile, the
  Knowledge base, decided bids and answered capability matrices, and
  asks the customer nothing. Recorded under BL-SCOUT-ALIGN: the
  profile questionnaire the owner asked for there is to feed the
  company model too (one set of questions, one model that Scout, the
  capability matrix and the drafter read), not a second profile
  beside it.
- **Tested:** the Scout part in a signed-in browser on a local copy
  (add from the middle of the list, set aside with a reason, reload),
  screenshot sent to the owner. **Not tested:** on production data;
  the Getting started panel in a browser (typecheck and lint only).
- **How the local sign-in was done, for later sessions:** a user with
  a password hash, a verified email and an active admin membership
  inserted into the local test database, then the real sign-in form;
  the second step is skipped locally because no secret keys are set.

### BL-STAB-19 — Scout's finds as a table: headings over their columns, the notice link under the source, an Issued column, "Fit score"
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ built (PR #551)

- **Asked (owner, 2026-12-02, session 34, with an annotated
  screenshot of the Scout finds: the Source, Due and Fit headings
  drawn back over their columns, the notice links marked to move
  under the source):** "we need to format this as a table and move
  the notice link (pink) under the source section. I want to also add
  a notice issue date heading column, move the due on top of due, move
  Fit on top of Fit, and rename Fit to Fit Score".
- **Cause of the drift, read from the code:** each row and the heading
  line were separate grids with columns sized to their own content, so
  the headings sat wherever their own widths put them.
- **Built:** the heading and every row share fixed column widths (AI
  call, Opportunity, Source, Issued, Due, Fit score, actions); the
  notice link is under the source; **Issued** is the notice's posted
  date (Scout finds and SAM.gov search results; a dash for a pasted
  eBuy RFQ or GSA email, which carry none); "Fit" reads "Fit score".
  The same row is used by every source tab, so all four changed
  together. Below about 1,280 pixels of window the table gives way to
  stacked rows whose figures carry their own labels (before, the
  title column was squeezed at those widths). Screen only: no data
  change, no outside service, no AI request.
- **Tested:** signed-in browser on a local copy with 60 test finds at
  1,280, 1,440 and 1,920 pixels wide (each heading's left edge equals
  its column's, the buttons end at the row's edge, no sideways
  scroll), and at 1,100 pixels (stacked). Screenshots sent. **Not
  tested:** production data; the SAM.gov search, eBuy and GSA tabs in
  a browser (same component; typecheck and lint only).

### BL-PLATFORM-MAP — One document of what the platform does and how it is built
**Priority:** P1  ·  **Effort:** L  ·  **Status:** ✅ written, parts 1 to 3 (PR #550, #552, #554)

- **Asked (owner, 2026-12-02, session 34):** "I am giving you lots of
  things to change; please make sure we have a rule in all our
  sessions to capture all of them in the backlog to ensure we know
  exactly what we developed and what functions the platform has, so
  that if we need to rearchitect it, we have a strong architectural
  document".
- **Found:** the capture rule exists (rule 6; AGENTS.md convention
  13). What is missing is a document of the platform as it is: the
  backlog is a log in the order things happened, the manuals describe
  screens, and `docs/architecture/` holds three narrow papers from
  2026-06.
- **Proposed and approved (owner, 2026-12-02):** "1. Tighten the rule
  - yes. 2. Write the missing document (new backlog item). One
  'platform map': yes. 3. Do it after the Scout work and other changes
  I am asking; can we spin off a sub-session to do 1 and 2".
  1. The rule is tightened in PR #549 (rule 7 here; convention 13).
  2. `docs/PLATFORM_MAP.md`: every function by lifecycle stage; the
     data behind each; the AI features, outside services (SAM.gov,
     Stripe, email, storage) and what they cost; background jobs; how
     companies are kept apart; what is retired or duplicated.
     Documentation only, in a few PRs, written by a separate session
     so the owner's changes are not held up.
- **Part 1, written (PR #550, session 35).** `docs/PLATFORM_MAP.md`,
  read from the code at commit `11fa8637` (2026-12-02), not from this
  backlog or the manuals. It covers: the platform in one page (what it
  is built from, how a request flows, how companies are kept apart,
  the ways in that use no sign-in, files); all 122 database tables by
  area and how each is tied to a company; the 17 scheduled jobs and
  the work queue, with what each calls and whether it uses AI; how AI
  is called, metered and estimated in cost; the outside services and
  the names of the secrets; the checks on a pull request and how a
  database change reaches production. `AGENTS.md` "Where to look"
  points to it.
  - **Found while reading (21 items, listed at the end of the map,
    none acted on):** among them, no security headers are set in the
    code; uploaded files are not virus-scanned; the second sign-in
    step is off whenever `FORGE_SECRET_KEYS` is missing;
    `docs/SECRETS_ROTATION.md` describes a second signing secret no
    code reads; `docs/PRODUCTION_DEPLOY_GATE.md` describes a workflow
    that does not exist. They are for the owner to rank; none is a
    backlog item yet.
- **Part 2, written (PR #552, session 35).** Section 2 of the map,
  read from the code at `712be869`: about 150 functions across the
  eight lifecycle stages (Identify with Scout; Evaluate and Decide;
  solicitations and the compliance matrix; Capture; Plan; Develop
  with the colour-team reviews; Deliver; Measure). For each: what a
  person can do, the screen and the code behind it, the tables
  written, the AI feature and whether it takes an AI request, and the
  audit entry. It opens with three facts that hold everywhere: where
  roles are checked (few places), how the eight stages are worked out
  from the stored ones, and which AI features take a request.
  - **Found while reading (26 more items, 22 to 47 in the map's list,
    none acted on):** among them, almost nothing checks a role (any
    member can delete an opportunity or record a decision); an
    outside reviewer's "Bid" by link moves an opportunity on with no
    decision record; the older "Gate decision" panel sets any stage
    and its reason is not in the audit entry; reading a solicitation
    (15 to 39 AI calls) and several other AI features take no AI
    request; interactive AI drafts, chat turns and section saves leave
    no audit entry; twelve exported actions have no caller, the
    BL-STAB-14 one confirmed among them.
- **Part 3, written (PR #554, sessions 37 and 38).** Sections 2.9 to 2.16
  and section 8 of the map, read from the code at `69205e0f`. The
  functions around the lifecycle: customer relations and market
  intelligence; the knowledge base, the Brain, the company model, next
  actions and the AI checks; notifications; the home page, getting
  started, search, help and the audit log; administration by a
  company's admin, with the API; billing, with every plan switch and
  limit and where each is enforced; the platform staff's screens, with
  what deleting a company removes and leaves; sign-in and a person's
  own security. Section 8 replaces the list at the end of the map: all
  47 earlier items kept under their numbers, 63 added (48 to 110), in
  ten groups by kind.
  - **Found while reading (63 more items, none acted on):** among
    them, deleting a company is one prompt with no reason, removes its
    audit log, and leaves its stored files and its Stripe subscription
    (billing continues); a company's "past due" or "canceled" status
    restricts nothing, and every new company starts on the unlimited
    plan; five of the seven roles have no coded difference; Slack and
    Teams notifications deliver nothing; a rule with a response time
    and email is always marked missed; platform staff with no company
    of their own leave no audit record of platform-wide actions; the
    actions that add a sign-in method accept a session that still owes
    its second step (read, not run); two addresses for signed-out
    people are missing from the public list (read, not run); the
    platform's own promo codes are never redeemed.
  - **Who did what:** session 37 read the code and wrote the text;
    session 38 had three independent readers check sections 2.9 to
    2.16 and section 8 against the code at `c29f6d46`, re-read the
    findings a reader would act on first (deleting a company, the
    second sign-in step, payment status, the starting plan) and
    corrected what was wrong.
  - **What this did not do:** change any code. Every item is a
    statement of what the code does, for the owner and the product
    session to rank; none is a backlog item yet.
  - **To keep it current:** rule 7 above and `AGENTS.md` convention
    13: a PR that changes what the platform does updates the map in
    the same PR.
  - **Held by GitHub (owner, 2026-12-02):** "554 is stuck", "how do
    we force github to run checks". Answered in chat: no checks were
    started anywhere in the repository after 17:32 UTC; closing and
    reopening PR #554 (done by the owner) did not start them; GitHub's
    status page showed an Actions incident, with webhooks and pull
    requests degraded. Nothing to change in the repository; the checks
    run once GitHub recovers.

### BL-CREATE-UPLOAD — upload first, read on request, in the background, and read correctly

**Status:** ✅ complete: part 1 (PR #589) and part 2 (PR #590), merged
2026-12-04. Part 1 (the reading, findings 1 and 2) was built in session
FORGE AXI 53 with no migration; part 2 (plan a to c: the upload list,
Analyze in the background, Ready to check) in session FORGE AXI 54
(migration 0200). The owner renamed its buttons on 2026-12-04 (session
55): Analyze, Review, Move to pipeline (BL-EXTRACT-FIELDS). Part 1's post-merge check is
done: the owner, 2026-12-04, "uploaded the Denver Water RFP, it works".
The owner's follow-on request, every field read from any format, is
BL-EXTRACT-FIELDS.

**Part 2, what the platform now does** (session 54):
- **Screens changed.** Create → Start from a document: an upload is
  stored, not read (the page no longer jumps to "Reading the
  document…"). Below the drop area, **Uploaded documents** lists every
  solicitation of the company that is not on an opportunity and is not
  an amendment (newest 25; Evaluate's "Documents not yet on an
  opportunity" lists up to 50), with its status, uploader and
  date: **Not read yet** → **Analyze / Add to pipeline**; **Reading…**
  (the BL-STAB-15 status line: "you can leave this page"); **Ready to
  check** (or "details read, requirements not") → **Check and add to
  pipeline**, today's check form (`?from=<id>&wait=0`); **Could not be
  read** with the reason → **Re-try** and **Fill in by hand**; and
  **Remove** with an inline confirmation (`deleteSolicitationAction`,
  audited `solicitation.delete`). Several files at once: the base is
  stored unread and the review closes back to the list (amendments and
  companion documents are read as before). The check form for a document
  never read says so instead of waiting forever.
  (`src/app/(app)/pipeline/CreateSection.tsx`, `UploadedDocumentRow.tsx`;
  `UploadSolicitationForm.tsx`, `SolicitationBatchReview.tsx`.)
- **The read.** `startSolicitationReadAction` (audited `ai_job.started`)
  queues a new AI job kind, `solicitation_read` (migration 0200,
  `ALTER TYPE background_job_kind ADD VALUE`), through `startAiJob`: the
  plan and AI limits are checked at the click (feature
  `solicitation_extract`), a second click joins the open job, two runs at
  most, the ribbon and an inbox note (`ai_job_finished`) when it settles,
  linking to the check form. Refused for another company's document, an
  amendment, one already on an opportunity, or one being read. The
  handler (`handleSolicitationRead`, `src/lib/jobs.ts`) is the same read
  as `solicitation_parse`. `createSolicitationFromUploadAction` and
  `fileSolicitationBatchAction` take `read: false` (Create only; an
  amendment is always read); the upload audit says `readLater: true`.
- **Data.** No new table or column; one enum value. **Outside services
  and cost:** unchanged per read (the same AI reading as before); a
  document nobody analyzes now costs nothing.
- **Retired:** the automatic read on Create's upload and the
  `ParseWaiter` jump after it (the waiter stays for a read under way).
- Tests: `tests/isolation/create-upload-analyze.test.ts`.

**Part 1, what the platform now does** (session 53):
- **The sweep reads long requirement lists.** A window's answer may now
  run to 16,000 output tokens and list 300 requirements (was 4,000 and
  150), and a window still cut off is halved and each half halved again
  (quarters; was halves only). `CHUNK_MAX_TOKENS`,
  `REQUIREMENTS_PER_CHUNK` and `MAX_SPLIT_DEPTH` in
  `src/lib/solicitation-extract.ts`. Cost: output is billed only for
  what is written, so a short document costs the same; a window that
  fills its answer costs about $0.24 (Sonnet, $15 per million output
  tokens). Worst case per document 87 AI calls (was 39). The 400-per-
  document cap is unchanged.
- **The details are kept when the requirements are not.**
  `aiExtractSolicitation` returns the front matter with
  `requirementsError` instead of failing; `solicitation-parse.ts` marks
  the solicitation read with that reason in `parse_error`; the coverage
  note says "None of the document's requirements could be read … its
  title, agency and dates were read"; Create's check form says so. A
  companion document (`solicitation-document-parse.ts`) is read for its
  requirements alone and still fails.
- **The form's hints.** On a form filled from a document an empty field
  says "Not found in the document"; on a blank form the hints read
  "e.g. …"; all in italics (`OpportunityForm.tsx`).
- No new data, no new outside service. Tests:
  `tests/isolation/solicitation-provenance.test.ts` (a fixture shaped
  like the Denver Water RFP: front matter plus 400 "must" lines whose
  answer overflows until quartered; the front matter kept when every
  window fails), `tests/ai/extraction-coverage.test.ts`.

**Asked** by the owner in session FORGE AXI 52 on 2026-12-04, with a
screenshot of Create → Start from a document and the file
`506818_Request_for_Proposal.docx` (Denver Water, "ITSM and SPM Migration
and Implementation to ServiceNow"): "when I create this manual
opportunity and upload a document, it automatically starts analysis; I
don't want that. When opportunities are uploaded, I want them listed with
a button next to each one that says 'Analyze/Add to Pipeline'. Also, if
you see the current image, it says 'reading the Document.' If I move away
from the page, I lose it. Our document parsing is completely wrong right
now. It did not do a good job pulling information, see the form and
attached is the document i gave it".

**Decision** (asked what the button does): **"Read, then check
(Recommended)"**: the click reads the document in the background (the
person may leave the page); the row then says "Ready to check"; they
open it, correct the fields and Add to pipeline.

**Findings (session 52, from the code and the document).**
1. **The read failed outright, so nothing was filled.** The form's note
   says "Couldn't read the requirements from any part of the document
   (The AI's answer was cut off at its 4,000-token output limit…)". In
   `src/lib/solicitation-extract.ts` the front matter (title, agency,
   number, dates) is read first, then the requirements sweep; when every
   sweep window fails, the whole extraction returns `ok: false`
   (line ~386) and **the front matter already read is thrown away**.
   This RFP lists several hundred "Must …" requirements, so each window's
   answer exceeds `CHUNK_MAX_TOKENS = 4000` (line 137) and the splits
   fail too. Fix: keep and return the front matter when the sweep fails
   (say the requirements could not be read), and size the windows or the
   output limit so a dense requirements list fits (smaller windows, or a
   higher limit with the cost recorded).
2. **The grey text looked like extracted data.** "Department of the
   Army", "PEO EIS", "W91CRB-26-R-0001", 10M / 50M, 541512, D307 and
   "Fort Belvoir, VA" are the form's placeholder hints
   (`src/app/(app)/opportunities/OpportunityForm.tsx`), not values from
   the document; the owner read them as a wrong parse. Fix: hints that
   cannot be mistaken for answers (for example "e.g. …" in a lighter
   style, or none on a form filled from a document).
3. What the document actually holds, for the test: agency Denver Water;
   title "ITSM and SPM Migration and Implementation to ServiceNow";
   number 506818; issued 2026-11-10; questions due 2026-11-16 2:00 PM;
   proposals due 2026-12-03 2:00 PM; a three-year term; contact Colin
   Flynn, Procurement Specialist. A regression test should parse a fixture
   with this shape (front matter plus a long "Must" list) and expect these
   fields even when the requirements overflow.

**Plan.** (a) Upload stores the file only and adds a row to an
"Uploaded documents" list on Create, with Analyze / Add to pipeline and
Remove; (b) Analyze queues a background job (the BL-STAB-15 jobs and
ribbon), so leaving the page loses nothing; the row shows Reading…, then
Ready to check or the failure; (c) Ready to check opens today's check
form filled with what was read; Add to pipeline files it as today;
(d) the extraction fixes in findings 1 and 2. Manuals, PLATFORM_MAP and
tests in the same PRs; likely two PRs (the flow; the reading).

### BL-EXTRACT-FIELDS — read every form field, from any format

**Status:** ✅ shipped (PR #591, merged 2026-12-04; built in session
FORGE AXI 55; migration 0201, applied automatically at deploy), with the
owner's new labels (Analyze, Review, Move to pipeline). Documents read
before it deployed have no details stored; Re-parse fills them. The
review page itself is BL-REVIEW-PAGE.

**Asked** by the owner in session FORGE AXI 53 on 2026-12-04, right
after "uploaded the Denver Water RFP, it works": "It is not about Denver
water, we will have RFP/RFI/etc. coming in all different formats, so we
need to have an ability to extract maximum information to populate the
fields we have. This is critical, we need this capability working
well".

**Starting point (session 53's reading, to be checked against the
code).** The document's front matter is read for title, agency, office,
solicitation number, type, NAICS, set-aside, due date, the L and M
summaries and key dates only. The opportunity form also has the notice
id, source link, estimated value low/high, release (issue) date, award
date, PSC, contract type, place of performance, incumbent and a scope
description; none of these is read today, so each shows "Not found in
the document".

**Plan (to confirm).** (1) Read every form field the document states,
for federal (SF-33, SF-1449, SAM notices) and state, local and
commercial layouts (RFP, RFI, RFQ, Sources Sought; PDF, Word, Excel),
dates normalised; keep them and fill the form from them. (2) Read the
details from wherever they are (cover letter, Section B / schedule, the
instructions), not only the opening pages, at little extra cost.
(3) A per-field accuracy check: fixtures of different shapes with the
expected value of each field, as a regression test and a per-field
accuracy report; the cost per document recorded.

**Decided** by the owner on 2026-12-04 (session 55), asked whether to
measure the read's accuracy with the live AI: "Yes, use it
(Recommended)".

**As built** (session 55).
- **What is read.** The front-matter read (one AI call per document,
  `readSolicitationFrontMatter` in `src/lib/solicitation-extract.ts`)
  now asks for every field of the opportunity form: besides title,
  agency, office, number, type, NAICS, set-aside and due date, the
  notice id, source link, estimated value low and high, release (issue)
  date, award date, PSC, contract type, place of performance, incumbent
  and a 2 to 4 sentence scope description. Its instructions
  (`OPPORTUNITY_FIELD_RULES` in `src/lib/ai-prompts.ts`, prompt version
  `2026-12-04.1`) cover any issuer and layout (federal SF-33, SF-1449,
  SAM.gov notices; state, local, utility and commercial RFP, RFI, RFQ,
  IFB, Sources Sought) and say what each field is not (a notice id is
  not a solicitation number; an invitation to small businesses is not a
  set-aside; "None" is not an incumbent). The old rule "if the document
  is clearly not a federal solicitation, return mostly empty fields",
  which worked against state and commercial documents, is gone, in the
  scanned-document read too.
- **Cleaning and fill-in, no AI** (`src/lib/solicitation-details.ts`):
  dates to YYYY-MM-DD from any common format; money as the form shows it
  ("$45M"); NAICS, PSC, SAM.gov link and notice id checked by shape, and
  taken from the text when the AI left them empty; release and award
  dates from the key dates; set-aside and contract type mapped onto the
  form's choices ("Total Small Business Set-Aside" → Small Business,
  "IDIQ with FFP task orders" → IDIQ), a set-aside with no choice (a
  state's MWBE goal) kept as written.
- **Long documents.** Past the 90,000 characters read whole, the read
  already took the beginning plus Sections L and M; it now also takes up
  to eight short passages (about 1,500 characters each) that mention
  the place or period of performance, the value, the contract type, the
  incumbent or the award (`detailSnippets`).
- **Data kept.** `solicitation.extracted_details` (jsonb, migration
  0201): the eleven details as read, on every read (text, scanned PDF,
  image).
- **Screens changed.** Create → the review form (`CreateSection`) is
  filled with every field read; "Create opportunity" on a document's
  page puts the same details on the opportunity. The form's set-aside
  and contract-type lists show a value that is not one of their choices
  instead of falling back to "— Select —" (also for older records). The
  form's submit button had a broken style name and looked disabled; it
  is the primary button again. The owner's labels (2026-12-04, session
  55): "Analyze / Add to pipeline" → **Analyze**; "Check and add to
  pipeline" → **Review**; "Ready to check" → **Ready to review**; the
  review form's "Create opportunity" → **Move to pipeline** (a form not
  from a document keeps "Create opportunity").
- **Outside services and cost.** No new call: the same one AI call per
  document (`solicitation_extract`, the standard model), with longer
  instructions (about 650 more input tokens) and, for a long document,
  the passages (about 1,100 more). Measured: 1.3 to 2.7 cents per
  document under 5,000 characters, 4.3 cents for a 124,000-character
  RFP; about 0.1 to 0.4 cents more than before.
- **Accuracy** (`npm run eval:extract-fields`, live, on the six sample
  documents in `tests/fixtures/extract-fields`: a federal SF-33 RFP and
  the same grown to 124,000 characters, a VA SF-1449 RFQ, a SAM.gov
  Sources Sought, a city water utility RFP, a company RFI; 18 fields
  each). Before the new instructions: 99 of 108 (the notice id taken
  for a solicitation number, a set-aside and an incumbent invented, the
  long RFP's incumbent and place of performance missed, scope left
  empty). After: 107 of 108; the one miss is the RFI's "40 North
  American distribution centers" given as a place of performance. The
  samples were written for this work, so the score is a floor check,
  not a promise: real documents the owner uploads are the test.
- **Replaced or retired.** The old front-matter rules and the federal-
  only rule; nothing else.
- **Tests.** `tests/ai/extract-fields.test.ts` (cleaning, fill-in,
  passages, prompt rules, scoring, on the samples);
  `tests/isolation/extract-fields-store.test.ts` (a read keeps the
  details; Create opportunity carries them; another tenant refused);
  `tests/live/extract-fields.live.ts` (the live run, not in `npm test`).

### BL-REVIEW-PAGE — the Information Review and Validation page

**Status:** ✅ shipped (PR #592, merged 2026-12-04; built in session
FORGE AXI 55; no migration).

**Asked** by the owner in session 55 on 2026-12-04, with a screenshot of
Create crossing out "Or fill in by hand": "On this page, there should be
no form. The customer sees the form when they click Review and are
taken to a New page we have to create called 'Information Review and
Validation.' This page shows the fully and correctly populated form
with a button on top that Says 'Move to pipeline.' Should there be any
other functionality on this page? Question for you."

**Decided** the same day: the page also has "Open the original
(Recommended), What was read (Recommended), Already in pipeline warning
(Recommended), Button at the bottom too"; and for an opportunity with no
document, "A link to an empty review page (Recommended)".

**Plan.** (1) A page of its own, "Information Review and Validation",
opened by Review (and by the ribbon and inbox note): the form filled
from the document, Move to pipeline at the top and at the bottom, Back
to uploaded documents. (2) The document's name with a link that opens
the original. (3) What was read: "n of 18 fields read from the
document", the key dates found, the requirements counted and whether
Sections L and M were found; when the requirements could not be read,
it says so with Read again. (4) A warning, with a link, when an
opportunity with the same solicitation number or notice id is already
in the pipeline (moving it anyway allowed). (5) Create shows only the
upload and the uploaded documents, plus "No document? Enter the
opportunity by hand", which opens the same page empty; the pipeline's
New opportunity goes there too.

**As built** (session 55).
- **Screens changed.** A new page, **Information Review and Validation**
  (`/pipeline/review?from=<document>`, `src/app/(app)/pipeline/review/`):
  - **This may already be in the pipeline** (brass, above everything):
    an opportunity in the company with the same solicitation number or
    SAM.gov notice id, linked (up to three); moving anyway is allowed.
  - **What was read**: **Open the original** (the uploaded file, in a new
    tab); "*n* of 18 fields read from the document"; the requirements
    counted and whether Sections L and M were found, or why the
    requirements could not be read; the key dates read. A document not
    read, not readable or with unread requirements has **Analyze** /
    **Read again** (the same background read).
  - **The opportunity**: the form filled from the document, with **Move
    to pipeline** and **Back to uploaded documents** at the top and the
    bottom.
  - While the document is being read, the page waits and fills in when
    it is done ("Don't wait: fill in the rest by hand").
  - With no document (`/pipeline/review`): the empty form, "Enter the
    opportunity by hand", the same buttons.
- **Create** (Pipeline → Identify → Create) shows only Start from a
  document and Uploaded documents, then "No document? Enter the
  opportunity by hand". The "Or fill in by hand" form is gone, and so is
  the form that `?from=` opened there: such links (a ribbon or inbox
  note from before) are sent to the review page. **New opportunity**
  (`/opportunities/new`, and the proposal launcher's hand-off) opens the
  review page empty. Review on Create, Evaluate's "Documents not yet on
  an opportunity", the ribbon and the inbox note open the review page.
- **Data kept.** None new. **Audit:** opening the original records
  `solicitation.file.read` (a new read route,
  `GET /api/solicitations/[id]/file`, tenant-scoped; a PDF or picture
  opens in the browser, anything else downloads). Moving to the
  pipeline audits as before (`opportunity.create`).
- **Outside services.** None new; Read again is the existing
  `solicitation_extract` read.
- **Replaced or retired.** Create's two forms (from a document, and by
  hand); the identify-page `?from=` form.
- **Tests.** `tests/isolation/review-page.test.ts` (the original opens
  and is audited, another tenant refused, the field count);
  `tests/isolation/create-upload-analyze.test.ts` (the read's link is
  the review page).

**Also seen** (owner's screenshot, 2026-12-04): a Denver Water upload
whose requirements could not be read, "The AI's answer was cut off at
its 4,000-token output limit … requirements: expected array, received
undefined". PR #589 raised that limit to 16,000 tokens and halves a
window that still overflows, so this is most likely a read from before
PR #589 deployed; Re-try reads it with the new limits. To confirm after
BL-REVIEW-PAGE, with the 15 failed background jobs the owner saw.

### BL-PIPELINE-COLUMNS — Source, Customer, Issue date and Close date on the stage lists

**Status:** ✅ shipped (PR #593, merged 2026-12-04; built in session
FORGE AXI 56, no migration). Decided 2026-12-04 (session
FORGE AXI 55), after BL-REVIEW-PAGE (owner: "Review page first").

**Asked** by the owner in session 55 on 2026-12-04, with a screenshot of
the pipeline's stage funnel (each stage's first five opportunities)
marked with four columns, Source, Customer, Issue Date and Close Date:
"Another Change on this Page: 1. Source is where we got it from- if it
came from Scout, then we put where Scout found it (SAM.gov, or other
portal name with link to that portal). it it was manually created then
we have teh name of the person who" (cut off); asked whether that means
the name of the person who created it: "yes you understood what i
meant".

**Plan.** Each row of the stage lists gets labelled columns: **Source**
(the Scout portal's name linked to the notice, "Uploaded document", or
the name of the person who entered it by hand: `opportunity.source`,
`source_url`, `created_by_user_id`, all kept today); **Customer** (the
agency, as now); **Issue date** (the release date; often empty before
PR #591); **Close date** (the response due date, today's "due …").

**As built.**
- **Screens changed.** The Pipeline page (`/pipeline`), the lists under
  the funnel (each stage's first five and Canceled pursuit): a label row
  (Opportunity, Source, Customer, Issue date, Close date) and each row in
  the same grid from a tablet up, the button last; on a phone each value
  is stacked with its own label. **Source**: SAM.gov linked to the notice
  (the kept link, else `https://sam.gov/opp/<notice id>/view`); a portal
  (portal email, state, local, commercial, GWAC) named by its link's host
  ("bidnetdirect.com"), else by its kind; GSA eBuy, GSA email and
  USAspending recompete by name, linked when a link is kept; "Uploaded
  document"; for one entered by hand, the creator's name (else their
  email, else "Entered by hand"). Links open in a new tab and only
  http(s) links are ever rendered (`normalizeSourceUrl`). **Customer**:
  the agency. **Issue date**: `release_date`. **Close date**:
  `response_due_date` (it replaces "due …"). A dash where one is empty.
- **Not changed.** **See all N** still opens the opportunities list
  (`/opportunities?stage=…`), which keeps its own columns.
- **Data kept.** None new. The page's one query now also reads
  `source`, `source_url`, `notice_id`, `release_date` and the creator's
  `user.name` / `user.email` (a left join on `created_by_user_id`).
- **Audit.** None (a read of the tenant's own list, as before).
- **Outside services and cost.** None; no AI.
- **Replaced.** The row's agency and "due …" text.
- **Tests.** `tests/ai/pipeline-next.test.ts` (`pipelineSource`: SAM.gov
  by link or notice id, a portal by host, kinds by name, an upload, the
  creator's name, a non-http link never linked).

### BL-TRIAL-SAME-REPLY — the trial form answers every address the same

**Status:** ✅ shipped (PR #588, merged 2026-12-04; built in session
FORGE AXI 52; no migration).

**Decided** by the owner in session FORGE AXI 50 on 2026-12-04, asked
whether the Request-a-trial form should follow the access form's
same-reply rule: **"Same reply always (Recommended)"**. Before, an
address at an existing customer was told on screen "Your organization
(*name*) is already on ForgeAXI", so anyone could learn who the
customers are by typing addresses.

**As built.**
- **Screens changed.** Request a trial (`/request-trial`): every
  accepted submission shows one thank-you, now worded for both cases
  ("Watch your inbox: we'll email you what happens next…"). The 409
  "already on ForgeAXI" answer is gone.
- **What happens.** `POST /api/trial-request` answers `{ ok: true }` for
  a new company, a repeat and an existing customer alike. For an address
  whose domain an active tenant owns, nothing is queued and
  `submitTrialRequest` emails that address
  (`sendTrialCompanyExistsEmail`): "Your company, *name*, already uses
  ForgeAXI… Ask your company's ForgeAXI admin to invite you, or request
  access", with a **Request access** button to `/request-access`. A new
  limit of 3 submissions a day per address (answered with the same
  success, sending nothing) keeps the form from flooding someone's
  inbox; the 3-an-hour per-IP limit stays.
- **Data kept.** None new; `trial_request` rows as before, none for an
  existing customer's address.
- **Audit.** None (pre-tenant, as before).
- **Outside services.** Resend: one email per such request, at most 3 a
  day per address. No AI.
- **Replaced or retired.** The on-screen "Your organization (*name*) is
  already on ForgeAXI. Ask its admin to invite you." on the trial form.
  The self-service sign-up page (`/api/register`) still says it when
  self-service sign-up is on; not in this item's scope.
- **Tests.** `tests/isolation/trial-same-reply.test.ts` (the same answer
  for a new company and an existing customer, the email to that address
  only, nothing queued, 3 a day per address).

### BL-UPLOAD-CORS — uploads fail on the live site, and the message names a menu that does not exist

**Status:** 🚧 uploads ✅ working on www.forgeaxi.com (owner,
2026-12-04: "upload works", after adding the CORS rule in Cloudflare);
the message corrected, ✅ shipped (PR #587, merged 2026-12-04, session
FORGE AXI 52).

**Reported** by the owner in session FORGE AXI 52 on 2026-12-04, with a
screenshot of Pipeline → Identify → Create → Start from a document, 21
files all failed: "When I am trying to create a new opportunity manually
and add documents, I get errors on all documents when trying to upload:
'The file did not reach storage. Your network or the storage setup
(CORS) may be blocking it; an administrator can check Admin → Jobs →
File storage.' First why are we getting errors? Second, I don't see any
menu item Admin → Jobs → File storage on our menu". Asked which address
and whether uploads had ever worked there, the owner answered
**"www.forgeaxi.com"** and **"Never tried before"**.

**Answered in chat.** The browser sends each file straight to the
Cloudflare R2 bucket on a signed link; the bucket accepts it only from
the sites its CORS rule lists. Every file failing at once on the live
site means the production bucket's rule does not list
`https://www.forgeaxi.com` (likely set up before the move from
www.sysgov.com, or never set). Not confirmed from the repository, which
cannot read Cloudflare. The fix is a Cloudflare setting, no code; the
emergency lever `UPLOAD_TRANSPORT=proxy` sends uploads through the app
with a limit of about 4 MB a file.

**Confirmed and fixed.** The owner ran Check storage on Operations →
Background jobs → File storage: every storage step passed and only
"CORS for https://www.forgeaxi.com" failed ("HTTP 403: this origin is
not in AllowedOrigins"). R2_ACCOUNT_ID is a sensitive Vercel variable,
so the owner read the account ID and bucket from the upload's request
address in the browser's developer tools (`<account>.r2.cloudflarestorage.com/<bucket>/…`),
set the CORS rule in Cloudflare (owner: "done") and confirmed
**"upload works"** (2026-12-04).

**What changed.** The upload failure messages, the settings-status line
and the "file storage isn't set up" refusal named "Admin → Jobs → File
storage"; the menu calls it **Operations → Background jobs**, shown to
platform admins only. They now say "ask your ForgeAXI platform admin to
check Operations → Background jobs → File storage". Manuals updated
(USER_MANUAL's upload troubleshooting, ADMIN_MANUAL's File storage
section). No data, services or costs change; nothing retired.

### BL-OPP-OVERVIEW-LAYOUT — the opportunity's Overview, critical information first

**Status:** ✅ shipped (PR #583 and PR #584, both merged 2026-12-04,
session FORGE AXI 51): the layout (PR #583) and the owner's follow-up,
the pursuit brief, Analyze and the questionnaire side by side under both
columns (PR #584).

**Asked** by the owner in session FORGE AXI 49 on 2026-12-04, with a
marked-up screenshot of an opportunity's Overview (the image stayed in
session 49's container; session 49 described it, and session 50 relayed
it to session 51): "Need changes to this page. Opportunity details: move
it up to where the orange bar is, between the orange lines. Attachments
section moves to where the yellow highlight is, between the yellow
lines. Capability Matrix: Pink goes under the Attachment Section. AI
Pursuit brief moves below Opportunity details. I want the critical
information on top, easily visible to the eye, and then the underlying
information". Session 49's reading: orange, Opportunity details at the
top of the left column (about 60%); yellow, Attachments at the top of
the right column (about 40%); pink, the capability matrix under
Attachments; purple, the pursuit brief under Opportunity details.

**Decision** (owner, 2026-12-04, session 49): "i think you can put next
action also up, arrange the rest with teh critical information on top".
Then "ok, lets see how it looks" (waiting for the screenshot and the PR).
Seeing the screenshot of PR #583 (owner, 2026-12-04, session 51, with the
screenshot marked in purple): "This is good; the only change I will suggest
is that the bottom 3 boxes be AI Pursuit Brief, Analyze, and Questionnaire.
I suggest making them horizontal". Built in PR #584: the three sit side by
side under both columns.

**As built (session FORGE AXI 51):** `src/app/(app)/opportunities/[id]/page.tsx`.
Under the Expired notice and the Reports line, two columns at `xl`
(3fr : 2fr), then a row of three. Left: Opportunity details. Right: Next action, Attachments, Capability matrix,
Probability of win (with the re-compete radar, which shows only when
there is one), Documents & AI review, Contacts. Under both columns, side by
side (owner's second change): AI pursuit brief, Analyze, Questionnaire.
The order of the rest was chosen by how critical each is: the win
probability is a headline figure, so it comes before the document
review and contacts. Below
`xl` the columns become one column ordered Next action, details,
Attachments, brief, Capability matrix, PWin, Analyze, Questionnaire,
Documents & AI review, Contacts (CSS `order` with the column wrappers
set to `display: contents`), so a phone also sees the critical
information first. Screens changed: the opportunity Overview only. No
data, services or costs changed; nothing retired. The Attachments panel
lost its own bottom margin (the column's gap spaces it).

### BL-ACCESS-REQUEST — asking for access, routed to the right admin

**Status:** ✅ complete. Phase 4, partner colleague request links, ✅
shipped (PR #598, merged 2026-12-05, session FORGE AXI 59; migration
0205 applied automatically at deploy): see "Phase 4 as built" below.
With it every phase of the design is built. Phase 3b ✅ shipped (PR #595, merged 2026-12-05,
session FORGE AXI 58; migration 0203 applied automatically at deploy):
see "Phase 3b as built" below. Phase 3a ✅
shipped (PR #594, merged 2026-12-05; migration 0202 applied
automatically at deploy): see "Phase 3a as built" below. Phase 3 is split in two because it is over
1,500 lines: **3a** the Partner role, the deny-by-default gate,
`opportunity_partner_member`, Make partner user and the plan allowance,
with a Partner workspace that lists the shared opportunities; **3b** the
workspace's three parts per opportunity (the partner's own capability
questions to answer, the documents marked "Shared with partners", their
own people) and the tick box on the documents list. Then phase 4.
Phase 2c ✅ shipped (PR #586, merged 2026-12-04,
session FORGE AXI 52; no migration): the jobs cron's
reminder at 3 days, expiry at 14 and the 90-day prune; see "Phase 2c as
built" below.

**Phase 3a: owner's answers (session 57, 2026-12-04).** Asked three
questions before building:

- Should inviting a partner user wait for a platform admin, as any
  outside-domain invitation does? Owner: "Each invitation should be
  approved by the admin of that customer, not platform admin. I assume
  Platform Admin you mean Super Admin. The Super Admin approves the
  initial customer admin and then the customer admin takes over all
  management of the customer instance". Built: no platform hold for a
  partner user; the customer's admin is the approval.
- Should a partner user take a paid seat? Owner: "We should have an
  allowable quota for each package, not a free one. The Super Admin
  should be able to adjust that quota or allow for a free allowance".
  Built: a partner-user allowance on each plan (`partnerUsersIncluded`,
  0 = none), not team seats, which a super admin sets per customer.
- Who may make a partner user? Owner: "Admins only (Recommended)", then:
  "Although it is Admins only (Recommended), but the company user
  submits a request by inviting a partner user, the partner user doesnt
  get teh invite until teh admin approves it". Built: anyone on the team
  can ask; it waits for an admin, and nothing reaches the partner first.
- Asked next what each plan includes; the owner sent the message above
  instead, so the recommended starting values were used and can be
  changed on the plan screen: Bronze 5, Silver 15, Gold 50 (as the team
  seats), Platinum 100, Custom 0 until a super admin sets it.
  **Open:** the owner may want other numbers (Open owner decisions, 30).

**Phase 3a as built** (PR #594):

- **Role and gates.** `role` gains `partner` (migration 0202).
  `requireAuth()` refuses it (recorded as `auth_denied`,
  `partner_user`) and sends the person to `/partner-work`; since
  `requireCurrentOrg`, `requireOrgMember` and `requireOrgAdmin` start
  there, every existing screen, action and API route is closed to
  partner users. New gates in `src/lib/auth-helpers.ts`:
  `requirePartnerUser()` and `requirePartnerOpportunity(id)` (an active
  grant in the session's environment, read on every call, so a removal
  closes at once; a refusal is recorded as `no_partner_grant`).
- **Data.** `opportunity_partner_member` (environment, opportunity, the
  partner on it, email, name, user, status requested / active /
  rejected / revoked, who asked, who granted and when, the rejection
  reason, who removed it and when; one live row per person per
  opportunity). A grant is matched by email, so it holds from the
  invitation to the first sign-in. Plan quotas gain
  `partnerUsersIncluded` (0 = none): Bronze 5, Silver 15, Gold 50,
  Platinum 100, Custom 0. Partner memberships no longer count as seats.
- **Screens.** The opportunity's Partners tab: under each partner,
  beside today's Invite link, its partner users ("Partner user",
  "invited", or "Asked by … · waiting for an admin") and **Make partner
  user** (admins) or **Ask for a partner user** (others); admins
  Approve, Reject (a reason, required, sent to the teammate who asked)
  and Remove access. A new person gets an invitation with the Partner
  role (the link to copy is shown too); a person who already has a
  ForgeAXI sign-in gets the membership, and the customer's environment
  appears in their list; their own environment learns nothing. The
  **Partner workspace** (`/partner-work`, outside the app shell):
  the shared opportunities with title, agency, solicitation number,
  due date and the partner's name, plus Switch environment and Sign
  out. The Users page shows a partner user's role as "Partner" (no role
  picker; Remove takes all their access away), and a role change is
  refused for a partner user. Super admin: the tenant page's **Partner
  users** control (in use, the plan's number, a number for this
  customer with a required note, Use the plan's); the plan editor's
  "Partner users (0 = none)"; Billing and the public pricing page show
  the plan's number.
- **Audit.** `partner_user.request`, `.grant`, `.approve`, `.reject`
  (with the reason, convention 16), `.revoke`;
  `admin.partner_allowance.update` (old and new values and the note);
  `auth_denied` with `partner_user` / `no_partner_grant`.
- **Outside services and cost.** None new. The invitation is the
  existing invite email through Resend (one per new partner user); the
  admins' and the asker's notices are in-app only. No AI.
- **Replaced or retired.** Nothing. Today's quick-answer links stay
  (decision 7).
- **Tests.** `tests/isolation/partner-user.test.ts`: refusal at
  `requireCurrentOrg` and its audit; a sweep that calls every exported
  server action under the app as a partner user (none succeeds, apart
  from three that touch no company data, listed with reasons); grants,
  revoke, another tenant refused; a teammate's request, approval and
  rejection with its reason; the allowance, the super admin's number
  and partner users not counted as seats.

**Phase 4 as built** (PR #598, design
§7.4, §8, §9; owner's decision 6, "Link from a teammate", 2026-12-03,
and session 57's "Finish partner users (Recommended)", 2026-12-05). One
PR, under 1,500 lines, so not split.

- **Screens.** The Partner workspace's opportunity page
  (`/partner-work/[opportunityId]`): the people section's line "To add a
  colleague, ask your contact at …" is replaced by **Invite a colleague**
  (`InviteColleague.tsx`), which makes a link, shows it once with **Copy
  link**, and says how many of the 10 unused links are open. A new public
  page, `/request-access/partner/[token]`, names the customer, the
  opportunity, the partner company and who sent the link, with the
  Request access form (name, email, job title, note; a personal mailbox
  accepted, a throwaway one refused) or the reason the link no longer
  works. The Users page's **Requests** tab marks a partner request
  "Partner: *company*, for *opportunity*, asked via *person*'s link" and
  its Approve asks for no role (always Partner, that opportunity only).
- **Data.** Migration 0205 adds to `access_request`: `opportunity_id`,
  `partner_id` (set null if the partner is taken off the opportunity),
  `link_by_user_id`, `link_token_hash` (sha-256, unique),
  `link_expires_at`, `link_used_at`; status `link` (unused) and `via`
  `partner_link`. A link is a row in the customer's environment from the
  start; the colleague's form fills it (single use) and it goes on as a
  request: confirmation, then the customer's admins. Approve writes an
  `opportunity_partner_member` grant (asked by the link's maker) and a
  Partner membership or invitation, as Make partner user does
  (`grantColleagueRequest` in `lib/partner-users.ts`).
- **Rules.** One use, 14 days, at most 10 unused per opportunity per
  partner user. Refused, at the link, at confirmation (the colleague is
  emailed why) and at Approve (the admin is told, and rejects with a
  reason), when the opportunity is won, lost or no bid, the partner was
  removed, or the maker lost their grant. "Already a member" means
  already a partner user on that opportunity. The company form's limits
  and bot checks apply (5 an hour per network, 3 a day per address); the
  partner-user allowance applies on approve; a team member's address is
  refused. The jobs cron closes unused links after 14 days (no email).
- **Audit.** `access_request.link_created` (the partner user, the
  opportunity, the partner company); `access_request.routed`,
  `.approved` (role `partner`, the opportunity) and `.rejected` (the
  reason) with `via: partner_link`; `partner_user.approve`.
- **Outside services and cost.** Resend only, as a company request: the
  confirmation, one email per admin, the reminder, the decision. The
  confirmation, "not approved", "already have access" and "expired"
  emails name the customer instead of "your company". No AI, no new
  service.
- **Replaced.** "To add a colleague, ask your contact at …" on the
  Partner workspace. Nothing removed: Make partner user and the one-time
  partner links are unchanged.
- **Tests.** `tests/isolation/partner-colleague-link.test.ts` (the link,
  its fingerprint, the limit of 10, the gate; the page; one use; routing
  to the customer only, never the other tenant; approve grants the
  Partner role for that opportunity; the other tenant's admin refused;
  refusals for a closed opportunity, a removed partner, a maker without
  access; expiry by the sweep); `tests/ai/access-request-logic.test.ts`
  (the refusal rules, the public mailbox for a link).

**Phase 3b as built** (PR #595, design
§7.2):

- **Screens.** The Partner workspace's list now links each opportunity
  to its own page, `/partner-work/[opportunityId]` (gated by
  `requirePartnerOpportunity`; the grant, not the address, names the
  partner company). The page shows the opportunity's title, agency,
  solicitation number and due date ("Shared with you by *customer*, as
  *partner*"), then three parts: **Capability matrix**, the partner's
  own questions with Yes / Partial % / No, evidence and certifications,
  Save draft and Submit answers (the same form as the emailed link,
  without the expiry); **Shared documents**, the files ticked "Shared
  with partners" (a PDF or picture opens in a new tab, others download);
  **Your people on this opportunity**, the partner company's active
  partner users, with "To add a colleague, ask your contact at
  *customer*" until phase 4. On the customer's side, each file in the
  opportunity's **Attachments** panel has a **Shared with partners**
  tick box (off by default; anyone on the team can tick it).
- **A design refinement.** The design put the flag on companion
  documents (`solicitation_document`) only. The Attachments panel also
  lists the solicitation files themselves (the RFP, its amendments), and
  a partner needs those most, so the flag is on both tables.
- **Data.** Migration 0203: `shared_with_partners boolean default
  false` on `solicitation_document` and on `solicitation`. Nothing
  already filed becomes visible.
- **Code.** `src/lib/partner-invite-store.ts`: the link's load and save
  now call `loadPartnerMatrixForPartner` and
  `savePartnerAnswersForPartner`, shared with the workspace (scoped by
  organization, opportunity and partner; never the customer's answers
  or another partner's). `src/lib/opportunity-attachments.ts`:
  `sharedOnly` on the list and the read, and `setAttachmentShared`.
  `src/lib/partner-workspace.ts`: the page header, the partner's people,
  and who is told of a submit (the admin who granted the partner user).
  `requirePartnerOpportunity` also returns the grant's id. New routes:
  the page, its action `savePartnerWorkAnswersAction`, and
  `/api/partner-work/[opportunityId]/files/[kind]/[fileId]` (a file not
  ticked, or not on that opportunity, is a 404).
- **Audit.** `partner.opportunity.view` and `partner.file.read`
  (recordRead, with the partner company); `opportunity.partner.answers.save`
  / `.submit` with the partner user as actor;
  `opportunity.attachment.share` / `.unshare`. The granting admin gets
  the existing "answered the capability matrix" inbox line on a submit.
- **Outside services and cost.** None. Partner users get no AI.
- **Replaced or retired.** Nothing; the emailed link works as before.
- **Tests.** `tests/isolation/partner-workspace.test.ts`: own questions
  only (neither the customer's answers nor another partner's), the save
  written to the grant's company, audited, the admin told; no grant,
  revoked, or another tenant's opportunity refused; only ticked files
  listed and opened, another tenant's and unticked files 404, each open
  and each tick audited, unticking closes at once; "your people" lists
  the company's own active partner users only. The phase 3a sweep
  covers the new tick-box action. Phase 2b part 2 ✅ shipped (PR #585,
merged 2026-12-04, session FORGE AXI 52; no migration): held requests
for the platform admins, the tenant page's domain check and "Request
access to my company" in the signed-in account menu; see "Phase 2b part
2 as built" below.
Phase 2b part 1 ✅ shipped (PR #582, merged 2026-12-04; migration 0199 applied automatically at deploy): the admins' side (the Users page's
Requests tab, Approve with a role, Reject with a reason, the admins'
inbox item and email, 30 a day per environment, and the "No account?
Request access" links), built in PR #582
(session FORGE AXI 51, 2026-12-04): see "Phase 2b part 1 as built"
below. Phase 2a, company
access requests (the `access_request` table, the Request access form,
the confirmation link and the routing), ✅ shipped (PR #581, merged
2026-12-04, session FORGE AXI 50; migration 0198 applied automatically
at deploy): see "Phase 2a as built" below. Phase 1, one environment per session,
✅ shipped (PR #580, merged 2026-12-04, session FORGE AXI 49; migration
0197 applied on production, owner 2026-12-04: "database in sync"): see "Phase 1 as built" below. Earlier: 📋 design
written and merged (PR #570, merged 2026-12-03,
session FORGE AXI 45): `docs/design/BL-ACCESS-REQUEST.md`. The merge is
not an approval. Asked in session FORGE AXI 46 (2026-12-03) whether to
approve it as written, with changes, or not yet, the owner answered
**"Approve with changes"**. Asked the changes as choices (owner,
2026-12-03: "i thought we had a process to ask questions"), the owner
answered: switching environments, **"Sign in again"**; a rejection's
reason, **"Always shown"**; partner users and AI, **"No AI at first"**;
the order of phases, **"As designed"**; and then **"Approved with
these"**. The design (§5.2, §6.4, §11 decisions 9 to 13) is updated in
PR #572. **Approved 2026-12-03**; phase 1 (one environment per session)
is next. Asked by the owner 2026-12-03
(session FORGE AXI 44):

> "I have a question: currently, users are added by invitation only.
> What if additional company users want access and submit a request
> online, or a partner has additional users who request access? How
> are we handling that?
>
> My suggestion: when a request is submitted by company users that is
> aligned to a specific email domain, the customer admin for that
> domain should be able to approve or reject access.
>
> For partners added by a customer to participate in a specific
> opportunity, the same logic applies: based on the requesting email
> domain, the request should go to the customer's admin associated
> with that domain.
>
> We may have a scenario where a partner may be associated with
> multiple customers, or a customer may also be a partner with other
> customers on the platform; we should be able to offer a choice when
> requesting access to which environment they are requesting access to
> so that the request can be routed to the appropriate customer admin.
> This will create some security challenges to ensure profile that may
> be associated with multiple environments is fully secured to ensure
> there is no spillage between the different customer environments.
> Even though a person is working in multiple environments, each should
> be treated as a unique ID that has no access to other."

Then (2026-12-03): "please make sure everything is documented in the
backlog as we have a rule in place for that."

- **How it works today (read from the code, answered in chat):**
  - Company people join only by invitation: an admin invites an email,
    and it becomes a membership at sign-in.
  - Each company keeps its own email domains and approved outside
    domains (BL-AUTH-DOMAIN, PR #276). These only *block*: an
    invitation outside them waits for a platform admin.
  - There is no way to ask to join. Public sign-up is off by default
    (`SIGNUP_MODE=invite_only`), and the only public form is the trial
    request for a new workspace.
  - Partners are not users. A partner gets a private link that lasts
    14 days and opens only their answers on one opportunity's
    capability matrix (BL-NAV-LIFECYCLE 3c). A partner cannot add a
    colleague.
  - The data already allows one person in several companies, but there
    is no way to choose or switch. Sign-in picks one active membership
    with no order, so which company a person in two lands in is not
    determined. Found here; the design fixes it.
- **Routing, said in chat:** a company person's request is routed by
  email domain, because the company owns that domain. A partner's
  domain is not the customer's, so a partner's request is routed by the
  environment (customer) and the opportunity the person chooses.
- **Decisions (owner, 2026-12-03, multiple choice, the recommended
  option each time):**
  1. **Who approves a company request:** "Company admin". Every admin
     of the company that owns the domain gets the request in the inbox
     and on the Users page, and approves it with a role or rejects it
     with a reason, audited. Platform staff are not involved.
  2. **A person in two environments:** "One sign-in, one at a time".
     One email and password, with the two-step sign-in. After sign-in
     the person picks an environment, and that session sees only that
     one. Switching starts a fresh session; nothing carries across (no
     search, notifications, recent items or AI memory). Each
     environment has its own role and audit trail, and one company's
     admin cannot see the person's work for another.
  3. **A partner's extra people:** "Limited partner users". Partner
     people become sign-ins in the customer's environment with a new
     "partner" role. They see only the opportunities they are invited
     to and only the partner parts (not pricing, internal notes or
     other partners). Colleagues request access by choosing the
     customer and the opportunity; the customer's admin approves.
     Access is audited and revocable per person.
  4. **When:** "Design next". The design is written after PR #569
     merges, ahead of BL-STAB-15 parts 4 to 6.
- **The design must cover:**
  - the request form (signed out and signed in);
  - routing by domain, or by chosen environment and opportunity;
  - what a requester learns, so the form does not reveal which
    companies or opportunities exist;
  - rate limits and spam;
  - the admin's approve/reject screen and its audit (convention 16:
    the reason is kept);
  - the environment picker and the session pinned to one organization;
  - what a switch clears;
  - the partner role's limits, opportunity by opportunity;
  - today's partner links, and how they move over;
  - isolation tests proving no read crosses environments;
  - the manuals;
  - cost (emails through Resend; no AI).
- **More decisions (owner, 2026-12-03, session 45, multiple choice,
  the recommended option each time):**
  5. **What the public form says:** "Same reply always". Whatever
     address is typed, the screen says "Check your email … if your
     company uses ForgeAXI, its admin will get your request", so
     nobody learns which companies are customers.
  6. **How a partner's colleague asks:** "Link from a teammate". A
     partner user or the customer's team sends a request link for one
     opportunity; the customer's admin approves; nothing can be
     browsed.
  7. **Today's partner links:** "Keep both". Links stay for quick,
     one-time answers; partner users are for ongoing work; a linked
     contact becomes a partner user in one click.
  8. **Unanswered requests:** "Remind, then expire". One reminder to
     the admins after 3 days; closed after 14 and the person told to
     ask again.
- **The design** (`docs/design/BL-ACCESS-REQUEST.md`): a public
  Request access page with email confirmation before any lookup;
  routing by domain to the one environment that owns it (none, or a
  public mailbox: told to ask for an invitation; two owners: held for
  the platform admins, and a second owner of a domain refused from
  then on); rate limits per IP, per address and per environment; a
  Requests tab on the Users page with approve (role, ITAR attestation)
  and reject (reason kept and audited, shared only if the admin ticks
  the box); a picker after sign-in with the environment pinned in the
  session; the token refresh no longer choosing a membership;
  `requireOrgMember` / `requireOrgAdmin` limited to the session's
  environment; Switch environment as a fresh session; a Partner role
  refused by every existing screen, with its own Partner workspace and
  grants per opportunity; isolation tests; Resend emails only, no AI.
  Four phases, each one PR: (1) one environment per session, (2)
  company requests, (3) partner users, (4) partner colleague requests.
- **Nothing built yet.**


**Phase 2c as built (session FORGE AXI 52, 2026-12-04; design §5.4, decision 8):**

- **Screens changed.** None new. Admins see a second inbox item,
  "Reminder: access request from *name*", on top of the inbox 3 days
  after a request arrived if nobody decided; an expired request leaves
  the Requests tab.
- **What happens.** The jobs cron (`/api/cron/jobs`, every 15 minutes)
  calls `sweepAccessRequests` (`src/lib/access-request-admin.ts`) before
  the job run, each tick: (1) releases requests that waited for a new
  day's allowance in every environment that has some (before, only an
  admin opening the Users page released them); (2) expires open requests
  14 days after they reached the admins (`status = 'expired'`,
  `decided_at`), emails the person "Your request expired. You can ask
  again." (`sendAccessRequestExpiredEmail`, linking to the form) and
  audits it; (3) reminds once, 3 days after: `reminded_at` is set by one
  conditional update, then each active admin gets a new inbox item and
  one email (no decision buttons); (4) deletes unconfirmed and unrouted
  requests (no environment) older than 90 days. At most 100 of each per
  tick; every write keys on the request id, its status and its
  environment, so two ticks cannot double-send.
- **Data kept.** `access_request.reminded_at` (the column existed since
  migration 0198), `status` expired, `decided_at`; `notification` rows
  of kind `access_request` for reminders. Deleted: old unconfirmed and
  unrouted rows. Held, rejected, approved and expired rows are kept.
- **Audit.** `access_request.expired` (request id, requester, days) in
  the environment, actor "system". Reminders are not audited (no
  decision); the inbox items record them.
- **Outside services.** Resend: one reminder email per admin per
  request, one expiry email per expired request; no AI. A few small
  queries per cron tick.
- **Replaced or retired.** Nothing. The 90-day prune of rows with no
  environment is done here rather than by the audit-retention sweep the
  design named, since these rows are not audit rows.
- **Tests.** `tests/isolation/access-request-sweep.test.ts` (reminder
  once at 3 days with a new inbox item, expiry with email and audit and
  a fresh request allowed after, release of waiting requests, the prune
  deletes only old unconfirmed and unrouted rows).

**Phase 2b part 2 as built (session FORGE AXI 52, 2026-12-04; design §4.2, §4.3, §5.3):**

- **Screens changed.** Platform admin → Organizations gains **Held
  access requests** under Cross-domain approvals, shown while any
  request is held: each with name, email, job title, note, the date
  asked and the active environments that list the domain (links to
  their tenant pages), and two buttons, **Route again** and **Close**.
  The tenant detail page's domain editor now refuses to save an owned
  domain that another active environment already lists ("Already owned
  by another active environment: *domain* (*name*)…"); a domain the
  tenant already lists keeps saving, so a shared domain can be fixed
  from either side, and a disabled environment's domains do not count.
  The signed-in header's account menu gains **Request access to my
  company** for a person whose verified address's domain is listed by
  an active environment they are not a member of; one click asks, and a
  small panel shows the confirmation page's sentence (decision 5).
  The Users page's Requests tab labels such a request "Asked while
  signed in".
- **What happens.** The routing that the confirmation link did is now
  one function, `routeRequest` (`src/lib/access-requests.ts`), used by
  the confirmation link, the signed-in menu item and Route again. The
  menu item (`requestCompanyAccessAction`,
  `src/app/(app)/account-access-actions.ts`) writes a request with
  `via = 'signed_in'` and routes it at once, with no confirmation email.
  Its limits: 5 an hour per network and the address's 3 a day, shared
  with the public form. Route again runs the routing for a held
  request; while two active environments still list the domain it
  refuses and says so, and the request stays held; otherwise it reaches
  the one owner's admins (or closes as unrouted, already a member,
  duplicate or recently rejected, with the same emails as the
  confirmation link). Close ends it as `unrouted` and sends the "could
  not match" email.
- **Data kept.** No new table or column. `access_request.via` gains the
  value `signed_in`; a held request moves to `open` (with
  `organization_id`) or `unrouted`.
- **Audit.** Route again and Close: `access_request.held_rerouted` /
  `access_request.held_closed` (request id, outcome, superadmin,
  platform level) in the platform admin's own environment, as the trial
  request decisions are. A request routed after a hold also writes
  `access_request.routed` in the environment, with `afterHold: true`;
  one asked while signed in writes it with `via: signed_in`.
- **Outside services.** Resend, only for the outcome emails above; no
  AI. The menu check is two small queries on each signed-in page load.
- **Replaced or retired.** Nothing; `confirmAccessRequest`'s routing
  moved into `routeRequest` unchanged.
- **Tests.** `tests/isolation/access-request-held.test.ts` (held, Route
  again refused then routed, Close, the domain check, the menu item and
  when it is hidden).

**Phase 2b part 1 as built (session FORGE AXI 51, 2026-12-04; design §4.4, §5.1 to §5.3; decision 10):**

- **Screens changed.** Users (`/users`) gains two tabs, **Team** (the
  page as before) and **Requests (N)** (`/users?tab=requests`), for the
  environment's admins: each open request with name, job title, email,
  note, how it came (the Request access form), when it reached the
  admins and when it expires (14 days later); "N more waiting" when the
  daily allowance is used up. **Approve** opens a role picker (the
  invite form's seven roles) and, in an ITAR environment, the invite
  form's US-person attestation; **Reject** opens a required reason (up
  to 500 characters; the screen says the person reads it). Sign-in
  gains "No account? Request access"; sign-up's "Invitation required"
  notice gains the same link.
- **What happens.** A confirmed request that routes to one environment
  is `open` with `routed_at` empty; `releaseWaitingRequests`
  (`src/lib/access-request-admin.ts`) sets `routed_at` for up to 30 a
  day per environment (UTC day), oldest first, and sends each active
  admin an inbox item (new notification kind `access_request`,
  migration 0199) and one email naming the requester with "Review in
  ForgeAXI" and no decision buttons. It runs at confirmation and each
  time an admin opens the Users page, so yesterday's waiting requests
  arrive next day. The first decision wins: one conditional update
  (`status = 'open'` and routed) claims the request; the second admin
  sees "Already decided by *name*". Approve: someone with a ForgeAXI
  sign-in gets an active membership at once (seat limit checked) and
  the new email "You now have access to *environment*"; anyone else gets
  the normal invitation through the invite path (`inviteUserAction`:
  `allowlist` row, invite email, `user.invite` audit); if that fails
  the claim is undone. A person whose membership here is turned off is
  refused ("turn them back on in the Members list"). Reject: the
  reason is stored in `decision_reason` and emailed with
  `sendAccessRequestRejectedEmail`, always.
- **Data kept.** `access_request.routed_at`, `status` (approved,
  rejected), `decided_at`, `decided_by_user_id`, `decision_reason`;
  `notification` rows of kind `access_request`; on approve a
  `membership` or an `allowlist` row (job title as the member's title).
- **Audit.** `access_request.approved` (request id, requester, role,
  ITAR flag and attestation, approving admin, membership or invitation,
  email sent) and `access_request.rejected` (request id, requester,
  **the reason**, admin; convention 16), in the environment.
- **Outside services.** Resend: one email per admin per request, and
  one to the person per decision; no AI.
- **Replaced or retired.** Nothing. Phase 2a's confirmation no longer
  sets `routed_at` itself; the release step does.
- **Tests.** `tests/isolation/access-request-decide.test.ts` (inbox and
  email to every admin, 30 a day, invite path, membership path, ITAR
  attestation, reason required and emailed, first decision wins,
  another environment cannot decide).

**Phase 2a as built (session FORGE AXI 50, 2026-12-04; design §4.1, §4.3, §4.4):**

- **Screens.** A new public page, **Request access** (`/request-access`):
  work email, name, job title (optional), a note to the admin (optional,
  500 characters), with the trial form's honeypot and fill-time check.
  After any accepted submission it shows one sentence, whatever the
  address (decision 5). The email's link opens **Confirm your request**
  (`/request-access/confirm`), where a button confirms the address (a
  button, not the link, so a mail scanner opening links cannot confirm);
  it then shows one sentence for every outcome. **Not linked from the
  sign-in or sign-up page yet:** the link arrives with phase 2b, when the
  admins can see requests, so nobody's request waits unseen.
- **What it does.** Submitting writes an `unconfirmed` request with no
  environment and emails the link (one use, 24 hours; only its sha-256
  is stored, through `issueToken`); nothing is looked up, so the answer
  and its timing are the same for every address. Confirming routes the
  request by the address's domain to every active environment that lists
  it (not the first, as `findHomeOrganization` does): exactly one makes it
  `open` there and audits `access_request.routed`; none makes it
  `unrouted` and emails "We could not match your address…"; more than one
  makes it `held` (logged; the platform admins' screen comes in 2b); an
  active member is emailed "You already have access" with a sign-in link;
  a second open request to the same environment closes as `duplicate`;
  a repeat within 30 days of a rejection there closes as `refused_recent`,
  emails the admin's reason and audits
  `access_request.closed_recent_rejection`.
- **Settled while building (say if wrong).** A personal or throwaway
  mailbox (Gmail, Outlook, Mailinator…) is refused on the form itself,
  rather than after confirmation as the design's table had it: it is
  known from the address alone, so saying so reveals no company, and it
  saves the person a pointless email. The per-environment cap of 30 new
  requests a day (design §4.4) is about what reaches the admins, so it
  ships with the admins' notifications in 2b.
- **Noticed, not changed.** The older Request-a-trial form answers an
  address whose domain a company already owns with "Your organization
  (*name*) is already on ForgeAXI", which tells anyone typing an address
  which companies use ForgeAXI; decision 5 rules that out for access
  requests. The owner chose "Same reply always" for it too (2026-12-04,
  session 50): BL-TRIAL-SAME-REPLY, after phase 2b.
- **Data kept.** `access_request` (migration 0198): email and domain,
  name, job title, note, status, how it came (`form`), the environment
  once routed, the IP, when confirmed, routed, reminded and decided, by
  whom and the reason. One open request per address per environment
  (unique index). Token purpose `access-request` in `verification_token`.
- **Limits.** 5 requests an hour per IP and 3 a day per address, both
  refusing when the limiter is down (`failClosed`); an address over its
  limit gets the same reply and no email. Confirmation: 20 tries an hour
  per IP.
- **Outside services and cost.** Resend only: the confirmation, then at
  most one outcome email. No AI.
- **Replaced.** Nothing.
- **Code.** `src/lib/access-request-logic.ts`, `src/lib/access-requests.ts`,
  `src/lib/email.ts` (four emails), `src/lib/tokens.ts`,
  `src/app/api/access-request/` (both routes),
  `src/app/(auth)/request-access/`, `src/auth.config.ts` (public paths),
  `.isolation-allow.json` (the two pre-tenant functions). Tests:
  `tests/ai/access-request-logic.test.ts`,
  `tests/isolation/access-requests.test.ts`.

**Phase 1 as built (session FORGE AXI 49, 2026-12-04; design §6):**

- **Screens.** A new page, **Choose an environment** (`/choose-environment`):
  after the password and the second step, a person who belongs to more
  than one environment sees one card each (its name and their role
  there), the one chosen last marked "Last used". Nothing of any
  environment loads behind it; until a choice is made the person can
  reach only the picker, sign-out and their own security page. A person
  with one environment goes straight in, as before. The account menu
  shows **Switch environment** to a person with more than one: it signs
  them out, the sign-in page says "Sign in again to choose another
  environment", and after the password and the second step the picker
  opens (decision 9). The chosen environment opens with a full page
  load; any other tab of the same browser still showing the old one
  reloads.
- **What changed in sign-in.** The session token carries one environment,
  set once (at sign-in for one, by the picker for more) and never by
  the token refresh. The refresh used to take the first active
  membership it found, so a person in two environments could land in
  either; now it checks the person is still an active member of the
  environment in the token, refreshes the role from that membership,
  and ends the session when they are not (removed, disabled, or the
  environment disabled). `requireOrgMember` / `requireOrgAdmin` accept
  only the session's environment: the fallback that looked up another
  membership is removed, and a call for another environment is refused
  and audited (`auth_denied`, reason `other_environment`). Super-admins
  and impersonation are unchanged.
- **Data kept.** `user.last_organization_id` (migration 0197), only for the
  "Last used" mark; it never selects an environment.
- **Audit.** `session.environment_selected` in the chosen environment, with
  the person's role there; the environment they came from is left out.
- **Outside services and cost.** None.
- **Replaced.** The old refresh's "first membership wins" choice, and the
  cross-membership fallback in `requireOrgMember` / `requireOrgAdmin`.
- **Code.** `src/lib/session-environment.ts`, `src/auth.ts` (the token
  refresh), `src/auth.config.ts` and `src/lib/session-policy.ts` (the
  edge gate), `src/lib/auth-helpers.ts`,
  `src/app/(auth)/choose-environment/`, `src/components/auth/UserMenu.tsx`
  and `EnvironmentGuard.tsx`. Test:
  `tests/isolation/one-environment-per-session.test.ts`.
- **Checked one by one (design §6.3).** Notifications already filter by
  the session's environment and API tokens are issued per environment;
  the password and the second step stay the person's own.

### BL-SCOUT-REJECTED — "Reject", and a Rejected tab on Scout

**Status:** ✅ shipped (PR #567, merged 2026-12-03). Built (PR #567). Asked by the owner 2026-12-03,
with an annotated screenshot of Scout's Skipped list, the "Not for us"
reasons open, "Set aside" and the filter tabs highlighted:

> "What is this? When I select it, what am I supposed to do? What does
> set aside mean? Shouldn't we have a save button to move this
> opportunity out of the queue? We should also add another section
> under the pink highlight labeled REJECTED."

- **Answered in chat (session FORGE AXI 43):** the panel is "Not for
  us"; "Set aside" already was the save button (it stores the reasons,
  takes the find off the list, and Scout learns from it), but its name
  did not say so, and afterwards the find showed only in the collapsed
  "Recently decided" line, which keeps the last 20 decisions, added and
  rejected together.
- **Decisions (owner, 2026-12-03, multiple choice):** the button reads
  **"Reject (Recommended)"** (other choices were "Save and remove" and
  keeping "Set aside"); the Rejected tab offers **"Add or put back
  (Recommended)"** (other choices: add only; view only).
- **Built.** *Screens:* Pipeline → Identify → Scout: the reasons panel's
  button reads **Reject**; a **Rejected (N)** tab after Weak fit lists
  every rejected find, newest first (the newest 200; the count is all
  of them), each row opening to "Rejected by *name* on *date* · the
  reasons: the note", with **Add to pipeline** and **Put back**; a row
  acted on stays in place saying what happened. The row's done state,
  the Recently decided badge and its tally say "rejected" instead of
  "set aside"; the column head reads "Add or reject" ("Add or put back"
  on Rejected); the page's intro says what Reject does. *Data:* none new;
  rejected finds are `scout_candidate` rows with status `dismissed`. Put
  back sets status `new` and clears the reason, note, grade and who
  decided, so the rejection stops counting toward Scout's learning,
  its suggestions and its track record; a put-back find is then like any
  waiting find (a later run removes it if it no longer fits). Add from
  Rejected is the usual import. *Audit:* `scout.candidate.restore` (the
  withdrawn reasons, the note and who had rejected it, convention 16);
  `scout.candidate.import` gains `fromRejected` and the reasons it
  overrode. *Outside services and cost:* none. *Replaced:* the word "Set
  aside" for a Scout decision (the small-business set-aside wording is
  unchanged). *Seen in a browser* locally with seeded data (AI in stub
  mode). Tests: `tests/isolation/scout.test.ts`.

### BL-SCOUT-WHY — "Not for us" asks why, and Scout learns from it

✅ part 1 built (PR #548, several reasons PR #549); part 2, the
suggestions after repeats and the leave-out settings, built (PR #555). Asked by the owner 2026-12-02; first recorded by session 33
from two notes sent by session 32, then confirmed by the owner to
session 33 (below).

- **Part 1, built (PR #548). Design note.**
  - **On screen:** **Not for us** opens the reasons under the find;
    one reason is required, a note of up to 200 characters is optional
    ("Other" needs one), then **Set aside**; **Cancel** leaves the find
    waiting. The reason and note show under **Recently decided**.
    The one button is on every Scout find; finds on the other source
    tabs (SAM.gov search, a pasted RFQ) have no "Not for us" and are
    unchanged. There is still no undo of a set-aside.
  - **Three groups** (one list, `src/lib/scout-reasons.ts`): *Not a
    fit* (the nine proposed reasons); *A good fit, but not now* (no
    bandwidth: too much workload; not enough time to respond; other
    pursuits come first); *About this notice only* (already known or a
    duplicate; notice type not useful; other).
  - **Two choices made by session 34 and told to the owner
    2026-12-02, for the owner to change if wrong:** "Not enough time
    to respond" moved from the one-notice group into "a good fit, but
    not now", as session 33 proposed; and "Other pursuits come first
    right now" was added to that group under the owner's "etc.".
  - **Stored:** `scout_candidate.dismiss_reason` and `dismiss_note`
    (migration 0185, additive and idempotent). Audited in
    `scout.candidate.dismiss` with the step, the reason, its group and
    the note (convention 16).
  - **What Scout learns.** The learned fit adjustment weighs a
    set-aside find by its reason: about the work (not our work, a
    product purchase, NAICS) −0.6, as before; agency, size, a missing
    qualification, incumbent −0.3; set-aside, location −0.15 (the
    adjustment compares the text of finds, so a reason that is not
    about the work says little; the same scale as No-Go reasons); "a
    good fit, but not now" +0.2, the same as a find added to the
    pipeline; a one-notice reason is not an example. The nightly AI
    review sees the reason on each dismissed line, a separate list of
    good-fit finds it is told to count as wanted work, and no
    one-notice finds (prompt `opportunity_triage` 2026-12-02.1). The
    grade of Scout's call follows: a good-fit set-aside agrees with a
    Pursue; a one-notice reason grades nothing.
  - **Cost:** no new AI requests, no new SAM.gov requests; the nightly
    review's prompt grows by a few lines.
  - **Finds set aside before this** have no reason and count exactly
    as they did.
  - **Tested:** unit and database tests (reason required and checked,
    stored, audited, each group's effect on both learning paths and on
    the grade); the picker rendered with sample finds, light and dark,
    screenshots sent to the owner. **Not tested:** on a real Scout
    list behind sign-in; a real nightly AI review.
- **Several reasons at once (owner, 2026-12-02, session 34, with a
  screenshot of the picker on production after PR #548):** "I am only
  allowed to choose one option; this is not helpful. I should be able
  to choose multiple options, as there can be multiple factors, so
  allow multiple options, and it will help us enhance Scout
  capabilities with multiple data points". **Built (PR #549):** tick
  boxes; at least one reason; every reason ticked is stored (keys
  joined by commas in the same column, so no new migration), audited
  (`reasons`, `reasonLabels`), shown under Recently decided and given
  to the nightly AI review. When groups are mixed, told to the owner
  2026-12-02: any "not a fit" reason decides and its strongest reason
  sets the weight; with none, a "good fit, but not now" reason counts
  in favour; only notice reasons teach nothing. Part 2 (suggestions)
  will count each reason of a find. Tested: unit and database tests,
  and a signed-in browser on a local copy (three reasons, stored,
  audited, shown), screenshot sent. Not tested: production data; a
  real nightly AI review.
- **Part 2, design note (session 37, 2026-12-02), put to the owner
  before anything beyond the counting is built (open decision 29).**
  - **The counting (PR #555):** `src/lib/scout-suggest.ts`, pure,
    tested in `tests/ai/scout-suggest.test.ts`. Each reason of a find counts: "NAICS code is
    not really ours" counts towards the find's code, "Agency or
    customer we do not pursue" towards its agency (as SAM.gov names
    it, department and sub-agency), "Set-aside we do not qualify for"
    towards its set-aside (an unrestricted notice counts nothing). A
    value is suggested when its finds were set aside for that reason
    **5 times or more** (the owner's answer; 3 was proposed), and more often than finds with the same
    value were added to the pipeline in the same period (so an agency
    the company also pursues is not suggested). Finds set aside before
    reasons existed, and finds decided before a learning reset, are
    not counted. A suggestion the admin declines comes back only after
    5 more repeats. The count also says where the value sits today:
    on Scout's own codes, on the company's codes, among the focus
    agencies, a set-aside the company profile says it qualifies for,
    one FORGE already knows it does not, or in no setting at all.
  - **What we found:** most repeats have no setting to change today.
    A code Scout found through a keyword is on no list; an agency that
    is not a focus agency is on no list; Scout already ranks a
    set-aside the company does not qualify for lower, but keeps it.
  - **Proposed on screen:** on Identify → Scout, for company admins
    only, a short "Scout suggests" strip above the finds. Each
    suggestion is one sentence ("You set aside 3 finds from DEPT OF
    THE ARMY as an agency you do not pursue"), the finds it counted
    (linked), one button for the change and **No thanks**. Nothing
    changes until an admin clicks; others see nothing. The button
    does: a code on Scout's own list → remove it (one SAM.gov search
    fewer each night); any other code → add it to a new **Leave out
    these NAICS codes** list on Scout (the company's codes in Settings
    → Company are not touched, because the win probability and other
    screens read them); an agency → add it to a new **Leave out these
    agencies** list (a focus agency is removed from focus first); a
    set-aside FORGE knows the company does not qualify for → switch on
    a new **Leave out set-asides we do not qualify for**; a set-aside
    the company profile says it qualifies for → no button, a link to
    Settings → Company to check the tick. The leave-out lists show in
    Scout's settings, where an admin can take an entry off again.
  - **Audited:** accepting is `scout.suggestion.accept` (the
    suggestion, the count, the finds, the setting before and after);
    No thanks is `scout.suggestion.decline`. Nothing is typed, so
    convention 16 has nothing to record; if the owner wants a reason
    asked on No thanks, it goes in the audit entry.
  - **Stored (if the owner chooses the leave-out lists):** on
    `scout_profile`, `excluded_naics` and `excluded_agencies` (text
    lists), `skip_ineligible_set_asides` (on/off) and
    `suggestions_declined` (what was declined and at what count): one
    migration, additive and idempotent (`ADD COLUMN IF NOT EXISTS`
    with defaults), safe on the production database the previews
    use. Without the lists, only `suggestions_declined`.
  - **Cost:** plain counting over finds already stored: no AI request,
    no SAM.gov request (leaving a code out of the search saves one).
  - **Replaces nothing.** The learned fit adjustment and the nightly AI
    review keep reading the reasons as in part 1.
  - **Answered (owner, 2026-12-02, session 37), to "which do you
    want?" and "how many repeats?":** "Add leave-out lists
    (Recommended)" and "5 times".
  - **Built (PR #555), as designed above with 5 repeats.**
    - **Screens:** Pipeline → Identify → Scout. A "Scout suggests"
      strip under the search bar, for org admins only; a third row in
      the search bar: **Leave out NAICS codes**, **Leave out
      agencies**, **Leave out set-asides we do not qualify for**,
      saved with **Save as nightly scout**. A suggestion whose
      set-aside the company profile says it holds links to Settings.
    - **Data:** migration 0186, four columns on `scout_profile`
      (`excluded_naics`, `excluded_agencies`,
      `skip_ineligible_set_asides`, `suggestions_declined`), additive
      and idempotent.
    - **What the run does:** a code on the list is not searched; a
      SAM.gov notice whose code, agency or ineligible set-aside
      (switch on) matches is not kept, and the run's note counts them.
      Watchlisted awards and portal emails are not filtered; finds
      already waiting are not removed (nothing is deleted).
    - **Outside services and cost:** none new. No AI request; SAM.gov
      requests unchanged or fewer (a left-out code is not searched).
    - **Replaced or retired:** nothing. "Other agencies: Leave them
      out" (focus agencies only) stays; the agency leave-out list is
      its opposite, for a few agencies.
    - **Tested:** unit tests (counting, wording, the leave-out rule)
      and database tests (a suggestion for one organization only;
      accept moves the agency to the leave-out list and off focus,
      audited; decline stores the count and is audited; a key not due
      changes nothing). Seen in a signed-in browser on a local copy
      with sample finds (see the PR). **Not tested:** a real SAM.gov
      search with leave-out settings (no SAM.gov access here);
      production data.
- **Asked in passing (owner, 2026-12-02, session 34):** "in the Scout
  screen, when I click on an opportunity to 'Add to Pipeline,' it
  disappears from the screen. My question is: where does it go?"
  Answered in chat from the code: it becomes an opportunity under
  Pipeline → Evaluate; the Scout list shows only finds still waiting;
  a strip above the finds links to it until the page is reloaded, and
  "Recently decided" below lists it with a link. Nothing changed. If
  the owner finds this unclear on screen, a lasting "Added" view is a
  small follow-up.

- **Asked (owner, 2026-12-02, with a screenshot of Scout → Best
  first):** "In our Scout screen, we have two options: 1. Add to
  Pipeline 2. Not for Us. If a person selects Not for Us, we should ask
  for the reason and maybe provide options so we can enhance the
  platform's search capabilities based on customer preferences. So
  compile a list of feedback options our platform AI and Scout will
  need from the customer when they select #2 to enhance search
  capabilities and improve what is captured. What do you think?"
- **Proposed to the owner by session 32:** on "Not for us", one click
  on a reason, with an optional one-line note.
  - Reasons that teach Scout: not the kind of work we do; a product or
    licence purchase, not services; NAICS code is not really ours;
    set-aside we do not qualify for; agency or customer we do not
    pursue; too large or too small for us; location or on-site
    requirement; needs a clearance, certification or contract vehicle
    we lack; incumbent too strong.
  - Reasons about this one notice only, which must not teach Scout:
    not enough time to respond; already known to us or a duplicate;
    notice type not useful (an award notice, a cancellation); other,
    with a short note.
  - The reason goes into the audit entry (convention 16) and into the
    nightly AI review as examples (a prompt change). The same reason
    three times for the same code, agency or set-aside makes Scout
    suggest a settings change.
- **Answered (owner, 2026-12-02, to session 32):** "1- required, 2
  suggest, 3 list". Certain: a reason is **required**; Scout
  **suggests** a settings change and never applies one by itself.
  Session 32's reading, told to the owner: "3 list" means the proposed
  list, unchanged.
- **Confirmed by the owner in session 33 (2026-12-02), with an
  addition:** "Yes, list as relayed, with other options, such as lack
  of bandwidth, workload, etc., that tell us that this was an
  opportunity that was aligned, but there were other factors that
  played a role in selecting Not for us; similar opportunities can be
  of interest in the future." So a third group of reasons: **a good
  fit, but not now** (no bandwidth or too much workload; and what
  else belongs here is for the design to propose, such as the
  response time being too short, which moves here from the
  one-notice group if the owner agrees). A find set aside for such a
  reason must count **for** similar finds, not against them: it is
  not a negative example in the nightly AI review or in the fit
  score. **Approved to build**, a design note first in the PR.
- **Read from the code by session 32 (a search, not a full read):** a
  dismissed find is stored with the status "dismissed" and used as a
  learning example; no reason is stored today. So the build needs a
  place for the reason and the note (a migration, additive and
  idempotent) and a prompt version bump. To check before designing:
  whether finds from other sources on the same page share the button.

### BL-SCOUT-PORTALS — Enterprise portals as Scout sources
**Priority:** P1  ·  **Effort:** L  ·  **Status:** 🟡 the email route shipped as BL-SCOUT-INBOX (PR #460 to #462); the connectors to aggregators proposed below are dropped (owner, 2026-12-01: "they are competitors, not providers or partners"); ForgeAXI's own readers are BL-SCOUT-SOURCES

**Owner, 2026-11-06:** first state portals, primes' supplier portals and
commercial aggregators. **Research (2026-11-06; from search results of
the cited pages, not the pages themselves — confirm before building):**
- **State portals** (CA Cal eProcure, NY Contract Reporter, TX ESBD, FL
  MFMP, PA eMarketplace, IL BidBuy, OH OhioBuys, NJ NJSTART, MA
  COMMBUYS, MI SIGMA, VA eVA, MD eMMA): no official API or feed for open
  solicitations found; most send email alerts to registered vendors.
  Multi-state platforms (Bonfire/Euna, OpenGov, Periscope, BidNet,
  Jaggaer, Ivalua) offer no vendor API. Terms of use on automated
  retrieval are unconfirmed, so no scraping.
- **Primes** (Lockheed Martin, Leidos, SAIC, Booz Allen, GDIT, Northrop
  Grumman, RTX, CACI, ManTech, Peraton): registration portals; work
  reaches suppliers by invitation or email; no public feed. SBA SUBNet
  has a public dataset, but new postings are paused while SBA rebuilds it.
- **Aggregators:** HigherGov has a documented REST API with saved-search
  pulls (`search_id`) covering federal and all 50 states (API access
  with a subscription per its docs; a README says invite-only, so
  confirm); GovWin IQ has a paid Webservices API add-on (customer client
  ID and secret); GovTribe a paid API add-on; GovSpend a saved-search API
  (auth and terms unknown).

**Proposed first connectors:** (1) HigherGov with the customer's API key
and saved searches, after HigherGov confirms third-party SaaS use;
(2) an inbound FORGE address per company to forward portal and prime
alert emails to, parsed per sender (extends the GSA email path, covers
states and primes without scraping); (3) GovWin IQ for customers with the
Webservices add-on; (4) GovTribe or GovSpend for customers with API
access. **To decide:** which first, and whether to approach the vendors.

---

### BL-SCOUT-INBOX — Portals mail FORGE directly
**Priority:** P0  ·  **Effort:** L  ·  **Status:** 🔄 phase 1 (PR #460), phase 2 (PR #461) and the Exchange mailbox (PR #462) shipped; ⏳ phase 3 (the company's own domain) and phase 4 (dedicated portal readers) not started

**Owner, 2026-11-06:** "I don't want a forwarding address; I want the
portal to ingest emails directly from the source … a unique Forge domain
email address that is created for a client, or the client can use their
own verified domain email address that is routed to Forge … without any
human in the middle forwarding them, parse them, and create
opportunities". **Decisions:** each bid read from an email becomes a
Scout find (AI-reviewed, added with a click), not an opportunity
directly; mail is received in **FORGE's Exchange (Microsoft 365) shared
mailbox**, read through Microsoft Graph (owner, 2026-11-06: "remove any
postmark configurations … and move to exchange instead"; phase 1 first
shipped on Postmark's inbound webhook, replaced in phase 2b).

**Phases (one PR each):**
1. **Receive (PR #460).** `inbound_address` and `inbound_email`
   (drizzle/0147). Settings → Integrations → **Bid email address**: an
   admin creates the company's address on FORGE's inbound domain
   (`<company>-<4 random>@INBOUND_EMAIL_DOMAIN`). The Postmark inbound
   webhook (removed in 2b) `/api/webhooks/postmark-inbound` (basic credentials
   `INBOUND_WEBHOOK_SECRET`, constant-time; 401 wrong, refuses with none)
   routes each email to the company by its recipient address (a `+tag`
   is ignored), stores the raw payload in the company's storage (counted
   in the storage meter), records the email once per MessageID with SPF
   and DKIM (`authenticated` when either passed), a 4,000-character text
   preview, its links, its attachments' names and a first reading of its
   kind (bid alert, account, other; `classifyInbound`, pure), and audits
   `inbound_email.receive`. Mail for an unknown address is dropped with
   200. The **Bid inbox** on Scout → Enterprise portals lists the latest
   50 for org admins (account emails carry sign-up links).
2. **Read the bids (PR #461).** Receiving queues a durable job
   (`inbound_email_parse`, drizzle/0148) for every email but an account
   one. `readInboundEmail` holds an unverified sender (an admin's **Read
   the bids** in the Bid inbox reads it, or an account email, or retries
   a failed one); gates the AI like the scout's review (`aiAutoDraft`,
   `aiRequestsPerMonth`, refunded on failure); reads the email with the
   `inbound_bids` prompt (kind and every bid: title, agency, number, due
   date, link, NAICS, set-aside, summary; the email named untrusted) or,
   in stub mode, one bid from the subject (`stubBids`); cleans the bids
   (`cleanBids`: 25 at most, real links and dates only); and makes each a
   Scout find (source `portal_email`, linked to its email by
   `inbound_email_id`, notice id `email:<id>:<n>` so a second reading adds
   nothing, scored by `scoutFit`), skipping a solicitation number already
   a find or in the pipeline. The nightly review takes the finds with the
   rest. Adding a portal find to the pipeline files the email's
   attachments (10 at most, storage limit) as solicitations on the new
   opportunity, each parsed; the opportunity gets no notice id. Audit
   `inbound_email.read`.
2b. **Exchange instead of Postmark (PR #462).** The Postmark webhook and
   its settings are gone. `src/lib/inbound-graph.ts` reads FORGE's shared
   mailbox (`INBOUND_MAILBOX`) through Microsoft Graph with an app-only
   token (`MS_GRAPH_TENANT_ID`, `MS_GRAPH_CLIENT_ID`,
   `MS_GRAPH_CLIENT_SECRET`; `Mail.ReadWrite`, restricted to the mailbox
   by an application access policy): the cron route
   `/api/cron/inbound-mail` (every two minutes, `CRON_SECRET`) lists the
   Inbox's unread messages with their headers (Exchange's
   Authentication-Results carry SPF and DKIM), downloads each one's file
   attachments (20 MB, ten; inline skipped), files it
   (`receiveInboundMessage`) and marks it read; a message FORGE fails to
   file stays unread for the next run. Mail reaches the mailbox through an
   Exchange mail-flow rule that redirects everything for
   `INBOUND_EMAIL_DOMAIN` (an Internal relay accepted domain); the company
   is found from the envelope headers Exchange keeps, or plus addressing
   on the mailbox (`companyLocalPart`). The message is stored as FORGE's
   own JSON (`inboundMessageSchema`) with each attachment its own object
   (no request-size limit any more); the storage meter counts both.
   Provider `exchange` (drizzle/0149 sets the default). ADMIN_MANUAL §3.7
   is the Microsoft 365 setup for `forgeaxi.com`.
3. **The company's own domain:** a verified domain (DNS TXT) with its MX
   pointed at FORGE's inbound, or a server-side rule.
4. **Dedicated readers** for the portals the owner names, from real alert
   samples.

---

### BL-SCOUT-GWAC — GWACs as a Scout source
**Priority:** P2  ·  **Effort:** L  ·  **Status:** ⏳ not started (queued by the owner, 2026-11-03); the owner's decisions are open (which vehicles first, API or email, how a company records the vehicles it holds)

**Owner, 2026-11-03:** GWACs go on the backlog; the Scout page does not
list them until they are built. **Ask (FORGE II, footnote 3):** Scout
brings in opportunities from "current and future GWACs business users
may have", alongside SAM.gov, GSA eBuy, GSA email and enterprise
portals. **To decide before building:** which vehicles first (GSA MAS
through eBuy is partly covered by the eBuy paste; OASIS+, Alliant 2/3,
SEWP, Polaris, CIO-SP each have their own ordering portal and access
rules); whether a vehicle's task-order notices can be read through an
API or only by forwarded email (in which case the GSA-email paste is
the bridge); and how a company records which vehicles it holds, so the
scout only looks where it may bid. Lands as a source in the Bring-in
picker on the Scout tab (`src/lib/identify-sources.ts`).

---

### BL-SCOUT-FILES — Add to pipeline brings the notice's documents
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ merged (#468); follow-up ✅ merged (#475)

**Follow-up (owner, 2026-11-07):** "I am still not able to upload
multiple documents" under Evaluate. The opportunity's **Add a document
to this opportunity** reused the new-solicitation form, which takes the
first file only (one file becomes one solicitation). On an opportunity
the form now takes every file dropped or picked (`multiple`), files
each in turn through the same queue, and counts them. Creating a
solicitation still takes one file. The "did not reach storage" failure
the owner saw alongside is the storage/CORS check on Admin → Jobs →
File storage, not a code change (admin manual, File storage).

**Owner, 2026-11-07:** "can you also download attachments that are with
the opportunity? So that we have everything ready"; and the Scout's
"Open →" after Add to pipeline never showed. Assessment: the amendment
watch already files a notice's attachments, but only at the next daily
check; the Documents panel showed **Check SAM.gov now** only once a
document existed (it returned early when there were none), and its
**Upload a solicitation** went to Create, making a new opportunity; the
Scout list reloads with waiting finds only, so the decided row (and its
"Open →") disappeared at once.

Delivered (migration 0153: job kind `sam_notice_files`):
- An opportunity created from a SAM.gov notice (Scout's Add to pipeline,
  the SAM.gov search's import) queues `sam_notice_files`, which runs the
  watch's check for it at once (files every attachment, queues each to be
  read); two attempts; a refusal fails the job with its reason.
- **Documents & AI review** always shows the SAM.gov line and **Check
  SAM.gov now** (and refreshes after it); while the download runs it says
  so and refreshes every 5 seconds; a failure or pending retry says why.
  **Add a document to this opportunity** files an upload on this
  opportunity (`createSolicitationFromUploadAction` takes an
  `opportunityId`, checked to be this organization's).
- The Scout keeps what was just added or set aside in a line above the
  finds, with **Open** and **Go to Evaluate**; its help text says where a
  find goes.
- Found on the way: the watch's look-up of a notice by id also fetched
  its description, a second SAM.gov request it never used, on every
  check; `fetchSamNotice(…, { withDescription: false })` skips it.

Tested in `tests/isolation/sam-notice-files.test.ts`; end to end in a
browser.

---

### BL-MFA-ADMIN — Company admins see and reset members' two-step sign-in
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #465)

**Owner, 2026-11-07:** "There should be an option in the admin settings
to enforce MFA"; chosen: two-step sign-in stays required for everyone
(no company can weaken it), and company admins get visibility and a
reset. **Administration → Security** (`/users/security`, also under
People in the Company admin menu): the policy line (red when the
platform switch is off), and every member with the methods they hold or
**Not set up yet** and their recovery codes left
(`companyMemberSecurity`); **Reset second step** with a written reason
(`resetMemberSecondStep`): methods and codes removed, sessions ended,
the member emailed ("Your company's FORGE administrator"),
`user.mfa.reset` audited with `companyAdmin: true`. Never yourself, a
platform administrator, someone who also belongs to another company,
an inactive member or one with nothing set up
(`companyResetBlocker`, pure, tested); the server re-checks membership
of this company. Tested in `tests/ai/company-security-logic.test.ts`
and `tests/isolation/company-security.test.ts`.

---

### BL-MFA-RECOVERY — Nobody, the owner included, is locked out at the second step
**Priority:** P0  ·  **Effort:** M  ·  **Status:** ✅ shipped (#464)

**Owner, 2026-11-07:** after the domain move the owner, the only
superadmin, could not get past the second step: "I need a dynamic
solution, not a hard-coded one that makes it impossible for even a
super admin to get in"; "Super admin should be required to have two
options for fallback … an authentication app and passkey, and give
him/her the choice"; "if I cannot fix it then no one can". Causes: the
passkey relying party came from one configured value (falling back to
the old domain), and a superadmin without a passkey was sent to enrol
one before anything opened, which a broken passkey domain made
impossible even with a working app.

Delivered (migration 0151):
- **Passkeys follow the address in the browser** (`webauthnConfigFor`,
  pure and tested): the request's host when it is one of the site's own
  addresses, else the configured one; each passkey records its domain
  (`user_mfa_factor.rp_id`); the second step offers only passkeys that
  work there and names the others.
- **Superadmins keep a passkey and an authenticator app**
  (`missingMethods`, tested); either passes the step and they choose at
  sign-in; a missing one is asked for after sign-in (a strip on every
  page, Security after the step), never as a condition of getting in.
- **Email me a recovery link** on the second step: single-use, 15
  minutes, three a day, only in a session past the password step,
  stored as a hash; lands on Security; the person and every superadmin
  are emailed; audited.
- **`npm run auth:recover -- <email> "<reason>"`**: the operator's last
  resort against the database, no redeploy, audited.

Tested in `tests/ai/webauthn.test.ts`, `tests/ai/mfa-methods.test.ts`
and `tests/isolation/mfa-recovery.test.ts` (the owner's lockout: a
superadmin whose only passkey was made on www.sysgov.com, signing in on
www.forgeaxi.com), and end to end in a browser.

**Followed by** BL-MFA-ADMIN (Administration → Security).

---

### BL-OPP-SOURCE — Where an opportunity came from, and lighter page titles
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #472)

**Owner, 2026-11-07:** "when you create the opportunity page, we need to
maintain the link to where the opportunity came from, if it is from
SAM.gov, or GSA, or other GWACs or local, state, or commercial portals";
and the page title should fit on one line, lighter. Both answered with
the recommended options: source and link set automatically where FORGE
knows them, editable on every opportunity, shown under the title, existing
SAM.gov opportunities filled in; the lighter one-line title on every page.

- **Migration 0155:** `opportunity.source` (text, default `manual`) and
  `opportunity.source_url`. The vocabulary is in
  `src/lib/opportunity-source.ts` (pure, tested): SAM.gov, GSA eBuy, GSA
  email, GWAC, state, local, commercial or prime portal, portal email (bid
  inbox), USAspending recompete, uploaded document, entered by hand. A
  link is kept only as http(s), without credentials, at most 2,000
  characters, so a `javascript:` or `data:` link is never stored or
  rendered. The migration fills in existing opportunities from what FORGE
  holds: a SAM.gov notice ID (its public page,
  `https://sam.gov/opp/{id}/view`), the Scout find it was added from (a
  portal email's or an expiring award's link), the note an eBuy or GSA
  email paste left (its first link) or a document's; it only touches rows
  still `manual` with no link, so it is safe to run again.
- **Set at every way in:** Scout's Add to pipeline (`scoutSourceFields`),
  the SAM.gov search import, the eBuy and GSA email pastes (the pasted
  text's eBuy or gsa.gov link first), Create from a document and the
  solicitation's Create opportunity (`document`, with the SAM.gov page
  when the document names a notice), and the New opportunity form.
- **Overview:** **Source** and **Source link** on the form; a SAM.gov
  opportunity left without a link takes its notice's page. **Under the
  title:** "Source: SAM.gov · sam.gov ↗", the link opening in a new tab.
  **On every row** (owner, 2026-11-07, "we need the source link at every
  stage"): Evaluate, Capture, the other stage pages and the Opportunities
  list show `SourceLink` beside the agency, "notice ↗" as Scout does.
- **Page titles** (`PageHeader`, every page): one line at any width, 24 to
  28 px at the regular weight instead of 36 to 48 px; a long title ends in
  "…" and shows in full on hover. `docs/DESIGN_SYSTEM.md` §4 rule 6.

Tested in `tests/ai/opportunity-source.test.ts` and
`tests/isolation/opportunity-source-backfill.test.ts` (the migration's
backfill run twice against Postgres).

---

### BL-DOMAIN-FORGEAXI — FORGE's address is forgeaxi.com
**Priority:** P0  ·  **Effort:** S  ·  **Status:** ✅ phase 1 shipped (#464); phase 2 shipped (#467); phase 3 waits on the owner

**Owner, 2026-11-06:** "our domain for Forge is forgeaxi.com, and the
web URL is forgeaxi.com"; the site is https://www.forgeaxi.com. After the move, sign-in broke (owner,
2026-11-07: "my passkey is not working"). Cause: with no
`NEXT_PUBLIC_APP_URL` on Vercel, `appBaseUrl()` fell back to the old
`https://www.sysgov.com` in production, so passkeys were asked for the
old domain (the browser refuses) and email links pointed there.

- **Phase 1 (#464):** the production fallback is
  `https://www.forgeaxi.com` (tested, with the passkey domain it gives);
  the User Manual's sign-in addresses and the Admin Manual's storage
  CORS origins name forgeaxi.com; Admin Manual §7.3 explains why old
  passkeys can't move and how to recover (set the variable, redeploy,
  password plus authenticator or recovery code, add a new passkey).
- **Phase 2 (#467; owner, 2026-11-07: "the email is still coming
  from SYSGOV.com", "the Authenticator app still shows SYSGOV"):** the
  sender and the authenticator name come from the site's address
  (`src/lib/site-domain.ts`, pure, tested): `FORGE <noreply@forgeaxi.com>`
  unless `EMAIL_FROM` says otherwise, and `FORGE (forgeaxi.com)`. Found
  on the way: Resend reports a refused message in `error` rather than
  throwing, and `sendEmail` ignored it, so a refusal (an unverified
  domain) read as sent; it now throws with the reason, logged
  `[email] send refused`, and every caller already handles a failed
  send. Settings → Integrations names the From address and its domain.
- **Phase 3 (waits on the owner):** the contact addresses shown in the
  app (support@ / sales@sysgov.com), once the owner names them.

---

### BL-NAV-LIFECYCLE — The everyday menu is the proposal lifecycle
**Priority:** P1  ·  **Effort:** XL (one PR or more per phase)  ·  **Status:** 🔄 phases 0 to 6 shipped: 0 the menu (PR #449, corrected in PR #452), 1 Identify (PR #453), 2 Evaluate (PR #463 to #469), 3 Capture (PR #470 to #478), 4 Plan (PR #483 to #487), 5 Develop (PR #488 to #502), 6 Deliver (PR #503 to #510); migrations 0150 to 0180 · ⏳ phase 7 Measure, phase 8 the partner portal and phase 9 the stage names not started, and no design document exists for them

**Owner, 2026-11-01 (FORGE II document):** the everyday sidebar
follows the proposal lifecycle, **Identify → Evaluate → Capture → Plan →
Develop → Deliver → Measure**, each stage a page that lists the
opportunities at that stage and carries that stage's work; a chevron on
every opportunity shows where it is; a folding menu gives the page the
room; the rest of the menu is consolidated. The admin workspaces stay as
they are.

**Phase 0 — the frame (#449, corrected in #452).** #449 read the
document wrong: it flattened the stages beside Pipeline, opened each
stage on the Opportunities list with a filter, built no chevron, and
redrew the groups the owner had said to leave alone. #452 replaces
it with the document's structure. **Sidebar:** Opportunity Management
replaces Opportunities with Dashboard and Pipeline; the seven stages
sit under Pipeline and Scout and Create under Identify (the sidebar
gained a third level: an item with children folds with a **+**, and
opens on its own when the page is inside it); Customer Relations,
Platform Intelligence, Operations Management, Administration and Help
are exactly as before, until the owner places them. The menu folds:
one group open at a time, the active page's group always open.
**Stage pages** at `/pipeline/<stage>`, each with the **chevron** on
top (Identify → … → Measure, the current stage lit, every chevron a
link; Pipeline itself has no chevron, by the owner's choice) and the
stage's purpose in the owner's words. Identify holds Scout and Create
as tabs (the Scout page's body, and the New opportunity form; the old
URLs redirect, the proposal launcher's hand-off survives); Evaluate
lists Identified and Evaluated opportunities with a link to the
solicitation documents; Capture lists Qualified; Plan lists Captured;
Develop lists Developed with links to the proposals; Deliver lists
Submitted; Measure lists Closed-Won, Lost and No bid with links to
Reports, Lessons and Loss intelligence. `src/lib/lifecycle.ts` (pure,
tested) holds the stages, their pages and which pipeline stages each
lists; the chevron also sits on every opportunity and proposal, lit
at the stage the pursuit is in. The old Opportunities items that left
the menu are ⌘K shortcuts. The stage behaviours arrive phase by phase
on these pages.

Every requirement in the FORGE II document, with its status and phase:
`docs/FORGE_II_REQUIREMENTS.md`.

**Phases, design reviewed first** (0 to 6 shipped; 7 to 9 to come):
1. **Identify:** on the Identify page's two tabs.
   - **1b — Scout, the one-stop page (#453, with 1a).** The Scout tab keeps the
     nightly finds on top, each with **Add to pipeline** and **Not for
     us** (the old Import and Dismiss, same decision and grading), then
     **Bring in an opportunity** with a source picker (`?source=`):
     SAM.gov search, GSA eBuy and GSA email render inline (the three
     import pages' bodies, now sections; their URLs redirect to the
     picker); enterprise portals and GWACs, which have no importer, open
     the existing source-request form so the demand is counted. SAM.gov
     results gained **Add to pipeline** beside every notice next to the
     bulk **Add N selected to pipeline**; eBuy and GSA email say **Add to
     pipeline** too. `src/lib/identify-sources.ts` (pure, tested) holds
     the sources. The Identify route carries the import pages'
     five-minute budget for their server actions. A sidebar tab link now
     matches when its own query is a subset of the page's, so Scout stays
     lit with a source chosen. Stages are unchanged: a find or an import
     lands where it did (Identified, or the notice type's stage).
   - **1a — Create as one page (#453, with 1b).** New Opportunity and
     New Solicitation on the Create tab. **Start from a document** uses
     the existing upload and parse (`createSolicitationFromUploadAction`,
     a durable parse job) and hands over to
     `/pipeline/identify?tab=create&from=<id>`: while the document is read
     the page waits (`ParseWaiter` refreshes every 4 seconds; **Don't
     wait** opens the form at once), then shows the opportunity form
     pre-filled from the parsed fields. Saving calls
     `createOpportunityAction(input, { solicitationId })`, which checks
     the document is this workspace's and not already linked, links it and
     its amendments, notes the activity, and audits
     `opportunity.create` with `from: document | hand`. **Or fill in by
     hand** is the form as before. `/solicitations/new` redirects to
     Create; the proposal launcher's `afterCreate` hand-off survives.
     `CreateSection` calls the org gate itself. Tested in
     `tests/isolation/create-from-document.test.ts` (linked from birth
     with amendments, a second save refused, another workspace refused,
     by hand audited as such) and end to end.
2. **Evaluate:** design `docs/design/BL-NAV-LIFECYCLE_PHASE2_EVALUATE.md`,
   approved by the owner 2026-11-06 with every recommended answer
   (Solicitations folds into Evaluate; Yes keeps a *proven* tick; GO goes
   to Capture, then Plan; a NO-GO needs a category and the team's own
   words). Three PRs:
   - **2a — the decision and the Evaluate page (#463).** Migration
     0150: `opportunity_decision` (decision `go` / `no_go` / `partner`,
     reason category, reason, PWin and capability coverage at that
     moment, who, when), one row per decision, never overwritten.
     `src/lib/opportunity-decision.ts` (pure, tested) holds the rules:
     GO and PARTNER move the opportunity to Qualified (Capture), NO-GO to
     No bid, which also takes it off the SAM.gov amendment watch; a NO-GO
     needs one of eight categories and at least 20 characters of reason.
     `src/lib/opportunity-decision-store.ts` records it through the one
     stage-change path (`applyOpportunityStage`: activity note, audit,
     the rules engine's event) and audits `opportunity.decision`; lists
     the history; suggests the company's own teaming partners and
     subcontractors, same NAICS first; and gives the Evaluate list each
     row's brief call, matrix and latest decision. **Decision panel** on
     the Evaluation tab replaces the gate panel while the opportunity is
     in Evaluate (and can change the call in Capture, as a new record);
     PARTNER lists the suggestions and **Find more partners**, which
     opens Company search with the opportunity's NAICS. **Evaluate
     page:** one row per opportunity with days left, **Analyze** (until
     2c, the PWin and brief on the overview) or PWin and the brief's
     call, **Capability Matrix** or coverage, and **Decide** or the
     decision; filters Needs analysis, Needs matrix, Ready to decide,
     All; below, the solicitation documents not yet on an opportunity,
     each with **Create opportunity from it**. `/solicitations` redirects
     to Evaluate; a solicitation's page stays as its document page, its
     Back link to its opportunity. Tested in
     `tests/ai/opportunity-decision.test.ts` and
     `tests/isolation/opportunity-decision.test.ts`.
   - **2b-1 — the three answers and the matrix's own page (#466).**
     Each question is answered Yes (with *Proven by past performance*),
     Partial with a percentage (5–95, steps of 5) or No (with *A partner
     could cover it* and an optional partner), or N/A, mapped onto the six
     stored values (`threeAnswerOf` / `storedValueOf`, pure and tested), so
     older answers read the same; the answer gains `percent` (JSON, no
     migration) and coverage counts a Partial's own percentage (older ones
     50%). The questionnaire moves to the opportunity's **Capability** tab
     (`/opportunities/{id}/capability`); the Evaluation tab shows its
     summary (coverage, Yes / Partial / No counts, partner needed); the
     Evaluate list and the next actions open it. Tested in
     `tests/ai/capability-three-answers.test.ts`.
   - **2b-2 — the Matrix Report (#467).** Migration 0152:
     `opportunity_report` (kind `matrix` / `analysis`, version, JSON body,
     who, when; a unique index on opportunity + kind + version, a second
     save at the same moment takes the next number). **Save report** on
     the Capability tab keeps `buildMatrixReport`'s snapshot (pure,
     tested: each requirement with its answer, percentage, evidence and
     partner, coverage, counts, gaps, the partner call), audited
     `opportunity.report.save`. `/report/{id}` shows a saved report
     outside the app's frame, printable (**Print or save as PDF**), with
     its other versions; this organization's only. The Overview's
     **Reports** line shows the latest Matrix Report and the decision.
     Tested in `tests/ai/opportunity-report.test.ts` and
     `tests/isolation/opportunity-report.test.ts`.
   - **2c — Analyze and the Analysis Report (#469).** The
     opportunity's **Analysis** tab (`/opportunities/{id}/analysis`):
     **Run the analysis** (`runAnalysis`) computes the calibrated PWin
     (no AI), reuses or writes the pursuit brief, and makes one AI call,
     `analysis_report` (registered, versioned 2026-11-07.1, "standard";
     `buildAnalysisReportPrompt`, the opportunity's own text fenced as
     data), under the plan's AI switch and monthly quota, refunded when
     the answer can't be read; with no AI provider, `factsOnlyAnalysis`
     writes it from the facts and says so. The PWin and factors come
     from the model, never the AI. Kept with `insertReport` as the next
     `opportunity_report` version (kind `analysis`), printable at
     `/report/{id}` (`AnalysisReportView`), on the Overview's Reports
     line; Evaluate's Analyze opens it and its row shows the report's PWin
     and call. Tested in `tests/ai/analysis-report.test.ts` and
     `tests/isolation/opportunity-analysis.test.ts` (AI mocked: versions,
     one request counted, refund on failure, facts-only mode, tenant
     isolation).
3. **Capture:** design `docs/design/BL-NAV-LIFECYCLE_PHASE3_CAPTURE.md`,
   approved by the owner 2026-11-07 with every recommended answer
   (federal partner sources now, state and local later; partners answer
   through an emailed link with no account, valid 14 days; partners see
   the questions and their own answers only; a PARTNER opportunity may
   move to Plan with "teaming agreement: to do" until phase 8). PRs:
   - **3a-1 — the Capture page, partners, Choose partner and Move to
     Plan (#470).** Migration 0154: `opportunity_partner` (one of the
     organization's companies considered for one of its opportunities:
     source, status `candidate` / `invited` / `answered` / `chosen` /
     `declined`, reason, who chose it and when; unique per opportunity
     and company). `src/lib/capture-logic.ts` (pure, tested) holds the
     rules: Move to Plan needs the opportunity in Capture (Qualified), is
     closed to a NO-GO, and on a PARTNER needs a chosen partner; a GO
     moves at once; the row's next step is *Find partners*, *Choose a
     partner* or *Move to Plan*; the activity note names the partners and
     "Teaming agreement: to do". `src/lib/capture-store.ts` adds,
     chooses, declines, reconsiders and removes partners (audited
     `opportunity.partner.add` / `choose` / `decline` / `reconsider` /
     `remove`; a company and opportunity of another organization are
     refused) and moves to Plan (stage Captured) through the one
     stage-change path. The opportunity's **Partners** tab lists the
     partners with their actions, adds one from the suggested teaming
     partners or from Companies with a reason, links to Company search by
     the opportunity's NAICS, and carries **Move to Plan** or what stands
     in its way. **Pipeline → Capture** lists each Qualified opportunity
     with its decision, days left, partners (candidates and chosen) and
     the next step. Tested in `tests/ai/capture-logic.test.ts` and
     `tests/isolation/capture.test.ts`.
   - **3a-2 — the partner database search (#471).** No migration.
     **Find partners** on the Partners tab (`searchPartners`,
     `src/lib/partner-search.ts`) searches, by the opportunity's NAICS
     code: USAspending (contract awards in the last five years, two pages
     of 100 by value, and the agency's own under the code, through
     `agencyAwardAttempts`; behind `AWARDS_INTEL_ENABLED` like the other
     awards pages), the certification registry (`cert_firm`, current
     certifications only: under the code, and every one held by a UEI
     found elsewhere), one SAM.gov entity search (registered and active,
     ten at most, on the company's or the shared key) and the
     organization's Companies. `src/lib/partner-search-logic.ts` (pure,
     tested) joins them by UEI, leaves the organization's own UEI out,
     filters by state (a firm with no location on record stays) and
     certification, reads the set-aside (`setAsideNeed`, the PWin
     model's wording) and says whether a firm keeps it only when the
     registry can tell, orders by awards at the agency, set-aside kept,
     value, already a teaming partner or subcontractor, and writes each
     firm's facts with their source (the facts 3b's AI must cite). A
     source that is off or fails is named and the others still answer.
     Recorded as a read, `opportunity.partner.search`. **Add**
     (`addPartnerFromSearch`) puts the firm in Companies (imported from
     SAM.gov through `importCompanyFromSam`, now shared with Company
     search; when SAM.gov can't be reached, written from the search's
     facts with `sync_source` `partner_search` and a note to refresh it)
     and on the opportunity's partners with source `search` and its
     first two facts as the reason. Tested in
     `tests/ai/partner-search-logic.test.ts` and
     `tests/isolation/partner-search.test.ts` (USAspending and SAM.gov
     stubbed).
   - **3b — FORGE AI's ranked partner list (#473).** No migration.
     **Rank the best 10 with FORGE AI** on the Partners tab
     (`rankPartners`, `src/lib/partner-rank.ts`) runs the 3a-2 search,
     hands the AI the top 25 firms with their facts numbered, plus the
     capability matrix's No and Partial answers (`capabilityGaps`), and
     keeps its ten picks only where the reason rests on the search.
     `src/lib/partner-rank-logic.ts` (pure, tested): `citableFacts` (a
     firm's facts, its place and whether it keeps the set-aside),
     `buildPartnerRankPrompt` (firm names and facts quoted inside a
     fence; the prompt says the facts don't show which requirement a
     firm covers, so a reason never claims a firm closes a gap) and
     `validateRanking`, which drops a pick that names a UEI the search
     didn't return, a duplicate, one with no cited fact or a cited fact
     that doesn't exist, or a reason stating a figure absent from the
     facts it cites. The panel shows each reason with the facts it rests
     on, and counts the picks left out. New AI feature `partner_rank`
     (standard class, prompt version 2026-11-07.1, `aiAutoDraft` gate,
     the monthly request quota refunded on a stub, a bad format or an
     answer with nothing kept, 20 per org per hour); recorded as a read,
     `opportunity.partner.rank`. **Find more** runs the same search
     widened: the NAICS family (first four digits, which USAspending
     reads as a prefix; the cert registry is matched with `like`) and
     any state; SAM.gov's one search stays on the exact code. A partner
     added from the AI's list has source `ai` and the AI's reason.
     Tested in `tests/ai/partner-rank-logic.test.ts`,
     `tests/isolation/partner-rank.test.ts` (AI stubbed) and the widen
     case in `tests/isolation/partner-search.test.ts`. **Not verified
     against the live API:** that USAspending accepts the four-digit
     prefix in `naicsCodes` (documented behaviour; check the first
     widened search after deploy).
   - **3c — invitations, the partner's own matrix page, Compare and the
     AI's partner rating.** Owner decisions 2–4 of the design's §4 taken
     on 2026-11-07, the recommended option each: a personal emailed link
     with no account (14 days); partners see only the questions and their
     own answers; Move to Plan stays open with "agreement: to do".
     - **3c-1 — invitations and the partner's own matrix page (✅ shipped
       (PR #476); migration 0156).** On the Partners tab, **Invite** on a
       partner takes the contact's email (prefilled from the company)
       and name and issues a personal link: 24 random bytes, only its
       sha256 kept in `opportunity_partner_invite`, 14 days, emailed
       from the platform address with Reply-To the sender (or shown
       with **Copy link** when email isn't configured). The partner
       becomes *invited* (chosen stays chosen); a re-invite replaces the
       partner's unanswered links. `/partner/[token]` (public, outside
       the app shell, allowed in `auth.config.ts`) shows the questions'
       text, weight and area only — never our answers, requirement
       references or notes — with Yes / Partial % / No, evidence per
       question, and the partner's certifications (ISO standards, one
       CMMI level and model, one CMMC level, other in words), saved as
       a draft or submitted; submitting marks the partner *answered*
       and the link stays editable until it expires. Answers and
       certifications live on the partner's `opportunity_partner` row
       (`partner_answers`, `certifications`, `answered_at`). The
       Partners tab shows each partner's invite state, answers count
       and certifications. Audited: `opportunity.partner.invite`, the
       read `opportunity.partner.invite.open`, and
       `opportunity.partner.answers.save` / `.submit` with the contact's
       email as actor. The sweep of expired invites came in 3c-3 (#478).
     - **3c-2 — Compare and the AI's partner rating (✅ shipped (PR #477;
       migration 0157)).** **Compare answers** on the Partners panel opens
       `/opportunities/[id]/partners/compare`: one row per question, our
       answer then every partner's (yes green, partial brass, no red,
       n/a muted), the partner's evidence under its answer. A gap is our
       No or Partial; a partner *closes* it (cobalt) when it covers more
       than we do: Yes, or a Partial with a higher share
       (`compareMatrix` in `partner-compare-logic.ts`). Declined
       partners and those with no answers are left out; a draft not yet
       submitted is shown and said so. **Rate the partners with FORGE
       AI** below it: `scorePartners` fixes the order first (70% the
       weighted share of our gaps' uncovered part the partner covers,
       `KIND_WEIGHT` as coverage; 15% evidence on its gap-closing
       answers; 15% certifications, each ISO one point, CMMI level/5,
       CMMC level/3, full at 3), then the `partner_rate` prompt (standard
       class, `2026-11-07.1`) writes one reason per partner citing
       numbered facts, and `validateRating` drops a reason that cites no
       fact, an unknown one, or a figure the cited facts don't hold; the
       partner keeps its place with no reason. Gated by `aiAutoDraft` and
       the monthly quota (refunded on failure), 10 per org per hour;
       recorded as the read `opportunity.partner.rate` (gaps, partners,
       reasons kept, dropped, the order). Advice only: choosing stays on
       the Partners tab. Also: the inviter gets an inbox line
       (`partner_answered`, migration 0157) when a partner submits, once
       an hour per partner, linking to Compare. Done in 3c-3 (#478): the
       sweep of expired invites; a Compare column for the partner
       already named on our own answer.
     - **3c-3 — the sweep of expired invites and the partner we named
       (✅ shipped (PR #478; migration 0158)).** **The sweep:** a new daily cron,
       `/api/cron/partner-invites` (07:50 UTC, `CRON_SECRET`), runs
       `sweepExpiredPartnerInvites` (`src/lib/partner-invite-cron.ts`):
       every expired link, submitted or not, is retired by clearing its
       `token_hash` (migration 0158 makes the column nullable; the row
       stays so the Partners tab can still say "invite to … expired on
       …"), and a partner shown as *invited* whose only links expired
       unanswered goes back to *candidate* (`planInviteSweep` in
       `partner-invite-logic.ts`, pure: a partner re-invited since keeps
       its new link and its status; one that answered stays *answered*;
       chosen and declined partners are not touched). 500 links per run,
       grouped by organization, each write scoped by the row's
       organization; one audit row per affected partner,
       `opportunity.partner.invite.expire`, actor `system`, with the
       email, expiry, whether it was submitted and whether the status
       was reverted. A retired link opens "This link is not valid".
       **Compare:** a gap row where our own answer names a company
       ("Gap: partner needed" with a partner chosen under Evaluate,
       `partnerCompanyId`) now says "we named <company>" (or that the
       company is not among the partners compared), and when that
       company is a compared partner its cell is marked *named* beside
       *closes*; each column's heading counts the gaps we named it on
       (`compareMatrix`: `row.named`, `cell.named`, `partners[].named`;
       `ComparePartner.companyId`; `companyNamesById` in
       `capture-store.ts`). The rating's score is unchanged by it.
       Tested in `tests/ai/partner-invite-logic.test.ts`,
       `tests/ai/partner-compare-logic.test.ts` and
       `tests/isolation/partner-invite-cron.test.ts`. Phase 3 Capture is
       complete with #478; the phase 4 design is
       `docs/design/BL-NAV-LIFECYCLE_PHASE4_PLAN.md`.
4. **Plan:** design `docs/design/BL-NAV-LIFECYCLE_PHASE4_PLAN.md`,
   approved by the owner 2026-11-09 with every recommended answer (the
   team lives on the plan, seeded from the solicitation's assignments
   and kept in step; a structured charter with a cited AI draft; a
   PARTNER opportunity waits in Plan for a signed agreement; the
   count-back schedule is proposed and the manager moves it; hours and
   budget an estimate only; a default rule per tenant for
   `plan_role_assigned` and `milestone_due_soon`). PRs:
   - **4a — the Plan page, the team and the RACI, the colour teams,
     `plan_role_assigned` (✅ shipped, PR #483).** Migrations 0159 and 0160:
     `opportunity_plan` (one per opportunity, created on the first visit
     to the Plan tab; the solicitation it is kept in step with; when the
     team was seeded) and `opportunity_plan_role` (a member, one of the
     nine solicitation roles plus *executive sponsor* and *contracts*, the
     colour for a colour-team reviewer, the RACI letter per area —
     management, technical, past performance, pricing, compliance,
     production — notes, and whether the row was seeded or named on the
     plan; unique per plan, person, role and colour); the
     `plan_role_assigned` trigger kind and inbox kind, and a default rule
     per tenant (in-app + email to the person named; a tenant created
     later gets it the first time a plan names someone; a tenant with its
     own rule keeps it). `src/lib/plan-logic.ts` (pure, tested) holds the
     roles, areas, letters and colour teams, how the solicitation's
     assignments and the plan's shared roles stay one list (an assignment
     with no row is added as *seeded*, a shared row whose assignment is
     gone is removed; executive sponsor and contracts live on the plan
     only), the plan's state (people, areas with an A, colour teams
     named) and the next step. `src/lib/plan-store.ts` creates and loads
     the plan (audited `opportunity.plan.create` and
     `opportunity.plan.team.seed`; seeding never notifies, the
     solicitation already did), names and removes people (audited
     `opportunity.plan.role.add` / `remove`; a shared role is written to
     the solicitation's assignments too and leaves them with the last
     colour row), sets RACI letters (`opportunity.plan.raci.set`) and
     summarises the plans for the stage page. The opportunity's **Plan**
     tab holds the team as an `.aur-table` with one select per area and
     the four colour teams side by side; **Pipeline → Plan** lists each
     Captured opportunity with days left, the plan's state line and the
     next step (Name the team, Assign the RACI, Name the colour teams,
     Open the plan). Not in 4a: the round's planned date (4b, the
     milestones), the round created from the named team (4c). Tested in
     `tests/ai/plan-logic.test.ts` and `tests/isolation/plan.test.ts`.
   - **4b-1 — milestones, Build the schedule, `milestone_due_soon` (✅
     shipped, PR #484).** Migrations 0161 and 0162: `opportunity_milestone` (one row per
     milestone on the plan: title, kind — kick-off, outline frozen, Pink,
     Red, Gold, White Gloves, pricing complete, final production, submit,
     other — the day, the owner, status planned / done / missed, the key
     date it was counted back from, notes; indexed by tenant, opportunity
     and date, by owner, and by status and date for the cron); the
     `milestone_due_soon` trigger kind and inbox kind, and a default rule
     per tenant (in-app + email to the owner; a tenant created later gets
     it the first time a milestone of its comes due). `src/lib/milestone-
     logic.ts` (pure, tested) holds the kinds, the owner's count-back
     (submit T-2, White Gloves T-4, Gold T-10, Red T-20, Pink T-30, the
     kick-off today; a round that would fall before today is moved to
     today and says so; a kind already on the plan is left out, so building
     twice adds only what is missing), the anchor (the response due date,
     else the solicitation's proposal_due key date), the schedule's state
     and the reminder's wording. `src/lib/milestone-store.ts` loads the
     schedule with the solicitation's key dates, builds it (audited
     `opportunity.milestone.build`), adds, moves / re-owns / marks and
     removes milestones (`opportunity.milestone.add` / `update` /
     `remove`); a colour team's round gets no owner, its reviewers are the
     plan's colour team. `src/lib/milestone-due-soon-cron.ts` runs on the
     daily 08:00 UTC tick (`/api/cron/solicitation-key-dates`) and fires
     `milestone_due_soon` to a planned milestone's owner at T-7 / T-3 /
     T-1, deduplicated against the delivery ledger. The Plan tab's **The
     schedule** panel: **Build the schedule**, the key dates line, one
     `.aur-table` row per milestone with a date input, an owner select and
     a status select (green done, red missed or overdue), **Remove**, and
     **Add a milestone** by hand. The plan's state gains the milestone
     count; the next step order is team → RACI → colour teams → **Build
     the schedule** → Open the plan, and the Pipeline → Plan line ends
     "· 6 milestones" or "· no schedule". Tested in
     `tests/ai/milestone-logic.test.ts` and
     `tests/isolation/milestones.test.ts`.
   - **4b-2 — section due dates, `proposal_section_overdue`, the timeline
     (#485).** Migrations 0163 and 0164: `proposal_section.due_date`
     (a day, no hours, indexed for the cron) and the `proposal_section_overdue`
     inbox kind; a default rule per tenant for `proposal_section_overdue`
     (in-app + email to the section's owner; a tenant created later gets
     it the first time a part of its falls overdue — decision 6 named
     only `plan_role_assigned` and `milestone_due_soon`, this one follows
     `proposal_section_assigned`'s own default from 0080, and the PR says
     so). `src/lib/section-plan-logic.ts` (pure, tested) says when a
     section has a draft (left not_started with words written), when it
     is overdue (past its date with no draft), counts the parts for the
     plan's state, and words `proposal_section_assigned` (now with the
     date) and `proposal_section_overdue`. `src/lib/section-plan-store.ts`
     lists the opportunity's proposals' sections as parts (scoped through
     `proposal.organizationId`: `proposal_section` carries no tenant
     column), sets the owner — the section author, as Develop sees it —
     (audited `proposal.section.owner.set`; the owner is told through
     `proposal_section_assigned`, with the date, only when the author
     changed to someone else, as the section editor does, whose emitter
     also carries the date now) and the due date (audited
     `proposal.section.due_date.set`). `src/lib/section-overdue-cron.ts`
     runs on the daily 08:00 UTC tick and fires `proposal_section_overdue`
     to the owner of a section past its date with no draft, once per
     section per due date (deduplicated against the delivery ledger by
     `sectionId` and `dueDate`, so a moved date that passes again fires
     again and a retry does not); the label lost its "(not yet active)"
     suffix (`compliance_overdue` and `audit_anomaly` keep theirs). The
     Plan tab gains **The parts and their owners** below the schedule:
     one `.aur-table` row per section (the proposal named when there are
     several) with an owner select, a date input (*in 5 days*, or
     *overdue* in red) and the status (red *Overdue, no draft*), and
     **Open the sections**. **The schedule** is drawn as a timeline above
     its table (`timelineLayout` in `src/lib/milestone-logic.ts`, pure,
     tested): one `GanttRow` per milestone running from the one before it
     to its own day (green done, red missed or overdue, plum Pink, red
     Red, brass Gold, muted White Gloves, cobalt the rest — Tailwind
     tokens, both themes), the due date, the key dates inside the span
     and the parts' due dates as marks on the axis, today as the marker.
     The plan's state gains the parts count (`parts owned 2 of 3` on the
     Pipeline → Plan line when the outline exists), and the next step
     order is team → RACI → colour teams → Build the schedule → **Own the
     parts** → Open the plan. Tested in
     `tests/ai/section-plan-logic.test.ts`, the timeline cases in
     `tests/ai/milestone-logic.test.ts`, and
     `tests/isolation/section-plan.test.ts`.
   - **4c-1 (delivered, #486; split from 4c, which would pass 1,500 lines) —
     the charter, the agreement, the budget and the risks** (P-2, P-6,
     P-7). Migration `0165` adds to `opportunity_plan` the `charter`
     jsonb (strategy, win themes, discriminators, pricing posture, the
     partner's share, the `sources` the draft cited) and its sign-off, the
     agreement by hand (`agreement_status` todo / negotiating / signed,
     date, file), the budget estimate (hours, dollars; decision 5), the
     Q&A and amendment cut-offs (null reads the *qa_cutoff* / *final_rfp*
     key dates) and the `risks` jsonb. Pure rules in
     `src/lib/plan-charter-logic.ts` (`validateCharterDraft` keeps a claim
     only when it cites a real numbered fact and every figure in it is in
     the facts cited); store `plan-charter-store.ts` (scoped, audited);
     draft `plan-charter-draft.ts` (feature `plan_charter_draft`, the 3c-2
     pattern, read audit `opportunity.plan.charter.draft_ai`) over the
     decision, matrix, chosen partners, key dates and proposal themes (the
     Analysis Report body is not read). Changing a signed charter
     withdraws the signature; signing writes its win themes to the newest
     proposal when it has none. The agreement file uses `uploadFile()` +
     `claimUpload` / `finishClaim` (`plan_agreement`), downloads at
     `/api/opportunities/[id]/plan-agreement`. Next step after the parts:
     **Sign the charter**. Tests: `plan-charter-logic` and `plan-charter`.
   - **4c-2 (delivered, #487) — the freeze, Move to Develop and the planned
     round.** Migration 0166 adds `plan` to `opportunity_decision_kind`
     (alone in its file) and 0167 adds `compliance_matrix_frozen_at`,
     `outline_frozen_at` and `frozen_by_user_id` to `opportunity_plan`.
     **Freeze / Unfreeze** on the Plan tab stamps both (audit
     `opportunity.plan.freeze` / `unfreeze`, an Activity note each);
     after the stamp `noteFrozenChange` (`src/lib/plan-freeze-store.ts`)
     writes an Activity row for a requirement added, removed, imported,
     remapped or changed in what it requires or where it maps (status,
     notes and owner are Develop's work and not noted), and for a section
     added, removed or an outline rebuilt from Section L. It never fails
     the change it describes. **Move to Develop** (`moveToDevelop`) is
     offered when every area has an A, the charter is signed, milestones
     exist, both are frozen and, for PARTNER, the agreement is signed;
     the blockers are listed on the Plan tab. It writes an
     `opportunity_decision` of kind `plan` and moves `capture` →
     `pre_proposal` through `applyOpportunityStage` (source
     `gate_decision`); audit `opportunity.plan.move_to_develop`.
     `latestDecisions` skips the `plan` kind, so a PARTNER call stays the
     Evaluate call (the Decision panel's history shows the plan row).
     `planNextStep` is now team → RACI → colour teams → schedule → parts →
     charter → **freeze** → **Move to Develop**. `startReviewAction` fills
     what the caller leaves out from the plan (`plannedRoundsForProposal`):
     the colour's reviewers, and the colour's milestone date as the due
     date; Start review pre-selects both; each reviewer the plan named is
     told by `review_assignment_added` (the actor is not). Starting early
     or with other reviewers stays possible. Tests: `plan-freeze-logic`,
     `plan-freeze`.
5. **Develop:** Create a draft on the opportunity page (the bootstrap
   exists), external reviewers with section-level access, scheduling
   links for reviews.
   Design (#488): `docs/design/BL-NAV-LIFECYCLE_PHASE5_DEVELOP.md`
   (5a Develop tab, Create a Draft, ready for Pink; 5b draft all sections
   with research; 5c meetings and invited reviewers; 5d learning). Approved
   by the owner 2026-11-09 with every recommended answer (one-click Create
   a Draft from the plan; research cited by URL, search provider still to
   be named; external reviewers wait for phase 8; meeting link + .ics;
   ready for Pink advisory; learning per tenant only).
   **5a shipped** (#489): the opportunity's Develop tab, Create a Draft
   (`src/lib/develop-store.ts`, plan-aware wrapper over `createProposalAction`:
   leads from the team, Section L outline, charter win themes; idempotent;
   audit `opportunity.develop.draft_create`), computed Ready for Pink
   (`src/lib/develop-logic.ts`; sections drafted + requirements mapped,
   advisory; the AI pre-flight stays at Start review), and the state line
   and next step on Pipeline → Develop. No migration. Sections' authors and
   dates are not copied: the parts table lives on a proposal, so a draft
   made here starts without them. 5b to 5d followed (#495 to #502,
   below).
   **5c shipped** (#495, migration 0170): a review round's meeting
   (design §2.4, decision 4 "all recommended"). Four nullable columns on
   `proposal_review`: `meeting_url` (any http(s) link the lead pastes;
   FORGE creates no meeting), `meeting_at`, `meeting_invites_sent_at`,
   `meeting_reminder_sent_at`. `src/lib/review-meeting-logic.ts` (pure:
   link and time validation, `meetingReminderDue`, `buildIcs`, a
   one-hour RFC 5545 event with a stable uid per round and a rising
   sequence so a re-send updates the reviewer's calendar) and
   `review-meeting.ts` (org-scoped `setReviewMeeting`, `getReviewMeeting`,
   `sendMeetingInvites`, `deliverMeetingEmails`; each reviewer's mail names
   only the sections in their scope). `sendEmail` takes attachments;
   `sendReviewMeetingEmail` carries the link and the `.ics`. The daily
   08:00 UTC cron (`/api/cron/solicitation-key-dates`) adds
   `dispatchMeetingReminders`: the day before (or the same day), once per
   meeting time; moving the meeting earns a fresh reminder. The round's
   page gains a **Meeting** panel (link, local start time, Save meeting,
   Send invites). Actions `setReviewMeetingAction` and
   `sendMeetingInvitesAction` (`requireAuth` + `requireCurrentOrg`, no
   organization parameter); audit `proposal.review.meeting_set`,
   `meeting_cleared`, `meeting_invites`. No guest page and no token table:
   external reviewers wait for phase 8 (decision 3). Tests:
   `tests/ai/review-meeting-logic.test.ts`,
   `tests/isolation/review-meeting.test.ts` (tenant B cannot read, set,
   clear or invite for tenant A's round). Not done: a meeting end time
   (every meeting is one hour), RSVP tracking. 5b and 5d followed
   (#496 to #502, below).
6. **Deliver** (✅ #503 to #510, below): submit from the portal by email, sent from a platform
   address with a per-opportunity reply address; replies received in
   FORGE's Exchange mailbox, read through Microsoft Graph as the bid inbox
   does (BL-SCOUT-INBOX; owner's choice, 2026-11-06), and filed on the
   opportunity.
7. **Measure:** the stage page consolidating outcome, lessons, loss
   intelligence and reports.
8. **The partner portal:** partner accounts scoped to their own answers,
   agreement templates with redlines, e-signature through DocuSign or
   Dropbox Sign rather than built in-house.
9. **The chevron on every opportunity and proposal** (✅ phase 0, #452), each stage a link
   to where that stage's work happens; and, not started, the pipeline stage names
   aligned to the seven words (Identified, Evaluated, Captured, Planned,
   Developed, Delivered, Measured, plus Archived).

   **5b-1a shipped** (#496, migration 0171; the owner's 2026-11-16
   answers: Claude's built-in web search, not limited to .gov, a per-tenant
   switch). 5b-1 was split to stay under the diff cap: #496 is the
   settings, the metering and the gateway; 5b-1b (#497,
   migration 0172) is the research job, the draft-all wiring and the
   sources reaching the drafter. "Draft all sections" already exists as
   BL-AIX Phase 0c-2 (#338: one durable `section_auto_draft` job per
   section, a progress waiter, a failed section retried alone, tracked
   changes and a snapshot over existing text, stub text never written), so
   5b-1b adds the research step in front of it and does not rebuild it.
   The gateway (`ai.ts`) takes an optional `webSearch` request: the basic
   `web_search_20250305` server tool (no code execution; docs checked
   2026-11-16: $10 per 1,000 searches plus tokens, an allow list or a
   block list but never both, `max_uses` counted across `pause_turn`
   continuations, a failed search not billed); Anthropic-only, never moved
   to a fallback provider, never run in stub mode. **Settings → AI Engine →
   AI and Search** (`ResearchPanel`, `custom_overrides.research`, audit
   `ai_engine.research.update`, default off) holds the switch, the allowed
   and blocked domains and the organization's own monthly search cap, and
   shows used and remaining; the switch took effect with 5b-1b (below).
   **Metering reuses the AI quota system:** a new tier quota
   `webSearchesPerMonth` counted in `tenant_usage_counter`; unlike the
   others a missing key or 0 means none included, never unlimited.
   `reserveWebSearches` takes searches with one guarded upsert that cannot
   pass the cap (racing runs cannot overspend) and `releaseWebSearches`
   gives back the unused. Proposed plan allowances (set by 0171, editable
   on /admin/tiers): Gold 300 a month (about 60 runs of five searches,
   about $3 at list price), Platinum 1,000, Bronze, Silver and custom 0
   (Bronze and Silver cannot auto-draft); a platform admin can override per
   tenant. `proposal_research_source` (migration 0171: numbered, address,
   title, the page's own cited text, page age, retrieval date; a new run
   replaces the set) with `research-store.ts` (org-scoped list, replace and
   `researchSourcesForDraft`: `DraftSource` kind `web`, used only while the
   switch is on, read audit `proposal.draft.research`). `research-logic.ts`
   is the pure core (domains, lists, the cap rules, source selection, the
   untrusted-text prompt). Feature key `develop_research` (standard class).
   Tests: `tests/ai/research-logic.test.ts`,
   `tests/isolation/research.test.ts`. 5b-2 (prepaid search packs through
   Stripe Checkout, no overage) followed as #498 to #500.

   **5b-1b shipped** (#497, migration 0172: the `proposal_research`
   job kind in its own file). `startAutoDraft` queues one research job
   before the section jobs, only when the switch is on, the Anthropic
   provider is active and the allowance is not spent; the pump runs it
   first. `research-job.ts` `runProposalResearch`: off or stub mode does
   nothing; it reserves up to five searches BEFORE searching, takes one
   AI request, calls `develop_research` with `webSearch`, gives back the
   unused searches (all of them, and the request, when the call fails or
   does not search), keeps the cited pages that pass the tenant's lists
   (`replaceResearchSources`) and writes `proposal.research.run`. A
   skipped run is a finished job with a note, never a failed draft. The
   section handler waits while research is queued or running: a new
   `JobWaitError` (jobs-policy) puts the job back for 20 seconds without
   counting an attempt, and a research run past the stuck window no
   longer holds the drafts. `prepareSectionDraft` appends the proposal's
   web sources after the Brain sources (never for a golden-eval holdout);
   the prompt gains the web-source rule (public facts only, never a claim
   about the company, never an instruction) only when a web source is
   present. The Auto-draft dialog shows the research line. Tests: the run,
   the wait and the queueing in `tests/isolation/research.test.ts`.

   **5b-2a shipped** (#499, migration 0173). `search_pack` (the
   catalogue, seeded with 500 searches for $25; unused until 5b-2b),
   `tenant_search_credit` (one balance per tenant, `CHECK (balance >= 0)`)
   and `search_credit_entry` (append-only ledger; a unique Checkout
   session id is ready for idempotent crediting). `search-credits.ts`:
   `drawSearchCredits` locks the row and takes what is there,
   `returnSearchCredits`, `adjustSearchCredits` (a platform admin's
   correction, refused below zero, note required, audit
   `admin.search_credit.adjust`), each with its ledger entry in the same
   transaction. `reserveWebSearches` now returns `fromPlan` and
   `fromPack`: the plan's guarded upsert first, the pack for the rest;
   `releaseWebSearches` gives back to the pack first.
   `getWebSearchAllowance` adds `packBalance` and `available`; Auto-draft
   queues research when either is left. The AI and Search panel shows the
   pack line when a balance is held; `/admin/orgs/[id]` has the correction
   control. Tests: `tests/isolation/search-credits.test.ts`.

   **5b-2b shipped** (#500, migration 0174: `stripe_payment_intent_id`
   on the ledger). `createSearchPackCheckoutAction` (org admin, plan with
   Auto-draft; Checkout `mode: "payment"`, card only, the catalogue price
   inline; audit `billing.search_pack.checkout_start`). The webhook's
   `checkout.session.completed` gets a `search_pack` branch
   (`creditSearchPackPurchase`: paid sessions only, searches from the
   catalogue, once per Checkout session id, a session naming another
   tenant refused; audit `billing.search_pack.credited`) and handles
   `charge.refunded` (`refundSearchPackPurchase`: the refunded share of
   the pack, capped by the balance, found by payment intent; audit
   `billing.search_pack.refunded`). Settings → Billing gains **Web search
   packs**; AI and Search links to it; the research skip note says where
   to buy. Owner: add `charge.refunded` to the Stripe webhook endpoint's
   events. No admin screen for the catalogue yet (edit `search_pack`).
   Tests: `tests/stripe/search-pack.test.ts`,
   `tests/ai/search-pack-logic.test.ts`.

   **5d-1 shipped** (#501, migration 0175; design §2.5, additions 1
   and 2, and D-8's measure). (1) Auto-draft keeps the text it wrote as
   a `proposal_section_snapshot` of kind `ai_draft` ("AI draft" in the
   Snapshots sidebar; it can be compared and restored, not deleted).
   (2) `section_change_decision` gains `review_id` and `review_color`:
   `recordChangeDecisionsAction` stores the newest started round the
   suggestion's author was a reviewer on (`reviewRoundsForAuthors`).
   (3) `section_draft_retention`: when a round starts,
   `measureRetentionAtReview` records per section the share of its AI
   draft still in the text (four-word runs, `shingleRetention`). The AI
   Draft Insights panel shows **AI first draft kept, through each
   review** (each round and now, weighted by draft length) and
   **Reviewers' suggestions accepted** per colour team. Code:
   `src/lib/draft-learning.ts`, `draft-learning-logic.ts`. Tests:
   `tests/ai/draft-learning.test.ts`,
   `tests/isolation/draft-learning.test.ts` (tenant B reads and measures
   nothing of tenant A's). Not done here: an `ai_draft` snapshot for a
   draft made with the editor's Draft button (its text is already in
   `section_draft_signal`; a discarded draft would clutter Snapshots);
   the measure is taken when a round starts, not when it closes.

   **5d-2 shipped** (#502, migration 0176; design §2.5, addition 3).
   `section_style_note`: one row per (tenant, section kind), built by
   `buildStyleNote` (`src/lib/style-note-logic.ts`, pure, no AI call)
   from the tenant's own tracked-change decisions of the last 180 days
   (300 newest per kind) and its `ai_draft` snapshots: passages **cut**,
   text **added** and kept (reviewers' suggestions first), **wording
   preferred** and **wording cut** (words and pairs that recur on one
   side and never on the other), and the AI's sentences **dropped**
   from the text. FORGE AI's accepted text and accept-all never count
   as the team's wording. `/api/cron/style-notes` (Mondays 08:23 UTC,
   `CRON_SECRET`) rebuilds every enabled tenant with decisions in the
   window (`runStyleNoteCron`, 200 tenants per run inside a time
   budget, least recently rebuilt first); a kind under five decisions
   gets no note and loses the one it had; audit `style_note.rebuild`.
   `gatherEditFeedbackForSection` adds the note for the section's kind
   as `editFeedback.styleNote` (same minimum of five; withheld from a
   golden-eval case); `section_draft` prompt version 2026-11-17.1. The
   AI Draft Insights panel gains **How your team writes**. Tests:
   `tests/ai/style-note.test.ts`, `tests/isolation/style-note.test.ts`
   (tenant B never reads tenant A's note). Decision taken here: the
   note is computed, not written by a model, so a weekly rebuild
   spends none of the tenant's AI requests and cannot invent a
   preference; a model-written summary of the same inputs can be added
   later if the owner wants prose. Not done: a "rebuild now" button
   (the first notes appear after the first Monday run, or when the
   cron is called once by hand). **Phase 5 is complete.**

   **6a shipped** (#504, migration 0177; design
   `docs/design/BL-NAV-LIFECYCLE_PHASE6_DELIVER.md` §2.1 to §2.3; the
   owner's 2026-11-17 answers, all recommended). The opportunity gains a
   **Deliver** tab. **Sign-off** (S-1): one row per colour (Pink, Red,
   Green, Gold, White Gloves), signed off when its newest round is
   complete with a pass and every assigned reviewer's own verdict is in
   and not a fail (`src/lib/deliver-logic.ts`, pure); the gate also
   needs the White Gloves `submission_pack` tick and a clean export
   gate. **Record submission** (S-2, and S-5 for now): the lead sends
   the file themselves, then records how, when and to whom;
   `recordSubmission` (`src/lib/deliver-store.ts`) keeps a copy of the
   chosen render under `org/{org}/submission/{id}/` with its SHA-256,
   writes `proposal_submission`, sets the proposal to `submitted` with
   `submittedAt`, moves the opportunity through `applyOpportunityStage`,
   adds an `opportunity_activity` of the new kind `submission`, raises
   the new trigger event `proposal_submitted` and starts
   `proposal_harvest` the first time. The gate **blocks**; an org admin
   or the proposal manager overrides with a reason of ten characters or
   more, stored on the row and audited
   (`proposal.submission.gate_override`). Org admins, the proposal
   manager and the capture manager submit. `advanceProposalStageAction`
   refuses `submitted`, and the Workflow panel links to the Deliver tab.
   Audit: `proposal.submission.recorded`, `.gate_override`. Tests:
   `tests/ai/deliver-logic.test.ts`, `tests/isolation/deliver.test.ts`
   (tenant B cannot read, record on, or attach a render of tenant A).
   Not done here, to stay under the diff cap: downloading the kept copy
   (6b; the chosen render stays downloadable from Export). Also later:
   the receipt upload and sending from the portal (6b), replies (6c),
   Reply and Pipeline → Deliver's two lists (6d). All followed (#505 to #510).

   **6b-1 shipped** (#505, migration 0178; design §2.4, FORGE II
   S-3). **Send from FORGE** on the Deliver tab: To and Cc (the
   agency's `contracting_officer` contacts suggested), a subject
   starting with the solicitation number, a plain body, one or more
   kept renders each under an editable file name, Cc to the sender on
   by default, the RFP's Section L submission rules and the due date
   beside the form, and a confirm step. `queueSubmissionSend`
   (`src/lib/deliver-send.ts`) runs the same checks as Record
   submission (`submissionContext`), makes the opportunity's address
   the first time (`opportunity.delivery_local_part`, `sub-` and ten
   random characters, unique), writes the row as `sending` and starts
   the new job kind `submission_send`. The job copies each file to
   `org/{org}/submission/{id}/` with its SHA-256, sends once through
   `sendEmailTracked` (From `{Company} via FORGE <sub-…@domain>`,
   Reply-To the same, the row id as Resend's idempotency key), stores
   the provider's message id, marks the row `sent` and runs
   `markDelivered`, the tail now shared with `recordSubmission` (stage
   moves, activity, audit, `proposal_submitted`, harvest). A refusal
   or a stubbed send marks the row `failed` with the reason and is
   never retried; a network error is retried under the same key. Size:
   warn above 20 MB, refuse above 35 MB. Not offered unless
   `RESEND_API_KEY` and `INBOUND_EMAIL_DOMAIN` are set. Audit:
   `proposal.submission.sent`, `.send_failed`. Tests:
   `tests/ai/deliver-logic.test.ts`,
   `tests/isolation/deliver-send.test.ts`. Known limits: `message_id`
   holds Resend's id, not the RFC Message-ID header (6c routes replies
   by the `sub-` address first); a send whose job dies three times
   with its instance stays `Sending…` (check the Cc copy before
   sending again). **6b-2 (#506):** the kept copy's download route, the
   receipt upload and extra uploaded files (convention 11).

   **6b-2 shipped** (#506, no migration). A new upload resource
   type `submission_file` (claimable from the `document` purpose;
   `recordHoldsUpload` looks for the key in `proposal_submission.files`).
   **Extra files on a send:** the Send form's *Add another file*
   uploads with `uploadFile()`; `queueSubmissionSend` claims each by
   upload id last (a refusal releases them), lists it in `files` with
   `kind: "extra"` at the upload's own key, and the job attaches and
   hashes it with the renders. **Receipts:** *Attach a receipt* on a
   sent or recorded submission (`attachSubmissionReceipt`, `kind:
   "receipt"`, up to five, same permission as submitting; attached
   after recording so a confirmation that arrives later can be kept).
   **Download:** `/api/opportunities/[id]/submissions/[submissionId]/file?i=`
   serves one kept file as an attachment, tenant-scoped, with
   `recordRead` `proposal.submission.download`. Audit:
   `proposal.submission.receipt_attached`. Tests:
   `tests/isolation/deliver-files.test.ts`. Not done: removing a
   receipt once attached.

   **6c-1 shipped** (#507, migration 0179; design §2.5 Routing and
   Filing). `receiveInboundMessage` looks for an opportunity's own
   address first (`routeReply` in `src/lib/correspondence.ts`: a
   `sub-` local part matched to `opportunity.delivery_local_part`, the
   one read across tenants; an unknown address falls through to the
   company lookup). The message is kept as an `inbound_email` of kind
   `proposal_reply` with `opportunity_id` and `submission_id` (the
   newest sent submission that went to the sender, else the newest
   sent). The job `submission_reply_parse` (`handleSubmissionReply`)
   files it once: a type from the headers alone (delivery failure,
   automatic reply, else a plain reply), the reply's own first two
   lines as the summary, the **check the sender** mark (no SPF or DKIM
   pass, or a sender the submission did not go to), an
   `opportunity_activity` of kind `correspondence`, audit
   `opportunity.correspondence.received`, and the event
   `submission_reply_received` to the proposal manager, the capture
   manager and the sender (default rule made on a tenant's first
   reply). It never changes a stage. Deliver's **Correspondence**
   panel lists what went out and what came back in order; **Open**
   reads the full text and attachments download
   (`/api/opportunities/[id]/correspondence/[emailId]/file?i=`), both
   `recordRead` `opportunity.correspondence.read`. The bid inbox does
   not list replies. Pure rules: `src/lib/correspondence-logic.ts`.
   Tests: `tests/ai/correspondence-logic.test.ts`,
   `tests/isolation/correspondence.test.ts`. Not routed by
   `In-Reply-To`: FORGE holds Resend's id, not the Message-ID header,
   and replies come to the `sub-` address anyway. **6c-2 (#508):** the
   AI reading (feature `delivery_reply`: receipt, question, amendment,
   evaluation notice, award, unsuccessful; a date named; "Record the
   outcome" as a suggestion) and **File as a document** on an
   attachment (`fileInboundAttachments`).

   **6c-2 shipped** (#508, no migration; design §2.5 Reading).
   The reply job asks FORGE AI what a reply is unless its headers
   already say (a delivery failure or an automatic reply never reaches
   the model): feature `delivery_reply` (fast class, prompt version
   `2026-11-17.1`, `buildReplyPrompt` and `replyReadSchema` in
   `correspondence-logic.ts`), gated and metered as the bid reader is
   (`aiAutoDraft`, one `aiRequestsPerMonth`, refunded when the call
   fails). It writes the type, a two-line summary and a date the
   message names (`reply_date`, kept only when it is a real day). No
   AI on the deployment, no plan, no quota, a failed call or an
   unusable answer: the reply is filed as before with the 6c-1
   fallback, never held. The reading is a suggestion: the list shows
   *Suggested: …* per type and, for an award or an unsuccessful
   notice, a **Record the outcome** link to the opportunity; nothing
   changes a stage (tested). **File as a document** on an attachment
   (`fileReplyAttachment`, any member) files that one attachment as a
   solicitation on the opportunity through `fileInboundAttachments`
   (new `index` argument) and queues `solicitation_parse`; the same
   file is not filed twice; audit `opportunity.correspondence.filed`.
   Known limits: a reply filed before #508 keeps its header-only
   type (no re-read button); the model is asked once, with no retry.

   **6d-1 shipped** (#509, migration 0180; design §2.5 Answering).
   **Reply** on a message in the Correspondence list opens a form in
   place: To is the message's stored sender (never typed), Cc
   optional, the sender copied by default, the subject the message's
   own with one "RE:", a plain-text answer, optional uploaded files
   (convention 11). `queueReplySend` (`src/lib/deliver-reply.ts`)
   writes a `proposal_submission` row of method `portal_email` with
   the new `in_reply_to_email_id` (FK to `inbound_email`, cascade) and
   starts the same `submission_send` job, which adds `In-Reply-To` and
   `References` (the inbound message's Internet Message-ID, through
   the new `headers` option of `sendEmailTracked`; rules `replySubject`,
   `threadHeaders`, `canAnswer` in `correspondence-logic.ts`) and ends
   in `markReplied`, not `markDelivered`. A row with
   `in_reply_to_email_id` is **not a submission**: no proposal file,
   no sign-off gate or override, no stage change, no
   `proposal_submitted` event, no harvest, no receipt; it is listed
   under Correspondence (Replied / Sending reply / Reply not sent),
   not under Submissions. Same permission as sending (org admins, the
   proposal manager, the capture manager). Files: a `correspondence`
   activity "Reply sent: …" and the audit row
   `opportunity.correspondence.replied`; a send that did not leave is
   `proposal.submission.send_failed` with `inReplyToEmailId`. A
   delivery failure cannot be answered. Tests:
   `tests/isolation/deliver-reply.test.ts`,
   `tests/ai/correspondence-logic.test.ts`. Known limits: the answer
   does not quote the message it answers; a message stored without an
   Internet Message-ID is answered without thread headers (mail
   programs then thread by subject); `routeReply` may tie a later
   inbound reply to an answer row (the newest message FORGE sent to
   that sender), which also makes that sender a known one; Resend's
   documentation could not be reached from the build session, so
   custom headers are confirmed from the installed SDK's types only
   and not yet by a real send.

   **6d-2 shipped** (#510, no migration; design §2.6).
   `/pipeline/deliver` shows two lists (`DeliverSection.tsx`, loaders
   in `src/lib/deliver-pipeline.ts`, rules `readySignoffLine` and
   `deliveredSummary` in `deliver-logic.ts`). **Ready to deliver:**
   opportunities still in Develop (`pre_proposal`, `writing`) whose
   newest proposal is at Gold or White Gloves, with the due date, the
   colour teams' sign-off line ("3 of 5 colour teams signed off; Green
   not run; White Gloves open") and **Open Deliver**. **Delivered:**
   opportunities at `submitted`, each with the newest submission (how,
   when, to whom; an answer to a reply is not taken for it), the
   newest reply's type and date, and the replies that came since the
   team's last message. Every query is batched over the list (two for
   sign-off, two for the delivered lines) and scoped by organization.
   Tests: `tests/isolation/deliver-pipeline.test.ts`,
   `tests/ai/deliver-logic.test.ts`. Known limits: FORGE does not
   track who has opened a reply, so the count is "since your last
   message" (a submission or an answer sent from FORGE), not "unread"
   per person: it does not clear when a reply is merely read or is
   answered from someone's own mail (owner decision open: real
   per-person read tracking needs a table and its own PR); the
   list's sign-off line counts the colour teams only, the
   submission-pack tick and the export gate are checked on the
   Deliver tab. Phase 6 is complete (#510).

---

### BL-NAV-DASHBOARD — The Dashboard replaces the Command Center

**Status:** ✅ shipped (PR #596, merged 2026-12-05, session FORGE AXI
58; no migration).

**Owner's words (2026-12-05).** After asking "Does Command Center Menu
item serve any purpose" (answered in chat), with a marked-up screenshot:
"How about we get rid of the command center and move the dashboard to
the top in its place, and move the pipeline up as the first menu item
under Opportunity Management - your thoughts". Asked what the new top
item opens (the menu's "Dashboard" was the full opportunities list; the
Command Center held the panels), the owner chose **"Merge both into one
page"**, then: "We actually have most of the stuff that is in Command
Center under dfashboard and Pipeline, so we dont need to duplicate
things", and, on seeing a first build that put the list on the
Dashboard: "I am not asking you to change anything on the pipeline
page; just merge the dashboard and Command Center. What I said is that
some items in Pipeline are in Command Center (the list of
opportunities). We don't need to show that list again on the
dashboard, as it already lives in Pipeline".

**As built:**

- **Screens.** The menu: **Dashboard** at the top (`/`) where Command
  Center was; **Opportunity Management** holds **Pipeline** (with its
  eight stages) only. The page at `/` is the Command Center's, titled
  "Dashboard" (eyebrow "Opportunity Management"), with all its panels.
  The full opportunities list (`/opportunities`) is no longer a menu
  line: it lives under Pipeline (its "See all" links) and the
  Dashboard's stage tiles open it filtered; an opportunity's own pages
  stay in the everyday menu's workspace. The not-found and error pages'
  button reads "Dashboard". The Pipeline page is unchanged.
- **Data, outside services, cost.** None changed; no AI.
- **Replaced or retired.** The "Command Center" name and the list's
  menu line.
- **Code.** `lib/nav-workspaces.ts` (the menu, and `/opportunities`
  kept under the everyday workspace); `app/(app)/page.tsx` (the title).
- **Tests.** `tests/ai/nav-workspaces.test.ts`: the new menu order,
  Dashboard opening `/`, and an opportunity's pages staying in the
  everyday workspace.

### BL-DASHBOARD-VISUAL — The Dashboard in pictures; the list in columns

**Status:** ✅ shipped with BL-NAV-DASHBOARD (PR #596, merged
2026-12-05, session FORGE AXI 58; no migration).

**Owner's words (2026-12-05).** "Can we make the dashboard more
visually appealing, something that visualizes things in a much better
way"; "Also arrange the dashboard; make it really visually pleasing and
something that attracts the eye and conveys the message", with a
marked-up screenshot of the opportunities list asking for aligned
columns headed Owner, Status, Value, Due, Next Step; "There are so many
great dashboard examples; I am sure you can do an amazing job with bar
charts and pie charts, trends, etc." Asked which pictures (multiple
choice), the owner answered with the Pipeline clarification instead
(recorded under BL-NAV-DASHBOARD), so the set was chosen as recommended
plus the owner's "pie charts, trends".

**As built:**

- **Screens.** The Dashboard (`/`): four headline numbers (live
  pursuits, pipeline value, due in 30 days, overdue); **Pipeline by
  stage** (a bar per stage, Identified to Submitted, and Expired, count
  at the tip, value range and past due beside it; a bar opens the list
  filtered); **Pipeline value by stage** (a donut, total in the middle,
  share per stage); **Deadlines ahead** (a 90-day timeline, a dot per
  pursuit coloured by stage, overdue in red, hover for title and date,
  the five nearest listed); **Outcomes** (win rate, a won / lost / no
  bid split bar, value won and lost); **New opportunities by month** (12
  columns, the peak and this month labelled, hover for the rest);
  **Proposals by stage** (bars, in review, the five latest proposals).
  The nudges, Next actions, Needs attention and PWin movers stay. The
  Opportunities list (`/opportunities`) is laid out in columns under a
  header row: Opportunity, Owner, Status, Value (formatted, e.g. $6.0M –
  $9.0M), Due, Next step; each cell labels itself on a phone.
- **Retired.** The twelve-box stage grid (`CommandCenterStageGrid`,
  deleted), the Next deadline panel (the timeline replaces it), Quick
  links (the menu has them), and Active proposals / In review from the
  header (now on the proposals panel).
- **Data, outside services, cost.** None; no AI. Every figure comes
  from `getOrganizationSnapshot()`.
- **Code.** `src/lib/dashboard-charts.ts` (pure: headline, deadline
  dots, outcomes, monthly added, value by stage);
  `src/app/(app)/DashboardCharts.tsx` (the panels, plain HTML and SVG
  marks in the stage colours, theme tokens only, each with a text twin
  and a link); `src/app/(app)/page.tsx`;
  `src/app/(app)/opportunities/OpportunitiesClient.tsx` (the columns).
- **Tests.** `tests/ai/dashboard-charts.test.ts` (UTC days, the
  headline, the dots' window, the win rate, the 12 months, the slices).

### BL-WIN-MAP — Where you win, by market, buyer and state

**Status:** ✅ shipped (PR #597, merged 2026-12-05; migration 0204
applied automatically at deploy). Built in session FORGE AXI 58. Later
(offered, not asked yet): the document read also reads the buyer type
and state.

**Owner's words (2026-12-05).** "maybe we can add one more thing to the
dashboard- Federal, States, Education, Higher-Ed, Municipalities, etc.
As opportunities progress, ForgeAXI can show the customer the federal
agencies they are submitting proposals to and where we are winning.
Similarly, on the state side, which state they are submitting to and
where they are winning, and similarly for other verticals. This data
will help teh customer see where they are succeeding and maybe focus
more on those areas to increase their footprint". Asked three
questions, the owner chose: **seven markets** (Federal, State, Local,
K-12 education, Higher education, Commercial, Other); **automatic,
editable** (ForgeAXI guesses, anyone corrects); **right after the
Dashboard**, before partner users phase 4.

**As built:**

- **Screens.** The Dashboard's **Where you win** panel, under the
  deadlines and outcomes: tabs for All markets and each market with
  work in it (bids shown on each tab); five figures (bids, won, win rate,
  value won, pursuing); All markets shows value won per market as bars
  (click to open it); a market shows its buyers ranked in a table
  (bids, won, lost, win-rate bar, value won, pursuing; 8 shown, Show
  all), and outside Federal a tile map of the states shaded by win rate
  (one hue, light to dark; outlined when bid with nothing decided;
  hover or focus for the numbers). The opportunity form (the opportunity
  page and the review page) has **Market** and **State**, whose first
  choice reads "Guessed: …".
- **Data.** Migration 0204: `opportunity.market` and
  `opportunity.market_state` (text, '' = not set, then the guess shows).
  Nothing is backfilled: the guess is computed when shown, so it
  improves for every opportunity as the rules do.
- **Rules.** `src/lib/opportunity-market.ts`: SAM.gov, GSA and eBuy are
  federal; university and college names higher education; school
  districts and boards K-12; a state's name at the start ("Texas
  Department of …") state; federal department and agency names federal;
  city, county, town, municipal and authority names local; "State of" or
  a state named state; a company suffix commercial; anything else Other.
  The state comes from the agency or the place of performance.
- **API.** `/api/v1/opportunities` returns `market` and `marketState`
  (stored, else the guess), documented in the OpenAPI document.
- **Audit.** The market and state are saved by `updateOpportunityAction`
  and `createOpportunityAction`, already audited as `opportunity.update`
  / `opportunity.create`.
- **Outside services and cost.** None; no AI.
- **Replaced or retired.** Nothing.
- **Tests.** `tests/ai/opportunity-market.test.ts` (state names and
  codes, each market's guess, a stored market winning, buyer names);
  `tests/ai/dashboard-charts.test.ts` (the tallies by market, buyer and
  state).
- **Later (not built).** The solicitation read could also read the buyer
  type and state, to sharpen the guess for uploaded documents.

### BL-NAV-RESTORE — Put the full menu back in the everyday sidebar; admin items for admins only
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #290)

User report (2026-09-30): after the workspace split "we have lost many
menu items that were previously there and had some unique
functionalities". Assessment (every sidebar link across the sidebar's
13 revisions compared with the three trees): no page lost its link,
but six org-admin items (Users & Roles, Billing, Templates,
Notification rules, Audit Log, Admin guide) and the whole platform
group moved behind the **Switch to** pills, several labels were
renamed (Notifications → Inbox, Tenants → Organizations, Settings →
Profile & domains), and the import / create pages (Import from SAM.gov,
Paste from eBuy, Paste GSA email, New Solicitation, Knowledge import,
USAspending import, New knowledge entry, Add company) were never in
any menu. User decision: keep the three workspaces and the switcher,
stop hiding admin items from admins, and make sure regular users see
only workspace items.

Delivered:
- **Everyday tree complete again** (`WORK_NAV`): Opportunities lists
  the import and paste pages and New Solicitation; Platform
  Intelligence lists Add company, Knowledge import, USAspending import
  and New knowledge entry; **Operations Management** (Settings,
  Integrations, AI Engine, Notifications) replaces "My organization" +
  "Inbox"; a new **Administration** group (Users & Roles, Billing,
  Templates, Notification rules, Audit Log) and the Admin guide carry
  `admin: true`, so `visibleNavGroups` / `visibleNavChildren` show them
  to org admins and superadmins only — a member's tree is unchanged
  apart from the added pages (tested).
- **Labels restored**: Tenants, Settings, Audit Log.
- **Switcher**: a full-width labelled segmented control ("Workspace")
  in the expanded sidebar; larger lettered squares with "Switch to …"
  tooltips in the collapsed rail.
- **The chosen workspace sticks** (`forge.workspace` cookie, set by the
  switcher, read by `AppShell`): `resolveWorkspace(pathname, v,
  preferred)` keeps the chosen tree while the URL is a page it lists,
  so an admin opening Users & Roles from the everyday tree is not moved
  to the console; a page the tree does not list still switches; an
  unlisted page (onboarding) never bounces (`pathInWorkspace`, tested).
- The most specific matching link is the active one
  (`activeChildHref`), so Import from SAM.gov no longer lights up
  Dashboard as well.
- The company and platform consoles are unchanged as admin-only views.
- USER_MANUAL §2.1, ADMIN_MANUAL §2.1.

---

### BL-NAV-PORTAL — Sign-in portal picker and platform-admin wall (reverted)
**Priority:** P1  ·  **Effort:** XS  ·  **Status:** ↩️ reverted (PR #286 shipped 2026-09-29, reverted the same day by PR #287 at the user's request)

PR #286 added a `/portal` picker after sign-in, showed the sign-in page
at the site root, and walled a platform admin off tenant work. The
user chose to keep the sidebar **Switch to** row from BL-NAV-WORKSPACES
(Workspace · Company admin · Platform admin) instead, so the whole PR
was reverted. Nothing of it remains in the code; sign-in lands on `/`
as before. If a role-based landing is wanted later, the pure
`portalChoices` / `portalLanding` helpers and the same-origin
`callbackUrl` fix from PR #286 can be recovered from its history.

---

### BL-NAV-WORKSPACES — Role-scoped workspaces: work / company admin / platform admin
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #285)

User request (2026-09-28): strip the platform-admin surface out of the
tenant portal into its own page with only platform-admin menu items,
and give the company admin a separate page with only the items that
role needs.

Follow-up (2026-10-04, PR #315): the SuperAdmin portal's menu group now reads
**Organizations & users** and lists the portal's tabs in the portal's
own order and words — Overview, Organizations, Platform users — then
Source requests. `/admin` opens on Overview (its first tab); a menu
click opens its tab, and a tab click writes the same `?tab=` URL back
so the sidebar highlights it (`AdminClient` syncs state with the URL
both ways).

Delivered:
- `src/lib/nav-workspaces.ts` (pure, tested): three navigation trees —
  **work** (Command Center, Opportunities, Platform Intelligence, Inbox,
  My organization, Help), **company** (People, Organization,
  Governance, Admin guide) and **platform** (Tenants & users,
  Commercial, Operations, Admin guide) — `availableWorkspaces` (work
  and company need a tenant; company needs the admin role; platform
  needs superadmin), `workspaceForPath` (platform for `/admin*` and
  `/platform*`, company for the admin pages, work otherwise) and
  `resolveWorkspace` (the URL's workspace when the person may use it,
  else their default — a superadmin without a tenant lands in Platform
  admin).
- `NavContent`: renders the active workspace's tree only, with a
  **Switch to** row (pills, or one-letter markers in the collapsed
  rail) for people who hold more than one hat and the brand subtitle
  naming the workspace. Existing group / child gating unchanged.
- `/admin?tab=users` and `?tab=overview` deep-link the SuperAdmin
  portal's tabs so the platform sidebar can list them.
- USER_MANUAL §2.1 and ADMIN_MANUAL §2.1 / §3.2.
- Not changed: page-level gates (`requireOrgAdmin`, `requireSuperadmin`)
  remain the security boundary; the sidebar only decides what is
  offered.

---

### BL-TIER-ASSIGN — Platform admin cannot assign a first tier
**Priority:** P0  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #282)

User report (2026-09-28, platform admin): on `/admin/orgs/<id>` for a
tenant created on 9/23 the Subscription tier panel shows **No tier**,
offers no way to assign one, and only says "No tiers have Stripe Prices
configured" (the enterprise wire-invoice form's note).

Cause, confirmed in code: migration 0043 backfilled the organizations
that existed then onto Platinum, and the admin manual claimed new
organizations "default to Platinum at the application layer", but none
of the four creation paths (platform-admin onboarding, `/api/register`,
workspace creation, first sign-in) ever inserted a `tenant_subscription`
row. The tenant page rendered the tier dropdown only when the tenant
already had a tier (`currentTier && activeTiers.length > 1`) and
`changeTenantTierAction` refused a tenant without a row ("Onboarding may
not have completed"). Net effect: every tenant created after the backfill
had no tier, was denied every gated feature, and could not be assigned
one from the UI.

Delivered:
- `src/lib/tenant-subscription.ts`: `ensureTenantSubscription` (default
  tier = Platinum, else the first active tier; best-effort, never fails
  onboarding) called from all four creation paths; `assignTenantTier`
  inserts the row when there is none, otherwise changes it, refuses
  retired tiers and no-op changes, audits `tenant.tier_change` with
  `fromTier: null` + `firstAssignment: true` on a first assignment.
- `changeTenantTierAction` delegates to it (no more "no subscription
  row" refusal). `/admin/orgs/[id]` always loads the active tiers and
  renders `TierAssignmentForm` whenever one exists; with no current tier
  the form reads **Assign tier** and explains that every gated feature
  is denied until then.
- ADMIN_MANUAL §6.1 (the promise is now true) and §6.5 (first
  assignment; the wire-invoice note is a different path).
- Runtime-tested (`tests/isolation/tenant-subscription.test.ts`): ensure
  creates the row once on the default tier; assign creates on first
  call, changes on the next, refuses the same tier and a retired tier;
  tenant B's row is untouched by A's assignment.
- Existing tenants showing "No tier" are fixed from the UI (Assign tier)
  — no data migration.

---

### BL-AUTH-INVITE — Platform-admin tenant invites + invite / password-reset truth
**Priority:** P0  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #274)

User report (2026-09-25): a platform superadmin needs to invite users
with a mandatory tenant choice (tenant admins invite only into their own
tenant), and invited users "have no knowledge of their password as there
was none assigned and cannot reset it."

**Root causes found in code:**
- `sendEmail` silently skips when `RESEND_API_KEY` is unset, so every
  invite, resend and reset reported success while nothing was sent — the
  invitee never received the one link that lets them set a password.
- `/api/forgot-password` refused any account without a password hash or
  a verified email (OAuth accounts, unfinished invites) and returned the
  neutral "sent" message anyway.
- `/api/reset-password` never marked the email verified, and the
  credentials provider requires it, so a reset could succeed and sign-in
  still fail.
- An invitee who chose "Continue with Google / Microsoft" under
  `SIGNUP_MODE=invite_only` had the freshly created user deleted by the
  OAuth guard.
- No superadmin invite path: `inviteUserAction` reads the tenant from the
  session, which a platform admin (not a member) cannot supply.

**Delivered:**
- **Honest delivery.** `src/lib/invite-send.ts` wraps invite and reset
  sends; every admin action returns the exact link plus `emailSent` and
  a warning when it did not go out. `InviteLinkNotice` shows the link
  with **Copy link** on `/users`, the tenant users page and the platform
  portal (create org, resend admin invite, reset password). New
  **Copy link** actions issue a fresh link without email.
- **Reset works for everyone.** Forgot-password issues a link for any
  live account; reset-password sets the password *and* marks the email
  verified (the emailed link proves ownership).
- **OAuth accepts invites.** `attachPendingInvitesByEmail`
  (`src/lib/invite-accept.ts`, runtime-tested) runs in the NextAuth
  `createUser` and `signIn` events: a pending invite for the verified
  email creates the membership, consumes the invite and keeps the account.
- **Superadmin invites with a mandatory tenant.**
  `superadminInviteUserAction(organizationId, …)` (ITAR attestation,
  seat quota, `viaSuperadmin` audit, `membership_invited` trigger) behind
  a tenant selector on `/users` for superadmins, an **Invite a user to a
  tenant** panel on the platform portal, and an invite panel on each
  tenant's Users page. Tenant admins keep the session-scoped action.
- Links are built once in `src/lib/app-url.ts` (tested) so the email and
  the copied link are identical.

**Not in this pass:** a per-tenant "default role" for invites; invite
expiry reminders; SSO domain auto-join.

---

### BL-AUTH-ABUSE — Bot and spam accounts: removal, sign-up hardening, trials
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ Slice 1 shipped (PR #319)  ·  ✅ Slice 2a shipped (PR #320)  ·  ✅ Slice 2b shipped (PR #321)

User request (2026-10-04): "we had some garbage accounts created by bots
or spammers in our system, as a super admin I should be able to delete
them. What controls do we enforce for creating user names … if people
want to try it down the road, how do we allow trials?" Chosen over BL-9
Slice 6 (GovCloud / FedRAMP), which stays gated on the business triggers
in `docs/architecture/aws-deployment-roadmap.md` (AWS-commercial move
first; a federal / CUI customer in the pipeline).

**Slice 1 — remove what got in, keep the next ones out:**

- **Delete an account.** Platform users → row → **Delete…**
  (`deleteUserAction` → `deleteUserAccount`, `src/lib/account-hygiene.ts`).
  Every FK to `user` is CASCADE (memberships, sessions, per-user
  settings) or SET NULL (authored content keeps its row, unattributed),
  so the delete is safe for tenant data. Refused for yourself, a
  superadmin (revoke first) and the last active admin of a workspace
  with other members (`deletionBlocker`, pure). Workspaces only that
  person belongs to are deleted too when the checkbox is on. The account
  goes first, then the emptied workspaces; pending verify / reset tokens
  are dropped. Audited `user.delete` in every surviving workspace and in
  the acting admin's own.
- **Clean up unverified sign-ups in bulk.** A panel above the list:
  **Preview** (`listUnverifiedPurgeCandidates`) lists accounts that never
  verified, are ≥ N days old (default 7, 1–365) and are alone in every
  workspace they hold (`purgeDecision`, pure); **Delete N accounts**
  (`purgeUnverifiedAccounts`) removes only the previewed ids still
  eligible — the delete re-checks "never verified" in its own WHERE —
  then their now-empty workspaces. One audit row, `user.purge_unverified`.
  A status filter (Everyone / Unverified / Disabled / No workspace) finds
  the rest.
- **Name rules.** `validatePersonName` (pure) on both sign-up paths:
  2–80 characters, letters (any script) / spaces / hyphens /
  apostrophes / periods / commas, no digits, links (`word.word`),
  addresses or emoji, and no keyboard mash (a token with > 2
  lower→upper flips, a > 6-consonant run or > 30 characters). Real
  names in the test set — "VanDerBerg", "Brzęczyszczykiewicz",
  "J.R.R. Tolkien", "李小龙" — pass.
- **Self-service bot checks** (only when `SIGNUP_MODE=open`; invites are
  token-authorised and exempt): a hidden honeypot field, the form's fill
  time (< 2.5 s, or missing because the endpoint was called directly),
  and a short list of disposable-inbox domains. Honeypot / timing hits
  are answered `{ ok: true }` and create nothing (logged), so a script
  gets no signal; a disposable domain gets a plain "use your work email".
  The 5-per-hour per-IP limit still runs first.
- Tests: `tests/ai/account-hygiene-logic.test.ts` (names, domains, bot
  signals, purge rule, delete guard); `tests/isolation/account-hygiene.test.ts`
  (guards, a shared workspace keeps its data and hears about it, a sole
  workspace goes only when asked, the purge takes exactly the previewed
  eligible accounts and their workspaces, audits).

**Slice 2 — trials (shipped: Slice 2a PR #320, Slice 2b PR #321; decisions 2026-10-04):** a public **Request
a trial** form (same name / honeypot / timing checks) into a
platform-level `trial_request` queue.
- **Who:** company email only — public mailboxes (Gmail, Outlook, Yahoo
  …) and disposable inboxes are refused; a domain an existing tenant
  already owns is pointed at that tenant's admin instead.
- **Approval:** a platform admin approves or declines every request in
  the SuperAdmin portal; nothing is created before that. Approval
  creates the workspace and its admin invite with
  `tenant_subscription.status = 'trial'`.
- **Length:** 14 days from approval (`trial_until`); a platform admin
  can extend a single trial.
- **At expiry without a plan: full editing, AI paused** (revised the
  same day from "read-only" — the user wants full editing on the
  platform). Members keep reading, writing, creating proposals,
  inviting, uploading and exporting; AI calls and the AI-powered
  features (auto-draft and chat, winner / protest analysis, compliance
  preflight and auto-map) pause and a banner points to Billing, until a
  plan is chosen or the trial is extended. Knowledge indexing
  (embeddings) keeps running so uploads stay searchable.

**Slice 2a — trial mechanics (2026-10-04):**

- `src/lib/trial-logic.ts` (pure): `trialState(status, trialUntil)` →
  none / active (days left) / expired; `TRIAL_DAYS = 14`;
  `extendedTrialEnd` (from the later of now and the current end);
  `TRIAL_PAUSED_FLAGS` = aiAutoDraft, winnerAnalysis, complianceMatrix
  (every flag in use that gates an AI action); banner and refusal wording.
- Gate: `getCurrentTier` carries `trial`; an ended trial switches off the
  AI flags only (`pauseAiFlags`) — bulk export and the rest keep the
  tier's value. `ensureFeature` refuses those flags and `enforceQuota`
  refuses the AI request / token keys with the trial message;
  proposals, seats and storage are not limited by trial expiry. The AI
  gateway refuses before the provider call (`quota_refused`, "trial
  ended"), which covers the streaming chat / draft routes too.
  Embeddings (knowledge indexing) keep running.
- `startTenantTrial` / `extendTenantTrial` / `convertTenantTrial`
  (`src/lib/tenant-subscription.ts`; audited `tenant.trial_start` /
  `_extend` / `_convert`; Stripe-paying workspaces refused) behind
  `trialAction` and a **Trial** box on `/admin/orgs/[id]`.
- `TrialBanner` under the top bar (days left; after expiry "editing
  carries on; AI features are paused") and a trial line on
  `/settings/billing`.
- No migration (`status = 'trial'` and `trial_until` exist since BL-16).
  Nothing changes for any workspace not on a trial; no code set
  `trial_until` before this slice, and Stripe's own trialing customers
  have no end date here, so they are never paused.
- Tests: `tests/ai/trial-logic.test.ts`; `tests/isolation/trials.test.ts`
  (start / refuse twice / Stripe refused; at expiry AI refused by flag,
  quota and gateway with no provider call while proposals, seats,
  storage and export pass; extend restores AI from today; convert;
  tenant B untouched; audits in A only).

**Slice 2b — Request a trial (2026-10-04):**

- **Queue.** `trial_request` (migration 0106; platform-level — the
  link to the tenant it becomes is `created_organization_id`, so it is
  not a tenant table): name, company email + domain, company, job title,
  message, status pending / approved / declined, decider, decline
  reason, source IP; one pending request per email (partial unique
  index).
- **Asking.** Public `/request-trial` page (linked from the invite-only
  sign-up page) → `POST /api/trial-request`: 3 per IP per hour, the
  sign-up honeypot / fill-time checks (fake success, nothing stored),
  `validateTrialRequest` (pure: the sign-up name rules; company email
  only — public mailbox and disposable domains refused; company 2–120
  characters, no links), a domain a tenant already owns is told to ask
  that tenant's admin, a repeat while pending gets the same "received"
  answer. Platform admins are emailed per new request (best-effort).
- **Deciding.** `/admin/trial-requests` (new "Trial requests" entry
  under Organizations & users; pending count in the portal header).
  **Approve** (`approveTrialRequest`) claims the request first so two
  admins can't both approve, creates the workspace named after the
  company with the requester's domain owned and the requester invited as
  admin (shared `provisionOrganizationWithAdminInvite`, also behind the
  "New organization" form now), then starts the 14-day trial; a failure
  before the workspace exists puts the request back. Audited
  `org.create`, `tenant.trial_start`, `trial_request.approve` in the new
  workspace. **Decline** keeps an internal reason, sends nothing,
  audited `trial_request.decline` in the admin's own log.
- Tests: `tests/ai/trial-request-logic.test.ts`;
  `tests/isolation/trial-requests.test.ts` (queue once, owned domain
  redirected, approve → workspace owning the domain + admin invite +
  14-day trial + audits, no second decision, decline creates nothing).

### BL-AUTH-DOMAIN — Domain-scoped tenant membership (platform-approved cross-domain access)
**Priority:** P0  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #276)

User request (2026-09-25): "by DEFAULT people CAN ONLY join the tenant
based on their email domain … no admin should be able to add anyone
from any other domain unless that domain access has been approved by
the platform admin. This is also to prevent multiple companies trying
to use the platform to save costs" (context: enablenow.com people were
added to the sysusa.com tenant by its own admins).

**Rule delivered:**
- Every organization carries `email_domains` (owned) and
  `approved_external_domains` (platform-approved) —
  `drizzle/0083_domain_scoped_membership.sql`, backfilled from active
  admins' addresses excluding public mailbox providers; a new org owns
  its first admin's domain. Public providers (gmail.com…) can never be
  tenant domains.
- A tenant-admin invite whose address is on neither list is
  **cross-domain**: the allowlist row is created with `cross_domain`
  and no `platform_approved_at`, no token is issued, nothing is emailed
  to the invitee, the platform admins are emailed, and the UI shows
  **Awaiting platform approval** (Copy link / Resend refused; Revoke
  allowed). A tenant with no domains on file allows nobody by default.
- Only a **platform superadmin** approves: **Cross-domain approvals**
  queue on `/admin` and on each tenant's Users page — **Approve** (stamps
  the invite, issues the link, sends the email), **Approve + allow
  domain** (also adds the domain to the tenant's approved list), **Deny**
  (revokes). A superadmin's own invite from another domain is stamped at
  creation. Tenant admins cannot edit either list; superadmins edit them
  on the tenant detail page (**Email domains** panel, with the current
  members from other domains listed for a decision).
- Enforced at every entry: `/api/register` refuses an unapproved invite
  before spending the token and refuses self-service sign-up for a
  domain an existing tenant owns; `/sign-up` renders an "awaiting
  approval" state; `attachPendingInvitesByEmail` (OAuth / sign-in) skips
  unapproved cross-domain invites; NextAuth open-mode provisioning never
  founds a shadow workspace for a domain a tenant already owns.
- Audit: `user.invite_held_cross_domain`,
  `user.invite_cross_domain_approve`, `user.invite_cross_domain_deny`,
  `tenant.approved_domain_add`, `tenant.email_domains_change`; `user.invite`
  carries `crossDomain` / `platformApproved`.
- Tests: `tests/ai/email-domain.test.ts` (pure rules) and a runtime case
  in `tests/isolation/invite-accept.test.ts` (held invite not attached
  until stamped). Docs: ADMIN_MANUAL §2.2 / §2.3 / §3.2 / §3.4,
  USER_MANUAL §1.5.

**Not in this pass:** retroactive removal of existing other-domain
members (listed, never auto-removed); notifying the requesting tenant
admin by email on approve / deny (they see the status on `/users`);
subdomain matching (`mail.acme.com` is a separate domain).

---

### BL-UI-ENABLENOW — The EnableNow look
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (#398)

Owner request (2026-10-21): "Look at this color palette
https://enablenow-website.vercel.app/design-system#colour and this
website https://enablenow-website.vercel.app/, can you make this platform
look pretty like this one using the colors provided including supporting
colors." The palette, type and component values were read from the live
site (its CSS variables and design-system page), not approximated.

**Delivered:**
- **Palette** (`globals.css`, both themes): EnableNow's slate neutrals and
  white paper; its brand blue scale as `cobalt` (the action colour is
  blue-600 `#2953d7` on every ground, `--c-action`); its supporting
  teal-700 and signal greens as success; its dark theme (dark-ground,
  dark-wash, dark-cool). Brass (attention), red (danger), indigo
  (review) and plum (pink team) have no EnableNow equivalent and keep
  FORGE's values. `border-layer/10` now lands on EnableNow's hairline.
- **Type:** Host Grotesk and Geist Mono, self-hosted with their OFL
  licences (Inter and JetBrains Mono removed). Headings are Regular with
  EnableNow's tight tracking; mono labels use its 0.06em tracking (a
  codemod replaced the wide `tracking-[0.2em]`-style classes with
  `tracking-label`). A latent cascade bug that left every page on the
  fallback font in dev (the `:root` fallbacks tied with next/font's
  class) is fixed with a zero-specificity `:where(:root)` block.
- **Shape:** EnableNow's radius scale (3 / 5 / 9 / 14 px) in the Tailwind
  config; cards are paper with a hairline and no shadow; its three
  buttons (solid primary, light, ghost) with a 1px lift; sans inputs on
  the strong hairline; the float shadow only for what floats; the page
  backdrop washes and grid removed.
- **Marks:** the diamond (`aur-diamond`) marks the current nav item and
  the page eyebrow; the active nav is a pale blue tint (the gradients
  and brass rail are gone); the header clock pulses in the signal green.
- **Fix on the way:** the header clock rendered the time on the server
  and in the browser, a hydration mismatch on every page; it now renders
  after mount.
- **Docs:** `docs/DESIGN_SYSTEM.md` rewritten for the EnableNow system.

---


### BL-PIPE-FUNNEL — The pipeline as a funnel
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (#418, #419)

Owner (2026-10-24): "I want to see a funnel on the pipeline dashboard,
and I should be able to click any part of the funnel and get the
details", to compare each stage with the next and see the win ratio.

**Delivered:** `PipelineFunnel` draws one band per stage, Identified at
the top and Won at the tip, each labelled beside it. The bands, each in its stage's colour, narrow in
even steps with a light rim for depth (the shape is the funnel, not a
chart; a data-driven taper bulged); the figure beside each band says how
many reached it, the share of the previous stage that did, and how many
sit there now (or their weighted value in value mode). `buildFunnelData`
now carries `reached` and `conversion` per stage, using the same rule as
Reports (`stageReached`: a lost bid reached Submitted; a no-bid left at
Qualification), so the two never disagree. Every segment and the won /
lost / no-bid figures open the dashboard filtered to that stage in the
page's window. A **Lessons from lost bids** link opens loss intelligence.

**Settled with the owner (2026-10-24):** the stage names. The reference funnel reads
Identified · Evaluated · Qualified · Captured · Developed · Submitted ·
Closed-Won · Archived; FORGE's are Identified · Sources sought ·
Qualification · Capture · Pre-proposal · Writing · Submitted · Won (with
Lost and No bid). The rename shipped as BL-PIPE-STAGES (#420).

### BL-PIPE-STAGES — Stage names from the reference funnel
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (#420)

Owner decisions (2026-10-24): rename the stages to the reference funnel's
names; merge Pre-proposal and Writing into one **Developed** stage
(existing Writing opportunities move to Developed); keep Lost and No bid
apart under one **Archived** label, so the win rate (won ÷ won + lost)
and loss intelligence keep working.

**Delivered:** labels only change, the stored keys do not, so the API
(`/api/v1/opportunities` still returns `identified`, `sources_sought`,
…), stage history, imports and saved searches keep working. Mapping:
identified → Identified, sources_sought → Evaluated, qualification →
Qualified, capture → Captured, pre_proposal → Developed, submitted →
Submitted, won → Closed-Won, lost → Archived · Lost, no_bid → Archived ·
No bid; short codes S1–S6, W, L, NB. Migration 0134 moves `writing` rows
to `pre_proposal`; the enum value stays (Postgres cannot drop one) and
`canonicalStage()` folds any straggler. Reports' funnel, the pipeline
funnel, the gate decision's next-stage order and the customer-history
labels all read from the one list.

### BL-CAP-MATRIX — Capability matrix as a questionnaire
**Priority:** P1  ·  **Effort:** M (three PRs)  ·  **Status:** ✅ shipped — A (#422), B (#423), C (#424), and the Qualified list's coverage column (#425); design approved (owner, 2026-10-25)

**Phase A delivered:** table `opportunity_capability_matrix` (migration 0135; org-scoped, one row per opportunity, questions and answers as JSON with the parse version), the question builder (`capability_questions` AI feature, standing questions in `src/lib/capability-matrix-types.ts`, prompt in `capability-matrix-prompt.ts`), the panel on the Evaluation tab (build, rebuild with answers carried over, reword, remove, answer with evidence and a partner), audit rows `opportunity.capability_questions.{build,answer,edit,remove}`, tests for the question set, the carry-over and the parse version. Relation to BL-STAB-9b: the solicitation page's AI-scored matrix (one cell per requirement, `capability_matrix` feature) stays as is; phase C reads its cells as suggested answers.

**Phase B delivered:** `src/lib/capability-coverage.ts` (coverage over answered, applicable questions with the kind weights; shall coverage; the gap list; partner needed on any shall-level partner gap or shall coverage under 70%; the PWin feature gated to 5+ answers and 60% answered), `PwinFeatures.capability` with the factors `capability` (linear, ±1.0 log-odds) and `capability_gap` (−0.3 while a shall gap has no partner) in `scoreFeatures`, `computePwin` loading the org-scoped row, the four-figure summary and gap list at the top of the panel, tests for the arithmetic, the gate and the factors. Deferred from the design: showing coverage on the pipeline's Qualified drill list (small, UI only; with C or later).

**Phase C delivered:** column `opportunity_capability_matrix.suggestions` (migration 0136; keyed by question id, never read by coverage or PWin), `src/lib/capability-suggestions.ts` (pure: suggestions from the BL-STAB-9b matrix cells by requirement reference with the weakest cell deciding and the strongest cited; carry-over of the company-fact standing answers s2, s5, s6, s7 from the most recent earlier questionnaire; acceptance of the AI's suggestions with sources limited to the evidence shown and "proven" downgraded without one; the merge that skips answered questions and lets the matrix and prior answers lead), the `capability_suggestions` AI feature (standard class, one call over the organisation's past performance and up to 40 Brain-ranked knowledge entries, prompt in `capability-suggestions-prompt.ts`, gated by `aiAutoDraft`, the request quota and 10 runs per org per hour), `suggestCapabilityAnswersAction` and `dismissCapabilitySuggestionAction`, Confirm / Dismiss under each suggested question, audit rows `opportunity.capability_questions.suggest` and `.dismiss` and `fromSuggestion` on a confirmed answer.

**Qualified list delivered:** the opportunities list opened from the funnel's Qualified band (or `/opportunities?stage=qualification`) adds a Coverage column from each opportunity's confirmed answers, with "partner" when the questionnaire flags one; one org-scoped query over the listed ids, loaded for that stage only.

Owner (2026-10-24): "a questionnaire that should be based on the
requirements and capabilities in the RFP/RFI and the customer should be
able to answer these questions to determine the PWIN and if there is a
need for a partner." Phase 3 of BL-VISION-AUTOPILOT. Rule from the same
day: FORGE does as much as it can, and a person approves everything.

**What it is.** On an opportunity with a parsed solicitation, a
**Capability matrix** panel (on the Evaluation tab, beside the bid /
no-bid gate). **Build the questionnaire** asks FORGE to read the
solicitation's extracted requirements (`shall` / `should` / `may`, each
with its reference), Section M's evaluation factors, and the notice's
set-aside, NAICS, clearance and certification facts, and to draft 10 to
20 questions, each naming the requirement references it covers. A fixed
set of standing questions is always included: incumbency, clearances,
key personnel, relevant past performance in the last 3 to 5 years,
certifications (CMMC, ISO, FedRAMP where named), facility, financial
capacity for the contract's size, geographic presence, and set-aside
eligibility. The person reviews the questions, can edit or drop any, and
answers each one.

**The answer.** One of: **Have it, proven** (with a past-performance or
knowledge-base citation), **Have it, unproven**, **Partial**, **Gap:
partner needed** (with an optional partner from Companies, relationship
teaming partner or subcontractor), **Gap: no plan**, **Not applicable**;
plus a free-text evidence line. Questions and answers are stored per
opportunity and versioned by the solicitation parse they came from, so a
re-parse offers a rebuild without losing answers to unchanged questions.

**What comes out.**
- **Coverage:** the weighted share of `shall` requirements covered
  (proven 1.0, unproven 0.75, partial 0.5, partner named 0.6, gap 0),
  with `should` at half weight and `may` at a quarter. Shown as a figure
  with the uncovered references listed.
- **Partner needed:** set when any `shall` requirement is answered "Gap:
  partner needed", or coverage is under the threshold (proposed 70%).
  The panel lists the gaps and the candidate partners named, and links
  to Companies to add one.
- **PWin:** a new feature `capability: { coverage, shallGaps,
  partnerCovered }` on `PwinFeatures` and one new factor, "Capability
  coverage", in log-odds (proposed: linear, from -1.0 at 0% to +1.0 at
  100%, 0 at 50%, and -0.3 extra while a `shall` gap has no partner).
  An unanswered questionnaire adds nothing, so PWin does not move until
  a person has answered. The five human evaluation scores are not
  overwritten; the panel only suggests revisiting Resource availability
  when coverage and that score disagree by more than 30 points.
- **Compliance matrix:** questions carry the same requirement references
  as the compliance matrix items, so a later slice can show "partner"
  on a compliance row.

**Phases (one PR each, under 1,500 lines, manuals updated in each):**
- **A — questions and answers:** table `opportunity_capability_matrix`
  (org-scoped; questions and answers as JSON with the parse version),
  the AI question builder with the standing questions, the panel to
  review, edit and answer, audit rows for build and answer, and the
  Evaluation tab link.
- **B — coverage, partner flag and PWin:** the coverage calculation, the
  partner-needed rule and gap list, the PWin feature and factor with a
  calibration note, the pipeline funnel's qualified-stage tie-in
  (coverage shown on the Qualified tile's drill list), tests for the
  arithmetic.
- **C — suggested answers:** FORGE pre-fills answers from past
  performance, the knowledge base and prior questionnaires, marked
  "suggested" with the evidence it used; the person confirms or changes
  each one before it counts. Nothing suggested affects coverage or PWin
  until confirmed.

**Owner decisions (2026-10-25), all as proposed:** the six-option answer
scale; teaming flagged under 70% coverage of `shall` requirements; the
PWin factor up to ±1.0 log-odds; any member on the opportunity may
answer (the same rule as the bid / no-bid scores). Phase A started once
the design PR (#421) merged.

### BL-COMPANY-MODEL — FORGE's account of the company, approved by a person
**Priority:** P1  ·  **Effort:** L (three PRs)  ·  **Status:** ✅ shipped — design (#426), 1a (#427), 1b (#428), 1c readers (#429); design approved as proposed (#426 merged 2026-10-26: admins approve, the listed staleness triggers, the scout switches first, keywords proposed into Settings)

**Phase 1a delivered:** tables `organization_model` (one row per org: the draft with its sources, model and prompt version; the approved body with its version, approver and time; `stale_reasons` for 1b) and `organization_model_version` (migration 0137); `src/lib/company-model.ts` (the body schema shared by the AI answer and a person's edit, the acceptance pass that keeps only evidence the build showed and downgrades "proven" without it, the edit sanitiser, the section-change count); `company-model-prompt.ts` and `company-model-inputs.ts` (profile, up to 40 capability / past-performance / personnel entries with the capability statement first, the last 20 decided bids with loss reasons, up to 200 confirmed questionnaire answers; every evidence id labelled); the `company_model` AI feature; actions build / save draft / approve / discard (org admins; audit `organization.model.{build,edit,approve,discard}`); the Settings → Company model page with the draft editor beside the approved version, in both sidebar trees; tests for the acceptance pass, the sanitiser and the prompt.

**Phase 1b delivered:** `src/lib/company-model-staleness.ts` (pure: the reasons from the counts since approval, plus the past-performance and NAICS comparison against the sources recorded at build time, which now carry `naicsCodes`; `changedSections` for the editor), `company-model-stale.ts` (the bounded, org-scoped check the brain-index cron runs first, writing `stale_reasons` only when they change; the cron body reports `companyModelsChecked` / `companyModelsStale`), the Command Center `CompanyModelNudgePanel` for admins (changes since approval with Review, or "Not approved yet" with Build it), and the editor's **changed** markers per section beside the approved version. No migration.

**Phase 1c delivered:** `src/lib/company-model-read.ts` (`getApprovedCompanyModel`: the approved body only) and the readers: the scout's `capabilitiesOf` returns the model's summary and capabilities first (`companyModelAsCapabilities`) with the entries as the fallback and a run note; the questionnaire's suggestion prompt and action take the model's capabilities as `model:<ref>` sources (new source kind `model`); `SectionDraftSnapshot.companyModel` and `OpportunitySnapshot.companyModel` with a rule each (`section_draft`, `opportunity_brief` and `capability_suggestions` prompt versions bumped); decision 4: `adoptCompanyModelKeywordsAction` and the "Keywords the scout does not search yet" panel (audit `organization.model.keywords`). No migration.

Phase 1 of BL-VISION-AUTOPILOT: "FORGE learns each subscribed customer's
business model, capabilities, NAICS codes and what they actually do under
them." Rule from the same day: FORGE does as much as it can, and a person
approves everything.

**Why.** Every AI feature today reads a different slice of the company:
onboarding reads the registration, the scout's triage reads the
capability-statement entry and a few other capability entries, the
section drafter reads the profile and the Brain, the questionnaire's
suggestions read past performance and the Brain. None of them learns
from outcomes. The company model is one record all of them read, built
by FORGE from everything it has, and corrected and approved by a person.

**The record.** Table `organization_model` (org-scoped, one current row;
every saved state also in `organization_model_version`, as the knowledge
entries keep theirs):
- `summary` — what the company does, one or two paragraphs in plain words;
- `capabilities[]` — `{ name, description, strength: proven | unproven |
  partial, evidence[] }`, evidence being references to knowledge entries,
  past-performance rows, won proposals and confirmed questionnaire
  answers;
- `naicsWork[]` — `{ code, whatWeDo }`: what the company actually does
  under each code it lists, not the code's dictionary meaning;
- `customers[]` — `{ agency, work, outcomes }` from past performance and
  decided pursuits;
- `differentiators[]`, `gaps[]` (what the questionnaires keep answering
  as a gap and what lost bids keep citing) and `partners[]` (the companies
  that have covered gaps);
- `keywords[]` — search terms derived from the above (the seed for phase
  2's own keyword list; until then they are proposed into Settings →
  scout keywords for a person to accept);
- `sources` — what the build read (entry ids, proposal ids, questionnaire
  ids, outcome counts), with `generatedAt`, `model` and the prompt
  version;
- `status` draft | approved, `approvedByUserId`, `approvedAt`, and
  `staleReasons[]`: what changed since the approval.

**How it is built.** Settings → **Company model** (a new tab) → **Build
the model**: one structured AI call (`company_model`, standard class,
gated by `aiAutoDraft` and the request quota, 5 per org per hour) over
the organisation profile (NAICS, PSC, set-asides, vehicles, clearances,
past performance, keywords), the capability statement and up to 40
Brain-ranked capability, past-performance and personnel entries, the last
20 decided pursuits with the loss reasons Loss intelligence holds, and
every confirmed capability questionnaire answer across opportunities.
Rules in the prompt: every capability cites its evidence; nothing is
invented; a gap comes from evidence, never from silence. The page shows
the draft beside the approved version, every field editable inline;
**Approve** makes it the current model and writes the version. Until a
draft is approved, readers use the previous approved version, or with
none, what they read today. A new tenant's first build runs from the
registration alone (replacing the one-off onboarding draft) and says so.

**Staying current.** A nightly step in the existing brain-index cron
marks the approved model stale, with the reason, when a proposal outcome
is recorded, a questionnaire gains five or more confirmed answers, a
capability entry is added or edited, or the profile's NAICS or past
performance change. The Command Center shows "Company model: 3 changes
since approval — Review"; **Rebuild** drafts the revision as a diff
against the approved version, and a person approves it. Nothing approves
itself.

**Readers.** The scout's triage reads the approved model's summary and
capabilities in place of the capability entries; the questionnaire's
suggested answers get the model's capabilities as evidence sources,
cited as `model:<capability>`; the section drafter's company context
reads the summary and differentiators; the pursuit brief names the gaps
and partners. Each reader keeps its present fallback when no approved
model exists.

**Phases (one PR each, under 1,500 lines, manuals updated in each):**
- **1a — the record and the page:** tables and migration, the build
  action and prompt, the Settings tab with inline edits and Approve,
  audit rows `organization.model.{build, edit, approve}`, tests for the
  prompt input, the evidence filtering and the version write.
- **1b — staying current:** the staleness step in the cron with its
  reasons, the Command Center nudge, Rebuild as a diff against the
  approved version, tests for the triggers.
- **1c — readers:** the scout, the questionnaire suggestions, the
  drafter and the pursuit brief switch to the approved model, each with
  its fallback and a test that the fallback still holds.

**Decisions for the owner:**
1. Who may approve: org admins only (proposed), or any Capture role too.
2. The staleness triggers as listed, or a shorter list.
3. Which reader switches first: the scout (proposed), since it runs
   nightly and its triage quality is the most visible.
4. Derived keywords: proposed into Settings for a person to accept
   (proposed), or merged into the scout profile on approval.

### BL-LESSONS-LOOP — Lessons from every outcome, read back by the next bid
**Priority:** P1  ·  **Effort:** L (three PRs)  ·  **Status:** ✅ shipped — design (#430), 4a (#431), 4b (#432), 4c the loop (#433)

**Phase 4a delivered:** tables `opportunity_lesson` and `opportunity_lesson_application` (migration 0138); `src/lib/lessons.ts` (kinds, sources, statuses, the draft schema, the acceptance pass that keeps only shown evidence, drops repeats and pins an unscoped lesson to the bid's agency and NAICS, the edit sanitiser and the matching rule `lessonsMatching` for 4b); `lessons-prompt.ts` and `lessons-draft.ts` (`draftLessonsForProposal`: outcome, debrief, the proposal's winner analyses, unresolved review comments, the top loss patterns and the lessons already recorded; feature `lessons_extract`; `listLessons`); the hooks in `saveOutcomeAction` (a newly recorded won or lost outcome) and `saveDebriefAction` (a debrief just marked held), best-effort; actions draft / create / confirm / update / retire (Capture and Admin confirm; audit `opportunity.lesson.{draft,create,confirm,edit,retire}`); `LessonsList` on the Outcome tab and the new Platform Intelligence → Lessons page, in the sidebar; tests for the acceptance pass, the matching rule, the sanitiser and the prompt.

**Phase 4b delivered:** `src/lib/lessons-read.ts` (`lessonsForContext`: confirmed lessons matched on section kind, agency and NAICS, newest first, up to 8; `recordLessonApplications`: a produced draft citing `[Lesson n]` writes one application row per lesson, proposal and section and bumps `applied_count`, with `parseLessonCitations` pure and tested); the drafter's `SectionDraftSnapshot.lessons` block and rule with both runners (the action and the streaming route) recording applications, holdout drafts excluded; the Evaluation tab's `LessonsThatApplyPanel`; `OpportunitySnapshot.lessons` and a rule in the pursuit brief; the company model build reads confirmed avoid and watch lessons as `lesson:<id>` gap evidence (prompt versions `section_draft`, `opportunity_brief`, `company_model` bumped). No migration.

**Phase 4c delivered:** `loopStateOf` and `lessonLoopSummary` (pure, tested); `recordLessonOutcomes` called from `saveOutcomeAction` so every application on a decided proposal learns the result; `listLessons` returns each lesson's applications with the proposal and its outcome; the Lessons page's loop line per confirmed lesson (Closed the loop / Did not help / Applied, bid undecided / Not yet applied, each bid linked) and the applied and closed counts in the eyebrow; `LessonsNudgePanel` on the Command Center for Capture and Admin users while proposed lessons wait; the "Lessons closed the loop" figure in the Reports header (`lessonLoopStats`). No migration.

Phase 4 of BL-VISION-AUTOPILOT: "keeps learning as each opportunity
progresses and closes, so the lessons from every outcome raise the next
proposal's chances." Rule: FORGE does as much as it can, and a person
approves everything.

**What exists, and the gap.** An outcome carries free-text lessons and
reason codes; a debrief carries strengths, weaknesses and improvements;
Loss intelligence detects patterns across decided bids; the drafter
already reads debrief weaknesses and winner-analysis gaps as writing
signals; the recompete radar and the pursuit brief show a similar past
bid's lessons line. None of it is a record a person confirmed, none is
matched to the next bid on purpose, and nothing shows whether a lesson
was ever applied or whether applying it worked.

**The record.** Table `opportunity_lesson` (org-scoped): the opportunity
and proposal it came from; `source` (outcome, debrief, winner analysis,
review, questionnaire, manual); `kind` do | avoid | watch; `text` (one
sentence, imperative: "Price the transition at cost; we lost VA ITSM on
price by 8%"); `appliesTo` (agency, NAICS codes, section kinds, capability
names, any of which may be empty); `evidence[]` (the outcome, debrief,
analysis or comment ids it came from); `status` proposed | confirmed |
retired, with who confirmed and when; `appliedCount`. Table
`opportunity_lesson_application`: the lesson, the proposal and section
it was applied in, by whom, and the outcome of that proposal once
decided.

**How lessons are drafted.** When an outcome is recorded or a debrief is
closed, one AI call (`lessons_extract`, standard class, gated by
`aiAutoDraft` and the request quota) reads the outcome's reasons and
free text, the debrief, the winner analysis, the open reviewer comments
on the losing sections and the loss patterns that match, and drafts up
to eight lessons, each with its evidence ids and what it applies to. They
sit as **proposed** on the proposal's Outcome tab and on Loss
intelligence → **Lessons**; a person edits and **Confirms**, or retires.
Anyone may also write a lesson by hand. Nothing proposed is read by
anything.

**Who reads confirmed lessons.**
- **The drafter:** the lessons whose `appliesTo` matches the section
  kind, the agency or a NAICS code go into `patternIntel.lessons` with a
  rule to apply each one and cite it as `[Lesson n]`; a citation in the
  saved body records an application.
- **The Evaluation tab:** "Lessons that apply" beside the scorecard, the
  confirmed lessons matching the agency, NAICS or a recompete, each with
  the bid it came from.
- **The pursuit brief:** the same list in the snapshot, with a rule to
  name a lesson when it bears on the call.
- **The company model's gaps** (BL-COMPANY-MODEL): the build reads
  confirmed lessons of kind avoid as gap evidence.

**The visible loop.** Loss intelligence → **Lessons** lists every lesson
with the bid it came from, the proposals it was applied in, and how those
ended: a lesson applied in a later bid that was won reads **closed the
loop**; one applied and lost again reads **did not help**, with the bid;
one never applied reads **not yet applied**. The Command Center nudges
when proposed lessons wait for confirmation.

**Phases (one PR each, under 1,500 lines, manuals updated in each):**
- **4a — the record:** the two tables and migration, the extraction
  feature and prompt, the proposed → confirmed flow on the Outcome tab
  and the Lessons page, manual lessons, audit rows
  `opportunity.lesson.{draft, confirm, edit, retire}`, tests for the
  acceptance pass and the matching rule.
- **4b — readers:** the drafter's `patternIntel.lessons` with citations
  recorded as applications, the Evaluation tab's "Lessons that apply",
  the brief's list, the company model's gap evidence; prompt versions
  bumped; tests for the matching and the citation parse.
- **4c — the loop:** application outcomes filled in when a proposal is
  decided, the loop states on the Lessons page, the Command Center
  nudge, a count on Reports.

**Owner decisions (2026-10-27), all as proposed:** Capture and Admin
roles confirm a lesson; FORGE drafts them on outcome recorded and on
debrief closed; the drafter reads them first; retired lessons are kept
and shown greyed. Phase 4a started once the design PR (#430) merged.

### BL-NEXT-ACTION — FORGE proposes the next action, and prepares it, for a person to approve
**Priority:** P1  ·  **Effort:** L (three PRs)  ·  **Status:** ✅ shipped — design approved as proposed (#434); 5a the rules and the record (#435); 5b the organisation view (#436); 5c preparing ahead (#437)

**Phase 5a delivered:** table `opportunity_next_action` (migration 0139; org-scoped, one open row per opportunity and kind, with the rule, the evidence, the priority, the due-by, the stage when proposed, the status and who decided); `src/lib/next-actions.ts` (pure: the twenty-one rules of the design's table, one per kind, each with `holds` and `done`; the due-date escalation; `rankActions`; `reconcileNextActions`, which refreshes open rows, closes them as done or superseded from the state, honours a 14-day dismissal at the same stage and never opens two rows of one kind; `mayDecideNextAction`); `next-action-state.ts` (one pursuit's state in one scoped pass: solicitation parse status, evaluation, questionnaire coverage and partner call with waiting suggestions, brief, incumbent, the latest proposal's sections, caps, compliance mapping, reviews, open comments, scan, outcome and debrief, proposed lessons); `next-action-sync.ts` (`syncNextActions` on page open and `refreshNextActions` in the brain-index cron, bounded to 300 pursuits; `decideNextAction`); the **Next action** panel on the opportunity and proposal overviews with Go, Done and Not now; audit rows `opportunity.next_action.{propose,done,dismiss}`; tests per stage, for the at-risk rule, the escalation, the reconciliation and the permission.

**Phase 5b delivered:** `src/lib/next-action-read.ts` (open rows joined to their opportunities, org-scoped; `rankOrgActions` pure: the reader's own pursuits first, then priority, due date and rule order); the Command Center's **Next actions** panel (eight at most, grouped by pursuit with stage, days to due and "yours", At risk in red, nothing when nothing is proposed); the pipeline brief's `nextActions` snapshot block and rule (`pipeline_brief` 2026-10-31.1, the open actions in the snapshot key); the weekly digest email's "Next actions on your pursuits" (the reader's own pursuits, priority now or this week, five at most, once per reader per run); Reports' **Next actions taken** (`nextActionStats` by `decided_at` over the range, `nextActionsTakenRate` pure); tests for the ranking, the rate and the digest lines. No migration.

**Phase 5c delivered:** `src/lib/next-action-prepare.ts` (the nightly prepare step in the brain-index cron, after the rules and skipped in stub mode: open proposed rows of the five preparable kinds, most urgent first; per organisation the **Prepare ahead** switch and `aiAutoDraft`; one attempt per kind per pursuit per night and six section drafts per organisation per night as rate-limit counters; the outline by `bootstrapProposal`, the questionnaire by `buildCapabilityQuestions` then `suggestCapabilityAnswers`, both moved from the actions into `capability-matrix-build.ts` so a session is not needed, compliance by `autoMapAndApply` at high confidence, each not-started section by `runSectionDraft` landed with `applyAsTrackedChanges` on an empty document so the status stays Not started, the scan by `markScanDirty`; the row becomes `prepared` with a `PreparedRecord`); `reconcileNextActions` keeps a prepared row visible for seven days after its rule stops holding; the Next action panel shows "Prepared overnight" with `preparedSummary` and a Review button, prepared rows first; the Command Center marks them Prepared; **Settings → AI Engine → Prepare ahead** (`custom_overrides.prepareAhead`, `setPrepareAhead`, audit `ai_engine.prepare_ahead.update`, default on); Reports' **Prepared drafts taken up**; audit `opportunity.next_action.prepare` and `proposal.section.prepared_draft`; tests for the summary and the prepared-row reconciliation. No migration.

Phase 5 of BL-VISION-AUTOPILOT, the end state: "FORGE proposes the next
action at each stage and drafts more of the proposal unprompted, with a
person approving." Rule from the owner (2026-10-24): FORGE does as much
as it can, and everything needs a person's approval. Depends on phases
1, 3 and 4, all shipped.

**What exists, and the gap.** Each stage already has its tools: the
pursuit brief (with a free-text "next actions" list the brief writes
once and nobody tracks), the evaluation scorecard and the gate, the
capability questionnaire with its coverage and partner call, the
outline from Section L, the drafter, compliance auto-map, the colour
teams with the AI pre-review, the health scan, the outcome, the
debrief and the lessons. The Command Center shows counts, the next
deadline, and three nudges (setup, company model, lessons). Nothing
says, for each pursuit, *the next thing to do is this, because of
that*; nothing does the preparable part of it ahead of the person; and
nothing records whether what FORGE suggested was done.

**The record.** Table `opportunity_next_action` (org-scoped, cascade
on the opportunity): the opportunity, and the proposal when the action
is proposal-side; `kind`, one of a fixed vocabulary (below); `title`
(one line: "Answer the 7 open questionnaire questions"); `reason` (one
or two sentences naming the signal: "Due in 12 days; coverage is
counting at 58% and the shall question on FedRAMP has no partner");
`href` (where the action is done); `priority` now | this_week | later;
`dueBy` (derived from the response date and the stage); `stage` when
proposed; `rule` (the rule id, for the audit trail and the tests);
`evidence` (the ids the rule read: the questionnaire, the brief, the
review); `status` proposed | prepared | done | dismissed | superseded,
with who and when; `prepared` (what FORGE did ahead: the ids of the
drafted sections, the built outline, the questionnaire; phase 5c);
`snoozedUntil` on a dismissal. One open row per opportunity and kind.

**How actions are proposed: rules first, not a model.** A pure rule
set (`src/lib/next-action-rules.ts`, tested) reads one pursuit state
(`next-action-state.ts`, loaded in one pass per opportunity: stage,
response and award dates, the solicitation's parse status, whether an
evaluation is saved, the questionnaire's questions, answers, coverage,
partner call and waiting suggestions, the last brief's call, PWin,
competitors recorded, the proposal and its stage, section statuses and
page caps, the share of compliance items mapped, open and closed
reviews, open review comments, the last health scan's findings,
submitted at, the outcome, the debrief, proposed lessons) and returns
up to three actions, ranked by priority then due date. Deterministic,
explainable, free: no AI call decides what to do next; the AI is used
only to *do* the preparable work (5c). The rules by stage:

| Stage | Proposes, when |
|---|---|
| S1 Identified | **Parse the solicitation** when one is attached and unparsed · **Score the evaluation** when none is saved · **Write the brief** when none exists · **Take the gate decision** when due within 14 days and no decision |
| S2 Evaluated | **Build the questionnaire** when the solicitation is parsed and none exists · **Answer the questionnaire** (N open; M suggestions waiting) · **Take the gate decision** when the rollup is saved and coverage is counting |
| S3 Qualified | **Find a partner** when the questionnaire says one is needed (links Companies) · **Record the incumbent** when no competitor is marked incumbent · **Create the proposal** when due within 45 days and none exists |
| S4 Captured | **Create the proposal** when none exists · **Build the outline** when the proposal has no sections and the solicitation is parsed |
| S5 Developed | **Draft the N sections not started** · **Map compliance** when under 80% of items are mapped · **Start the pink team** when every section is at least draft complete and no review has run · **Resolve the M open comments** · **Tighten K sections over their cap** · **Run the health scan** when the last one is older than the last section save · **Submit** when due within 3 days and the gold team passed |
| S6 Submitted | **Record the outcome** when the award date has passed, or 60 days after submission · **Hold the debrief** when lost and none is held |
| Closed | **Confirm the N proposed lessons** · **Hold the debrief** when lost and none |
| Any active | **At risk** when due within 7 days and the proposal is before red team, or due within 14 days with no proposal: priority now, with the reason |

Every rule has an id, the evidence it cites, and a **done** test: the
state that means the action happened (an evaluation saved, a
questionnaire built, a review started). Recompute runs nightly in the
Brain index cron (as the company-model staleness does) and when an
opportunity or proposal page opens; a rule that still holds keeps its
row, one whose done test passes marks the row **done** (with the time,
by the state, not by a click), one that stops holding for another
reason marks it **superseded**. A dismissal snoozes the rule for 14
days ("Not now") or until the stage changes.

**Where it shows.**
- **The opportunity's overview** and **the proposal's overview**: a
  **Next action** panel at the top of the right column: the first
  action with its reason and a button to where it is done, the second
  and third beneath, each with **Done** (when the state cannot tell,
  such as "find a partner") and **Not now**. Everyone sees it; the
  pursuit's owner, Capture and Admin may dismiss.
- **The Command Center**: a **Next actions** panel across the
  organisation, the signed-in user's own pursuits first, then the
  rest, at most eight, grouped by pursuit with the stage and days to
  due; **At risk** rows carry the red tag. Renders nothing when
  nothing is proposed.
- **The pipeline brief** reads the open actions as input (prompt
  version bumped), so "Priorities this week" names them rather than
  guessing.
- **The weekly digest** email adds the reader's open actions of
  priority now and this week.
- **Reports** adds **Next actions taken**: done ÷ (done + dismissed)
  over the range, and, with 5c, the share of prepared drafts accepted.

**Preparing ahead (5c), with approval.** When an action is one FORGE
can do itself, the nightly job does it and the row becomes
**prepared**, so the person reviews instead of starting from nothing:
- **Build the outline** (the Section L bootstrap) for a proposal with
  no sections;
- **Build the questionnaire** and run **Suggest answers** when the
  solicitation is parsed;
- **Map compliance** (auto-map) when under 80% is mapped;
- **Draft the sections not started**, in priority order, each landing
  as a **tracked insertion authored FORGE AI** (the BL-AIP-6
  mechanism), so the section stays Not started until someone accepts
  the change, and reads as a suggestion in the editor;
- **Run the health scan** when it is stale.
Every prepared item is something a person then accepts, confirms, maps
or rejects; nothing prepared changes a decision, a stage, a status or
a submission. Gated per tenant by `aiAutoDraft` and the request quota;
capped at **six section drafts per organisation per night** and one
outline, questionnaire, auto-map and scan per proposal per night;
holdout drafts excluded. An admin switch, **Settings → AI Engine →
Prepare ahead**, turns it off (default on where `aiAutoDraft` is on);
the panel says "FORGE drafted 3 sections overnight; review them".
Lessons (phase 4) apply to these drafts as to any other, so the loop
keeps closing.

**Audit.** `opportunity.next_action.{propose, prepare, done, dismiss}`
on the opportunity, with the rule id and the evidence; a prepared draft
also leaves the section's own audit row as today.

**Phases (one PR each, under 1,500 lines, manuals updated in each):**
- **5a — the rules and the record:** the table and migration, the
  state loader, the rule set with a test per rule (holds, done,
  superseded), the nightly recompute, the panels on the opportunity
  and proposal overviews with Done and Not now, the audit rows.
- **5b — the organisation view:** the Command Center panel, the
  pipeline brief's input, the digest lines, the Reports figure.
- **5c — preparing ahead:** the nightly prepare step for the five
  actions above, the tracked-insertion landing for drafts, the cap,
  the admin switch, the prepared state in the panels, the accepted
  share in Reports.

**Decisions for the owner:**
1. Rules, not a model, decide the next action; the AI only prepares
   the work. (Proposed: yes. An AI "what next" call per pursuit per
   night would cost more and explain less.)
2. Which actions FORGE may prepare overnight: outline, questionnaire
   with suggested answers, compliance auto-map, section drafts as
   tracked insertions, health scan. (Proposed: all five.)
3. The nightly cap: six section drafts per organisation, one of each
   other kind per proposal. (Proposed: yes; the cap is a constant an
   admin cannot raise, the switch turns it off.)
4. Default of **Prepare ahead**: on wherever `aiAutoDraft` is on.
   (Proposed: on. Off would make phase 5 opt-in.)
5. Who may dismiss: the pursuit's owner, Capture and Admin. (Proposed:
   yes; everyone sees.)
6. Notification: digest lines only, no in-app notification per action.
   (Proposed: digest only; "At risk" already reaches people through
   the deadline rules.)

### BL-VISION-AUTOPILOT — FORGE learns the business and owns more of the lifecycle
**Priority:** P1  ·  **Effort:** XL  ·  **Status:** 🔄 phases 1 (BL-COMPANY-MODEL, #426–#429), 3 (BL-CAP-MATRIX, #422–#425) and 4 (BL-LESSONS-LOOP, #430–#433) shipped; phase 5 shipped as BL-NEXT-ACTION (design #434, 5a #435, 5b #436, 5c #437); phase 2 (keywords and more sources) partly delivered: keywords adopted from the company model (#429), one Scout page (#458, #459), the bid inbox (#460 to #462), capability fit (#492); connectors to other portals remain under BL-SCOUT-PORTALS, to be sized with the owner

Owner vision (2026-10-24): FORGE learns each subscribed customer's
business model, capabilities, NAICS codes and what they actually do under
them; builds its own keyword list from that and scouts opportunity sites
across federal, state, local and commercial; evaluates each find against
the customer and returns a prioritised list with the reasoning; generates
a capability matrix on request; and keeps learning as each opportunity
progresses and closes, so the lessons from every outcome raise the next
proposal's chances. Over time FORGE owns the proposal lifecycle.

**What exists today, and the gap, per phase:**
- **1. The customer model.** Exists: the organisation profile (NAICS,
  set-asides, vehicles, past performance, keywords), the knowledge base
  and corpus, the Brain. Gap: FORGE does not yet write its own account of
  "what this company actually does", nor keep it current from new
  proposals, wins and losses without someone editing it.
- **2. Keywords and scouting.** Exists: the nightly SAM.gov scout on the
  org's keywords and NAICS, eBuy and GSA pastes, source requests. Gap:
  keywords FORGE derives itself from the customer model; sources beyond
  SAM.gov (state and local portals, commercial), each of which needs its
  own adapter and terms of use; one scout queue across sources.
- **3. Evaluation and the prioritised list.** Exists: PWin with
  calibration, opportunity triage, the Scout page's finds. Gap: one
  ranked list with the reasons written out per find, grounded in the
  customer model; a capability matrix (our capabilities against the
  opportunity's requirements) generated on request. The compliance
  matrix is the requirement-side half of this.
- **4. Learning from outcomes.** Exists: loss intelligence, outcome
  insights, the round debrief, the golden eval, PWin movers. Gap: lessons
  captured per opportunity as a structured record that the drafter and
  the evaluator read back, and a visible loop from "we lost because" to
  "the next proposal did this differently".
- **5. Owning the lifecycle.** The end state: FORGE proposes the next
  action at each stage and drafts more of the proposal unprompted, with
  a person approving. Depends on 1 to 4.

**Owner answers (2026-10-24):**
- **Sources:** all 51 state portals, on the backlog for now; each needs
  its own adapter and terms-of-use check (phase 2).
- **Capability matrix:** a questionnaire built from the RFP/RFI's
  requirements and capabilities; the customer answers it, and the
  answers feed the PWin and say whether a partner is needed (phase 3;
  design in BL-CAP-MATRIX).
- **Stages:** renamed to the reference funnel's (BL-PIPE-STAGES).
- **Autonomy:** FORGE does as much as it can, and everything needs a
  person's approval (phase 5).

### BL-BRAND-FORGEAXI — The ForgeAXI brand: Ice / Midnight, Inter, the logo

**Priority:** P1  ·  **Effort:** L (three PRs after the standard)  ·  **Status:** 🔄 the standard is recorded (PR #517); the look shipped (PR #518); the name on every screen shipped (PR #521); emails with the logo shipped (PR #522); prompts, reports and PDFs shipped (PR #524); both manuals shipped (PR #525); the type sizes follow, on hold (owner, 2026-12-01: Scout first)

**The descriptor changed (owner, 2026-12-02; PR #539).**
Asked, with a screenshot of the page footer: "change the Description of
the Acronym 'ForgeAXI · Proposal Lifecycle Platform' across the
platform to 'ForgeAXI — Framework for Optimized Response Generation &
Execution'". This reverses part of the rebrand of 2026-11-26, which
had dropped that expansion, and it changes a locked decision of the
brand standard (§3.2 and §16), so the standard and `CLAUDE.md` are
changed with it. Changed: the footer of every page behind sign-in, the
public pages' header and footer, the sign-in and sign-up cards, the
browser tab's title, the footer of every email, the README and the
User Manual's title page. Not changed: sentences that describe the
product as "a proposal lifecycle platform", and the standard's
"Category" line (§18).

**Ask (owner, 2026-11-26):** "Here is your ForgeAXI logo and brand guide,
please update your information and follow this to rebrand the platform
and introduce the logo."

**The standard.** `docs/brand/BRAND_GUIDELINES.md` is the owner's file,
unchanged: version 1.0, "Foundation Brand Standard". Its locked decisions
(§16) are the brand name **ForgeAXI**, Midnight `#101D35`, Ice `#45CBE8`,
White, Inter (Aptos in Microsoft 365), a horizontal logo with the emblem
on the left, the line "One connected pursuit. From opportunity to
submission." and the descriptor "Proposal Lifecycle Platform". It
replaces the EnableNow look of BL-UI-ENABLENOW (2026-10-21).
`docs/brand/forgeaxi-logo-source.webp` is the logo artwork as the owner
supplied it, kept untouched.

**Found in the supplied artwork, for the owner to know:**

- It is a raster image (1536 × 1024, transparent), not a vector. The
  standard's own §15 asks for vector masters (SVG, reversed, monochrome,
  favicon set) before the identity is production-final. Until they
  exist, the product's logo files are built from this image.
- Its colours measure Ice `#2CB7D3` and Midnight `#0B182A`, not the
  locked `#45CBE8` and `#101D35`. The product's files are moved onto the
  locked values (shapes untouched), so the logo and the interface show
  one Ice. Say so if the artwork's own colours were intended.
- Its edges are slightly uneven at large sizes, as generated images
  are. That goes away with a vector master.

**Plan.**

1. **The look (PR #518).** The colour tokens move to Ice / Midnight in
   both themes, Inter replaces Host Grotesk, and the logo replaces the
   "F" tile in the side menu, the sign-in pages, the public pages, the
   partner and reviewer pages and the browser tab. `CLAUDE.md` and
   `docs/DESIGN_SYSTEM.md` are rewritten to the new palette. Choices
   made there, each for the owner to overrule:
   - **Ice is not text on white.** Ice on white is 1.9:1, far under the
     4.5:1 that text needs (the standard's §14 says to validate). On the
     light theme, links, focus rings and "in progress" use a deepened
     Ice (`#0B728F`, 5.5:1); Ice itself is kept for fills, bars and the
     logo. On the dark theme Ice reads 8.8:1 on Midnight and is used as
     it is.
   - **Primary buttons** are Midnight with white lettering on the light
     theme and Ice with Midnight lettering on the dark theme.
   - **The dark theme's ground** is Midnight, with Midnight 800 panels
     (it was near-black).
   - **Status colours** take the standard's Success, Warning and
     Critical, each with a deeper step where it must read as text.
     Review (indigo) and pink team (plum) have no equivalent in the
     standard and keep their hues.
   - **The reversed logo** (white lettering, §4.9) is made from the same
     artwork for the dark theme, since no reversed master was supplied.
   - **Geist Mono stays** for numbers, times and compact labels; the
     standard names no monospace face.
   - **Weights are real again.** The earlier look folded SemiBold and
     Bold into Medium; they are 600 and 700 now, as §9.2 asks, so
     headings marked semibold read heavier than before.
   - **One logo per screen.** The sign-in pages carry it in the page
     header only; the workspace's name ("Proposal Ops", "Company
     admin") moved under the logo in the side menu, outside its clear
     space.
   - **Emails** take the new colours (a Midnight button on a Slate 50
     page); they do not carry the logo yet (open question 2).
   - **Not seen in a browser:** only the sign-in and pricing pages were
     looked at, in both themes. The pages behind sign-in were not.
2. **The name.** "FORGE" appears in about 320 lines of the product's
   own words, in every email and throughout both manuals. They become
   "ForgeAXI", and the expansion "Framework for Optimized Response
   Generation & Execution" goes. The owner's answers (2026-11-26):
   "FORGE AI will be called ForgeAXI" and "yes, emails get logo". No
   design document: those two answers and the standard's §16 and §17
   settle the wording, and nothing about how the product works changes.
   Five PRs, for the size:
   - **2a, every screen (PR #521).** 227 lines in 128 files under
     `src/app`, `src/components` and the messages in `src/lib`: buttons,
     panel titles, help text, error messages, the menu's "ForgeAXI
     Brain", the passkey prompt's site name, the API description's
     title, the name of a search pack at checkout. The assistant is
     "ForgeAXI": tracked changes and AI review comments are "by
     ForgeAXI". Two things are stored with the old name and stay as
     they are: tracked changes already in a section, and AI review
     comments already saved (they begin "[FORGE AI pre-review";
     `parseReviewBody` reads the old and the new prefix, with a test).
     Not renamed, on purpose: environment variables, the `forge.theme`
     key, code identifiers, the calendar invite's PRODID and code
     comments.
   - **2b, emails, with the logo (PR #522).** Subjects, bodies, the
     default sender name and the footer ("ForgeAXI · Proposal Lifecycle
     Platform") say ForgeAXI, and the "F" tile is the logo: the light
     lockup as a PNG at `/brand/forgeaxi-logo-email.png` (the first
     file in `public/`, built by `scripts/build-brand-assets.py`),
     shown 180 px wide with alt text "ForgeAXI". It is flattened onto
     white so a mail client that darkens a message cannot put Midnight
     lettering on a dark ground; such a client may show a white box
     behind it. The payment-failed email takes the same frame. A new
     authenticator entry is labelled "ForgeAXI (site)"; existing ones
     keep their label. Subjects that began "[FORGE]" begin
     "[ForgeAXI]". Not done: no real email was sent or opened in Gmail,
     Outlook or Apple Mail; and where `EMAIL_FROM` is set on Vercel the
     sender name is whatever that setting says.
   - **2c, AI prompts, reports and PDFs (PR #524).** Every prompt that
     told the model it works "inside FORGE" says ForgeAXI (only the
     name changes; the rest of each prompt is word for word), and so do
     the saved reports' footers, the Analysis Report's headings, the
     compliance crosswalk's footer and the stub texts. 31 features take
     prompt version `2026-12-01.1` and the lock file is refreshed. Two
     effects, both small: the model reads a different product name, so
     wording of output can shift slightly (no golden evaluation was
     run: it needs a live AI provider); and a saved opportunity brief
     counts as out of date once, so the next person to ask for it
     spends one AI request on a fresh one (briefs are only written when
     someone asks; nothing regenerates on its own). After this the only
     "FORGE" left in `src` outside code comments is the help page's
     link to the docs folder, the calendar invite's PRODID and the old
     review-comment prefix that `parseReviewBody` still reads.
   - **2d and 2e, the manuals, together (PR #525).** Both fit one
     PR: `docs/USER_MANUAL.md` (149 lines) and `docs/ADMIN_MANUAL.md`
     (65) say ForgeAXI throughout, the expansion is gone (the user
     manual's subtitle is "Proposal Lifecycle Platform"), §9's heading
     and its link are "What ForgeAXI records", and the user manual's
     "What's new" keeps "FORGE" only where it says what the name was.
     `README.md`'s title and first line follow. Left as written:
     environment variables, "FORGE II" (the requirements document's
     name), `PLAN.md` (the original plan, history) and this backlog.
     That completes the name.
3. **Type to the standard.** §10 asks for 12 px at the least and Inter
   labels of 13 to 14 px; the product's small labels are 10 px
   monospace capitals in several hundred places. Its own PR.
   Those capitals also break the name: a label set in capitals shows
   "FORGEAXI" (seen on the pricing page's heading and footer after
   PR #521; about ten panel labels behind sign-in do the same), and
   the standard wants "ForgeAXI" exactly. This step fixes them.

**Open for the owner (asked 2026-11-26):**

1. **"FORGE AI"**: answered 2026-11-26, "FORGE AI will be called
   ForgeAXI".
2. **Emails:** answered 2026-11-26, "yes, emails get logo".
3. **Vector masters** (still open): will a designer supply the SVG set of §15, or
   should the product stay on files built from the raster?

### BL-UI-UNIFORM — One accent, readable ink, no leftover chrome
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped: A, B, C1–C10, D, the manuals and the Command Center pass (#400–#417), C11 tables (#481), C12 (#482)

Follow-up to BL-UI-ENABLENOW after a both-theme sweep of every page.

**Delivered:**
- One accent token (`accent`) for labels, links, focus and the diamond;
  `cobalt`/`action` stay for fills and in-progress status.
- Light `muted` is slate-600 so tinted chips stay AA; dark cobalt scale
  stays saturated; light indigo moved toward violet so it reads apart
  from the brand blue.
- Leftover chrome (faded ink, black scrims, hex backgrounds) replaced by
  tokens and `.aur-scrim`; `.aur-btn` hover now works on links.
- Colours moved to `theme.colors` (no merge with Tailwind's stock
  palette) and a test fails on any undefined family/stop or `[#hex]`
  colour class.

**Review follow-ups (#401):** impersonation banner uses a light red tint
with `text-text`/`text-muted`; exported diagram SVGs take fixed print
colours from `PRINT_HEX`; a test bans `text-foreground`, `var(--text)`,
`bg-black/N`, `bg-[#hex]` and `text-muted/N`.

**B (shipped, #402):** hex alpha on `THEME.*` strings → `withAlpha` (the template editor's user-typed brand colour keeps hex alpha, since `withAlpha` throws on partial hex); off-palette status hex → `THEME` roles; mono 8/9px → 10px, guarded by a test.

**C1 (shipped, #403; compliance category chips were missed there and fixed in C2):** owner answers 2026-10-22 — colour-team and stage tags become an ink `aur-tag` with a team diamond (`ColorTeamTag`); the default-template marker uses the accent; compliance category and evidence-kind chips are neutral ink. 

**C2 (#404):** compliance category and knowledge-kind and company-relationship chips are neutral `aur-tag`s; key dates colour by proximity (past muted, within 7 days brass, else ink) with a neutral type tag; the workflow strip is ink labels with a diamond on the current stage. Still in C: sidebar, tabs, hairline stat tiles and list rows, mono paragraphs to sans, secondary actions as links, one small button size, one table style.

**C3 (#405):** tabs become sans text with the diamond on the current and hovered tab (`.aur-tab`, six sites); page-header meta tiles and `StatTile` become ink figures on a hairline (only error counts keep a hue). Still in C: sidebar group labels, list rows on hairlines, mono paragraphs to sans, secondary actions as links, one small button size, one table style.

**C4 (#406):** sidebar group heads are mono labels with a bare +/−, the icon tiles stay only on the collapsed rail, and the current item carries the diamond in a fixed gutter so labels do not shift. Still in C: list rows on hairlines, mono paragraphs to sans, secondary actions as links, one small button size, one table style.

**C5 (#407):** the opportunities, proposals and solicitations list rows sit on hairlines (`divide-y`, hover wash) instead of boxed rows. Other boxed rows (43 uses of the `rounded-lg border bg-layer/[0.02]` row) follow with the next slices. Still in C: those rows, mono paragraphs to sans, secondary actions as links, one small button size, one table style.

**C6 (#408):** helper, notice and empty-state paragraphs (69 `<p>` with six or more words of text) move from mono 10/11px to body 13px. Labels, numbers and identifiers stay mono. Still in C: remaining boxed rows, secondary actions as links, one small button size, one table style.

**C7 (#409):** visual check of C1 to C6 in both themes (home, proposals, reviews, compliance, company, admin). One fix: the first tab's label sat 26px inside the page edge; it now lines up.

**D (#410):** the transactional emails (shared shell, invite, reset, verify, review, notification and digest builders, billing dunning) move from the old navy palette to EnableNow's light look: white card on slate-25, ink and slate text, brand-blue button with 3px corners, no gradient stripe. Colours come from one `EMAIL_HEX` table in `theme-colors.ts` (email clients cannot read CSS variables). Still open: the rest of C (boxed rows, secondary actions as links, one button size, one table style).

**C8 (#411):** nine more boxed list rows move to hairlines (agency contacts, trial requests, add-on catalog, scout, the review checklist, consolidated report and summary panels, customer history, Q&A). Still open in C: the boxed rows that are not simple lists (form panels, label rows, cards in a grid), secondary actions as links, one button size, one table style.

**C9 (#412):** back and breadcrumb actions ("Back", "← …", 50 links, including the ghost-button ones) become text links with a new `.aur-link` class. Still open in C: other secondary actions ("Cancel", "Open", "Activity →"), one small button size, one table style, and the boxed rows that are not simple lists.

**C10 (#413):** one table style, `.aur-table` (open hairline rows, mono column heads): the notification rules and audit log tables drop their boxed wrapper and faint rules, the help manuals drop the full cell grid, and the reports tables adopt the class. Still open in C: the other ~20 hand-styled tables, other secondary actions ("Cancel", "Open"), one small button size, and the boxed rows that are not simple lists.

**C11 (#481):** the remaining 27 hand-styled tables in 23 files move onto `.aur-table`: the admin gold set (documents and accuracy runs), tenant API tokens, SAM.gov keys, SBA 8(a) coverage and import runs, usage (tenants, AI features, model classes), contacts import preview, section signals, losses by competitor, the partner Compare page, the platform audit log, the compliance matrix, review section coverage, voices (authors and the side-by-side), AI engine (routing, golden and retrieval evals), API tokens and endpoints, Section L volumes, the solicitation diff, and the two printable reports (partner questionnaire, analysis). Each drops its boxed wrapper, faint rules, per-cell padding and ad-hoc head styling; numerals sit in mono 12px with tabular figures; status tones, the Compare page's closes/named cobalt and cell washes, the diff's red/green, sticky columns and the dense panels' gutters stay. Still open in C: other secondary actions ("Cancel", "Open"), one small button size, and the boxed rows that are not simple lists.

**C12 (#482):** the last of C, in three parts. (1) Secondary actions as links: the action beside a primary that only steps back (Cancel, Close, Dismiss, Done, Discard, Back, Open / View opportunity) moves from a ghost or light button to `.aur-link` at 50 sites in 39 files, as C9 did for Back: the inline-edit and confirm forms (Security, member security, competitors, lessons, win themes, gold set, trial requests, add-ons, error notes, impersonation, source requests, tags, compliance), the Send-for-review and Auto-draft dialog footers, the Companies / Proposals / Notification-rule page headers, the AI panel's mono-caps Close / Back to draft / Discard comparison, the command palette's Open Knowledge / Ask another, the per-row Open on Reviews and Contacts, and the auth pages' Go to sign in / Sign in; `.aur-link` gains a disabled state. Toggles that read "Cancel" only while open, decisions ("Not for us"), state changes, destructive cancels, the upload queue's row set and the icon ✕ closes stay buttons. (2) One button scale: there was no small button class; the "small size" was an inline `text-[10px]`/`[11px]`/`[12px]`/`text-xs` (and a `py-2`) on 371 button lines in 150 files plus `SendForReviewButton`'s `size="sm"`; all of it drops so every `.aur-btn*` sits on the one 14px scale, and the design system now says so. (3) Boxed rows onto hairlines: 74 files; the rows inside a panel that carry controls (members and invites, reviewers, evidence and auto-map suggestions, competitors, win themes, snapshots and tracked changes, document and upload staging rows, versions, add-on grants, tenant users, trial requests, gold-set items), the accordion rows (solicitation review sections, proposal sections, protest grounds, source-request triage), the checkbox and toggle rows (settings designations, tier feature flags, start-review reviewers, cite-sources, bootstrap), the sub-forms (add teammate, add competitor, voice sample, trial controls, wire invoice, save search, member reset, import search options, the three tier fieldsets, the dashed add-section and add-comment forms) and the ~37 plain boxed list rows the earlier passes missed all become `border-t border-layer/10` rows with no radius, wash or side padding, parents lose the gap between rows, and a row's selected / error state keeps its colour on the top line. Stat tiles, chips, inputs, code and notice blocks, menus, dialogs, the editor side panels and the page's main panels stay as they are.

**Manuals (merged with #416):** `docs/USER_MANUAL.md` (§2.0 Look and feel, What's new, sign-in notes, templates, compliance category) and `docs/ADMIN_MANUAL.md` (§1, §4, §7.1.1) now describe everything shipped in this item, and AGENTS.md convention 12 requires the manuals to change in the same PR as any user-visible change.

**UX pass, Command Center (#417):** Won, Lost, No bid and Submitted tiles no longer show a red "past due" (those stages are past the response date by definition; `buildStageStats` skips them, with a test); header figures are no longer zero-padded ("6", not "06") on every page; the Proposal stages, Recent proposals and Quick links panels use hairline rows.

**Next (serial):** none: C12 was the last of C and the item is complete. Any later drift (a hand-styled table, a boxed row, a `text-[11px]` button, a Cancel styled as a button) is a one-line fix under the design-system rules, not a new phase.

### BL-UI-THEME — Corporate colour theme ("Boardroom Navy")
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #272)

User request (2026-09-24): "pretty up the UI with some nice corporate
color theme." Replaces the neon aurora palette (teal / emerald / violet /
pink glows) with a restrained corporate theme and fixes a long-standing
rendering bug found on the way.

**Delivered:**
- **Palette on CSS variables.** `src/app/globals.css` declares every
  colour as an RGB triplet (`--c-cobalt-500: 76 141 255`); Tailwind
  resolves all tokens through `rgb(var(--c-x) / <alpha-value>)`. Deep
  navy surfaces, **cobalt** primary (actions, focus, links), **brass**
  signature accent (brand mark, AI, attention, the hairline on the top
  chrome), muted green / red outcomes, indigo / plum for review stages.
  Legacy names (`teal`, `gold`, `emerald`, `rose`, `violet`, `magenta`,
  `sky`, `amber`) alias into the new families so no component had to
  change.
- **~340 dead colour classes fixed.** The old config set `teal`,
  `emerald`, `rose`, `violet`, `sky` to flat strings, which deleted the
  numbered stops (`text-emerald-300`, `bg-rose-500/15`, `text-teal-300`
  …) from the generated CSS; status pills, "AI suggests" chips and delta
  badges rendered unstyled. Every family is now a scale with a DEFAULT.
- **JavaScript colours from one module.** `src/lib/theme-colors.ts`
  (`THEME`, `CHART_SERIES`, `PRESENCE_PALETTE`, `withAlpha`) replaces
  ~120 hex literals in the status maps (`*-types.ts`), charts (Funnel,
  Radar, Sparkline, PieChart), key-date timeline, scan and diff panels,
  track-changes sidebar, presence cursors and starter-template brand
  defaults; the email shells use the same values.
- **Chrome.** Brand tile is a cobalt→brass gradient (`aur-brand-mark`),
  active nav carries a cobalt→brass rail, the app and auth headers get a
  brass hairline (`aur-topline`), the backdrop is one cool wash and one
  warm wash over a fine engineering grid.
- **Guardrails.** `docs/DESIGN_SYSTEM.md` (rules, names, how to add a
  colour); `tests/design/theme-tokens.test.ts` asserts CSS ↔ JS parity,
  that every colour family is a scale, and that no hex literal returns
  to the themed paths.

**Slice 2 — light corporate default + theme toggle** (PR #273). User
feedback on #272: "same color scheme still" — the dark navy base read as
unchanged. The default is now a **light** corporate theme (off-white
canvas, white cards, navy type, cobalt actions, brass accent) and the
dark palette moved under `:root[data-theme="dark"]`, chosen from a ☾/☀
toggle in the app, sign-in and public headers (stored per viewer,
applied before first paint). To make one set of components work on
both: a `layer` token replaces the 800 `bg-white/…` / `border-white/…`
translucent layers (white on dark, navy on light); numbered stops are
roles (200/300 text-on-tint, 400 solid, 500 readable default, 600/700
deep) so `text-emerald-300` stays legible on either theme; `THEME.*`
became CSS-variable references (`THEME_HEX.*` keeps literal hex for
emails, PDF defaults and stored data); card shadows and backdrop washes
are per-theme variables. Token test extended (both blocks declare the
same variables, THEME references declared variables, THEME_HEX matches
the dark block, no white-alpha utility anywhere in `src`).

**Not in this pass:** PDF renderers' document palette; the
`proposal_template` DB column defaults (would need a migration).

---

### BL-PACKAGES — Subscription packages + AI token caps
**Priority:** P1  ·  **Effort:** L  ·  **Status:** ✅ Slices 1–4 shipped (PRs #212, #213, #214, #215; runtime tests PR #235; checkout + portal via BL-17 #220–#222)  ·  ✅ add-ons Slice 1a shipped (PR #317)  ·  ✅ add-ons Slice 1b shipped (PR #318)  ·  ✅ add-ons Slice 2a (PR #324), 2b (PR #325), 2c Reports (PR #326)

Super-admin-configurable subscription packages with à la carte add-ons. Schema for `subscription_tier`, `tenant_subscription`, `tenant_usage_counter` already in place from prior work.

**Delivered:**
- Super-admin UI to create/edit packages with feature flags + quotas — `/admin/tiers` (BL-16).
- **Per-package AI token cap** (`aiTokensPerMonth`, input + output) enforced server-side in the AI gateway (`runTenantCompletion`): pre-check refuses before the provider call when usage ≥ cap, post-record adds the actual tokens, refusals are recorded as `quota_refused` in `ai_call_log`. 100% of tenant AI paths go through it (Slice 2). Over-quota → `QuotaExceededError` → 402 on the API routes, error state in the actions, upgrade path on `/settings/billing`.
- Per-tenant token consumption panel for super-admins (`/admin/usage`, Slice 3; per-feature breakdown added by BL-AI-TELEMETRY #257).
- Public pricing page surfacing the packages (Slice 4) and tenant-facing upgrade flow via Stripe Checkout + customer portal (BL-17 Slices 3–4).
- Promo codes: Stripe promotion codes accepted at checkout (`allow_promotion_codes`); the FORGE-side `promo_code` table is managed at `/admin/promo-codes`.

**Add-ons Slice 1a — the à la carte system, catalogue and grants (2026-10-04):**

- **Catalogue.** `tier_addon` (migration 0105; platform-wide): slug,
  name, description, `kind` (`ai_tokens` = extra tokens per month per
  unit, or `feature` = one `TierFeatureFlags` key), price, optional
  monthly Stripe Price id, sort order, active. Edited by platform admins
  on `/admin/tiers` (new panel; `tier_addon.create` / `tier_addon.update`
  audited like tier edits). Retiring an add-on is refused while any
  tenant holds it, like retiring a tier.
- **Grants.** `tenant_addon` (tenant-scoped): the catalogue entry,
  quantity, `source` (`manual` | `stripe`), status, optional end date,
  the Stripe subscription when bought. Platform admins grant and end
  them on `/admin/orgs/[id]` (`tenant.addon.grant` / `tenant.addon.revoke`
  in the tenant's log); a grant counts while active, started, not ended
  and its catalogue entry is active (`addonIsLive`, pure).
- **Gate.** `getCurrentTier` adds the live grants on top of tier ×
  overrides (`applyAddonEffects`, pure): token top-ups raise
  `aiTokensPerMonth` (an unlimited cap stays unlimited), feature unlocks
  turn their flag on; the tenant's own AI budget still only lowers. The
  result carries `addons: { count, extraTokens, unlockedFlags }` for the
  billing page, the admin tenant page and the AI Engine panel. A retired
  tier still denies everything.
- Tests: `tests/ai/addons-logic.test.ts` (effects, liveness, input
  rules, wording); `tests/isolation/addons.test.ts` (a grant raises the
  owning tenant's cap and unlocks its feature only, ending and expiry
  stop it, audits land in the tenant's log). Shipped in PR #317.

**Add-ons Slice 1b — the tenant-facing picker and Stripe (2026-10-04):**

- **Buying.** `/settings/billing` gains an **Add-ons** panel: the
  catalogue with what the organization holds (live grants, quantity) and
  this month's AI token cap split into tier + add-ons (`AddonsSection`,
  reading `getCurrentTier().addons`). Org admins buy an add-on with a
  Stripe Price through Checkout (`createAddonCheckoutSessionAction`: a
  separate recurring subscription per add-on with quantity for top-ups,
  metadata `kind: addon` on the session and `forgeAddonSlug` on the
  subscription; audited `subscription.addon_checkout_started`). Add-ons
  without a Stripe Price show "Contact sales"; non-admins see the list
  read-only. Returning from Checkout shows an "add-on will show as
  active" flash.
- **Webhook.** `checkout.session.completed` with our add-on metadata
  records the grant (`provisionStripeAddon`, idempotent by subscription
  id, `tenant.addon.purchased`) and binds the Stripe customer only when
  the tenant had none — never the plan's tier or status.
  `customer.subscription.updated` / `.deleted` first ask
  `syncStripeAddonSubscription` whether the subscription is a known
  grant (status and quantity follow Stripe; a cancelled add-on serves
  until its paid period ends, `tenant.addon.cancelled`); an add-on
  subscription not yet recorded (events can arrive out of order) is
  recorded from the customer binding, or left for the checkout event
  when the customer is not bound yet. The plan handlers therefore skip
  any subscription that is a grant, carries the add-on metadata or
  bills an add-on's Price, so an add-on cancellation cannot cancel the
  plan.
- Tests: `tests/isolation/addons.test.ts` gains the Stripe case (a
  purchase is recorded once per subscription and a replay updates the
  quantity, an unknown subscription is not ours, cancellation ends the
  right grant with its paid period and audits in the tenant's log).
  Docs: USER_MANUAL §4.14, ADMIN_MANUAL §6.9 "Bought by card". Shipped in PR #318.
- **Later:** ~~add-on items on the plan's own Stripe subscription (one
  invoice), proration on quantity changes~~ (Slice 2a below),
  ~~add-ons on the public pricing page, seats and storage as add-on
  kinds~~ (Slice 2b below), advanced-reporting features behind an
  unlock (Slice 2c: a new Reports page behind a new `advancedReporting`
  flag — user decision 2026-10-04, "Build a new Reports page").

**Add-ons Slice 2a — one invoice and proration (2026-10-04)** ✅ shipped (PR #324):

User request (2026-10-04): the "Work I can build next" list in order;
the add-on follow-ups are third, one invoice and proration first.

- **Buying on a card-paid plan.** `createAddonCheckoutSessionAction`
  first tries the plan's own subscription: when the tenant has one, it
  is `active` / `trialing` and the add-on's Stripe Price recurs on the
  plan's interval (`canBillOnPlan`, pure — Stripe refuses mixed
  intervals), the add-on becomes a subscription item on it
  (`proration_behavior: create_prorations`), so it is charged for the
  rest of the period on the next invoice and renews on the same one.
  Buying a top-up again raises that item's quantity; a feature already
  on the plan is refused. The grant is recorded at once
  (`provisionStripeAddon`, now keyed by the subscription item when there
  is one) and audited `subscription.addon_added_to_plan`. Otherwise —
  no card plan yet, a yearly plan with a monthly add-on, a Stripe read
  failure — it falls back to Slice 1b's separate Checkout.
- **Changing and removing.** On `/settings/billing` each card-bought
  add-on shows where it is billed ("On your plan's invoice" / "Own
  subscription"). Org admins change a top-up's quantity
  (`changeAddonQuantityAction` → `subscriptionItems.update` with
  proration; `tenant.addon.quantity_change`) and remove an add-on
  (`removeAddonAction`): one on the plan is removed now with the unused
  time credited (`subscriptionItems.del`, `tenant.addon.removed`); one
  with its own subscription is cancelled at period end
  (`tenant.addon.cancel_requested`; the webhook ends it then). Granted
  ("manual") add-ons are not changeable by the tenant.
- **Webhook.** A subscription is recognised as the tenant's plan first
  (`tenant_subscription.stripe_subscription_id`), because add-on items
  share its id. The plan's tier now resolves from its plan item
  (`splitSubscriptionItems`, pure: an item whose Price is an add-on's
  is an add-on, the first other is the plan), not merely the first
  item. `syncPlanAddonItems` lines the plan's add-on items up with the
  grants (`reconcilePlanItems`, pure): new items recorded, quantities
  follow Stripe, removed items end their grant. Deleting the plan ends
  every add-on billed on it (`endPlanAddonGrants`). An add-on's own
  subscription is handled as before.
- No migration (`tenant_addon.stripe_subscription_item_id` exists since
  0105). Tests: `tests/ai/addons-logic.test.ts` (split, interval rule,
  reconcile); `tests/stripe/webhook.test.ts` (an add-on item before the
  plan item still resolves the plan's tier and records the add-on;
  quantity follows; removal ends it; deleting the plan ends both).
  Docs: USER_MANUAL §4.14, ADMIN_MANUAL §6.9.

**Add-ons Slice 2b — seats, storage and the pricing page (2026-10-04)** ✅ shipped (PR #325):

- **Kinds.** `tier_addon.kind` gains `seats` (extra seats per unit) and
  `storage` (extra GB per unit); migration `0108_addon_units.sql` adds
  `amount_per_unit` for them (kind is plain text — no enum change).
  `applyAddonEffects` raises `seatsIncluded` / `storageGb` by
  amount × quantity, never an unlimited (0) quota, and reports
  `extraSeats` / `extraStorageGb`; `getCurrentTier().addons` carries
  them, so `enforceSeatsQuota` / `enforceStorageQuota` count bought
  seats and storage at once. Seats and storage stack like token
  top-ups (`addonStacks`): quantity on purchase, **Update** and the
  plan-item path from Slice 2a all apply.
- **Admin.** The catalogue form on `/admin/tiers` offers the two kinds
  with a per-unit amount; the tenant page's "Counting now" line lists
  extra seats and storage.
- **Tenant.** `/settings/billing` shows extra seats / storage from
  add-ons next to the AI token cap.
- **Pricing page.** `/pricing` lists the active catalogue under the
  plans (name, what it adds, monthly price, or "Contact sales").
- Tests: `tests/ai/addons-logic.test.ts` (effects, unlimited stays
  unlimited, input rules, wording); `tests/isolation/addons.test.ts`
  (a seats grant lifts one tenant's seat limit past a full house and
  stops when ended). Docs: USER_MANUAL §4.14, ADMIN_MANUAL §6.9.

**Add-ons Slice 2c — Reports behind `advancedReporting` (2026-10-04)** ✅ shipped (PR #326):

User decision (2026-10-04): "Build a new Reports page" — new value
behind the unlock, nothing existing taken away.

- **Flag.** `TierFeatureFlags.advancedReporting`; migration
  `0109_advanced_reporting.sql` adds the key to existing tiers (on for
  gold / platinum / custom, off for the rest; a tier that has it is left
  alone). `getCurrentTier` now reads a tier's flags over an all-off
  default, so a flag added after a tier was saved reads as off. The tier
  editor, `/admin/tiers`, the pricing page and the add-on catalogue
  (feature unlocks) all list it.
- **Page.** `/reports` (Platform Intelligence → Reports): range 12 / 24
  months / all (by creation date); header totals; win rate by agency,
  NAICS and set-aside (won ÷ (won + lost), no-bids beside it, value
  won); stage funnel with "reached" and conversion (lost = reached
  Submitted, no-bid = left at Qualification — stages advance in order);
  created vs won per month for 12 months. Thin single-hue bars inside
  the tables (the tables are the accessible view), hover titles, legend
  for the two-series month chart.
- **CSV.** Each table downloads in the browser after
  `recordReportExportAction` checks the plan and records
  `report.export` (`recordRead`).
- Pure arithmetic in `src/lib/reports-logic.ts`; data and gate in
  `src/lib/reports.ts` (org-scoped). Tests:
  `tests/ai/reports-logic.test.ts`; `tests/isolation/reports.test.ts`
  (flag, override and feature add-on open it; reads stay in the
  workspace). Docs: USER_MANUAL §5.6, ADMIN_MANUAL §6.2.

Critical: token-cap enforcement happens server-side at the AI gateway, not on the client. Every AI call checks the tenant's remaining quota; over-quota → 402 Payment Required + in-app upgrade prompt.

### BL-ITAR-TAG — ITAR-restricted tenant tagging
**Priority:** P2  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #242)

Adds `organization.itar_restricted` (boolean). When true:
- New invites require an admin-attested "this user is a US person"
  checkbox; without it `inviteUserAction` refuses + audits
  `user.invite_denied` with reason `itar_us_person_attestation_required`.
- The attestation timestamp + admin user id are recorded on the
  allowlist row and copied onto the membership row on consume so
  per-member compliance queries don't need to join through the
  (eventually expired) allowlist row.
- Existing memberships are grandfathered — the gate fires only on
  new invites going forward. Disabling the flag does NOT
  retroactively un-attest existing members.
- Audit metadata for every invite now carries
  `itarRestricted: true|false` + `usPersonAttested: true|false` so
  audit-log filters surface ITAR events distinctly.
- Super-admin UI: `ItarRestrictedToggle` on `/admin/orgs/[id]`
  flips the flag with a confirmation dialog. Audits
  `tenant.itar_restricted_{on,off}` with `viaSuperadmin: true`.
- Tenant-facing UI: the user-invite form on `/users` shows a
  rose-bordered attestation checkbox + statutory language when the
  org is ITAR-restricted. Disabled by default; the submit button
  still requires the attestation server-side regardless of UI state.

Future: GovCloud-only enforcement when we lift the gov tier.

### BL-FB-SCAN-CONTINUOUS — Continuous health scan + section dots
**Priority:** P1  ·  **Effort:** L  ·  **Status:** ✅ shipped (PR #251)

Promotes the on-demand AI Health Check from PR #243 into a
continuous always-on quality layer:
- Schema (migration 0065): new `proposal_scan_result` table
  (UPSERT per proposal) persists overall score, summary,
  per-section issues, and recommendations; new
  `proposal.scan_dirty_since` column marks "content changed since
  last scan".
- `runProposalScanAction` extended to UPSERT into the table and
  clear `scan_dirty_since` on success.
- `saveSectionAction` calls a new `markScanDirty` helper after any
  content-touching save so the dirty flag captures the OLDEST
  unscanned edit (best-effort, never blocks the save).
- New `triggerProposalScanIfStaleAction` — debounced auto-trigger
  fired on proposal-overview + sections-list page loads. Only
  launches a fresh scan if the proposal is dirty AND the dirty
  flag is older than 60s. Fire-and-forget so page renders aren't
  blocked.
- ProposalScanPanel hydrates from the persisted scan and surfaces
  a "background scan running" banner when triggered, or a "stale"
  banner if dirty content sits behind the debounce window.
- Section list now shows a red/amber/green health dot per row,
  driven by the latest scan's section-level severities. Healthy
  sections (no issue raised) render emerald.

Result: scan results are always visible, always cheap to render,
and stay fresh without burning AI quota on every keystroke.

### BL-FB-CHAT-MULTI — Multi-user chat with @mentions
**Priority:** P3  ·  **Effort:** L  ·  **Status:** ✅ Slice 3 shipped (PR #330 · Slice 2 PR #313 · Slice 1 PR #309)

Capture manager, writer and AI in one thread, tied to the section
instead of a Slack side-channel. BL-FB-CHAT-PERSIST already made the
thread shared and attributed; Slice 1 makes it a place the team talks.

- **Notes to the team.** A third message kind, `note`
  (`section_chat_message.role`, type-only), is a teammate's message that
  calls no model: **Note** beside **Send** posts it, the thread shows it
  in its own colour with the author's name ("Ana · note to team"), and
  the model's history (`loadSectionChatModelHistory`) leaves notes out —
  they are for people. `appendSectionChatNote`
  (`src/lib/section-chat.ts`), audited `section_chat.note`.
- **@mentions.** Typing `@` in the chat box opens a teammate picker
  (name or email, arrow keys / Tab / Enter; pure `mentionQuery`,
  `insertMention`, `filterMembers` in `src/lib/chat-mentions.ts`); the
  stored text carries the stable `@[user-id]` token the thread renders
  as the person's name (`MentionText`) and the model reads as "@Name"
  (`prepareSectionChat` resolves tokens through the member list).
- **Pulled in.** A note or a question that names teammates notifies
  them through the rules engine (`notifySectionChatMentions` →
  `comment_mentioned`, recipients from the payload; active members
  only, never the author) with the subject "Ana mentioned you in the
  chat on 'Technical Approach'" and a link that opens the editor on
  that section with the chat showing (`/proposals/[id]/sections?section=…&tab=chat`;
  the page and `AiAssistantPanel` honour it). The kind's label becomes
  "Mention in a review comment or section chat"; the seeded default
  rule already delivers in-app and email.
- `appendSectionChatTurns` returns the ids so the question's mentions
  notify after the exchange persists (route and action alike). No
  migration (type-only schema change).
- Unit-tested (`tests/ai/chat-mentions.test.ts`); runtime-tested
  (`tests/isolation/section-chat-multi.test.ts`: note on the owning
  tenant's section only, seen by the team with its author, absent from
  the model's history; a mention reaches the named active member only,
  with the chat link; audits).

**Slice 2 — new since you looked, replies, notes the AI may read:**

- **Unread markers.** `section_chat_read` (migration 0102) keeps when
  each member last looked at a section's thread, upserted when the
  chat opens (`markSectionChatRead`). The section header shows
  `💬 3 new` for messages by teammates since then (`unreadChatCounts`
  on the sections page; the viewer's own questions and the AI's replies
  to them never count), and the thread draws a "3 new since you looked"
  line where the new messages start (`unreadSplit`, pure, fixed at
  load so it does not jump while reading). The badge clears as soon as
  the thread is read.
- **Reply-to.** **↩ Reply** on any note or question quotes it in the
  composer; the next **Send** or **Note** carries
  `reply_to_message_id` (honoured only for a message of the same thread
  in the same tenant), the thread renders the quoted parent above the
  reply (`replyPreview`) and a click jumps to it. The streaming route
  and the action both accept it.
- **Notes as model context.** A per-section switch, "Let the AI read
  the team's notes on this section" (`proposal_section.chat_notes_to_model`,
  off by default; audited `section_chat.notes_to_model`), adds the
  last eight notes to the chat's context as `notesForModel` — labelled
  as teammates talking to each other, never instructions, never quoted
  back. The model's turn history still carries the exchange only.
- **Scroll to the message.** A mention notification's link now carries
  the message (`sectionChatLink(…, messageId)` → `&message=…`); the
  sections page passes it down and the chat opens scrolled to that
  message with a highlight. Without one, it opens at the first new
  message.
- ~~Presence (who has the section open) stays deferred until the
  Hocuspocus layer is deployed.~~ → Slice 3 below, without waiting on it.

**Slice 3 — who else has the section open (2026-10-04):**

User request (2026-10-04): the "Work I can build next" list in order;
chat presence is seventh. Built so it works on serverless hosting today,
without the Hocuspocus layer (BL-9 Slice 2c, an operator deploy); once
that is live the collab editor's own cursors add live presence inside the
text.

- **Check-ins.** Migration `0112_section_presence.sql` adds
  `section_presence` (organization, section, member → last seen; PK
  leads with organization_id). While a section is open the page checks
  in every 30 seconds (only when the tab is visible) through
  `sectionPresenceAction` → `heartbeatSectionPresence`, which confirms
  the section is the tenant's, upserts the member, sweeps that
  section's rows older than ten minutes and returns the other members
  seen in the last 75 seconds (`activeViewers`, pure). Closing the
  section (or leaving the page) calls `leaveSectionPresenceAction`.
- **In the header.** `SectionPresence` shows up to three initials and
  "Ana is here" / "Ana and Ben are here" / "Ana, Ben and 2 others are
  here" (`presenceLabel`, pure) beside the chat-unread chip; nothing
  when you're alone. Not audited: presence is ephemeral and carries no
  content.
- Tests: `tests/ai/presence-logic.test.ts` (window, self excluded,
  wording, initials); `tests/isolation/section-presence.test.ts`
  (teammates seen, self never, another tenant refused and never
  stored, ageing out, sweep, leave). Docs: USER_MANUAL (team chat),
  ADMIN_MANUAL (team chat).
- Unit-tested (`tests/ai/chat-mentions.test.ts`); runtime-tested
  (`tests/isolation/section-chat-multi.test.ts`: unread counts per
  viewer and tenant, reply targets kept in-thread and cross-tenant
  targets dropped, read marks scoped, notes in the prompt only when the
  section opts in, audits).

### BL-FB-GEN-VOICE — Per-author voice training
**Priority:** P3  ·  **Effort:** L  ·  **Status:** ✅ Slice 3 shipped (PR #327 · Slice 2 PR #312 · Slice 1 PR #308)

"This reads like AI" is mostly a voice problem: every author's
sections come back in one register. Slice 1 measures how each author
actually writes and hands that to the drafter and chat for the sections
they own, so Sarah's sections read like Sarah and Mike's like Mike.

- **Measured, not guessed.** `analyzeVoice` (pure
  `src/lib/voice-logic.ts`, on the tone check's sentence and syllable
  helpers) reads an author's texts for sentence length and spread,
  paragraph size, long-word share, passive share, "we" / "you" / "I"
  rates, contractions, numerals, list habit, favourite sentence openers,
  recurring phrases and distinctive vocabulary; `describeVoice` turns
  that into plain traits ("Short, direct sentences (about 9 words)",
  "Active voice almost throughout", 'Writes as "we"'); `voiceGuidance`
  writes the prompt fragment with measurable targets, the habits to use
  sparingly, the author's own notes, and the rule that voice changes
  how things are said, never what.
- **From their own writing.** `rebuildVoiceProfile`
  (`src/lib/voice.ts`) reads the sections the author owns in this
  organization (120+ words, newest 40) plus the texts they pasted
  (`author_voice_sample`), needs 300 words in all, and stores the
  profile once per (organization, user) in `author_voice_profile`:
  metrics, traits, guidance, the author's notes, an on/off switch.
  Migration `0098_author_voice.sql`.
- **In the drafter and chat.** `voiceGuidanceForSection` returns the
  guidance when the section's author has an enabled profile in the
  tenant; `prepareSectionDraft` carries it as `snapshot.authorVoice`
  (own prompt block after the customer's words; system rule added;
  `SECTION_DRAFT_PROMPT_VERSION` → `2026-10-03.1`) and
  `prepareSectionChat` adds the same block to its context.
- **My writing voice** on Settings: traits, what the AI is told,
  Build / Rebuild from my writing, paste a sample (120+ words), the
  switch and notes. Audited `voice.profile.rebuild`,
  `voice.sample.add` / `.remove`, `voice.settings.update`.
- Unit-tested (`tests/ai/voice-logic.test.ts`: two contrasting writers
  measure, read and guide differently); runtime-tested
  (`tests/isolation/voice.test.ts`: own sections and samples in the
  owning tenant only, guidance only for the author's own sections while
  enabled, samples and settings scoped, audits).

**Slice 2 — learn from edits, check a draft, house style:**

- **The author's own words only.** The rebuild reads every AI draft
  of the author's sections (`section_draft_signal`) and drops the
  sentences they accepted verbatim or nearly so (`authoredSentences`,
  pure: exact match or four words in five shared with a draft sentence
  of similar length). What an author kept is the model's voice, not
  theirs; the profile now measures what they wrote and rewrote. The
  rebuild reports `aiWordsDropped`; the audit row carries it and the
  `trigger`.
- **Learns on save.** `refreshVoiceAfterSave` runs best-effort from
  `saveSectionAction` when the saver is the section's author and has a
  built profile more than an hour old: the profile is rebuilt with
  `trigger: "save"`, so the voice follows the author without a trip to
  Settings. Anyone else's save, or an unbuilt profile, changes nothing.
- **"In Sarah's voice" chip.** The section header shows `✦ in Sarah's
  voice` when the author has an enabled, built profile
  (`voiceAuthorIds`), or `✦ house style` when only the team's rules
  apply, so a writer knows what the drafter and chat will do before
  they click.
- **Voice check.** `VoiceCheckPanel` under the editor (beside the tone
  check): the author's metrics are fetched once
  (`voiceProfileForSection`), the draft is measured in the browser as
  they type (`measureVoice`, 60+ words) and compared
  (`compareVoice`): sentences running long or short, more passive than
  they write, heavier or plainer vocabulary, fewer "we" / "you",
  contractions where they use none, fewer numbers, missing lists —
  each with the measurement behind it. **Rewrite in Sarah's voice**
  opens Improve mode with the differences as guidance
  (`buildVoiceFixHint`); the result arrives as tracked changes.
- **House style.** `organization.house_style` (migration 0101): the
  team's rules, one per line, edited by tenant admins under
  **Settings → House style** (everyone can read them and see what the
  AI is told; audited `voice.house_style.update`).
  `voiceGuidanceForSection` now returns house style for every section,
  with or without an author, and the author's own voice beneath it;
  the drafter and chat gained a system rule for it
  (`SECTION_DRAFT_PROMPT_VERSION` → `2026-10-04.1`).
- Unit-tested (`tests/ai/voice-logic.test.ts`: a formal draft against a
  punchy profile flags length, passive, vocabulary and "we"; the
  author's own prose flags nothing; authored sentences; house-style
  guidance); runtime-tested (`tests/isolation/voice.test.ts`: house
  style per tenant and under the author's voice, AI sentences dropped
  from the rebuild, save-time re-learn throttled and author-only, the
  editor's profile read scoped, audits).
- ~~**Later:** house style per proposal volume; a voice comparison
  between two authors on the same proposal.~~ → Slice 3 below.

**Slice 3 — house style per volume; two authors side by side (2026-10-04):**

User request (2026-10-04): the "Work I can build next" list in order;
voice follow-ups are fourth.

- **House style by volume.** Migration `0110_house_style_by_volume.sql`
  adds `organization.house_style_by_volume` (jsonb, `{ "<section kind>":
  "<rules>" }`). A volume is a section kind (executive summary,
  technical, management, past performance, price, compliance).
  `voiceGuidanceForSection` now layers the team's house style, then the
  section's volume rules (`volumeStyleGuidance`, pure), then the
  author's own voice; `SectionVoice.volumeStyle` says when they apply.
  **Settings → House style by volume** (`VolumeStylePanel`): pick a
  volume, write its rules, see what the AI is told; tenant admins edit
  (`updateVolumeStyleAction` → `updateVolumeStyle`, audited
  `voice.volume_style.update`), everyone reads. No prompt-version bump —
  the guidance block's template is unchanged, only its content.
- **Voices tab** on every proposal (`/proposals/[id]/voices`):
  `proposalVoices` measures each author from their own sections on that
  proposal (not their whole profile): sections, words, sentence length,
  passive share, long words, we / you per 1,000 and their plain traits.
  **Compare two authors** lists where they differ enough for an
  evaluator to notice the change of hands (`authorDifferences`, pure —
  the draft-vs-profile thresholds, applied both ways) and points to the
  house style to bring them together.
- Tests: `tests/ai/voice-logic.test.ts` (volume rules, wording, author
  differences both ways); `tests/isolation/voice.test.ts` (volume rules
  reach only that volume's sections in the owning tenant, clear, audit;
  Voices reads only the tenant's proposal and authors). Docs:
  USER_MANUAL §6 (House style), ADMIN_MANUAL (Author voice).

### BL-FB-X-CRM — Customer relationship CRM
**Priority:** P3  ·  **Effort:** L  ·  **Status:** ✅ Slice 4 shipped (PR #328 · Slice 3 PR #314 · Slice 1 PR #307 · Slice 2 PR #311)

"Who do we know at this customer, and when did we last talk?" — the
pre-RFP question capture answers from memory and spreadsheets. A
lightweight CRM scoped to capture, under **Customer contacts**
(`/contacts`) and on every opportunity.

**Slice 1 — people, touches, warmth:**

- **Contacts per agency.** `customer_contact` (tenant-scoped): agency
  and office, name, title, role (contracting officer, COR, program
  manager, executive, small-business specialist, technical, other),
  email, phone, notes, our relationship owner, last and next touch,
  touch count. `agencyKey` (pure `src/lib/crm-logic.ts`) normalises
  the agency name — "Department of the Navy", "Navy" and "U.S. Dept.
  of the Navy" land on one key — so contacts group and match reliably.
- **Touch log.** `customer_touch`: meeting / call / email / event /
  note with a date, summary, the opportunity it served and the
  follow-up agreed. Logging a touch rolls the dates up: last touch is
  the newest date (a backfilled older touch never moves it back), a
  new follow-up replaces the old one, a touch on or after the agreed
  date clears it. Future-dated touches are refused.
- **Warmth.** `warmthScore` 0–100 from recency (a month: 60; a
  quarter: 45; half a year: 30; a year: 15; older: 5), frequency (five
  points a touch, six touches) and the role's weight; hot ≥ 70, warm
  ≥ 40, cool ≥ 15. `nextTouchStatus` flags overdue and due-this-week
  follow-ups; `agencyRollups` gives the contacts page its per-agency
  cards, warmest first.
- **On the opportunity.** `CustomerContactsPanel` on the overview:
  "Who we know at <agency>", the matched contacts warmest first with
  role, recency and follow-up state; a one-line nudge with an "Add"
  link prefilled with the agency when nobody is known.
- Server side `src/lib/crm.ts` (`listContacts`, `getContact`,
  `saveContact`, `deleteContact`, `logTouch`,
  `contactsForOpportunity`), every read and write scoped by
  `organizationId`, owner must be a member, opportunity must be the
  tenant's; audited `crm.contact.create` / `.update` / `.delete`,
  `crm.touch.log`. Migration `0097_customer_contacts.sql`. Sidebar
  entry (moved to the **Customer Relations** group in Slice 3). Unit-tested
  (`tests/ai/crm-logic.test.ts`); runtime-tested
  (`tests/isolation/crm.test.ts`).

**Slice 2 — what they buy, who owes a call, and the solicitation:**

- **Procurement history per agency.** "What <agency> buys · USAspending"
  on each agency card of `/contacts` and on the contact page: loaded on
  demand (**Load awards**), never on render — the public API is slow and
  rate-limited. `agencyProcurementHistory` (`src/lib/crm-history.ts`)
  asks USAspending about the agency as a sub-tier, then a department,
  with the tenant's NAICS first and then without (`agencyAwardAttempts`,
  pure), takes the first non-empty answer (25 awards, largest first) and
  summarises it (`summarizeAgencyAwards`): obligated total, who wins
  there, the NAICS mix, offices seen, awards whose period of performance
  ends within a year, the full award list with links. Gated behind
  `AWARDS_INTEL_ENABLED=1` like the rest of the awards intelligence;
  audited as a sensitive read `crm.agency.history`.
- **Follow-up reminders.** New rules-engine trigger `contact_touch_due`
  (enum value, migration 0099) with a seeded default rule per tenant
  (migration 0100: in-app + email to the users named in the payload).
  The daily cron (`/api/cron/solicitation-key-dates`) runs
  `dispatchContactTouchReminders` (`src/lib/crm-reminders.ts`): every
  contact whose agreed next touch is within a day or past, whose owner
  has not been reminded for that date, notifies the relationship owner
  ("Follow-up with Ana Rivera (Navy) is due tomorrow / is overdue",
  link to the contact) and is stamped `touch_reminder_for` with that
  date — a new agreed date re-arms it, the same date never fires twice
  (`touchReminderDue`, pure). Contacts with no owner are counted in the
  cron body as `unowned` and skipped.
- **On the solicitation.** The generic `AgencyContactsPanel`
  (`src/components/crm/`) — "Who we know at <agency>" with role,
  recency, owner and follow-up state — now sits on the solicitation page
  under Customer history, and the opportunity panel reuses it.
  `contactsForAgencyName` matches a free-form agency inside the tenant.
- Unit-tested (`tests/ai/crm-logic.test.ts`); runtime-tested
  (`tests/isolation/crm-reminders.test.ts`: owner-only delivery, once
  per date, re-arm, unowned skipped, other tenant untouched, agency
  match scoped, lookup gated).

**Slice 3 — bring the spreadsheet in, and remember what they buy:**

- **Import from CSV or vCard.** **Import** on `/contacts`: paste a CSV
  or choose a `.csv` / `.vcf` file. `parseContactsCsv` (pure
  `src/lib/crm-import-logic.ts`) reads a header row by the usual
  aliases (name and agency required; office, title, role, email, phone,
  notes and next touch when present; unknown columns are listed, never
  guessed), handles quoted cells and both date styles; `parseVcards`
  reads vCard 3.0 / 4.0 exports from Outlook, Google or Apple (FN or N,
  ORG as agency and office, TITLE, item-prefixed EMAIL, TEL, folded
  NOTE lines, ROLE). `guessRole` reads the role column or the title
  ("Contracting Officer's Representative" → COR, "Deputy Director" →
  executive, "OSDBU" → small business). Rows without a name or an
  agency are skipped with a reason.
- **Duplicates, before anything is written.** `detectDuplicates` marks
  rows the tenant already has — by email first, then by agency key and
  name — and `dedupeWithinImport` drops the same person twice in one
  file. The preview table shows every row as **new** or **already
  known · email/name**; the import then creates the new people in one
  insert and skips the duplicates or updates them with the file's
  non-empty fields (blanks never erase what the team knew). Rows are
  re-normalised and duplicates re-detected server-side
  (`src/lib/crm-import.ts`); one audit row `crm.contact.import` with
  the counts. Up to 500 rows a time.
- **Customer Relations menu.** The CRM pages leave Platform
  Intelligence for their own sidebar group, **Customer Relations**
  (`nav-workspaces.ts`, between Opportunities and Platform
  Intelligence): Customer contacts, Follow-ups owed (`/contacts?owed=1`),
  New contact (`?add=1`) and Import contacts (`?import=1`); the contacts
  page reads those deep links.
- **Agency history cached a day.** `agency_history_cache` (migration
  0103, one row per organization and agency key): the awards and
  summary the panel shows, kept 24 hours. The panel now opens with the
  cached answer at once (`cachedAgencyHistory`, no external call) and
  says when it was fetched; **Refresh** asks USAspending again; a
  cached answer older than a day is marked stale and refetched on the
  next load, and still beats an empty panel when USAspending has
  nothing live.
- Unit-tested (`tests/ai/crm-import-logic.test.ts`); runtime-tested
  (`tests/isolation/crm-import.test.ts`: preview against the owning
  tenant's people only, create / skip / update in the owning tenant,
  audit, cache served per tenant and flagged stale, gated by the flag).
- ~~**Later:** a scheduled refresh of cached agencies the team watches;
  an export of the contact list.~~ → Slice 4 below.

**Slice 4 — warm every morning; take the list with you (2026-10-04):**

User request (2026-10-04): the "Work I can build next" list in order;
CRM follow-ups are fifth.

- **Nightly refresh.** `/api/cron/crm-agency-refresh` (04:45 UTC,
  `CRON_SECRET`) runs `refreshWatchedAgencies`: across tenants, the
  agencies each tenant has contacts at (distinct
  `customer_contact.agency_key`), never fetched first then the stalest,
  skipping any fetched in the last 22 hours (`pickAgenciesToRefresh`,
  pure), at most `AGENCY_REFRESH_PER_RUN` = 40 a night to stay polite to
  USAspending. Each refresh goes through `agencyProcurementHistory`
  under the tenant's own organizationId — cached there, recorded there
  as `crm.agency.history` with actor `cron:crm-agency-refresh`. Off
  while `AWARDS_INTEL_ENABLED` is off.
- **Export.** **Download CSV** on `/contacts` saves the rows on screen
  (after search, role and follow-up filters): name, title, role,
  agency, office, email, phone, owner, last touch, touches, warmth, next
  touch, follow-up state (`contactCsvRow`, pure). Built in the browser
  after `recordContactExportAction` records `crm.contacts.export`
  (count, filtered) — a list of named government contacts leaving the
  platform.
- No migration. Tests: `tests/ai/crm-logic.test.ts` (pick order,
  freshness, limit, duplicates; the CSV row);
  `tests/isolation/crm-refresh.test.ts` (USAspending stubbed: refreshes
  each tenant's agencies under that tenant only, skips a fresh one,
  audits in the owning tenant, off without the flag, a second run asks
  nothing). Docs: USER_MANUAL §7.5, ADMIN_MANUAL cron table.

### BL-FB-X-COLOR-TEAM — Color-team review workflow
**Priority:** P3  ·  **Effort:** L  ·  **Status:** ✅ Slice 4 shipped (PR #329 · Slices 1–3 PR #305 · PR #306 · PR #316)

The "schedule a red team for Friday" process most teams run in email
and Word, inside the review round FORGE already keeps (colour, due
date, reviewers, verdicts, comments). Slice 1 adds the lead's tools:

- **Sections per reviewer.** A reviewer is scoped to any number of
  sections (`proposal_review_section_assignment`); none means the whole
  proposal. The **Section coverage** matrix on the review page shows
  who reads what, flags sections nobody covers, and lets the lead
  re-scope while the round is open. The first section is mirrored onto
  the legacy single `section_id` for older readers.
- **Reviewer checklist.** Each colour has a template of what an
  experienced lead asks for (`REVIEW_CHECKLIST_TEMPLATES`, pure
  `src/lib/review-workflow-logic.ts`); the start form shows it, lets
  the lead trim or add lines, and the round stores its own copy
  (`proposal_review.checklist`). Assigned reviewers tick their copy and
  leave a note per line (`proposal_review_checklist_item`); everyone
  sees each reviewer's progress.
- **Instructions and Green Team.** `proposal_review.instructions`
  carries the lead's charge for the round; `green` (price volume:
  basis of estimate, realism, Section L pricing rules) joins the
  colours, with its own checklist and pre-review guidance.
- **Comment consolidation.** Every reviewer's comments fold into one
  per-section summary with open / resolved counts and authors; the
  Markdown hand-off report (verdicts, checklist progress, open items as
  task boxes) copies in one click.
- Server side `src/lib/review-workflow.ts` (`setReviewerSections`,
  `setChecklistItem`, `getReviewWorkflow`), scoped review → proposal →
  organization, closed rounds refused, audited
  `proposal.review.sections.set` / `proposal.review.checklist.set`.
  Migration `0094_review_workflow.sql`. Unit-tested
  (`tests/ai/review-workflow.test.ts`); runtime-tested
  (`tests/isolation/review-workflow.test.ts`).
**Slice 2 — what follows a round:**

- **Carry forward.** The start form offers the closed rounds that still
  have open comments; the chosen round's open comments reopen on the
  new round (same section and author, lineage on
  `proposal_review_comment.carried_from_comment_id`, the round's
  `carried_from_review_id`) and close on the old one, so an item is
  open in exactly one round and the editor and drafter see it once. A
  "from Pink Team" chip marks each carried comment.
  `carryOpenComments` (`src/lib/review-workflow.ts`), audited
  `proposal.review.carry`.
- **Round debrief.** `summarizeReview` (`src/lib/review-summary.ts`)
  feeds the consolidated report to `review_summary` (standard class,
  prompt version `2026-10-03.1`, `reviewSummarySchema`) and stores the
  headline, cross-reviewer themes, must-fix list, strengths to keep and
  next steps on `proposal_review.ai_summary`; `heuristicSummary` (pure)
  stands in under the stub provider or an unusable answer (slot
  refunded). Gated by `aiAutoDraft` and the request quota; audited
  `proposal.review.summarize`; copied as Markdown from the panel.
- **Reminder before the due date.** The daily cron
  (`dispatchReviewDueReminders`, `src/lib/review-reminders.ts`, on the
  08:00 UTC tick) fires the new rules-engine trigger `review_due_soon`
  once per open round within a day of its due date or past it, naming
  only the reviewers without a verdict (`mentioned_in_payload`), then
  stamps `due_reminder_sent_at`. Default rule seeded per tenant
  (in-app + email) by migration 0096; migration 0095 adds the enum
  value and columns.
- Tests: `tests/ai/review-workflow.test.ts` (summary hygiene, heuristic
  debrief, reminder window); `tests/isolation/review-followups.test.ts`
  (carry scoped to the owning tenant and proposal, summary gated and
  stored, reminders reach unsubmitted reviewers once).

**Slice 3 — the tenant's cadence, and carried comments where the writer works:**

- **Reminder cadence per tenant.** `organization.review_reminder_days_before`
  (default 1) and `review_reminder_repeat_days` (default 0 = once only),
  migration 0104, edited by org admins under **Settings → Review
  reminders** (audited `settings.review_reminders.update`; whole days,
  0–14 each). `dispatchReviewDueReminders` joins the organization,
  scans every open round due within the widest window any tenant may
  set, and asks `reviewReminderDue` (pure) per round: the first reminder
  once the due date is within `daysBefore` days (0 = on the day), then
  — only while the round is overdue and `repeatDays` is set — another
  every `repeatDays` days after the last, the stamp moving each time.
  Subjects now read "is due today / tomorrow / in N days / is overdue";
  the payload carries `repeat`; the cron body reports `repeats`.
  Disabled tenants are skipped.
- **Carried comments in the editor.** `listOpenReviewCommentsBySection`
  resolves each comment's `carried_from_comment_id` to the round it came
  from, and the editor's review-comments panel shows `↪ carried from
  Pink Team` linking to that round, so a writer sees which notes have
  already survived a round unanswered.
- Tests: `tests/ai/review-workflow.test.ts` (cadence window, repeats
  only while overdue, sanitising, subjects); `tests/isolation/review-followups.test.ts`
  (daily repeat delivers again and only after a day, a wider window
  stamps the other tenant's round under its own cadence, lineage
  resolved in the owning tenant only).
- ~~**Later:** per-round cadence override; reminder preview on the review
  page.~~ → Slice 4 below.

**Slice 4 — a round's own pace, and what goes out next (2026-10-04):**

User request (2026-10-04): the "Work I can build next" list in order;
colour-team follow-ups are sixth.

- **Per-round cadence.** Migration `0111_review_round_cadence.sql` adds
  `proposal_review.reminder_days_before` / `reminder_repeat_days`
  (null = the tenant's cadence). `roundCadence` (pure) uses the round's
  own only when both are set; `dispatchReviewDueReminders` applies it
  per round. Set on the review page (`setRoundReminderCadenceAction`,
  owned-round check, 0–14 each, audited
  `proposal.review.reminder_cadence`); clearing hands the round back
  to the team default.
- **Reminder preview.** A **Reminders** panel on an in-progress round:
  the cadence in effect in plain words (`describeCadence`), the next
  08:00 UTC tick that will remind (`nextReminderAt`, pure — none when
  the one reminder went and the cadence doesn't repeat, or the round
  has no due date), who gets it (reviewers without a verdict) and the
  exact subject line. It recomputes as the numbers change, before
  saving.
- Tests: `tests/ai/review-workflow.test.ts` (round vs team, half an
  override, next tick in and out of the window, repeats, wording);
  `tests/isolation/review-followups.test.ts` (a round's week of notice
  reminds that round only; half an override follows the team).
  Docs: USER_MANUAL (colour-team reminders), ADMIN_MANUAL.

### BL-FB-GEN-GRAPHICS — Graphics suggestions
**Priority:** P3  ·  **Effort:** L  ·  **Status:** ✅ shipped (PR #304)

"This Technical Approach would benefit from a notional architecture
diagram" — with the diagram. A **Graphics** panel under the editor
reads the section and proposes up to three diagrams drawn only from
what the text already says, each as a starter SVG the author inserts
inline and a Mermaid block for other tools.

- **A spec, not a picture.** A diagram is a small spec — kind
  (architecture / process / org / timeline), nodes, edges — so it can
  be checked and redrawn. `graphics_suggest` (standard class, prompt
  version `2026-10-03.1`, `graphicsSuggestSchema`) asks the model for
  specs whose every node is something the section names; `sanitizeSpec`
  (`src/lib/graphics-logic.ts`, pure) caps nodes and edges, trims
  labels, drops dangling edges. Without a live provider, or when the
  model returns nothing usable (slot refunded), `proposeGraphics` mines
  the text itself: numbered steps or sequence words → process; named
  periods ("days 1–10", "within 30 days") → timeline; roles with the
  program manager on top → org chart; components grouped into Users /
  Application / Data / Platform tiers → architecture; ranked by the
  section's kind.
- **Drawn here.** `renderDiagramSvg` lays each kind out (snaking
  process rows, tiered architecture bands, a levelled org tree, a
  timeline axis) as a self-contained SVG in print colours from
  `THEME_HEX`, no scripts or external assets; `toMermaid` writes the
  same diagram as a flowchart with subgraphs per tier; `svgDataUri`
  packs the SVG for the editor's image node.
- **In the editor.** `GraphicsPanel` previews each suggestion with its
  reason; **Insert into section** adds it at the end as an image (the
  PDF export renders it; images are not tracked changes and the DOCX
  export does not carry them yet), **Copy Mermaid**, **Download SVG**.
  Gated by `aiAutoDraft` and the monthly request quota in
  `suggestSectionGraphics` (`src/lib/graphics.ts`); audited
  `section.graphics.suggest`.
- Unit-tested (`tests/ai/graphics.test.ts`); runtime-tested
  (`tests/isolation/graphics.test.ts`): suggestions for the owning
  tenant's section only, the short-section and feature gates hold,
  stub-mode heuristics render, audits. No migration.

### BL-FB-CHAT-VOICE — Voice input
**Priority:** P3  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #303)

Dictation in the section chat for hands-free use: a 🎙 control beside
**Send** that turns speech into prose in the box, with slash commands
and everything else unchanged.

- **In the browser where it can.** Chrome, Edge and Safari transcribe
  speech on the device (Web Speech API): interim words show under the
  box as they are heard, finished phrases land in the box through
  `mergeTranscript` (`src/lib/dictation.ts`, pure: one space or the
  existing line break between pieces, a capital after a sentence end).
  Nothing leaves the device and no quota is spent.
- **Elsewhere, a clip.** Browsers without the API record the
  microphone (MediaRecorder, up to 120 s / 4 MB — under Vercel's body
  cap) and send the clip to `/api/ai/transcribe`, which exists only
  when a provider is configured: any OpenAI-compatible
  `/audio/transcriptions` endpoint via `TRANSCRIPTION_API_URL` +
  `TRANSCRIPTION_API_KEY` (+ `TRANSCRIPTION_MODEL`, default whisper-1),
  or `OPENAI_API_KEY` alone for OpenAI (`parseTranscriptionEnv`,
  pure). The route keeps the chat's gates — tenant, `aiAutoDraft`,
  monthly request quota (refunded on failure) — adds a 60/hour per-user
  rate limit, accepts audio types only, and never stores the clip; its
  GET tells the client whether the fallback exists, so the control is
  disabled with the reason when neither path is available.
- **Honest about the spec.** The original note said "Anthropic audio
  transcription on the others"; no such capability exists, so the
  fallback is provider-agnostic and off until configured. **Settings →
  Status** shows the transcription row.
- Unit-tested (`tests/ai/dictation.test.ts`: merge, container choice,
  feature detection with injected globals, provider config). No
  migration.

### BL-FB-SOL-QA — Auto-Q&A ingestion from SAM.gov
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #302)

Contracting officers answer industry questions as a "Questions and
Answers" attachment on the SAM.gov notice, inside the notice
description, or by email. FORGE now reads them, keeps the history
with dates, names the requirements each answer refines and flags the
compliance rows as amended by Q&A.

- **Reading the answers.** `parseQaPairs` (`src/lib/solicitation-qa-
  logic.ts`, pure) handles the federal formats (Q1/A1, Question /
  Answer, Government Response, numbered questions, inline Q/A) and
  drops unanswered questions; `looksLikeQaDocument` by file name or
  by content; `extractRefs` reads section references (L.5.2.1, M-1,
  PWS 3.2) and leaves decimals alone; `matchQaToRequirements` pairs an
  answer with the requirements it names, else with those whose content
  words it covers; `qaDedupeKey` keys a pair so a re-poll stores it
  once.
- **Polling the notice.** `fetchSamNotice` / `downloadSamResource`
  (`samgov.ts`, with timeouts) read a notice's attachment links;
  `pollSolicitationQa` downloads the links not seen before (5 per
  poll, 20 MB each), extracts text with the solicitation pipeline,
  keeps the Q&A documents and the description's Q&A, and remembers
  `qa_checked_at` / `qa_seen_links`. The daily 08:00 UTC solicitation
  tick (`/api/cron/solicitation-key-dates`) polls up to 25 live notices
  not checked in 20 h (`dispatchSolicitationQaPolls`, skipped without
  `SAMGOV_API_KEY`) and notifies the assigned team when answers land.
- **Stored and flagged.** `solicitation_qa` (migration 0093; every row
  carries `organization_id`; unique on solicitation + dedupe key) holds
  source, file name, question, answer, affected refs and posted date.
  `compliance_item.amended_by_qa_id` points the matrix rows of this
  tenant's proposals on the opportunity at the answer (by requirement
  number, else the seed's text match); the matrix row shows the answer
  with a link to the Q&A, and the solicitation's requirement list marks
  the clauses. Audited `solicitation.qa.poll` / `solicitation.qa.add`.
- **The panel.** *Q&A from the contracting officer* on the solicitation
  page: **Check SAM.gov now** (needs a notice ID and the key) and
  **Paste Q&A** for answers received by email, with the last-checked
  date, each answer's source and the requirements it refines.
- Unit-tested (`tests/ai/solicitation-qa.test.ts`); runtime-tested
  (`tests/isolation/solicitation-qa.test.ts`): answers land and flag
  for the owning tenant only, re-paste stores nothing twice, polling
  without a notice ID is refused, audits. Sync migration 0093 on
  `/admin/migrations` after deploy.

### BL-FB-CHAT-SLASH — Slash commands in chat
**Priority:** P3  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #301)

Power-user shortcuts in the section chat for the instructions authors
type most. Each command expands to a full, structured instruction the
model receives; the thread stores and shows what the author typed.

- **Five commands.** `/win-theme [theme]` (reinforce every win theme,
  or theme *n* / a named one), `/shrink-by 30%` (also `200 words`,
  `1 page`; keeps every fact, number, marker and reference),
  `/add-citation` (mark every concrete claim with its source or
  `[NEEDS CITATION]`), `/check-compliance` (ADDRESSED / PARTLY / MISSING
  per mapped requirement with the sentence that addresses it, the
  counts and the three gaps to close first; never rewrites) and `/voc`
  (rewrite in the customer's own words where the topic matches, never
  forced). `src/lib/chat-commands.ts` (pure): the registry,
  `parseSlashCommand`, `suggestCommands`, `parseShrinkTarget`,
  `expandSlashCommand`, `describeSlashCommand`, `messageForModel`.
- **Expanded server-side.** `/api/ai/chat` and `chatWithSectionAction`
  refuse a malformed command with its usage before any gate, quota or
  rate limit is spent; `prepareSectionChat` hands the model the
  expansion of the new turn and of earlier command turns in the
  history, while `section_chat_message` keeps the raw command so the
  thread reads as typed. The system prompt is unchanged.
- **In the chat tab.** Typing `/` opens a popover of matching commands
  (arrow keys, Tab or Enter to pick; it closes once the token is exactly
  one command so Enter sends); a row of command chips under the box
  starts one with a click; a command turn renders as the command with
  its meaning beneath; a bad command is explained in place with the
  text left to fix.
- Unit-tested (`tests/ai/chat-commands.test.ts`). No migration.

### BL-FB-CHAT-SIDEBYSIDE — Side-by-side draft preview
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #300)

Chat on the left, the draft on the right. A reply that reads as a
rewrite is previewed against the draft paragraph by paragraph while it
streams, and the author picks which paragraphs to take before they
land as tracked changes — surgical edits instead of all-or-nothing.

- **The layout.** **⇆ Side by side** in the AI panel's header (and in
  the content header when stacked) puts the panel in a left pane,
  always open on the Chat tab with a taller thread, and the content
  header, editor and preview in a right pane; Brain passages and
  content blocks move below the panes. Remembered per browser
  (`forge.sections.sideBySide`); one column on narrow screens.
- **The preview.** `previewOps` (`src/lib/draft-preview.ts`, pure)
  aligns the reply to the draft with the same rule as
  `applyAsTrackedChanges` — normalised paragraphs, a removed run paired
  with the added run that follows while they resemble each other
  (`PAIR_THRESHOLD`, now exported) — into kept / new / removed / edited
  ops, edited ones with word-level parts. `looksLikeRewrite` opens the
  preview as soon as a streaming reply keeps or edits a paragraph of
  the draft (forty words into an empty draft); an answer about the
  draft leaves the editor in view, with **Preview as edits →** on the
  message for the author to open it anyway. The editor stays mounted
  behind the preview so collab and track-changes state survive.
- **Pick, then apply.** `DraftPreview` lists the ops with a checkbox
  per change; **Apply n of m as tracked changes** composes the text
  (`composeSelection`: unticked paragraphs stay exactly as the draft
  has them) and hands it to the existing tracked apply, so every change
  is still accepted or rejected in Track changes and recorded against
  FORGE AI. Taking all gives the reply; taking none gives the draft.
- Unit-tested (`tests/ai/draft-preview.test.ts`). No server change,
  no migration.

### BL-FB-SCAN-PAGE-REALTIME — Realtime page-budget warnings
**Priority:** P3  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #299)

The section header shows live pages against the cap as the author
types — "4.2 / 3 pages · over by 1.2" — as a colour-coded ring. No
interruption to typing; constant visibility. Companion to Tighten.

- **One density everywhere.** `pageBudget` (`src/lib/page-budget.ts`,
  pure) estimates pages at 350 words per page — the assumption the
  drafter's "aim for the page cap" instruction and the health scan's
  THIN flag already use — and classifies the section: empty, thin
  (under 60% of the cap, what the scan flags), ok, near (90%+), over,
  with the room left or the overrun in words and pages.
- **The ring.** `PageBudgetRing` (SVG, theme colours: muted / green /
  brass / red) in the section row's header next to the live word count
  and again beside the editor's word count; hover for the explanation.
  It follows the cap as typed in the cap field, not only the saved one.
- Unit-tested (`tests/ai/page-budget.test.ts`). No migration.

### BL-FB-SCAN-TONE — Reading-level + tone enforcement
**Priority:** P3  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #299)

Marketing language, passive voice and reading level, checked in the
browser as the author types, with click-to-fix into Improve mode.

- **Three heuristics, no model call.** `checkTone`
  (`src/lib/tone-check.ts`, pure): 30 marketing phrases with their
  inflections and a plain-language replacement each ("leverage" → use,
  "world-class" → name the credential), technical uses excepted
  ("unique identifier", "robust regression"); passive voice by shape
  (a form of *to be*, up to two adverbs, a past participle — regular
  "-ed" or an irregular list), reported as a share of sentences once
  there are five; Flesch-Kincaid grade from a syllable heuristic,
  judged against grade 14 (college sophomore, the evaluator standard)
  once there are 40 prose words. Headings, labels and list markers are
  not sentences.
- **The panel.** `TonePanel` under the editor, 800 ms after the last
  keystroke: a one-line summary ("grade 13 · 8% passive · 2 flagged
  phrases") coloured by the worst flag, expanding to the three rows
  with the passive examples and the phrases as chips with their
  replacements.
- **Fix with AI.** `buildToneFixHint` turns the findings into the
  author's guidance (phrases to replace with their counts, the passive
  share to get under, the grade to reach; never a change of facts),
  bounded at 2,000 chars. The AI panel opens on Improve with it:
  `/api/ai/draft` accepts `hint`, `prepareSectionDraft` passes it as
  `section.authorGuidance`, and the system prompt tells the drafter to
  do every item it names and change nothing else
  (`SECTION_DRAFT_PROMPT_VERSION` → `2026-10-01.2`). The result lands
  as tracked changes like every Improve; Regenerate keeps the guidance.
- Unit-tested (`tests/ai/tone-check.test.ts`,
  `tests/ai/section-draft-prompt.test.ts`). No migration.

### BL-FB-CHAT-UPLOAD — Mid-chat document upload
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #298)

Drop a sample SOW, a capability brief or a prior proposal into the
section chat and the AI uses it as a reference for the conversation
("model my Technical Approach on this structure"). The document is
scoped to the conversation; it never reaches the Brain unless the
author saves it to Knowledge.

- **Attachments live with the thread.** `section_chat_attachment`
  (migration 0092, mirrored in `schema.ts`): the file's extracted text
  (PDF, DOCX, XLSX, PPTX, text; 20 MB, 120k chars, 5 per section),
  the uploader, and the Knowledge artifact it became if saved. Every
  row carries `organization_id`; **Clear chat** deletes them with the
  thread (`clearSectionChat`).
- **The chat reads them.** `prepareSectionChat` appends a "Reference
  documents" block — each attachment excerpted to its share of a 16k
  character budget (`renderAttachmentsBlock`, pure) with instructions
  to use them for structure, scope and vocabulary, quote only short
  phrases and never present their facts as the organization's.
- **Attach / remove / save.** `attachChatDocumentAction` (FormData,
  `extractTextFromAny`), `removeChatAttachmentAction`,
  `saveChatAttachmentToKnowledgeAction` (creates a text-only
  `knowledge_artifact` from the extracted text, source `uploaded`,
  status `indexed`, embedded best-effort, linked back as
  `saved_artifact_id`), `listChatAttachmentsAction`; audited
  `section_chat.attach`, `section_chat.detach`,
  `section_chat.attachment.save_to_knowledge`
  (`src/lib/section-chat-attachments.ts`).
- **Chat tab.** A 📎 **Attach a document** control under the thread;
  chips per attachment with size, **Save to Knowledge** (then a link
  to the artifact) and remove.
- Unit-tested (`tests/ai/chat-attachments.test.ts`); runtime-tested
  (`tests/isolation/chat-attachments.test.ts`): attachments are read,
  removed, saved and cleared for the deciding tenant only; the prompt
  block carries them; audits. Sync migration 0092 on
  `/admin/migrations` after deploy.

### BL-FB-GEN-VOC — Voice-of-customer paraphrasing
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #297)

Evaluators respond to hearing their own words. The agency's own
language — the evaluation phrases of Section M, the recurring
operative phrases of the requirements, the mission words of the
opportunity — now reaches the drafter, the chat and the writer.

- **Reading the customer's voice.** `extractCustomerVoice`
  (`src/lib/customer-voice.ts`, pure): two- and three-word phrases from
  the Section M summary and evaluation sentences of the full text
  (weight 3), the opportunity description (2) and the requirement
  clauses (1); generic proposal vocabulary ("best value", "past
  performance") never counts; a shorter phrase folds into an equally
  weighted longer one. `getCustomerVoice` (`customer-voice-signals.ts`)
  reads every solicitation on the proposal's opportunity plus the
  newest one's full text (200k chars) — scoped by organization.
- **The drafter and the chat echo it.** `SectionDraftSnapshot.
  customerVoice` lists up to 12 phrases with their source; the system
  prompt tells the model to say the same thing in the customer's words
  where a paragraph is about the same thing, never to force or string
  them, never to say it is mirroring the solicitation
  (`SECTION_DRAFT_PROMPT_VERSION` → `2026-10-01.1`). The section chat's
  system prompt carries the same list.
- **Per-section switch.** `proposal_section.echo_customer_voice`
  (migration 0091, default on); flipped from the research rail
  (`setSectionCustomerVoiceAction`), audited
  `proposal_section.customer_voice.update`.
- **"Their words" in the rail.** The research rail shows how many of
  the customer's phrases the section echoes and which it does not yet
  (`phraseCoverage`, stemmed match), with the source and the sentence
  it came from on hover, next to the switch.
- Unit-tested (`tests/ai/customer-voice.test.ts`); runtime-tested
  (`tests/isolation/customer-voice.test.ts`): phrases come from the
  deciding tenant's own solicitations; the switch is scoped and
  audited. Sync migration 0091 on `/admin/migrations` after deploy.

### BL-FB-GEN-BLOCKS — Reusable content block library
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #296)

The org-wide "boilerplate.docx" everyone copied from becomes a
library: boilerplate knowledge entries are the content blocks,
insertable into any section by tag and version-controlled with a
changelog.

- **Version history.** `knowledge_entry_version` (migration 0090,
  mirrored in `schema.ts`): one row per saved state of title / body /
  tags, numbered from 1, with the change note, words added / removed
  (`versionDelta`, pure) and the author. `createKnowledgeEntryAction`
  records v1; `updateKnowledgeEntryAction` records a version whenever
  title, body or tags change (kind / outcome edits do not) and takes
  an optional **What changed?** note from the editor; an entry that
  predates the table keeps its pre-change state as v1 on its first
  tracked save (`recordEntryVersion`, `src/lib/entry-versions.ts`).
- **Changelog + restore.** `/knowledge-base/[id]` shows the history
  newest first (version, date, author, delta, note, expandable text);
  **Restore** writes an older state back onto the entry — re-scored
  and re-embedded like any save — and records it as the next version
  ("Restored v2"); audited `knowledge_entry.version.restore`.
- **Insert a content block.** In the section editor, a picker lists
  the org's live boilerplate entries with latest version and reuse
  count (`listContentBlocks`, `src/lib/content-blocks.ts`), filtered
  by tag chips or text (`filterBlocks` / `collectTags`, pure); Insert
  drops the block in as a tracked suggestion by FORGE AI and bumps
  the entry's `reuse_count` (`recordBlockUse`, audited
  `knowledge_entry.reuse` with proposal and section).
- Unit-tested (`tests/ai/content-blocks.test.ts`); runtime-tested
  (`tests/isolation/content-blocks.test.ts`): versions, restore, the
  block list and reuse read and write the deciding tenant only; lazy
  v1; audits. Sync migration 0090 on `/admin/migrations` after deploy.

### BL-FB-X-BRAIN-MINE — Won proposals always mine into the Brain
**Priority:** P1  ·  **Effort:** L  ·  **Status:** ✅ shipped (PR #250)

The harvest pipeline (Phase 10f) + outcome propagation (Phase 14a)
already index submitted proposals and tag entries with the outcome
label. Gap: proposals marked "won" that never went through the
`stage=submitted` transition (e.g. uploaded after the fact, or that
jumped straight to "awarded") never got mined. This PR:
- Triggers `harvestProposalToCorpusAction` from `saveOutcomeAction`
  when outcome=won AND no harvested artifact exists for the proposal
  (detected via the `artifactsTagged === 0` signal already returned
  by `propagateOutcomeToCorpus`).
- New `BrainMinePanel` on the proposal overview surfaces mining
  status: mined yes/no, outcome label, candidate count, promoted
  count, last-harvested timestamp, link to the artifact + review
  queue, manual "Mine into Brain" / "Re-mine" trigger.
- New `getBrainMineStatusAction` reads the artifact + extraction
  candidate counts for the panel; tenant-scoped via inline ownership
  check.

Result: every won proposal lands in the Brain with `outcomeLabel=won`,
giving the existing Phase 14a outcome-aware retrieval the data it
needs to actually bias drafts toward proven-winning content rather
than generic prose.

### BL-FB-GEN-THEMES — Win themes as first-class draft inputs
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #249)

Schema (migration 0064): per-proposal `win_themes` jsonb on the
`proposal` row, capped at 3 entries by app code (each row = title +
one-sentence statement). New WinThemesPanel on the proposal overview
page lets the team set, edit, and save themes. New
`updateWinThemesAction` cleans, validates (refuses half-filled rows),
audits `proposal.win_themes.update`. Themes are then threaded into:
(1) the `buildSectionDraftPrompt` snapshot so every draft / improve /
tighten run weaves them in; (2) the chat-actions context block so
the in-section AI chat reinforces them; (3) the proposal scan prompt
so the health check flags sections that drift off-theme. Biggest
single quality lever on AI-generated content — closes out the
"generic content" feedback at its root.

### BL-FB-SOL-AMEND-DIFF — Solicitation amendment diff viewer
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #248)

Adds parent → child amendment relationship to `solicitation` (new
`parent_solicitation_id` self-FK + `amendment_number` free-text +
index — migration 0063). The detail page surfaces an Amendments
panel with an "Add amendment" upload affordance; uploaded amendments
parse independently via the existing solicitation pipeline. A
diff route at `/solicitations/[id]/diff` renders a side-by-side
comparison: top-level field changes (title, agency, due date,
NAICS, set-aside, Section L/M summaries) + requirement diff
(added / removed / modified / unchanged) computed by Jaccard
similarity over normalized word sets at threshold 0.55. Modified
requirements show before + after blocks with the similarity score.
Reduces "missed amendment" compliance failures — historically the
single biggest cause of disqualification on federal bids.

### BL-FB-CM-GATE — Pre-submission compliance gate + crosswalk PDF
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #247)

Adds two pieces:
1. **Gate:** every proposal-export action (PDF, DOCX, DOCX-to-PDF)
   refuses by default when the compliance matrix has any
   `not_addressed` or `partial` rows. Caller can override with
   `forceExport: true`. Gate is inactive when no matrix exists, so
   tenants who haven't built one aren't broken. Gate status is also
   surfaced inline on the ExportPanel with a "Force export anyway"
   checkbox the user must explicitly check.
2. **Crosswalk PDF:** new `renderComplianceCrosswalkAction` renders
   the Section L/M traceability table as a standalone landscape PDF
   (one row per requirement → section mapping → status → attached
   evidence from BL-FB-CM-EVIDENCE). Designed to ship with the
   submission package as the back-of-volume crosswalk.

Future (BL-FB-CM-GATE-CONFIG): per-tier gate hardness — Enterprise
hard-block (no override), Bronze soft-warn (override always on).

### BL-FB-CM-AUTOMAP — Auto-map compliance items to proposal sections
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #245)

AI assigns each Section L/M requirement to the most appropriate
proposal section automatically. Replaces the manual 30-minute task
on a typical 50-row matrix. Renders confidence chips (high/med/low)
per row with a one-sentence rationale; user reviews, can override the
section choice per row, then applies in bulk via "Apply N
high-confidence" or "Apply all selected". Items already mapped to the
AI's choice are counted as "unchanged" and skipped from the suggestion
list. Rate-limited 5/hour per proposal; feature-gated on
`complianceMatrix` tier flag.

### BL-FB-CM-EVIDENCE — Per-row evidence linking for compliance items
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #246)

Each compliance requirement gets an expandable Evidence dock with a
picker over three pools: organization past-performance entries,
knowledge-base entries, and live proposal-section paragraphs. Attach
buttons cache `label + snippet` on the link row so the matrix exports
cleanly even after the source is later edited or removed. Schema is
new table `compliance_item_evidence` (migration 0062) — org-scoped,
double-indexed by both `organization_id` and `compliance_item_id`.
Server actions audit every attach + detach.

### BL-FB-CM-OWNERS — Per-row owner status on compliance items
**Priority:** P2  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #252)

Each compliance item can already have an `ownerUserId`. This item
adds a separate `ownerStatus` axis (unassigned → assigned → in_progress
→ complete | blocked) so the team can track the owner's progress
independently of whether the proposal section actually addresses the
requirement (that's the item `status`).

Schema: new enum `compliance_owner_status` + `owner_status` column
on `compliance_item` (migration 0066, DEFAULT 'unassigned').
- Creating an item with an ownerUserId auto-sets ownerStatus to `assigned`.
- Clearing the ownerUserId resets ownerStatus to `unassigned`.
- Quick-click buttons appear on each row (owner must be set).
- Dropdown in the edit form.
- Owner name + status pill shown in the read view.

### BL-FB-WIN-DEBRIEF-REQ — Debrief request letter generator
**Priority:** P2  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #252)

One-click generation of a FAR-compliant post-award debriefing
request letter from the Outcome tab. Picks the correct FAR citation
automatically based on procurement type:
- **FAR 15.506** — Full-and-open negotiated acquisitions (default)
- **FAR 8.405-2(d)** — GSA Schedule / Federal Supply Schedule task orders
- **FAR 16.505(b)(6)** — IDIQ / delivery-order task orders (non-FSS)

Pure template (no AI quota). Letter includes: to/from fields,
subject with solicitation number, required statutory questions for
the detected procurement vehicle, and deadline math (5 business days
from today). Copy-to-clipboard button. Disclaimer to verify cite
and seek legal review before sending.

### BL-FB-CM-HEATMAP — Compliance matrix heatmap view
**Priority:** P2  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #252)

Color-grid alternate view of the compliance matrix toggled by a
"List / Heatmap" switch in the filter bar. Grid layout:
- Rows = compliance requirements (filtered by current cat/status/search)
- Columns = proposal sections that at least one item is mapped to
  (ordered by section ordering) + an "Unassigned" column for unmapped
- Cells = colored square keyed to item status (green=complete,
  amber=partial, rose=not_addressed, gray=N/A)
- Hovering a cell shows a tooltip with status + notes excerpt
- Legend below the grid

Lets managers spot coverage gaps at a glance without scrolling
through the row list.

## Already shipped (reference only)

| Item | Status |
|---|---|
| Multi-tenancy hardening (PR-1) | Merged #86 |
| Open redirect fix (PR-2) | Merged #87 |
| Data integrity hot fixes (PR-3) | Merged #88 |
| Hot-path indexes (PR-4) | Merged #89 |
| Markdown sanitization + samgov auth (PR-6) | Merged #90 |
| JSONB defaults + write guard (PR-9) | Merged #91 |
| Rate limiting (PR-5) | Merged #92 |
| Stub-mode UX + boot env validation (PR-10) | Merged #93 |
| Action return shapes + zod (PR-7) | Merged #94 |
| Structured logging facade (PR-8) | Merged #95 |
| Proposals In-flight / Submitted tabs | Merged #97 |
| Help → FAQ page | Merged #98 |
| Nav rebuild — 6-item structure | Merged #99 |
| Proposal launcher (queue ingest + manual chain) | Merged #100 |

---

## Cleanup / debt

### BL-1 + BL-2 — Hide unbuilt nav items + delete placeholder pages — **shipped**
**Priority:** P0  ·  **Effort:** S  ·  **Status:** ✅ Combined and delivered

PR #99 shipped 5 stub pages. Per the no-placeholder rule, those nav
items + stub pages were removed atomically.

**Delivered:**
- 5 stub pages deleted: `/audit-log`, `/platform/{configuration,
  subscriptions,tenants,audit-log}`
- `ComingSoonStub` component deleted
- Operations Management → Audit Log nav item removed (re-added with
  BL-12)
- Platform Administration converted from parent-with-stub-children to
  a leaf link pointing to the existing `/admin` page; will become a
  parent group again when BL-15 / BL-16 / BL-17 / BL-18 ship

**Re-introduction plan:** each subsequent BL that adds a new top-
level menu item updates `NavContent.tsx` in the same PR.

---

## Capture & pursuit (Opportunities)

### BL-3 — Stage spell-out widgets on Opportunities Dashboard — **shipped**
**Priority:** P1  ·  **Effort:** S  ·  **Depends on:** —  ·  **Status:** ✅ shipped

Convert the S1…S7 / W / L / NB chips on `/opportunities` into proper
widgets with stages spelled out, counts, **value totals**, and due-
date proximity hints.

**Shipped earlier (foundation):**
- ✅ `StageWidget` tile component, `buildStageStats` aggregator, 10-
  widget grid with click-to-filter, "Stage N" spell-out, past-due
  badge, due-proximity hint

**Shipped now (closing the value-totals gap):**
- ✅ `src/lib/money.ts` — `parseDollars`, `formatDollars`, and a new
  `formatDollarRange(low, high)` that collapses to a single number
  when one side is zero or both ends are equal
- ✅ Pipeline funnel's `parseDollars`/`formatDollars` moved into
  `src/lib/money.ts` and re-exported from `funnel-stats.ts` for
  backwards compat — single source of truth for BL-3 + BL-4
- ✅ `StageStat` extended with `totalValueLow` + `totalValueHigh`
  fields; `buildStageStats` now sums these per stage using the
  shared `parseDollars`
- ✅ `StageWidget` renders the formatted value range as a prominent
  line in the tile (titled "Sum of opportunity value low–high
  across this stage")
- ✅ `OpportunitiesClient` plumbs the totals through

**Acceptance:** ✅ Dashboard renders 10 widgets; clicking one filters
the list below; counts match `select count(*) from opportunities
group by stage`; each tile shows its value range alongside count +
due hints.

---

### BL-4 — Pipeline funnel diagram — **shipped**
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ Delivered

Per spec: `/pipeline` shows a sales-funnel visualization. Was a list,
now a real funnel.

**Delivered:**
- Trapezoid-style horizontal-bar funnel — width tapers based on the
  metric, peak normalized to 100%
- Click any segment → drills into `/opportunities?stage=<key>` with
  the dashboard pre-filtered (BL-7 deep-link support)
- Conversion-rate annotation between segments (snapshot ratio of
  next stage to current; tooltip explains it's not yet historical
  conversion since stage history isn't tracked)
- Time-window pills: 30d / 90d / 365d / All time, defaults to 90d.
  State on the URL via `?days=…` for shareability + reload safety
- Mode toggle: Count / Weighted value (PWin% × midpoint(low,high))
  on the URL via `?mode=count|value`
- Outcome split (Won / Lost / No-bid) renders below the active funnel
  with the same metric, plus a win-rate annotation in the eyebrow
- Empty state when window has no opportunities — suggests widening
  the window or seeding pursuits

**Files:**
- `src/app/(app)/pipeline/page.tsx` (rewritten)
- `src/app/(app)/pipeline/funnel-stats.ts` (new — `buildFunnelData`,
  `parseDollars`, `formatDollars`)
- `src/app/(app)/pipeline/PipelineFunnel.tsx` (new — server component)
- `src/app/(app)/pipeline/PipelineFilters.tsx` (new — client component
  for the toggles, updates URL params via `router.push`)

---

### BL-5 — GSA email paste (Solicitations) — **shipped**
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ Delivered

Mirror of the existing eBuy paste flow, broader to handle any
forwarded GSA opportunity email — eBuy RFQs, Schedule sub-CO
notifications, OASIS+/Polaris/Alliant 2 task order announcements,
sources sought, generic GSA acquisition emails.

**Delivered:**
- New AI prompt + zod schema in `ai-prompts.ts`
  (`buildGsaExtractPrompt`, `gsaExtractionSchema`,
  `GsaExtractionResult`) covering 6 notice types: rfp / rfq / rfi /
  sources_sought / task_order / other
- New extractor lib `src/lib/gsa-extract.ts` mirroring `aiExtractEbuy`
  with stub-mode handling + zod parse
- New route `/opportunities/import/gsa` with paste UI, parsed-fields
  review, and **multi-file attachment upload** (up to 5 files,
  25 MB each — PDF / DOCX / XLSX / PPTX / TXT / image)
- Each accepted attachment becomes a Solicitation row linked to the
  new opportunity, parsed in the background by the existing
  solicitation pipeline
- "Paste GSA email" link added to the import page header next to the
  existing "Paste from eBuy"
- Stub-mode banner via the unified component when AI is in stub mode
- Per-file size + format validation; oversize/wrong-format files
  surface an "attachmentsSkipped" report on the destination page

**Files:**
- `src/lib/ai-prompts.ts` — new GSA prompt + schema
- `src/lib/gsa-extract.ts` (new)
- `src/app/(app)/opportunities/import/gsa/page.tsx` (new)
- `src/app/(app)/opportunities/import/gsa/GsaPasteClient.tsx` (new)
- `src/app/(app)/opportunities/import/gsa/actions.ts` (new)
- `src/app/(app)/opportunities/import/page.tsx` — added "Paste GSA email" header link

---

### BL-6 — "Add Source" extensibility — **shipped**
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ Delivered

Customers suggest additional opportunity-import sources; super-admin
triages and reports back with status. Closes the "we will also
include an Add Source option" ask in the original spec.

**Delivered:**
- Migration `0032_opportunity_source_request.sql` — new table with
  status enum (pending / under_review / shipped / rejected) and two
  indexes (org-scoped + status-scoped)
- Tenant UI: collapsible "Don't see your source?" panel on
  `/opportunities/import` with form (source name, description,
  optional sample paste) + list of own previous requests with status
  + platform-team replies
- Super-admin UI: `/admin/source-requests` triage queue with status
  filter, search, expandable rows for full description + sample +
  inline status/notes edit
- Server actions: `createSourceRequestAction`,
  `listOwnSourceRequestsAction`, `listAllSourceRequestsAction`,
  `updateSourceRequestAction` (super-admin only)
- Rate limit: 10 submissions per org per 24 hours so a single tenant
  can't flood the queue
- "Source requests →" header link added to `/admin` for discovery

**Files:**
- `drizzle/0032_opportunity_source_request.sql`
- `src/db/schema.ts` — new `opportunitySourceRequests` + enum
- `src/app/(app)/opportunities/import/source-requests/actions.ts`
- `src/app/(app)/opportunities/import/source-requests/SourceRequestPanel.tsx`
- `src/app/(app)/opportunities/import/page.tsx` — embed panel
- `src/app/(app)/admin/source-requests/page.tsx`
- `src/app/(app)/admin/source-requests/SourceRequestTriageClient.tsx`
- `src/app/(app)/admin/AdminClient.tsx` — header link to triage

---

### BL-7 — Cross-page data sync (Command Center ↔ Opportunities Dashboard) — **shipped**
**Priority:** P1  ·  **Effort:** M  ·  **Depends on:** BL-3  ·  **Status:** ✅ shipped

Both pages already shared `getOrganizationSnapshot()` and the
Command Center had the stage-grid mirror via `CommandCenterStageGrid`
shipped in earlier work. PR #141 closed the audit gaps the spec
called for.

**Already in place (foundation):**
- ✅ Shared `getOrganizationSnapshot()` aggregate model
- ✅ `CommandCenterStageGrid` read-only tile grid on `/`
- ✅ Most opportunity mutations already revalidate `/`

**Shipped now (audit + close):**
- ✅ Audit found 7 mutation surfaces that change Command Center
  counts but didn't `revalidatePath("/")`:
  - `opportunities/[id]/evaluation-actions.ts:setStageWithLogAction`
    — stage change
  - `opportunities/import/actions.ts:importSamGovOpportunitiesAction`
    — bulk insert
  - `opportunities/import/ebuy/actions.ts:createOpportunityFromEbuyAction`
    — single insert
  - `proposals/[id]/outcome/actions.ts:saveOutcomeAction` —
    proposal won/lost transition (affects active-proposals count)
  - `proposals/[id]/reviews/actions.ts:startReviewAction` —
    creates `in_progress` review (affects "in review" count)
  - `proposals/[id]/reviews/actions.ts:closeReviewAction` — ends
    review
  - `proposals/[id]/reviews/actions.ts:cancelReviewAction` — ends
    review
  All seven now call `revalidatePath("/")` after the mutation.
- ✅ Value-range line added to Command Center stage tiles, mirroring
  the BL-3 widgets on `/opportunities` (so the two views are now
  fully visually + numerically aligned)
- ✅ `CommandCenterStageGrid`'s inline `StageStat` fallback updated
  to include the new `totalValueLow` / `totalValueHigh` fields

**Acceptance:** ✅ Creating / advancing / closing any of the
above surfaces refreshes the Command Center on next nav with no
manual refresh; counts match `/opportunities` exactly.

---

## Proposal operations

### BL-8 — In-flight / New Proposals submenu finalization — **shipped**
**Priority:** P1  ·  **Effort:** S  ·  **Depends on:** PR #100  ·  **Status:** ✅ shipped

**Shipped:**
- ✅ Nav under Opportunities: single "Proposals" child replaced with
  two siblings — **In-flight Proposals** → `/proposals` and
  **New Proposals** → `/proposals/new`
- ✅ Tab on `/proposals` renamed "Submitted" → **Past proposals**
  (also reflects in the panel header when viewing the unfiltered
  tab). Underlying tab state key `submitted` preserved for back-
  compat. The "Submitted" meta-tile on the page header stays — that
  one refers specifically to the `submitted` stage count, distinct
  from the broader "Past proposals" tab which also includes awarded
  / lost / no_bid / archived.

**Acceptance:** ✅ Menu shows the two sub-items; clicking "In-flight
Proposals" lands on `/proposals` (default tab), clicking "New
Proposals" lands on the launcher; tab label reads "Past proposals".

---

### BL-9 — Word-level collaborative editor with track changes
**Priority:** P1  ·  **Effort:** XL (4-6 weeks)  ·  **Depends on:** —  ·  **Status:** 🟡 Slices 1, 2a, 2b, 2d, 3, 4, 5a, 5b, 5c, 7 shipped (5c: PR #238; 7: PR #268); 2c ⏳ operator deploy (the collaboration server and the flag), engineering complete; Slice 6 ⏸ gated (2026-10-04: the move to AWS and a federal / CUI customer)

Per spec: full Word-comparable editor; multi-user real-time collab;
track changes; merge on document-owner consensus; uses company
templates. Section editing happens inside FORGE so the Brain learns
from edits.

**Architecture decision (2026-06-15):** Self-hosted **Hocuspocus + Yjs**
on commercial Fly.io for Slices 1-5; AWS GovCloud lift + FedRAMP 20x
Moderate submission in Slice 6 when first CUI customer signs. MIT
license, no vendor lock-in, first-party TipTap binding. See
`docs/architecture/collab-editor.md` for the full design + the vendor
comparison that led here (Liveblocks / Convex / y-sweet / Supabase /
PartyKit / Ably all disqualified for FedRAMP path or maturity).

**Sliced delivery:**

- **Slice 1** — Service skeleton + `yjs_doc` migration + architecture
  doc. No client wiring yet. ✅ *shipped (PR #207)*
- **Slice 2a** — Collab token endpoint (`/api/collab/token`),
  `mintCollabToken` helper, `RichSectionEditor` plumbed for optional
  Yjs binding behind `NEXT_PUBLIC_COLLAB_ENABLED` flag; tiptap
  upgrade to 3.26.1. ✅ *shipped (PR #208)*
- **Slice 2b** — `SectionsClient` passes `collab` prop; collab config
  builder; presence cursor colors. ✅ *shipped (PR #217)*
- **Slice 2c** — Deploy `services/collab/` to Fly.io; flip
  `NEXT_PUBLIC_COLLAB_ENABLED=1` for a pilot tenant; smoke test.
  ⏳ *operator deploy — engineering complete*
- **Slice 2d** — Server-side `body_doc` projection writeback: Hocuspocus
  `onStoreDocument` converts Y.XmlFragment → ProseMirror JSON + plain
  text + word count → `proposal_section`. Also updated server.ts to
  correct Hocuspocus v4 API (`new Server(...)`, `lastContext`, typed
  hook payloads). ✅ *shipped (PR #224)*
- **Slice 3** — Y.Map-based track changes (decision: roll our own, no
  TipTap Pro license required). Two TipTap marks (`TcInsert` /
  `TcDelete`) carry change metadata inline with the Yjs document
  (synced automatically to all peers). A `Y.Map("tc-meta")` on the
  shared Y.Doc stores the tracking-mode toggle so all collaborators
  see when tracking is on. Accept/reject commands in `TrackChanges`
  extension manipulate marks + doc in a single ProseMirror
  transaction; a `TrackChangesSidebar` panel shows pending changes
  per author with individual and bulk accept/reject. Works in both
  collab mode (Y.Map sync) and single-user mode (local state).
  Known Slice-3 limitations (future slices): paste/cut not tracked;
  block-level changes not marked; IME composition may bypass handler.
  Audit log for accept/reject events deferred to Slice 7.
  ✅ *shipped (PR #226)*
- **Slice 4** — Comment threads. Introduces a `commentAnchor` TipTap
  mark with `data-thread-id` attr that visually highlights the
  commented text and syncs inline with the Yjs document; thread data
  (creator, quoted snippet, resolve flag, messages array) lives on
  `ydoc.getMap("comments")` keyed by threadId. New `Comments`
  extension exposes `addCommentThread`, `replyToThread`,
  `toggleThreadResolved`, `focusThread` commands. `CommentsSidebar`
  panel lists threads with their quoted snippet + messages + reply
  composer; auto-updates via `observeDeep`. Orphaned threads (anchor
  deleted) are flagged so reviewers can still find them. Comments
  only activate when collab is enabled (Y.Doc-backed). Future work:
  `Y.RelativePosition` orphan-resistance, single-user persistence,
  `@user` mentions, in-app notifications, optional `extension-redis`
  for horizontal Hocuspocus scale. ✅ *shipped (PR #227)*
- **Slice 5** — Suggestion mode + version snapshots + diff viewer.
  - **Slice 5a — Suggestion mode** (shipped, PR #236): the `TrackChanges`
    extension grows a third state alongside `trackingEnabled`:
    `editorMode: "edit" | "suggest" | "view"`. `view` makes the
    editor read-only via `editor.setEditable(false)`; `suggest` is
    exactly tracking-on; `edit` is the pre-5a baseline. Mode syncs
    via the same `tc-meta` Y.Map (alongside the legacy boolean so
    older clients still observe a toggle).
    The extension takes a per-client `isOwner` option. Owners see a
    3-segment picker (Edit / Suggest / View) and the accept/reject
    controls in the sidebar. Non-owners are forced into suggest
    (or view) mode regardless of the doc-wide setting, and see the
    sidebar as a read-only list.
    For the sections editor in `SectionsClient`, owner = the
    section's assigned `authorUserId` (ownerless sections fall
    back to owner-mode for the current user to avoid locking out
    single-author drafts).
  - **Slice 5b — Version snapshots** (shipped, PR #237): new
    `proposal_section_snapshot` table (org-scoped) holding a
    point-in-time copy of `body_doc`, the word count, the author's
    name (denormalized so deleted users still attribute correctly),
    and the snapshot `kind` — `manual` for the toolbar button or
    `auto` for stage-transition checkpoints captured automatically
    by `saveSectionAction` when the section's status crosses a
    milestone. Restoring a snapshot first auto-snapshots the
    CURRENT body_doc with a "before restore" label so every
    restore is reversible. The sidebar lists snapshots newest-first
    with restore + delete buttons (owner-only); non-owners see the
    list read-only. Each create / restore / delete writes an audit
    row.
  - **Slice 5c — Diff viewer** (shipped, PR #238): each snapshot row in
    the sidebar grows a "Diff" button that opens a modal comparing
    that snapshot's projected plain text against the section's
    current body. Diffing happens client-side with `jsdiff`'s
    `diffWordsWithSpace` — word-level inline highlight reads better
    than line-level for prose edits. The modal shows +/− word
    counts and inline-coloured prose (green = additions, red =
    deletions). Esc or backdrop click closes it. Anyone can open
    the diff (it's a read-only view), independent of ownership.
- **Slice 6** — AWS GovCloud lift; FedRAMP 20x Moderate submission.
  Gated (2026-10-04): needs the AWS-commercial move (Trigger D) and a
  federal / CUI customer in the pipeline (Triggers E / F in
  `docs/architecture/aws-deployment-roadmap.md`); deferred in favour of
  BL-AUTH-ABUSE at the user's call.
- **Slice 7** — Brain feedback loop: every accepted/rejected change
  feeds the pattern-intel pipeline. ✅ *shipped (PR #268)*
  - `section_change_decision` (drizzle/0078, org-scoped): one row per
    accept / reject — change type, decision, author, resolver, the
    affected text, bulk flag, section kind.
  - `TrackChanges` extension gains `onDecision`; `acceptChange` /
    `rejectChange` / accept-all / reject-all capture the text before
    mutating and emit the resolved changes. `RichSectionEditor` threads
    it through a ref (stable across re-renders); `SectionsClient` calls
    `recordChangeDecisionsAction` fire-and-forget.
  - `recordChangeDecisionsAction`: auth + org scope through the
    proposal, the editor's ownership rule (author / ownerless / org
    admin) enforced server-side, input capped and sanitised, one audit
    row per batch (`proposal_section.changes_resolved`; denials audited
    as `changes_resolve_denied`) — the audit log Slice 3 deferred here.
  - `src/lib/edit-feedback-summary.ts` (pure, tested) +
    `src/lib/edit-feedback.ts`: the org's last 180 days of decisions
    (same section kind first, org-wide fallback) become insert / delete
    acceptance rates plus `preferredPhrases` (accepted insertions),
    `rejectedPhrases` (struck insertions) and `removedPhrases` (accepted
    deletions). `gatherPatternIntelForSection` runs it as the fifth
    signal; the section-draft system prompt tells the model to match the
    kept register, avoid the struck one and not produce the cut padding,
    never copying verbatim. Null below 5 decisions.
  - AI Draft Insights panel shows the proposal's decision count and
    insertion / deletion keep rates; renders even when no AI draft exists.

**Acceptance per slice:** measured against the existing TipTap editor
+ team workflow; specifics defined per slice when each starts.

---

## Platform intelligence (Brain & Knowledge)

### BL-10 — Knowledge ingestion improvements
**Priority:** P2  ·  **Effort:** M (phased)  ·  **Depends on:** —  ·  **Status:** ✅ Phases A, B-1, B-2, C-1, C-2, D-1, D-2 shipped

Per spec: "Knowledge — critical area where a company can dump all its
historical data... The data provided here will be leveraged by the
FORGE Brain..."

Today's `/knowledge-base` supports artifact upload + manual entries.

**Already shipped (legacy, before BL-10 was formalized):**
- ✅ Bulk upload — `CorpusUploader` does multi-file drag-drop with a
  queue + per-file status pills + sequential processing.

**Phase A — AI-based artifact kind classification on upload** ✅ shipped:
- New `src/lib/knowledge-classify.ts` — `classifyArtifactKind({
  fileName, contentType, rawText })` returns `{ kind, confidence,
  reasoning, stubbed }`. Calls the AI gateway with a focused
  classification prompt that maps to the 15-value
  `knowledge_artifact_kind` enum.
- New prompt + zod schema in `ai-prompts.ts`:
  `buildArtifactKindClassifyPrompt`, `artifactKindClassifySchema`.
  System prompt enumerates kind definitions, heuristics, and
  confidence semantics. Caps the user text at 8,000 chars
  (classification needs less context than extraction).
- Wired into `extractAndIndex` in the upload pipeline: when the
  user picks "Auto-detect", after text extraction succeeds, calls
  the classifier and updates the artifact's `kind` column **only**
  when (a) AI is non-stub, (b) confidence ≥ 0.6
  (`CLASSIFY_CONFIDENCE_THRESHOLD`).
- Stub-mode safe: stubbed responses are skipped, preserving the
  existing `defaultKindFromFormat` heuristic behavior.
- Best-effort: any failure logs and leaves the heuristic kind in
  place. Doesn't block extraction completion.
- Auto-detect is the default in `CorpusUploader`, so the
  classification kicks in for nearly every uploaded file unless the
  user deliberately picks a specific kind.

**Phase B-1 — Surface suggestions on artifact rows** ✅ shipped:
- Migration `0047_knowledge_artifact_ai_classification.sql` adds
  three columns to `knowledge_artifact`:
  - `ai_suggested_kind` — `knowledge_artifact_kind` enum, nullable
  - `ai_classification_confidence` — real (0..1), nullable
  - `ai_classification_reasoning` — text, default ""
- Drizzle schema updated with matching fields + `real` import.
- The Phase A classifier integration now ALSO persists its output
  to these columns regardless of whether the suggestion was
  applied. Confidence >= 0.6 still overwrites `kind`; lower
  confidence leaves `kind` alone but the suggestion is recorded
  so the UI can surface it.
- `ListedArtifact` shape extended with the three new fields; the
  list query selects them.
- `ArtifactRow` shows an "AI suggests: <kind> · N% confidence"
  pill (violet accent) when `ai_suggested_kind` differs from the
  applied `kind`. Pill has an **Accept** button that fires the
  new `acceptKindSuggestionAction(artifactId)` server action.
  Tooltip on Accept shows the AI's reasoning.
- `acceptKindSuggestionAction` is org-scoped (callers can only
  accept on their own org's artifacts), refuses when no suggestion
  exists or already matches kind. Revalidates the import page.

**Phase B-2 — Classifier backfill** ✅ shipped:
- New server actions in `knowledge-base/import/actions.ts`:
  - `countClassifyBackfillCandidatesAction()` — counts artifacts in
    the caller's org with `kind='other'` + no AI suggestion + raw
    text present.
  - `runKnowledgeClassificationBackfillAction()` — org-admin gated.
    Selects up to 50 candidates, runs the classifier on each,
    persists the suggestion + reasoning + confidence. High-
    confidence results (>= 0.6) overwrite `kind` immediately;
    lower-confidence ones surface as Phase B-1 pills for admin
    review. Idempotent — won't re-process already-suggested rows.
    Per-row try/catch so one failure doesn't block the rest.
- New client component `ClassifyBackfillButton` rendered on
  `/knowledge-base/import` when the candidate count is > 0.
  Shows count + "Reclassify" button. Displays per-run summary
  (processed / auto-applied / low-confidence / skipped) after
  completion.
- 50-per-click cap keeps a single call from running away on huge
  corpora; admin re-clicks to drain the rest.

**Phase C-1 — Group corpus by kind** ✅ shipped:
- New `CorpusList` client component wraps the import-page artifact
  list with a "Group by: Flat / By kind" toggle. Flat preserves the
  original newest-first list; "By kind" buckets artifacts under
  collapsible kind headers, sorted by bucket size (largest first).
  Client-side only — re-buckets the already-loaded list, no extra
  queries.
- Empty-state copy moved into the component; `page.tsx` now renders
  `<CorpusList artifacts={...} />` instead of the inline `<ul>`.

**Phase C-2 — Corpus tree + tag grouping + drag-drop** ✅ shipped:
- Third group mode "By kind & tag" nests artifact buckets: kind →
  tag sub-buckets → cards. Untagged artifacts surface in a
  collapsible "(untagged)" sub-bucket so they don't get lost.
- HTML5 native drag-and-drop (no new dependency): drop an artifact
  card onto a kind header to re-classify (calls
  `setArtifactKindAction`); drop onto a tag sub-bucket to add that
  tag (calls `setArtifactTagsAction`). Each drop target highlights
  on hover (teal for kind, amber for tag) so the user sees where
  the action will land.
- "Empty kinds" pill row inside the group view exposes every kind
  with zero current artifacts as a drop target, so a re-classify
  doesn't require switching modes.
- New server actions on `knowledge-base/import/actions.ts`:
  - `setArtifactKindAction(id, kind)` — org-scoped UPDATE + audit
    `knowledge_artifact.set_kind`.
  - `setArtifactTagsAction(id, tags)` — normalizes (NFKC trim
    lowercase 64-char cap), dedupes, caps at 24 tags per row.
  - `listTagUsageAction()` — unique tags across the org's artifacts
    with counts, sorted by count desc.
  - `renameTagAction(from, to)` — race-safe `array_remove +
    array_append` in a single UPDATE; audit + per-row count.
  - `deleteTagAction(tag)` — race-safe `array_remove` across the
    org; audit + per-row count.
- New `TagManager` panel below the corpus tree lists every tag in
  use with its artifact count + inline rename + delete confirm.
- Date grouping (the third level mentioned in the original C-2
  scope) deferred — kind > tags covers the immediate need; a
  future micro-phase can add date sub-buckets.
- ✅ *shipped (PR #228)*

**Phase D-1 — Quality score schema + scorer helper** ✅ shipped:
- Migration `0048_knowledge_entry_quality_score.sql` adds three
  columns to `knowledge_entry`:
  - `quality_score` real (nullable, 0..1)
  - `quality_score_factors` jsonb (default `{}`) — per-signal
    contributions for the editor UI
  - `quality_scored_at` timestamp (nullable) — lets us re-score
    stale entries after the scorer itself changes
- New helper `src/lib/knowledge-quality.ts` — pure heuristic
  scorer (no AI call). Six weighted signals adding to 1.0:
  bodyLength (0.30), bodyStructure (0.15), title (0.10), tags
  (0.10), metadata (0.10), kindSpecific (0.25). Returns
  `{ score, factors }` where factors carries each signal's
  contribution for the editor breakdown.
- Kind-specific bonuses:
  - `past_performance`: year, award value, customer/agency
  - `capability`: deliverables/methods, outcomes/results, bullets
  - `personnel`: years experience, certifications, named role
  - `boilerplate`: neutral (judged by length + structure alone)
- Standalone — no integration with existing create/update flows yet;
  the columns exist for Phase D-2 to populate them.

**Phase D-2 — Wire scorer + surface in editor** ✅ shipped:
- `createKnowledgeEntryAction` scores on insert and persists
  `qualityScore` + `qualityScoreFactors` + `qualityScoredAt`.
- `updateKnowledgeEntryAction` loads the current row, merges the
  partial input, re-scores against the merged shape, and includes
  the new score columns in the existing UPDATE (no second round-
  trip). Tag-only edits now re-score too.
- New `backfillKnowledgeEntryQualityScoresAction` — org-admin
  gated, processes up to 100 unscored entries per click, returns
  `{ processed, remaining }` for the UI summary. Per-row try/catch
  isolates failures.
- Entry editor (`EditEntryClient`) shows a violet-bordered Quality
  score panel: tone-coded percentage (emerald ≥ 70%, amber 40–69%,
  rose < 40%) + per-factor breakdown table + hint text. Falls back
  to a muted "will compute on next save" line when the score is
  still NULL.
- New `RescoreEntriesButton` next to the existing "Embed missing"
  button in the knowledge-base header. Same idempotent pattern.

**Acceptance (full ticket):** drop 20 files at once → all index
successfully → auto-categorized with reviewable suggestions → quality
scores show.

---

### BL-11 — Brain self-improvement loop
**Priority:** P2  ·  **Effort:** L  ·  **Depends on:** BL-9f  ·  **Status:** ✅ shipped (PR #253)

Per spec: "[Knowledge] will also learn from proposals being written
within the platform and grow its ability to deliver excellence with
every proposal, compete with itself, and challenge itself..."

**Delivered:**
- Migration `0067_section_draft_signal.sql` — new `section_draft_signal`
  table (id, org, proposal, section, mode, section_kind, draft_text,
  draft_word_count, accepted_word_count, accepted_fraction, stubbed,
  ab_pair_id, ab_variant, selected, created_at, resolved_at).
  Two indexes: org+created (trend queries) and section (resolve lookup).
- `src/lib/draft-signal.ts` (server-only) — `recordDraftSignal`,
  `resolveDraftSignal` (word-overlap scoring), `markABVariantSelected`.
- Signal capture: `generateSectionDraftAction` inserts a signal row for
  every `draft` and `draft_alt` generation. Best-effort — never blocks
  the draft response.
- Signal resolution: `saveSectionAction` calls `resolveDraftSignal`
  after any content save. Computes `accepted_fraction` (fraction of AI
  words that survived in the saved text) and stamps `resolved_at`.
  Best-effort — never blocks the save.
- A/B variant: new `draft_alt` mode in `SectionDraftMode` (ai-prompts.ts)
  with "lead with your strongest differentiator, challenge conventional
  structure" instruction. `generateSectionDraftABAction` generates both
  `draft` (standard) and `draft_alt` (alternative) in parallel, links
  them via `ab_pair_id`, scores with a lightweight heuristic (lexical
  diversity + length fit), and returns the recommended variant.
- A/B UI: "A/B Compare" button added to the AI Assistant Panel in the
  section editor. Shows a two-column comparison; user picks "Use Variant A"
  or "Use Variant B". `selectABVariantAction` stamps the chosen variant's
  `selected = true`, discarded variant `selected = false`.
- `DraftInsightsPanel` (server component) on the proposal overview:
  shows overall average accepted fraction, per-section-kind breakdown
  (draft count + avg retention %, color-coded green/amber/red), and A/B
  comparison win-rate stats. Panel only renders when at least one signal
  exists for the proposal.

**Acceptance:** ✅ A/B comparisons capture and persist (ab_pair_id links
both signal rows; selected column records user choice). Quality metric
(accepted_fraction) trends visible in the DraftInsightsPanel — higher =
AI drafts more closely match what users submit.

---

## Operations Management (per-tenant admin)

### BL-12 — Tenant-scoped Audit Log — **shipped (foundation + critical path coverage)**
**Priority:** P0  ·  **Effort:** L  ·  **Status:** ✅ Foundation + ~30 critical mutations audited. Long-tail sweep tracked as **BL-12b**.

Per spec: "tenant-specific audit logs for customer admins to see who
accesses, when, and what they did."

**Scope:**
- New schema: `audit_log` (id, organization_id, actor_user_id,
  actor_session_id, action, resource_type, resource_id, metadata
  jsonb, ip, user_agent, created_at) with index on (org_id,
  created_at desc) + index on (org_id, resource_type, resource_id)
- `recordAudit()` helper; called from EVERY mutating server action
  (companies, opportunities, proposals, sections, compliance, knowledge,
  templates, users, settings, notifications)
- `recordRead()` for sensitive reads (export, download, share-link
  generation, search results that surface PII)
- Query API: filter by actor, action, resource, time window
- UI on `/audit-log` (replaces the stub): filterable table, CSV
  export, drill-into-resource link
- Retention policy: 365 days default, configurable per tenant

**Acceptance:** every action (create / update / delete / share /
export) generates a row; UI filters work; CSV export downloads
correctly with proper escaping.

**Delivered in BL-12 PR:**
- `drizzle/0034_audit_log.sql` — table with 3 indexes (org+created
  desc, org+resource, org+actor)
- `src/db/schema.ts` — `auditLogs` table + types
- `src/lib/audit-log.ts` — `recordAudit()` helper that grabs IP
  + user-agent from request headers, fail-open on DB errors
- `src/app/(app)/audit-log/{page,actions,AuditLogClient}.tsx` —
  filterable table, CSV export, drill-into-detail rows showing full
  metadata + user-agent + IP
- Nav: re-added Audit Log under Operations Management
- ~30 critical mutations audited across 13 action files:
  opportunities (CRUD + stage), proposals (CRUD + stage), companies
  (CRUD + samgov refresh), users (invite/revoke/role/status/remove),
  settings (profile + samgov sync), templates (create/update),
  solicitations (upload), solicitation reviews (BL-23 review/
  matrix/questions), opportunity imports (eBuy + GSA + source-
  request CRUD), admin (org create/disable)

---

### BL-12b — Tenant Audit Log: long-tail mutation coverage — **shipped**
**Priority:** P1  ·  **Effort:** M  ·  **Depends on:** BL-12  ·  **Status:** ✅ Mutating action sweep complete (PR-A #135 merged, PR-B #136 merged). Sensitive-read coverage + retention split out to **BL-12c**.

**PR-A (#135):** 33 audit calls across the proposals / opportunities /
solicitations cluster:
- ✅ `proposals/[id]/compliance/actions.ts` (7)
- ✅ `proposals/[id]/outcome/actions.ts` (2)
- ✅ `proposals/[id]/outcome/winner-actions.ts` (1)
- ✅ `proposals/[id]/reviews/actions.ts` (9)
- ✅ `proposals/[id]/harvest-actions.ts` (1)
- ✅ `proposals/[id]/sections/ai/auto-draft-actions.ts` (1)
- ✅ `solicitations/[id]/team-actions.ts` (2)
- ✅ `opportunities/[id]/review/actions.ts` (3 — includes token-scoped public submission with reviewer-snapshot actor)
- ✅ `opportunities/[id]/evaluation-actions.ts` (7)

**PR-B (#136):** 28 audit calls (delta) across knowledge-base /
notifications / templates / admin:
- ✅ `knowledge-base/actions.ts` (6, pre-existing)
- ✅ `knowledge-base/import/actions.ts` (4)
- ✅ `knowledge-base/import/[id]/actions.ts` (5)
- ✅ `notifications/actions.ts` (2, pre-existing)
- ✅ `settings/templates/actions.ts` (8)
- ✅ `admin/actions.ts` (7 — `resolveAuditOrgForUser` helper for super-admin platform ops without a native tenant context)

**Acceptance (this ticket):** every mutating server action across
`src/app/(app)` that touches a tenant-scoped table records an audit
row. ✅ Met.

---

### BL-12c — Sensitive-read auditing + retention configuration — **shipped**
**Priority:** P1  ·  **Effort:** S–M  ·  **Depends on:** BL-12b  ·  **Status:** ✅ Merged #137

Split out from BL-12b because it needed new infrastructure (retention
column + cron pruner + admin UI) rather than additive logging.

**`recordRead()` wired (PR #137):**
- ✅ `proposals/[id]/pdf/actions.ts` — three render actions
  (`renderProposalPdfAction`, `renderProposalDocxAction`,
  `renderProposalDocxAsPdfAction`) → `proposal.export.render`
- ✅ `api/proposals/[id]/pdf/[renderId]/route.ts` → `proposal.export.download`
- ✅ `opportunities/[id]/review/actions.ts:getReviewRequestByTokenAction`
  → `opportunity.review.link_loaded` (token-scoped; reviewer-snapshot
  actor)
- ✅ `knowledge-base/usaspending/actions.ts:searchUsaspendingAction`
  → `knowledge.usaspending.search`

**Mutation gap closed (PR #137):**
- ✅ `importUsaspendingAwardsAction` → `knowledge_artifact.usaspending_import`
  (file was missing from BL-12b's original list)

**Retention configuration (PR #137):**
- ✅ Migration `0038_audit_retention.sql` —
  `organization.audit_retention_days` integer default 365
- ✅ `setAuditRetentionDaysAction` org-admin-only, 90–3650 day bound,
  self-audits as `settings.audit_retention.update`
- ✅ `AuditRetentionPanel` mounted under `/settings` (admin-only,
  uses existing `aur-*` design tokens)
- ✅ `pruneAuditLogsAcrossTenants` helper in `audit-log.ts` — per-
  tenant DELETE with explicit `organization_id` filter (passes
  static isolation check)
- ✅ `/api/cron/prune-audit-logs/route.ts` — Bearer-CRON_SECRET
  auth, returns `{ ok, organizations, rowsDeleted }`
- ✅ `vercel.json` daily at 03:30 UTC

**Fixup commit:** Next.js forbids non-async exports from `"use server"`
modules. Constants moved into sibling `audit-retention-constants.ts`.

**Acceptance:** ✅ All met. The BL-12 family is now fully complete
(BL-12 / BL-12b / BL-12c).

---

### BL-13 — Notifications rules engine
**Priority:** P0  ·  **Effort:** L  ·  **Depends on:** —  ·  **Status:** ✅ Phases A–E shipped (E-1, E-2a–E-2d below)

Per spec: "notifications can be configured, who receives them, their
frequency, and whether there is an SLA for escalations. These should
all be configurable."

**Phased delivery** (strict-serial: one phase per PR):

**Phase A — Schema + types + empty admin UI (this ticket)**:
- ✅ Migration `0039_notification_rules.sql` adds two tables +
  four enums:
  - `notification_rule` — id, org_id, name, description, trigger_event_kind,
    match_filter jsonb, recipient_strategy, recipient_config jsonb,
    channels[], frequency, sla_seconds, escalation_strategy jsonb,
    active, created_by_user_id, created_at, updated_at
  - `notification_delivery` — id, org_id (denormalized for tenant
    isolation), rule_id, trigger_event_kind, trigger_payload jsonb,
    recipient_user_id, channel, sent_at, acked_at, sla_breached_at,
    escalated_at, error, created_at
  - Enums: `notification_trigger_event_kind` (14 values),
    `notification_recipient_strategy` (3),
    `notification_channel` (4),
    `notification_frequency` (3)
  - Indexes: org+active, org+event for rules; org+rule+created and
    recipient+created for deliveries; partial index for the cron's
    "find unacked past SLA" query
- ✅ Drizzle schema updated to match — types exported
  (`NotificationRule`, `NotificationDelivery`, plus each enum's
  literal-union type)
- ✅ `src/lib/notification-rules-types.ts` — UI labels for each
  enum + `FORMULA_KINDS` constant + `FormulaKind` type
- ✅ `/notifications/rules` page — server-rendered list view with
  empty-state copy explaining what a rule is + a stub `+ New rule`
  link (the new/edit pages land in Phase B)
- ✅ Nav: `Notification rules` added under Operations Management,
  admin-only

**Phase B — Rule CRUD + editor UI** ✅ shipped:
- ✅ `src/lib/notification-rules-validation.ts` — zod schemas with
  discriminated union for `recipient` (specific_users / role_based /
  formula), nullable escalation, SLA seconds bounded 0–30 days
- ✅ `src/app/(app)/notifications/rules/actions.ts` — five server
  actions: `createNotificationRuleAction`,
  `updateNotificationRuleAction`,
  `setNotificationRuleActiveAction` (activate / deactivate),
  `deleteNotificationRuleAction`, `getNotificationRuleAction` (read
  for the edit page), `listOrgUsersForRecipientPickerAction` (read
  for the user picker). Each mutation calls `requireOrgAdmin` and
  records audit (`notification_rule.create` / `.update` /
  `.activate` / `.deactivate` / `.delete`).
- ✅ `src/app/(app)/notifications/rules/RuleEditorForm.tsx` —
  shared client component used by both `new/` and `[id]/` routes.
  Renders identity / trigger / recipients / delivery / escalation /
  status panels with strategy-aware sub-forms (multi-user picker,
  role checklist, formula dropdown). SLA exposed in hours, stored
  as seconds.
- ✅ `src/app/(app)/notifications/rules/new/page.tsx` — admin-gated
  server component mounting the editor in create mode
- ✅ `src/app/(app)/notifications/rules/[id]/page.tsx` — admin-gated
  server component loading the rule + mounting the editor in edit
  mode with deactivate / delete affordances
- Channels: in-app + email selectable; Slack / Teams disabled with
  "(coming soon)" badge — Phase C/D will land them
- Match filter: JSON textarea, server validates it parses to an object

**Phase C — Trigger dispatcher** ✅ shipped:
- ✅ `src/lib/notification-dispatcher.ts` — `dispatchTriggerEvent({
  kind, organizationId, payload, subject, body?, linkPath?,
  proposalId?, reviewId?, commentId?, actorUserId? })` entry point.
  Reads matching active rules for the tenant + kind, applies
  `matchFilter` as a subset-equality predicate, dispatches per
  (recipient × channel). Best-effort: every error caught + logged,
  user-facing flow never blocked. Frequency semantics:
  `immediate` → `sent_at = now()`, `batched_*` → `sent_at = null`
  (Phase D cron materializes).
- ✅ `src/lib/notification-recipient-resolver.ts` —
  `resolveRecipients({ organizationId, strategy, config, payload })`
  → `userId[]`. Three branches:
    - `specific_users`: filtered against current active members
    - `role_based`: query memberships joined by role
    - `formula`: dispatch on `kind` for `proposal_owner` /
      `opportunity_owner` / `capture_mgr` / `pricing_lead` /
      `section_author`. Each branch reads one tenant-scoped row.
  Empty / malformed configs degrade to empty list with a warning
  log rather than throwing.
- ✅ Channel handling:
    - `in_app`: creates `notification_delivery` row + appends to
      legacy `notification` table for the inbox to render
    - `email`: creates delivery row; sending logic lands in Phase D
      with the email integration
    - `slack` / `teams`: delivery row created with `error="channel
      not yet implemented"` so the audit trail captures the gap
- ✅ Wired into four representative call sites (Phase E migrates
  the rest):
    - `opportunities/actions.ts:setOpportunityStageAction` →
      `opportunity_advanced` / `_won` / `_lost` / `_no_bid` by stage
    - `proposals/actions.ts:createProposalAction` → `proposal_created`
    - `proposals/[id]/reviews/actions.ts:startReviewAction` →
      `review_request_pending`
    - `proposals/[id]/reviews/actions.ts:closeReviewAction` →
      `review_completed` (fires in parallel with the legacy
      hardcoded notification dispatch; legacy retired in Phase E
      once seeded default rules cover the surface)
- ✅ Tenant isolation: every dispatcher / resolver query is
  organization-scoped via `eq(table.organizationId, organizationId)`.
  `src/lib/` location means the queries are outside the static
  isolation check's window, but they still respect the contract.

**Phase D — Cron + SLA escalation** ✅ shipped:
- ✅ `src/lib/notification-cron.ts` — two pure helpers:
  - `materializeNotificationBatches()` collapses pending
    `batched_daily` / `batched_weekly` delivery rows into one inbox
    row per (recipient × channel × cadence). Weekly only fires on
    Sunday UTC so users get exactly one weekly digest.
  - `processSlaBreaches()` finds delivery rows past their rule's
    `sla_seconds` with `acked_at IS NULL` AND `sla_breached_at IS NULL`,
    sets `sla_breached_at = now()`, and — if the rule has an
    `escalation_strategy` — resolves fallback recipients via the
    Phase C resolver and creates escalation delivery rows.
- ✅ `src/app/api/cron/notification-batches/route.ts` — daily at
  04:00 UTC (offset from prune-audit-logs at 03:30 + cert refresh
  at 03:00 on the 1st).
- ✅ `src/app/api/cron/notification-sla/route.ts` — every 15
  minutes (`*/15 * * * *`). 15-min granularity matches typical
  hour-scale SLA windows without spinning constantly.
- ✅ Both routes use the same Bearer `${CRON_SECRET}` auth pattern
  as the existing crons.
- ✅ `vercel.json` updated with the two new cron entries.

Per-tenant isolation: every query inside both crons references
`organizationId` from each delivery row; no cross-tenant joins.

**Phase E-1 — Test send** ✅ shipped:
- ✅ `testSendNotificationRuleAction(ruleId)` server action —
  admin-only, requires the rule to be active, calls
  `dispatchTriggerEvent` with a `testSend: true`-tagged payload so
  downstream filters/debug can distinguish test vs real
- ✅ "Test send" button in the rule editor (edit mode only),
  disabled when the rule is inactive with a tooltip explaining why
- ✅ Separate `notice` state in the editor for success messages
  (emerald-styled banner), distinct from the error state
- ✅ Audit: `notification_rule.test_send` logged on every fire
- **Limitation (accepted):** test payload is empty, so rules whose
  `match_filter` requires specific keys won't match against a test
  send. Admins exercise filter logic by triggering real events.

**Phase E-2a — Extend trigger-event-kind enum for remaining hardcoded sites** ✅ shipped:
Audit (see commit message) found three hardcoded notification sites
still bypassing the rules engine, and the enum was missing values to
represent them:
- `addReviewCommentAction` → `dispatchCommentMentionNotification` →
  needs `comment_mentioned`
- `submitOpportunityReviewAction` → direct `db.insert(notifications)` →
  needs `opportunity_reviewed`
- `assignSolicitationRoleAction` → direct `db.insert(notifications)` →
  needs `solicitation_role_assigned`

Phase E-2a is the mechanical prerequisite: migration `0040` adds the
three enum values, `schema.ts` and `notification-rules-types.ts`
expose them with UI labels so admins can build rules against them
even before E-2b wires the dispatch.

**Phase E-2b-1 — Parallel `dispatchTriggerEvent` wiring** ✅ shipped:
- `dispatchTriggerEvent` now fires alongside each of the three
  hardcoded notification sites identified in E-2a. Parallel-dispatch
  pattern matches Phase C's shadow at `closeReviewAction`. Legacy
  paths remain live (no behavior change for tenants without custom
  rules); rules-engine subscribers now ALSO receive deliveries from
  these triggers if they've configured matching rules.
- Sites wired:
  - `addReviewCommentAction` → `comment_mentioned` (one dispatch per
    `addReviewCommentAction` call regardless of mention count; payload
    carries `mentionedUserIds` so `match_filter` rules can fan out)
  - `submitOpportunityReviewAction` → `opportunity_reviewed`
  - `assignSolicitationRoleAction` → `solicitation_role_assigned`
- Subject + body re-used from the legacy notification payload to
  keep messaging consistent across both dispatch paths.

**Phase E-2b-2a — Resolver extensions** ✅ shipped:
- New recipient strategy `mentioned_in_payload`: reads
  `payload.mentionedUserIds` and filters to active members. Rule
  carries no config — runtime decides the recipient set.
- New formula kind `review_assignee`: reads `payload.reviewId` and
  returns every user in `proposal_review_assignment` for that review.
  Org-scoped via join through `proposal_reviews` → `proposals`.
- Migration `0041_*` adds `mentioned_in_payload` to the
  `notification_recipient_strategy` Postgres enum.
- `FORMULA_KINDS` extended with `review_assignee`.
- Rule editor surfaces the new strategy + formula kind; selecting
  `mentioned_in_payload` shows an inline explainer (no extra config).
- Escalation also accepts the new strategy.

**Phase E-2b-2b — Seed default rules per existing tenant** ✅ shipped:
- Migration `0042_seed_default_notification_rules.sql` inserts default
  `notification_rule` rows for every existing organization, covering
  the five hardcoded trigger semantics so the rules engine matches
  legacy behavior. `INSERT ... SELECT FROM organization WHERE NOT
  EXISTS (...)` makes the migration idempotent per the recorded
  decision: skip a kind for an org if it already has any rule for
  that kind.
- Six rules total inserted per "clean" org (two for `review_completed`).
- All defaults are named `Default: <human label>` with a description
  noting they were auto-seeded, so admins can recognize and tweak
  them in the rule editor.
- `assignSolicitationRoleAction` updated to also populate
  `payload.mentionedUserIds: [input.userId]` so the
  `mentioned_in_payload` seed rule resolves to the newly-assigned
  user (no resolver change needed).
- Default-rule semantics:
  | Kind | Recipient strategy | Channel | Frequency |
  |---|---|---|---|
  | `review_completed` | formula `review_assignee` + formula `proposal_owner` (two seed rules) | in_app+email | immediate |
  | `review_request_pending` | formula `review_assignee` | in_app+email | immediate |
  | `comment_mentioned` | `mentioned_in_payload` | in_app+email | immediate |
  | `opportunity_reviewed` | formula `opportunity_owner` | in_app | immediate |
  | `solicitation_role_assigned` | `mentioned_in_payload` | in_app | immediate |

**Phase E-2c (shipped, partial) — Retire 4 of 5 legacy dispatcher paths**:
Shipped on 2026-06-14, ≥9 days after PR #160 (initial Phase E-2b)
landed June 5. The retirement deletes:
- ✅ `dispatchReviewCompletedNotification` + parallel call in
  `closeReviewAction` — `review_completed` rule (seeded by 0042)
  with `review_assignee` + `proposal_owner` formulas covers it
- ✅ `dispatchCommentMentionNotification` + parallel call in
  `addReviewCommentAction` — `comment_mentioned` rule with
  `mentioned_in_payload` strategy covers it
- ✅ Direct `db.insert(notifications)` in `submitOpportunityReviewAction` —
  `opportunity_reviewed` rule with `opportunity_owner` formula covers it
- ✅ Direct `db.insert(notifications)` in `assignSolicitationRoleAction` —
  `solicitation_role_assigned` rule with `mentioned_in_payload`
  covers it
- ✅ Legacy `dispatchReviewAssignedNotification` call removed from
  `startReviewAction` — `review_request_pending` rule with
  `review_assignee` formula covers the initial fan-out

**Phase E-2c kept**: `dispatchReviewAssignedNotification` + its usage
via `fanOutAssignmentNotifications` in `assignReviewerAction`. See
Phase E-2d below.

**Phase E-2d (shipped) — Migrate `assignReviewerAction` to the rules engine**:

Completes the legacy notification dispatcher retirement started in
Phase E-2c. `assignReviewerAction` adds a single reviewer to an
existing review — distinct from the initial review-start fan-out.
The existing `review_request_pending` rule uses formula
`review_assignee` which would over-notify every previously-assigned
reviewer on a single-reviewer add. So Phase E-2d added a separate
trigger event kind:

- ✅ Migration 0050 adds `review_assignment_added` to the
  `notification_trigger_event_kind` enum
- ✅ Migration 0051 seeds a default rule per tenant using the
  `mentioned_in_payload` recipient strategy so only the
  newly-assigned user is notified
- ✅ `assignReviewerAction` now fires `dispatchTriggerEvent({
  kind: "review_assignment_added", payload: { ...,
  mentionedUserIds: [input.userId] } })`
- ✅ `fanOutAssignmentNotifications` helper deleted
- ✅ `dispatchReviewAssignedNotification` deleted
- ✅ `src/lib/notifications.ts` deleted entirely
- ✅ `legacyKindFor` switch in `notification-dispatcher.ts` extended
  with `review_assignment_added → review_assigned` mapping
  (inbox kind stays the same; the late-add vs initial-fan-out
  distinction lives in the trigger event kind + rule, not in the
  inbox row)

**Acceptance:** ✅ Every notification path in the codebase that
fires a notification now goes through `dispatchTriggerEvent`. Zero
direct `db.insert(notifications)` outside the dispatcher itself
(verified by `grep -r "db.insert(notifications)"` returning only
`notification-dispatcher.ts`, `notification-cron.ts`, and the
dispatcher's own inbox-parity writes).

**Acceptance (BL-13 full ticket):** create a rule "notify pricing-lead 48h
before due date"; opportunity advances within 48h; rule fires;
notification delivered; SLA breach escalates to PM if not acknowledged.

---

### BL-14 — Settings page route split ✅ SHIPPED
**Priority:** P2  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #124; the `/users` consolidation PR #123)

PR #99 deep-linked Settings tabs via `?tab=integrations`. The spec
asks them to be separate menu items; they're treated as such, but
under the hood they were all `/settings`. Refactored to real routes
so each has its own URL.

**Shipped scope:**
- `/users` absorbs UsersRolesTab content (merge path — `/users`
  already existed as the management page)
- `/settings/integrations` → standalone route
- `/settings/ai-engine` → standalone route
- `/settings` → just OrganizationTab (the "real" Settings)
- `?tab=` deep-link logic removed from SettingsClient; legacy
  `?tab=users` / `?tab=integrations` / `?tab=ai` redirect to the
  new routes for back-compat with bookmarks.
- Sidebar nav points at the new URLs directly.

**Acceptance:** each settings section has its own URL + browser
back/forward works; deep-linking via `?tab=` no longer needed.

---

## Platform Administration (super-admin only)

> Cross-cutting requirement (P0): every route under `/platform/*`
> calls `requireSuperadmin()` server-side. Multi-tenant data
> isolation is enforced by every query. Defense in depth: nav
> hides + route gates + database row-level filters.

### BL-15 — Tenant Administration
**Priority:** P0  ·  **Effort:** L (phased)  ·  **Depends on:** BL-12 (uses audit log)  ·  **Status:** ✅ shipped (Phase A PR #159 · B-1 export PR #165 · B-2 transfer ownership PR #179 · B-3a activity and per-tenant users PR #199 · B-3b assume-identity PR #229, tests PR #233 · B-3c isolation check PR #239, tests PR #241). Not built: the async full-snapshot export, noted as future work

Per spec: "this is where the customer accounts are managed."

**Phased delivery** (strict-serial: one phase per PR):

**Phase A — Per-tenant detail page** ✅ shipped:
- New `/admin/orgs/[id]` route, superadmin-only
- Read-only operational summary: member count, opportunity count,
  proposal count, knowledge-artifact count + total storage bytes,
  notification-rule count, audit-log row count for the last 30 days,
  top-5 most active operators (last 30d, by audit-row count)
- Identity panel with org id, slug, status, created-at + contact
  fields snapshot
- Audited via `recordRead` (`tenant.view_summary`) every page load —
  superadmins reading cross-tenant data is itself a sensitive action
- "Details →" link added to each row of the existing `/admin` org
  list to surface the new page
- Provision / suspend / restore / delete remain on the existing
  `/admin` list (already shipped as part of the SuperAdmin portal);
  Phase B adds the remaining items.

**Phase B-1 — Tenant data export for offboarding** ✅ shipped:
- New superadmin-only GET route `/api/admin/orgs/[id]/export` that
  returns a single JSON bundle of the tenant's metadata + records.
  Per the AskUserQuestion decisions captured before implementing:
  - **Format**: single JSON bundle (one file)
  - **Scope**: records + metadata, no large blobs (no proposal
    section bodies, no knowledge artifact raw_text, no audit log
    rows — those remain accessible via their existing surfaces)
  - **Delivery**: synchronous download. Adequate for tenant sizes
    we have today; async-queue alternative tracked if we hit Vercel's
    response-size or duration limits.
- Bundle includes: organization row (full identity + contact +
  registration IDs + socio-economic + naics/psc), memberships (with
  user email/name/role/status/joinedAt), opportunities (id/title/
  agency/stage/solicitation number/timestamps — no description body),
  proposals (id/title/stage/owner IDs/timestamps — no sections),
  knowledge artifacts (id/title/kind/file metadata — no raw_text),
  notification rules (full definition).
- Every export writes a `tenant.data_export` `recordRead` row into
  the target tenant's audit log so the tenant's own org-admin can
  see in `/audit-log` when their data was exported. Metadata field
  carries per-table row counts for forensics.
- Filename: `forge-tenant-<slug>-<YYYY-MM-DD>.json` with
  `Content-Type: application/json; charset=utf-8`,
  `Content-Disposition: attachment` so browsers handle the download.
- UI: "Export data ↓" button added to the per-tenant detail page
  header on `/admin/orgs/[id]`; uses plain `<a href>` so browser
  download handling kicks in (not Next client navigation).

**Phase B-2 — Transfer ownership** ✅ shipped:
- Migration `0046_organization_primary_admin.sql` adds the new
  nullable `primary_admin_user_id` FK column to `organization`
  (ON DELETE SET NULL — hard-deleting a user clears the pointer
  rather than cascading). Backfill picks the oldest active admin
  membership per org as the initial primary; orgs with no active
  admins stay NULL.
- Drizzle schema updated. `primaryAdminUserId` field added to the
  organizations table definition.
- New server action `transferOwnershipAction({ organizationId,
  newPrimaryUserId })` in `admin/orgs/[id]/actions.ts`:
  - Superadmin-gated. Refuses no-op (same user as current).
  - Verifies the target user is an **active admin of THIS org**
    (joins `membership` × `user`, checks `role='admin' AND
    status='active'`). Won't accidentally promote a non-admin or
    a disabled user.
  - Audits as `tenant.transfer_ownership` with
    `{ fromUserId, toUserId, toEmail, toName }` in metadata
    written into the **target tenant's** audit log so their own
    org admins see the change.
- New helper `listOrgAdminsAction(orgId)` returns active admins
  for the dropdown.
- New client component `TransferOwnershipForm` — dropdown of
  active admins with `(current)` marker, Transfer button (disabled
  on same-selection), browser confirm dialog, result banners.
- Per-tenant detail page (`/admin/orgs/[id]`) Identity panel now
  shows a "Primary admin" field (resolved name/email) and renders
  the transfer form below the field grid.

**Phase B-3a (shipped) — Tenant activity view + per-tenant user management**:
Highest-value subset of Phase B-3 shipped without the session-
impersonation surface area. Two operator-triage tools that together
cover the "tenant is stuck" cases the spec called out (admin left
without promoting a replacement, locked-out user, pending-invite
stuck, member needs promotion).

**Tenant activity (shipped first):**
- New route `/admin/orgs/[id]/activity` — superadmin-only, read-only
- Recent activity panel: latest 50 audit-log rows for the tenant
  with action / actor / resource / timestamp / relative time
- Health panel: unresolved error count (links to `/admin/errors`),
  last activity timestamp, notification delivery health (7d OK vs
  errored counts), disabled-state banner if applicable

**Per-tenant user management (shipped follow-up):**
- New route `/admin/orgs/[id]/users` — superadmin-only
- Members panel — every member with role / status / verified state /
  joined date / primary-admin flag / global-disabled flag
- Per-member actions:
  - **Change role** (admin / capture / proposal / author / reviewer
    / pricing / viewer) via dropdown
  - **Disable / Re-enable membership** — toggles
    `membership.status` for this tenant only; doesn't touch the
    user's global account
  - **Remove** — deletes the membership row (user keeps account)
- Pending invites panel — per-invite **Resend** + **Revoke**
- Safety: refuses to demote / disable / remove the only active
  admin (prevents tenant from being stranded)
- "⚠ No active admins" banner when activeAdminCount === 0
- Pointer panel linking to global SuperAdmin portal for cross-tenant
  ops (disable user globally, force password reset, toggle
  superadmin)
- Audit posture: every action writes to the TARGET tenant's audit
  log with `viaSuperadmin: true` in metadata so the tenant's admins
  can later see what platform support did
- "Users →" + "Activity →" links added to `/admin/orgs/[id]` actions row

Combined: an operator can land on `/admin/orgs/[id]` from the
SuperAdmin portal, click through to **Activity** to see what's
happening, click through to **Users** to fix membership/role
issues, all without leaving the admin surface.

Full assume-identity (session impersonation + confirm-with-reason +
read-only enforcement) is **Phase B-3b** — punted because the
infrastructure cost (~600-800 LOC including security review, session
plumbing, write-block enforcement) outweighs the immediate triage
need. Phase B-3a satisfies the operator's "what's going on in this
tenant" question without the security-sensitive surface.

**Phase B-3b — Full assume-identity flow** ✅ shipped:
- Migration `0058_superadmin_impersonation.sql` adds
  `superadmin_impersonation_session` table (id, super-admin user,
  target org, reason, started/expires/ended timestamps) with a
  partial index on active-by-user for O(1) "is this super-admin
  impersonating?" lookups.
- Drizzle schema entry `superadminImpersonationSessions` mirrors
  the migration.
- `src/lib/impersonation.ts` — `getActiveImpersonationSession(uid)`
  reads the cookie's session id and validates against the DB row
  (must match calling user, unexpired, not ended). Cookie alone
  proves nothing — server-side DB lookup is the source of truth.
  Helpers `setImpersonationCookie` / `clearImpersonationCookie`
  set/clear `forge_impersonation_session` (httpOnly, samesite=lax,
  secure in production, 1-hour maxAge).
- `requireCurrentOrg()` now returns `CurrentOrgContext` with
  `isImpersonating` + optional `impersonationSessionId` fields.
  Super-admins with an active session see the target org as their
  effective tenant on every page read.
- New server actions in
  `src/app/(app)/admin/orgs/[id]/impersonation-actions.ts`:
  - `startImpersonationAction({ organizationId, reason })` —
    super-admin gated, rejects disabled orgs, requires reason ≥ 8
    chars, refuses when caller already has an active session.
    Audits `superadmin.assume_start` into the target org's log.
  - `endImpersonationAction()` — closes every active session for the
    calling super-admin (idempotent), clears the cookie, audits
    `superadmin.assume_end` with `durationMs` metadata into the
    target org's log.
- `src/middleware.ts` — write-block: when the impersonation cookie
  is present, any non-GET/HEAD/OPTIONS request OR any request with a
  `Next-Action` header (server-action POST) returns 403 with a
  clear error message. The only carve-out is
  `/api/admin/impersonation/end` so the operator can always end the
  session. Cookie-presence check (not DB) keeps the middleware edge-
  safe; DB authoritative validation runs inside the server actions.
- UI:
  - `StartImpersonationForm` button on `/admin/orgs/[id]` opens an
    inline reason-required form (8-char minimum); on success
    pushes to `/` so the operator starts browsing as the tenant.
  - `ImpersonationBanner` is a sticky red bar in the AppShell that
    shows the target tenant name, reason, time remaining, and the
    `EndImpersonationButton`. The button POSTs to
    `/api/admin/impersonation/end` (the carve-out route) and
    redirects to `/admin`.
- Audit visibility: tenant admins see `superadmin.assume_start` and
  `superadmin.assume_end` in their own `/audit-log` with
  `viaSuperadmin: true` metadata so platform-support access is
  never invisible to the tenant.
- ✅ *shipped (PR #229)*

**Phase B-3c — Audit isolation status check** ✅ shipped (PR #239; runtime tests PR #241):
- New table `isolation_check_result` (tenant-scoped via
  `organization_id`) carries per-run summary + a per-table jsonb
  details array.
- `runIsolationCheckAction` (superadmin-only) picks any other
  tenant as a phantom attacker, samples up to 10 row ids from
  three representative tables (opportunities, proposals,
  knowledge_artifacts), then runs a SELECT scoped to the target
  tenant looking for those ids — must return zero rows for an
  isolated tenant. Any non-zero return is a real cross-tenant
  leak and counts as a failed check. The runner writes one
  result row and audits `superadmin.isolation_check_passed` or
  `superadmin.isolation_check_failed`.
- `listIsolationCheckResultsAction` (superadmin-only) returns
  the last N results for the operator UI.
- `IsolationCheckPanel` renders on `/admin/orgs/[id]` with a
  "Run isolation check" button and the recent-results list with
  per-probe pass / fail / skipped detail. Single-tenant databases
  return SKIPPED with a clear reason — the check is well-defined
  but can't actually run without a second tenant.

**Acceptance (full ticket):** provision a new tenant via UI → tenant
admin gets invite email → can sign in → sees only their data; suspend
tenant → their users blocked from sign-in; assume-identity logs to
audit log.

---

### BL-16 — Platform Configuration (tier model)
**Priority:** P1  ·  **Effort:** L (phased)  ·  **Depends on:** BL-15  ·  **Status:** ✅ shipped (A PR #168 · B-1 to B-3c PR #169 to #173 · B-3d PR #225 · C-1 to C-4 PR #174 to #176, #178 · tests PR #231 · first-tier fix PR #282 · apiAccess PR #322 · customTemplates PR #323 · API Slice 2a PR #333 · 2b PR #334)  ·  ⏸ API Slice 2c, outbound webhooks, parked (owner, 2026-10-04: BL-AIX first). Not built: redeeming FORGE's own promo codes (Checkout takes Stripe's), API write endpoints

Per spec: "tailor offerings with promotions and various levels:
Bronze, Silver, Gold, Platinum, Custom."

**Phase A — Schema + default tier seed** ✅ shipped:
- Migration `0043_subscription_tiers.sql` adds:
  - `subscription_tier` table — id, slug (unique), name, description,
    price_monthly_cents (integer; cents to avoid floating-point pain),
    price_yearly_cents, feature_flags jsonb, quotas jsonb, sort_order,
    active, timestamps. Sort-order index.
  - `tenant_subscription` table — organization_id PK (one tier per
    tenant), tier_id FK, status enum, period dates, custom_overrides
    jsonb (per-tenant feature/quota overrides), notes, timestamps.
    Indexes on tier_id and status.
  - `tenant_subscription_status` enum — `trial / active / past_due /
    canceled / paused`.
- Five default tiers seeded with placeholder pricing (sales adjusts
  via Phase C admin UI): **Bronze** ($99/mo, limited),
  **Silver** ($249/mo, +Winner Analysis), **Gold** ($499/mo,
  all features unlocked), **Platinum** ($999/mo, unlimited
  quotas), **Custom** (admin-configured per-tenant overrides).
- Feature flags: `aiAutoDraft`, `winnerAnalysis`, `complianceMatrix`,
  `bulkExport`, `apiAccess`, `customTemplates`.
- Quotas: `aiRequestsPerMonth`, `seatsIncluded`, `storageGb`,
  `proposalsPerMonth` (0 = unlimited semantics).
- **Backfill**: every existing organization gets a Platinum
  subscription so runtime behavior is unchanged when Phase B
  introduces feature gates. Idempotent insert (NOT EXISTS guard).
- TypeScript types exported: `TierFeatureFlags`, `TierQuotas`,
  `SubscriptionTier`, `TenantSubscription`, `TenantSubscriptionStatus`.
- Isolation check: `tenant_subscription` correctly auto-detected as
  tenant-scoped (29 tables now).

**Phase B-1 — `ensureFeature` helper + first gated action + tier panel** ✅ shipped:
- New `src/lib/subscription-gates.ts`:
  - `class FeatureGateError extends Error` with `featureKey` + `tierName` fields
  - `getCurrentTier(organizationId)` — joins `tenant_subscription` ×
    `subscription_tier`, applies `custom_overrides` on top, returns
    `{ tierId, tierName, tierSlug, status, featureFlags, quotas,
    overrides, effectiveFlags, effectiveQuotas }` or `null` when the
    org has no subscription row
  - `ensureFeature(orgId, key)` — throws `FeatureGateError` when the
    effective flag is `false`. Safe-by-default: no subscription row
    or DB error → deny (failing-open would leak gated features). If
    the tier is marked `active=false` (retired), every feature
    denies — operator must reassign the org first.
- Wired into `runWinnerAnalysisAction` (the most clearly tier-gated
  action per the spec). Catches `FeatureGateError` and surfaces the
  message via the existing `{ ok: false, error }` result shape — no
  thrown errors past the boundary. Existing tenants on Platinum
  (per Phase A backfill) keep working; new tenants on Bronze
  (winnerAnalysis: false) get a clean upgrade-prompt message.
- Per-tenant detail page `/admin/orgs/[id]` now shows a
  "Subscription tier" panel: current tier name, slug, status,
  effective AI-requests / seats quotas, whether per-tenant
  overrides exist. Hides quota numbers when the tier means
  unlimited (0).

**Phase B-2 — Wire `ensureFeature` into remaining gated actions** ✅ shipped:
- `generateSectionDraftAction` (AI section generation in
  `proposals/[id]/sections/ai/actions.ts`) gates on `aiAutoDraft`.
- `runCompliancePreflightAction` (AI compliance-rating pass in
  `proposals/[id]/compliance/actions.ts`) gates on
  `complianceMatrix`.
- `exportAuditLogCsvAction` (full-corpus audit-log CSV in
  `audit-log/actions.ts`) gates on `bulkExport`. The inline table
  view stays accessible; only the bulk download is gated.

Each gate uses the same try/catch pattern: catch `FeatureGateError`
→ return `{ ok: false, error: err.message }` via the existing
result shape; re-throw any other error. Platinum-tier tenants (every
existing org per Phase A backfill) see no behavior change.

Still ungated (deferred — flags exist but features aren't yet
built or need design work):
- ~~`apiAccess` — no token endpoint exists yet~~ → gated by the
  read-only API below (**apiAccess**, 2026-10-04)
- ~~`customTemplates` — gating semantics need design (view-only vs.
  create-only)~~ → authoring gated, use never (**customTemplates**,
  2026-10-04)

**Phase B-3a — Quota counter schema + helper** ✅ shipped:
- Migration `0044_tenant_usage_counter.sql` adds the
  `tenant_usage_counter` table — composite PK on
  `(organization_id, key, period_start)` + `period_end` + `value`
  (integer counter) + `updated_at`. One row per tenant per quota
  key per month.
- Period semantics: calendar month, UTC. `period_start` = first of
  the month at 00:00 UTC; `period_end` = first of next month.
- Drizzle table + `TenantUsageCounter` / `NewTenantUsageCounter`
  types exported. Isolation check now reports 30 tables.
- `enforceQuota(orgId, key, delta = 1)` helper in
  `src/lib/subscription-gates.ts`:
  - Reads the tenant's effective quota for `key` (tier × overrides).
  - Quota = 0 → unlimited; returns early with no DB write.
  - Atomic UPSERT (`INSERT ... ON CONFLICT DO UPDATE SET value =
    value + EXCLUDED.value RETURNING value`) so concurrent calls
    compose correctly without lost updates.
  - Throws `QuotaExceededError` when `used > limit` (after the
    increment — over-quota usage is recorded for forensics; the
    gate's job is to refuse the NEXT call).
- `getCurrentUsage(orgId, key)` — read-only counter peek for admin
  dashboards.
- `CounterQuotaKey` type narrows the keys to those that map to a
  counter row (`aiRequestsPerMonth`, `proposalsPerMonth`).
  `seatsIncluded` + `storageGb` are measured live from their source
  tables (memberships + knowledge_artifact.file_size respectively)
  and don't need counter rows.

**Phase B-3b — Wire `enforceQuota` into call sites** ✅ shipped:
- `aiRequestsPerMonth` bumped from the three Phase B-2 gated AI
  actions (winner analysis, AI section draft, compliance preflight).
  Counter increments on every attempt, including failed AI calls —
  simpler call pattern at the cost of slightly inflated counts on
  network errors. Refund semantics shipped in Phase B-3d (PR #225).
- `proposalsPerMonth` bumped from `createProposalAction`.
- Each gated action catches `QuotaExceededError` and surfaces the
  upgrade-prompt message via the existing `{ ok: false, error }`
  result shape.
- Existing Platinum tenants (every existing org per Phase A
  backfill) see no behavior change — Platinum has all quotas = 0
  which means unlimited; `enforceQuota` short-circuits to allow
  without writing a counter row.

**Phase B-3c — Live-measure quotas (seats + storage)** ✅ shipped:
- `QuotaExceededError` widened to accept any `QuotaKey` (counter or
  live-measure) plus an optional `customMessage` for tailored
  upgrade prompts.
- New helpers in `src/lib/subscription-gates.ts`:
  - `getActiveMembershipCount(orgId)`
  - `getStorageBytesUsed(orgId)`
  - `enforceSeatsQuota(orgId)` — throws when active count `>=`
    limit. `seatsIncluded = 0` means unlimited.
  - `enforceStorageQuota(orgId, additionalBytes)` — throws when
    used + new file would exceed limit. Tier values are GB; helper
    converts to bytes (1 GB = 1024³) for comparison.
- Wired into:
  - `inviteUserAction` (`users/actions.ts`) — seats. Live-measured,
    so removing a user frees a seat immediately.
  - `uploadKnowledgeArtifactAction` (`knowledge-base/import/actions.ts`)
    — storage. Live-measured, so deleting an artifact frees space
    immediately.

**Phase B-3d — Refund semantics** ✅ shipped (PR #225):
- New `refundQuota(orgId, key, count = 1)` helper in
  `subscription-gates.ts`. Atomic decrement with `GREATEST(0, ...)`
  clamp so a stray refund never produces a negative counter. No-op
  when count ≤ 0, tier quota = 0 (unlimited — no row), or no row
  exists for the current period. Best-effort: failures log + return,
  never throw.
- Wired into the four upfront-charge call sites where the original
  Phase B-3b implementation noted "counts every attempt":
  - `generateSectionDraftAction` — AI call failure OR empty response
  - `runWinnerAnalysisAction` — AI call failure OR rate-limited
  - `runCompliancePreflightAction` — no mapped items OR zero
    assessments produced OR rate-limited
  - `createProposalAction` (`proposalsPerMonth`) — INSERT returned
    no row OR threw before the proposal row landed. `proposalCreated`
    flag prevents refund when downstream sections/audit/dispatch
    fails after the proposal already exists.

**Phase C-1 — Read-only tier list page** ✅ shipped:
- New `/admin/tiers` route, superadmin-only. Lists every
  `subscription_tier` row with: slug, name, description, monthly
  + yearly price (formatted from cents), feature summary (enabled
  flags), quota summary (with "Unlimited" for 0), active/retired
  pill, sort_order, and the count of tenants currently on that
  tier.
- Single GROUPed query for per-tier tenant counts; merged into a
  Map for O(1) lookup at render time.
- "Tiers →" link added to the SuperAdmin portal header next to
  Migrations / Source requests / SBA 8(a) / Audit log.
- Read-only — Phase C-2 ships per-tenant assignment, Phase C-3
  ships the tier editor that mutates these rows.

**Phase C-2 — Per-tenant tier assignment UI** ✅ shipped:
- New server actions in `admin/orgs/[id]/actions.ts`:
  - `changeTenantTierAction({ organizationId, tierId })` — validates
    target tier exists + is active + differs from current, updates
    `tenant_subscription.tier_id`, writes a `tenant.tier_change`
    audit row into the *target* tenant's log with `fromTier` and
    `toTier` metadata, revalidates the org detail + the tier list.
  - `listActiveTiersAction()` — read-only list of active tiers in
    sort-order for the dropdown.
- New client component `TierAssignmentForm` renders the dropdown
  + Change tier button + browser confirm dialog + result banners
  (success: emerald, error: rose).
- Wired into `/admin/orgs/[id]` below the existing Subscription
  tier panel. Only renders when `currentTier` is resolved AND there
  are >=2 active tiers (no point showing a dropdown with one option).

**Phase C-3 — Tier editor** ✅ shipped:
- New route `/admin/tiers/[id]` — superadmin-only edit page.
  PageHeader shows status (Active/Retired), tenant count, sort
  order. notFound() if the id doesn't resolve.
- `TierEditForm` client component with fields for:
  - Name (text, max 64)
  - Description (textarea, max 500)
  - Price (monthly + yearly) — entered as USD dollars, converted
    to cents on submit (`Math.round(usd * 100)`)
  - Feature flags — 6 checkboxes (one per `TierFeatureFlags` key)
  - Quotas — 4 number inputs (one per `TierQuotas` key); 0 means
    unlimited per the standing convention
  - Sort order (integer)
  - Active (checkbox)
  - Slug rendered read-only — slugs are referenced by seeds + future
    billing integrations; create a new tier if you need a different
    slug rather than renaming.
- Server action `updateTierAction(tierId, input)`:
  - zod validation on every field
  - **Refuses retire** (active true → false) when any tenant is
    still on this tier. Forces the explicit "reassign first"
    workflow rather than silently breaking AI/quota resolution
    for those tenants.
  - Audits as `subscription_tier.update` into the actor's primary
    org's audit log. Pure-superadmins (no org) get a structured
    `log.info` instead of a DB row — tier edits are rare. A
    cross-tenant `platform_audit` surface is queued separately.
  - Revalidates `/admin/tiers` and `/admin/tiers/[id]`.
- "Edit →" link added to each row of the `/admin/tiers` list.

**Phase C-4 — Promotional codes (CRUD)** ✅ shipped:
- Migration `0045_promo_codes.sql` adds the `promotion_code` table:
  id uuid PK, code varchar(64) unique (case-sensitive to avoid
  L/I/0/O ambiguity at redemption), description, discount_percent
  (0–100), valid_from / valid_until (nullable — null = no bound),
  max_uses (0 = unlimited), times_used (counter, default 0),
  active boolean, timestamps. Index on created_at DESC for the
  admin list view.
- Drizzle table + `PromotionCode` / `NewPromotionCode` types.
- Server actions `createPromoCodeAction` / `updatePromoCodeAction`
  with zod validation (code regex `[A-Za-z0-9_-]+`, length bounds,
  discount 0–100). Surfaces unique-violation as a friendly error.
  Audits as `promo_code.create` / `promo_code.update` into the
  actor's primary org log (pure-superadmins → structured `log.info`).
- UI:
  - `/admin/promo-codes` — list view with status pills (Active /
    Inactive / Expired / Maxed out / Usable). Each row links to
    edit. Header has + New code + meta tiles (total codes, active
    count, total redemptions across all codes).
  - `/admin/promo-codes/new` — create form.
  - `/admin/promo-codes/[id]` — edit form. notFound() on missing id.
- `PromoCodeForm` client component handles both modes; date inputs
  for validity window; checkbox for active; non-negative integer
  inputs for discount + max uses with explicit "0 = unlimited"
  hint label.
- "Promo codes →" link added to the SuperAdmin portal header next
  to Tiers.

**apiAccess — workspace API tokens + read-only `/api/v1`** ✅ shipped (PR #322, 2026-10-04):

User request (2026-10-04): build the "Work I can build next" list in
order; BL-16 `apiAccess` is first. The flag existed since Phase A but
nothing used it, because there was no API.

- Migration `0107_api_tokens.sql` — `api_token` (tenant-scoped): name,
  `token_prefix` (first 12 characters, for display and the audit trail),
  `token_hash` (SHA-256, unique), creator, `expires_at`, `last_used_at`,
  `revoked_at` / `revoked_by_user_id`. Index `(organization_id,
  created_at)`. Tokens belong to the workspace, not the admin who made
  them; revoked, never deleted.
- Token format `forge_` + 32 random bytes base64url (49 characters).
  The plain token is returned once by create and never stored.
- **Settings → API access** (`/settings/api`, org admins; in the
  Administration group and the company console): create with a name
  and a lifetime (30 / 90 / 365 days / never), copy-once reveal, list
  with prefix · creator · created · last used · expiry · status,
  revoke. At most 20 active tokens per workspace. A quick reference
  (curl example, endpoints, parameters) sits under the list. When the
  plan lacks `apiAccess` the page says so and links to billing; create
  is refused server-side too.
- `/api/v1` (read-only JSON; middleware lets `/api/v1/` through and
  each handler authenticates the bearer token):
  `GET /me`, `GET /opportunities`, `GET /opportunities/{id}` (adds
  `description`), `GET /proposals`, `GET /proposals/{id}` (adds the
  section outline — kind, title, ordering, status, word count, page
  limit; not the text). Lists: `limit` (1–100, default 50), opaque
  `cursor` (keyset on millisecond-truncated `updated_at` + id, so rows
  sharing a timestamp are neither skipped nor repeated),
  `updated_since` (ISO 8601) and `stage`. Unknown or another
  workspace's id → 404.
- Every request: token shape → hash lookup → revoked / expired 401 →
  disabled workspace 403 → 120 requests a minute per token (429 with
  `Retry-After`) → `apiAccess` on the plan, checked live (403), so
  turning the flag off or ending an add-on stops every token at once.
  `last_used_at` is written at most every 5 minutes.
- Audit: `api_token.create`, `api_token.revoke`, and `api.v1.read`
  (via `recordRead`, actor "API token forge_xxxxxx… (name)", with path,
  query and row count) for every answered request.
- `apiAccess` isn't paused when a trial ends (only AI is).
- Pure rules in `src/lib/api-tokens-logic.ts`; tokens in
  `src/lib/api-tokens.ts`; endpoints in `src/lib/api-v1.ts`; route
  handlers stay thin. Tests: `tests/ai/api-tokens-logic.test.ts`,
  `tests/isolation/api-tokens.test.ts` (through the real handlers).
- Docs: USER_MANUAL §4.15, ADMIN_MANUAL §6.10.

**Later:** write endpoints (scoped tokens); section text and exports
(would also need `bulkExport`); webhooks out (Slice 2c — ⏸ parked by
the owner on 2026-10-04 in favour of BL-AIX); ~~platform-admin view and
revoke of a tenant's tokens; an OpenAPI document~~ → Slice 2a below.

**API Slice 2a — platform-admin token view/revoke + OpenAPI document** ✅ shipped (PR #333, 2026-10-04):

User request (2026-10-04): with the backlog drained, build the API
access follow-ups next, in stages: 2a admin view/revoke + OpenAPI, 2b
section text, 2c outbound webhooks.

- **`/admin/orgs/[id]` → API tokens** (platform admins): every token of
  the tenant with prefix · creator · created · last used · expiry ·
  status (and who revoked it). **Revoke** one, or **Revoke all active**
  (a leaked token, a compromised integration); both need a reason
  (3–300 characters) that goes into the tenant's audit log
  (`api_token.revoke` with `byPlatformAdmin` + `reason`;
  `api_token.revoke_all` with the count and the prefixes). Revoke-all
  leaves expired tokens as "expired". No migration: the revoker is
  `revoked_by_user_id`.
- The tenant's own list (Settings → API access) now says who revoked a
  token; a platform admin who isn't a member of the workspace shows as
  "FORGE support".
- **`GET /api/v1/openapi.json`** — OpenAPI 3.1, public and token-free
  (no workspace data; `Access-Control-Allow-Origin: *` so browser API
  tools load it; cached an hour). Built by `buildOpenApiDocument` in
  `src/lib/api-openapi.ts` from the API's own constants (page sizes,
  rate limit, token prefix) and the stage / section enums. Linked from
  Settings → API access's quick reference.
- Tests: `tests/ai/api-openapi.test.ts` (documented paths = route files
  on disk; every `$ref` resolves; documented fields = the keys the
  response shapers return; limits and stages from the constants; revoke
  reason rules), `tests/isolation/api-tokens-admin.test.ts` (platform
  revoke scoped to the named tenant, "FORGE support" label, revoke-all
  only touches that tenant's active tokens with one audit row, the
  document is served without a token).
- Docs: USER_MANUAL §4.15, ADMIN_MANUAL §6.10.

**API Slice 2b — section text** ✅ shipped (PR #334, 2026-10-04):

User decision (2026-10-04): section text needs `apiAccess` only — not
`bulkExport` as the original "Later" note suggested.

- `GET /api/v1/proposals/{id}/sections/{sectionId}` → the section's
  outline fields plus `proposalId`, `instructions` (the Section L
  brief), `text` (plain), `html` and `hasPendingChanges`. The body is
  the final view the PDF / DOCX exports use (`resolveTrackedChanges`):
  pending insertions kept, pending deletions dropped. Sections saved
  before the rich editor fall back to their plain `content`.
- The section must belong to that proposal and the proposal to the
  token's workspace (one query joining `proposal`); anything else, or
  a malformed id, is a 404. Audited as `api.v1.read` /
  `proposals.sections.get`.
- OpenAPI 1.2.0 adds the path and a `SectionDetail` schema; the drift
  test now also pins `SectionDetail` to the shaper's keys.
- Pure shaping `apiSectionBody` in `src/lib/api-section-body.ts` (kept
  out of `api-tokens-logic.ts`, which client components import; tests in
  `tests/ai/api-openapi.test.ts`); isolation test in
  `tests/isolation/api-tokens.test.ts` (own section → final text; the
  other workspace's section by its own or a smuggled proposal id →
  404; one audited read).
- Docs: USER_MANUAL §4.15, ADMIN_MANUAL §6.10.

**customTemplates — the flag gates authoring, not use** ✅ shipped (PR #323, 2026-10-04):

User decision (2026-10-04), asked because Bronze and Silver have the
flag off yet every workspace could build templates: **block authoring**.
Without `customTemplates`:
- Refused with one plan message: `createTemplateAction`,
  `updateTemplateAction`, `uploadTemplateDocxAction`,
  `clearTemplateDocxAction`, `setTemplateKindAction`
  (`src/lib/template-gate.ts` → `ensureFeature`).
- Never gated: the templates a workspace already has on `/proposals/new`,
  set as default, archive / unarchive, listing and viewing. Nothing
  built is lost; turning the flag back on (tier, override or a feature
  add-on) restores authoring at once.
- UI: `/settings/templates` hides **+ New template** and explains with a
  link to Billing; `/settings/templates/new` shows the note instead of
  the form; the editor shows a banner and disables **Save template**.
  The editor's "remove Word file" now surfaces a refusal instead of
  reporting "Removed." regardless.
- No migration. Test: `tests/isolation/custom-templates.test.ts`.
  Docs: ADMIN_MANUAL §6.2, USER_MANUAL §4.14.

**What ships in a later phase**: the actual redemption flow
(applying a code to a `tenant_subscription` to discount the next
period's price). Redemption pairs with **BL-17** billing
integration; BL-17 has shipped; redemption is still not built (Checkout takes Stripe's promotion codes).

**Acceptance (full ticket):** create Custom tier with
`aiRequestsPerMonth=0` (treated as deny under Phase B semantics;
Phase A keeps 0 = unlimited) → assign to test tenant → tenant cannot
run any AI feature → upgrade to Gold → AI features work.

---

### BL-17 — Subscriptions module
**Priority:** P1  ·  **Effort:** L  ·  **Depends on:** BL-16  ·  **Status:** ✅ Slices 1 to 5 shipped (ADR PR #218 · schema and webhooks PR #219 · Checkout PR #220 · portal, dunning and tier flip PR #221 · enterprise wire invoice PR #222 · webhook tests PR #234); the wire-invoice flow is paused pending launch readiness (2026-06-20). Trials came with BL-AUTH-ABUSE (PR #320, #321). Not built: the super-admin subscription list by tier, status and expiry

Per spec: "currently active subscriptions, trials, subscription
types, and expiring subscriptions."

**Scope:**
- Stripe integration (decision: Slice 1 ADR, PR #218; Slices 1–5 shipped, Slice 5 paused pending launch readiness — see Active priorities)
- Webhook handler for `customer.subscription.{created,updated,deleted}`
- Trial management: 14-day default; configurable per tier; expiry
  notifications via BL-13
- Per-tenant billing portal link
- Super-admin view: filter by tier, status (active/trial/past_due/
  canceled), expiry window (next 7/30/90 days)
- Failed-payment dunning (Stripe handles, we surface state)
- Manual override for Custom-tier billing (offline billing supported)

**Acceptance:** test tenant signs up via Stripe checkout → webhook
creates `tenant_subscription` row → tier features active; cancel
mid-month → access remains until period end; renewal extends.

---

### BL-18 — Platform Audit Log (cross-tenant) — **shipped**
**Priority:** P1  ·  **Effort:** S  ·  **Depends on:** BL-12  ·  **Status:** ✅ shipped

Cross-tenant super-admin view of the BL-12 audit log.

**Shipped:**
- ✅ `/platform/audit-log` route under super-admin gate
  (`requireSuperadmin()`)
- ✅ Server actions: `listPlatformAuditEventsAction`,
  `listPlatformAuditTenantsAction`, `listPlatformAuditActorsAction`,
  `exportPlatformAuditLogCsvAction`
- ✅ Filters: full-text search, tenant, actor (with org tag),
  resource type, **category (read / mutation)**, from/to dates
- ✅ "Events by tenant" panel on the page surfaces top-20 tenants by
  event volume; click-through filters the table to that tenant
- ✅ Table includes tenant column with name + slug; read events
  carry a small `read` chip so anomalies are visible at a glance
- ✅ CSV export includes tenant + slug columns (capped 50,000 rows)
- ✅ Nav restructure: "Platform Administration" leaf converted to a
  parent group with **Tenants** (`/admin`) + **Audit Log**
  (`/platform/audit-log`) children. Pending BLs (BL-15 / BL-16 /
  BL-17) will add more children here.

**Deferred (separate ticket):** The legacy `AuditLogTab` in
`/admin` (synthesizes events from raw table activity via
`getRecentAuditEvents`) was **not** removed by PR #138 (BL-18-cleanup removed it, PR #144). Different
data model than the BL-12 `audit_log` table — the legacy tab shows
derived events (`org_created`, `proposal_updated`) timestamped from
the originating table's `createdAt`, while the new view shows
actual recorded actions with actor IPs, user-agents, and metadata.
Tracked as **BL-18-cleanup**.

**Acceptance:** ✅ Every BL-12 row visible to super-admin regardless
of tenant; per-tenant filter works; CSV export functional.

---

### BL-18-cleanup — Retire legacy AdminClient AuditLogTab — **shipped**
**Priority:** P3  ·  **Effort:** S  ·  **Depends on:** BL-18  ·  **Status:** ✅ shipped

The synthesized event feed in `AdminClient.tsx`'s `AuditLogTab` was
superseded by the BL-18 viewer. Retiring it earlier than the
originally-planned 30-day soak window — the BL-18 viewer reads the
same data the new tab needed and is already wired up.

**Shipped:**
- ✅ Deleted `src/app/(app)/admin/AuditLogTab.tsx`
- ✅ Deleted `src/lib/admin-audit.ts` (only caller was `admin/page.tsx`)
- ✅ Removed the `audit` tab + `AuditEvent` import + `auditEvents`
  prop from `AdminClient.tsx`; trimmed the `Tab` union accordingly
- ✅ Removed the `getRecentAuditEvents` call from `admin/page.tsx`
  (and the prop pass)
- ✅ Added an **Audit log →** link to the SuperAdmin portal header
  pointing at `/platform/audit-log`, alongside the existing
  Migrations / Source requests / SBA 8(a) links
- ✅ Updated the docstring on `platform/audit-log/actions.ts` to
  mark the legacy tab as retired (past tense)

**Acceptance:** ✅ Legacy code removed; SuperAdmin portal links to
the BL-18 view; no regression in the tenants page.

---

## Cross-cutting / foundation

### BL-19 — Multi-tenant isolation continuous verification
**Priority:** P0  ·  **Effort:** S (Phase 1) + M (Phase 2)  ·  **Status:** ✅ shipped (Phase 1, the static check, PR #134; Phase 2, runtime tests and the CI job, PR #230; gates widened by the BL-TENANT-AUDIT re-run, PR #261)

**Phase 1: static analyzer ✅ SHIPPED**

`scripts/check-isolation.mjs` runs in CI on every PR. It derives the
set of tenant-scoped tables from the migrations (anything with an
`organization_id` column), then walks every "use server" file and
asserts each exported async function that touches a scoped table:

- calls an auth gate (`requireAuth` / `requireCurrentOrg` /
  `requireOrgAdmin` / `requireOrgMember` / `requireSuperadmin`)
- references `organizationId` inside the function (the query must
  scope by org)

Legitimate exceptions (public token-scoped surfaces, etc.) live in
`.isolation-allow.json` with a one-line documented reason. The first
run flushed out one real isolation bug (`getDefaultTemplate` took
`organizationId` as a parameter in a "use server" file, exposing it
as a client-callable endpoint) which was fixed in the same PR by
moving the helper into `src/lib/`.

**Phase 2 — runtime tests** ✅ shipped:
- **Vitest 2.x** added as a dev dep; `npm test` runs the suite once,
  `npm run test:watch` for interactive dev. `check:all` now chains
  through tests after the static checks.
- `vitest.config.ts` aliases `@/` to `src/` and uses a single fork
  so tests share a Postgres pool. `testTimeout: 20s` accommodates
  the fixture build (4 INSERTs per tenant pair).
- `tests/setup.ts` is a global guard: refuses to run without
  `DATABASE_URL`, with `NODE_ENV=production`, or against any DB whose
  URL contains the word `prod` (override flag `FORGE_TEST_ALLOW_ANY_DB=1`
  for the rare legitimate case). Hard-stops a mistaken pointer at
  production before any INSERT.
- `tests/helpers/fixtures.ts` exposes `createTwoTenants(label)` which
  builds two isolated tenants (org + user + membership + one
  opportunity + one proposal + one knowledge artifact each), with
  uniquified slugs/emails so parallel runs don't collide. Returns a
  `cleanup()` that CASCADE-deletes both orgs.
- `tests/isolation/cross-tenant-scoping.test.ts` covers three
  representative tables and proves the SQL scoping pattern at
  runtime:
  - `opportunities` — top-level org scope
  - `proposals` — org scope + FK to opportunities
  - `knowledge_artifact` — org scope + soft-delete archival
  For each: SELECT-with-other-org-id returns nothing, scoped DELETE
  with the wrong org id leaves the row intact, scoped UPDATE with the
  wrong org id is a no-op. Plus a regression-guard test that shows
  the unscoped pattern WOULD leak — proves the suite is sensitive
  enough to catch a missing org predicate.
- New CI job `runtime-isolation-tests` in `.github/workflows/pr.yml`:
  spins up the ephemeral `pgvector/pgvector:pg16` service, applies
  every migration with `scripts/apply-schema.mjs`, then runs
  `npm test`. Runs in parallel with the existing
  `migrations-fresh` job; uses its own DB so the two jobs don't
  share fixture lifetimes.
- ✅ *shipped (PR #230)*

---

### BL-QC — Robotic pre-merge quality gates — **shipped**
**Priority:** P0  ·  **Effort:** S  ·  **Status:** ✅ shipped

Adds layered pre-merge gates so quality control isn't dependent on
human discipline. Each gate is a separate required status check on
`main`; failure blocks merge automatically.

Motivated by the four-parallel-PR rebase cascade after BL-8 / BL-21 /
BL-18-cleanup — repeated "branch out-of-date" friction surfaced that
the existing safety stack relied on me being disciplined, not on the
repo enforcing the discipline. This ticket closes that.

**Shipped:**
- `.github/workflows/pr-quality.yml` — five independent jobs:
  - PR title format (conventional-commit prefix)
  - Backlog hygiene (PRs referencing `BL-N` must touch `docs/BACKLOG.md`)
  - Schema / migration coupling (`src/db/*.ts` changes require a new `drizzle/[0-9]+_*.sql`; `schema-no-migration` label bypasses)
  - Diff-size guard (PRs over 1,500 LOC blocked; `oversized-ok` label bypasses)
  - Secret scan (regex on newly-added non-doc lines)
- `.github/CODEOWNERS` — security-critical paths (`src/db/`,
  `drizzle/`, auth primitives, audit log, isolation enforcement,
  `.github/`) routed to `@SYSUSA1NC`; combined with branch
  protection's "Require review from Code Owners," these paths
  require explicit approval on top of the robotic checks.
- `docs/PR_QUALITY.md` — describes each gate, the bypass-label
  semantics, how to add a new gate, and the recommended branch-
  protection settings.

**Operator follow-up (one-time, in Settings → Branches → main):**
- Add each Tier 2 job's display name to required status checks
  (ESLint, PR title format, Backlog hygiene, Schema / migration
  coupling, Diff-size guard, Secret scan, Drizzle schema validate,
  Pre-push self-review section)
- ~~Add `Vercel Agent Review` to required status checks~~ —
  superseded by BL-QC-vercel-agent-retired; Vercel Agent is no
  longer used (see below)
- Enable "Require review from Code Owners" — **deferred until
  team is ≥2 humans** (GitHub blocks self-approval; would
  permanently block merge for a solo dev)
- Disable admin bypass on protection rules

**Acceptance:** ✅ Every future PR clears secret scan, conventional-
commit title check, backlog hygiene, schema-migration coupling, diff-
size guard, drizzle schema validate, pre-push self-review section,
and the existing Tier 0 CI gates before merge is enabled. No admin
escape hatch.

---

### BL-QC-lint — ESLint as a required gate — **shipped**
**Priority:** P1  ·  **Effort:** S  ·  **Depends on:** BL-QC  ·  **Status:** ✅ shipped

**Shipped:**
- `.eslintrc.json` extending `next/core-web-vitals` + `next/typescript`
  presets, with `@typescript-eslint/no-unused-vars` strict + the
  `^_` ignore prefix for legitimate unused args/vars
- `eslint` + `eslint-config-next` added as devDependencies
- Fixed 15 pre-existing violations across `src/app/(app)` and `src/lib`:
  unused imports trimmed, unused destructured setters prefixed with
  `_`, unused function parameters prefixed with `_`. No behavior
  change in any file.
- ESLint job added back to `.github/workflows/pr-quality.yml` —
  becomes the 6th Tier-2 gate.

**Operator follow-up:** add `ESLint` to required status checks in
Settings → Branches → main.

**Acceptance:** ✅ `npm run lint` exits clean on `main`; PRs must
pass it before merge.

---

### BL-QC-deeper — Drizzle schema validate — **shipped**
**Priority:** P1  ·  **Effort:** S  ·  **Depends on:** BL-QC, BL-QC-lint  ·  **Status:** ✅ shipped

Adds `drizzle-kit check` as the 7th Tier-2 gate. Validates that the
recorded schema snapshots (`drizzle/meta/*.json`) are internally
consistent — no duplicate snapshot prefixes, no orphan journal
entries, no schema/snapshot mismatch.

**Shipped:**
- New `drizzle-validate` job in `.github/workflows/pr-quality.yml`
- Documented in `docs/PR_QUALITY.md`

**Limitation:** the project applies migrations 0018+ via
`scripts/apply-schema.mjs` rather than `drizzle-kit migrate`, so the
journal stopped at 0017. `drizzle-kit check` only validates the
journaled portion. The existing `Fresh-DB migration verification`
remains the gold-standard validation because it actually runs every
SQL file against a real Postgres.

**Operator follow-up:** add `Drizzle schema validate` to required
status checks in Settings → Branches → main.

---

### BL-QC-neon — Neon branch per PR — **shipped (workflow); operator setup pending**
**Priority:** P1  ·  **Effort:** M  ·  **Depends on:** BL-QC  ·  **Status:** ✅ workflow shipped (PR #149); awaits operator config (`NEON_API_KEY`, `NEON_PROJECT_ID`)

**Shipped:**
- New workflow `.github/workflows/neon-branch.yml`:
  - On PR `opened` / `reopened` / `synchronize`: creates a Neon
    branch named `pr-<number>` off the project's parent branch
    (default `main`) using `neondatabase/create-branch-action@v6`
  - Posts a PR comment with the password-masked connection string
    (idempotent — updates the existing comment on subsequent syncs
    rather than spamming new ones)
  - On PR `closed`: deletes the branch via
    `neondatabase/delete-branch-action@v3`
- **Soft-skip when not configured** — both lifecycle jobs detect
  missing `NEON_API_KEY` or `NEON_PROJECT_ID` and exit cleanly with
  a `::notice::` annotation. The workflow is safe to merge before
  operator setup.
- Documented in `docs/PR_QUALITY.md` with the full setup checklist.

**Operator follow-up (one-time, Settings → Secrets and variables → Actions):**
- Add secret `NEON_API_KEY` (from Neon console → account → API keys)
- Add variable `NEON_PROJECT_ID` (from Neon console → project → settings)
- Optional: `NEON_BRANCH_PARENT`, `NEON_USERNAME`
- Optional but recommended: connect the Vercel project to the Neon
  project via the official Vercel-Neon integration; preview deploys
  will then auto-use the per-PR branch
- Add `Create Neon branch` + `Delete Neon branch` to required
  status checks in Settings → Branches → main

**Follow-up (BL-QC-neon-migration-rewire, shipped, PR #163):** modify the
existing `Fresh-DB migration verification` job in `pr.yml` to use
the per-PR Neon branch when configured (falling back to the
ephemeral Postgres service when not). That gives migrations a test
against real production schema/data shape, not an empty Postgres.
Split out as its own ticket because it depends on this workflow
being live + verified working.

**Acceptance:** ✅ Opening a PR creates a Neon branch (once
configured); closing/merging deletes it; the connection string is
posted as a PR comment. Vercel preview auto-uses the branch via the
Neon integration. Migration-rewire shipped (PR #163).

---

### BL-QC-neon-migration-rewire — Use Neon branch for fresh-DB check — **shipped**
**Priority:** P2  ·  **Effort:** S  ·  **Depends on:** BL-QC-neon  ·  **Status:** ✅ shipped

Follow-up to BL-QC-neon. `pr.yml`'s `migrations-fresh` job now
prefers the per-PR Neon branch's connection string when Neon is
configured, giving the migration test real production schema shape.

**Shipped:**
- New `Detect Neon configuration` step emits `configured=true/false`
  based on `secrets.NEON_API_KEY` + `vars.NEON_PROJECT_ID` presence.
- New `Resolve Neon branch` step (gated on `configured == 'true'` and
  `github.event_name == 'pull_request'`) calls
  `neondatabase/create-branch-action@v6` with the same
  `branch_name: pr-<number>` the neon-branch workflow uses. The
  action is idempotent on `branch_name` — if neon-branch.yml already
  created the branch, this call returns the existing connection
  details rather than failing. Parallel-safe.
- `Run fresh-DB migration check` step's `DATABASE_URL` picks the
  Neon `db_url` when resolved and falls back to the ephemeral
  `pgvector/pgvector:pg16` service URL otherwise — preserves the
  existing behavior for forks / setups without Neon access.
- `services: postgres` block kept as the fallback target; always
  boots (services run for the whole job) but is unused when the
  Neon path resolves. Trade-off accepted: ~5–10s of CI time on
  Neon-configured runs vs. splitting into two parallel jobs.

---

### BL-QC-links — Internal link check + the `/onboarding` dead end — **shipped**
**Priority:** P0  ·  **Effort:** S  ·  **Depends on:** BL-QC  ·  **Status:** ✅ shipped (PR #263; follow-up PR #264)

Reported as "many links in the side menu are not working". Root cause:
`requireCurrentOrg()` (`src/lib/auth-helpers.ts`) redirects to
`/onboarding` when the session carries no `organizationId`, and no
`page.tsx` ever provided that route — so the redirect landed on the
app's 404 page. 24 of the 36 side-menu destinations call that gate; the
12 that don't (3 Help pages on `requireAuth`, 9 Platform Administration
pages on `requireSuperadmin`) kept working, which is exactly the
"some links work, most don't" shape that was reported.

The session's `organizationId` is null in three situations, all of which
hit this: no membership row, the membership's status is `disabled`, or
the organization itself is disabled (`enrichFromDb` in `src/auth.ts`
filters all three out). A platform admin with no workspace membership is
the most likely way to land here, since that account still sees a full
side menu.

Nothing in CI could catch it: the app builds, types check, every
individual page exists, and the dangling target is a string in a
redirect.

**Shipped:**
- `src/app/(app)/onboarding/page.tsx` — the missing route. Gated by
  `requireAuth()` only (calling `requireCurrentOrg()` here would loop),
  it diagnoses which of the three situations applies, lists the user's
  workspaces with their real status, and routes on: Platform
  Administration for superadmins, Help for everyone.
- `scripts/check-links.mjs` + `npm run check:links` + an `Internal link
  check` CI job: every `href`, `redirect()` and `revalidatePath()`
  target must resolve to a `page.tsx`, `route.ts` or a file in
  `public/`, with dynamic segments and template interpolations matched
  against the route shape. 97 targets checked; `/onboarding` was the
  only unresolved one in the codebase. Exceptions live in
  `.link-allow.json` with a reason.
- Documented in `docs/ENGINEERING_STANDARDS.md`.

**Not verified live:** this container has no pgvector and no Docker
daemon, so the app could not be booted against a real schema. The
diagnosis is static (route table vs. link targets vs. per-page gates)
and the checker reproduces the failure with the new page removed.


**Follow-up (PR #264) — the state itself, not just the missing page.** With
`/onboarding` in place the redirect landed somewhere real, but a signed-in
account with no active workspace still saw the full side menu: two dozen
links that every one redirected back to the same page, which reads as "the
whole platform has broken links". Two fixes, both safe for accounts that do
have a workspace (nothing changes for them):
- **Workspace-aware nav** — `src/lib/nav-visibility.ts` (pure, tested) adds
  a `needsWorkspace` gate; Command Center, Operations Management,
  Opportunities and Platform Intelligence are hidden when the session has no
  workspace and no active impersonation, and a "No active workspace" notice
  links to `/onboarding`. Help and Platform Administration stay. The header
  Settings link follows the same rule.
- **Superadmin self-provision** — `createWorkspaceForSelfAction`
  (`admin/workspace-actions.ts`) creates an organization plus an active admin
  membership for the caller in one step; idempotent, audited as `org.create`
  with `selfProvisioned: true`. Offered on `/onboarding` to superadmins.
  Before this, a platform admin created by `scripts/grant-superadmin.mjs` on
  an invite-only deployment had no route to a working workspace except
  impersonation (read-only) or signing out to redeem an invite to themselves
  (which also resets their password).

### BL-QC-fonts — Hermetic `next build`: self-host Inter + JetBrains Mono
**Priority:** P0  ·  **Effort:** S  ·  **Depends on:** BL-QC  ·  **Status:** ✅ shipped (PR #265)

`next/font/google` fetched fonts.googleapis.com inside every `next build`,
in CI and on Vercel. Google intermittently returns a font URL without a
file extension, and Next 14.2.15's loader dereferences a regex match on
it with no null guard (`@next/font/dist/google/loader.js:112`,
"Cannot read properties of null (reading '1')"). That redded PR #264's
Next build gate (run 35857573781) with no code cause; the identical head
passed on re-run. Three-lens adversarial review confirmed the cause as
external; two judges ranked self-hosting first over a gated retry loop and
over the undocumented `NEXT_FONT_GOOGLE_MOCKED_RESPONSES` test hook,
because it removes the failure class instead of papering over the check.

**Delivered:**
- `src/app/fonts/`: the exact latin variable woff2 files the Google loader
  already emitted (Inter v20 wght 100–900, JetBrains Mono v24 wght 400–600),
  OFL 1.1 licence texts, and a README with source URLs, byte counts and
  SHA-256 sums.
- `src/app/layout.tsx`: two `next/font/local` calls replace four
  `next/font/google` calls; `globals.css` aliases `--font-body` and
  `--font-stencil` to `--font-display`. Every consumer (Tailwind
  `fontFamily`, chart SVGs, PDF templates) is untouched.
- `tests/fonts/vendored-fonts.test.ts` pins magic bytes, size and SHA-256
  (Next's local loader swallows font-parse errors, so a corrupt file would
  otherwise build) and asserts `layout.tsx` no longer imports
  `next/font/google`.
- `.gitattributes` marks font binaries.
- `next build` now makes no third-party network call; Vercel production
  builds are hardened identically. Coverage is latin-only, as the preloaded
  subset was before. Optional companion for later: restore `.next/cache` in
  the CI build job via `actions/cache` to shorten builds.
---

### BL-QC-boot-hook — The boot hook never ran: enable it, make auto-apply real, fix the platform audit log
**Priority:** P0  ·  **Effort:** S  ·  **Depends on:** BL-QC-auto-migrate, BL-ENV-SEP  ·  **Status:** ✅ shipped (PR #267)

**Incident (2026-09-23).** `/settings`, `/settings/billing`, `/users` and
`/admin/tiers` returned the bare "Something went wrong" page; the in-app
error log only had the generic Server Components digest. `/admin/
migrations` showed the ledger at **0 applied / 76 pending** on a database
whose tables mostly existed. Clicking apply brought it in sync (the
runner treats duplicate-object errors as no-ops) and those pages
recovered. `/platform/audit-log` stayed broken.

**Root cause.** `src/instrumentation.ts` had never executed in
production. On Next 14 the hook is opt-in
(`experimental.instrumentationHook: true`) and `next.config.mjs` never
set it, so everything BL-QC-auto-migrate, BL-QC-ledger-drift-detector
and BL-ENV-SEP put there — auto-apply, the boot schema check, the drift
detector, the env marker — was dead code. Evidence: the env-marker panel
still read "(not recorded)" months after PR #216 shipped first-boot
recording. Schema drift accumulated silently until a page read a column
the database did not have.

Two latent bugs sat behind it:
- The runner sent `BEGIN` / `SAVEPOINT` / `COMMIT` and the advisory lock
  / unlock through the pool-backed `db`, so consecutive statements could
  land on different connections — statements outside their transaction,
  and a lock leaked on a connection that never ran the unlock.
- `/platform/audit-log` built `max(created_at)` from a bare `sql` template;
  node-postgres hands Drizzle raw timestamp strings, so `.toISOString()`
  threw as soon as one audit row existed.

**Shipped:**
- `next.config.mjs`: `experimental.instrumentationHook: true`, pinned by
  `tests/ai/instrumentation-hook.test.ts` (asserts the flag on Next 14 and
  its absence on 15, where the hook is stable and the option is gone).
- `src/instrumentation.ts`: returns immediately during `next build`
  (`NEXT_PHASE`), and awaits the boot work with a budget
  (`AUTO_MIGRATE_BOOT_BUDGET_MS`, default 8 s) so the first request is
  served against the migrated schema; a batch that outlives the budget
  keeps running and is reported with `log.error`. Destructive-blocked
  batches log at `error` (autocaptured into `/admin/errors`) instead of
  `warn`; lock-held logs the pending count.
- `src/lib/migration-runner.ts`: the whole apply — lock, per-file
  transactions, ledger inserts, unlock — runs on one pinned `pg` client;
  `runMigrations()` takes an executor and pins its own when called without
  one (the `/admin/migrations` button). `pool` is exported from `src/db`.
- `src/lib/env-marker.ts` + `isEnvMarkerEnforced()` in `env-label.ts`: a
  preview / development runtime never records a marker and a mismatch there
  only logs. Per-PR Neon branches are copies of `main` and inherit its
  `production` row; enforcing would have crash-looped every preview from
  the moment production first recorded its marker. Production, staging
  and operator overrides still exit on mismatch.
- `/platform/audit-log`: `max(auditLogs.createdAt)` (decodes through the
  column) plus a tolerant `toIso()`.
- `src/app/(app)/error.tsx`: in-shell error boundary — navigation stays,
  digest shown, report posted to `/api/error-report`, link to
  `/admin/errors`. `global-error.tsx` always described this companion; it
  never existed.
- Docs: MIGRATION_PROTOCOL (prerequisite, awaited boot, pinned
  connection, log levels), ENVIRONMENTS §4 step 10 (preview policy),
  PRE_PUSH_CHECKLIST + PR template row for raw-SQL timestamps.

**Operator note.** The first production boot after this deploy records
the env marker as `production` and applies nothing (the ledger is in
sync). Nothing to configure. Vercel's build log will show Next's
"experimental feature (instrumentationHook)" notice; that is expected.

---

### BL-QC-combined-job — Consolidate typecheck + lint
**Priority:** P3  ·  **Effort:** S  ·  **Depends on:** BL-QC-lint  ·  **Status:** ✅ shipped (PR #310)

Cosmetic CI cleanup — combine the separate `typecheck` (in `pr.yml`)
and `lint` (in `pr-quality.yml`) jobs into one job-run for slightly
faster CI. No power change; just one less `npm ci` per PR.

**Delivered:** `pr.yml` job `typecheck-lint`, display name **Type
check + ESLint**: one checkout and one `npm ci`, then `npm run
typecheck` and `npm run lint` as two steps that both always run
(`continue-on-error`) and a final gate step that fails the job naming
which one failed — so a type error never hides the lint findings, as
the two parallel jobs never did. The `lint` job leaves
`pr-quality.yml` (7 robotic gates remain there); lint now also runs on
pushes to `main`, as the type check always did. Docs: PR_QUALITY,
ENGINEERING_STANDARDS §7, AGENTS gate counts.

**Operator step at merge:** in **Settings → Branches → main → Require
status checks**, add **Type check + ESLint** and remove **Type check**
and **ESLint**. A required check that no longer reports blocks every
PR as "Expected — waiting for status", so do this in the same sitting
as the merge.

---

### BL-QC-vercel-agent-retired — Retire Vercel Agent, keep the checklist — **shipped**
**Priority:** P1  ·  **Effort:** S  ·  **Depends on:** BL-QC  ·  **Status:** ✅ shipped

Vercel Agent's "Code Reviews" (Beta) was costing ~$25/mo via the
team's auto-reload credit. Over the previous ~40 PRs the agent
contributed ~11 real catches, all of which had been engrained as
categories in `.vercel/agent.md` — meaning the lessons survived
without the bot continuing to post on every PR.

**Cost decision:** turn off both Vercel Agent toggles (Code Reviews +
Investigations) in **Team Settings → Agent**. Repurpose the in-repo
footprint as an author-discipline checklist + remove machinery that
only existed to handle agent-specific behavior.

**Changes (PR #190):**
- Move `.vercel/agent.md` → `docs/PRE_PUSH_CHECKLIST.md` and reframe
  as a self-review checklist (categories unchanged; intro/history
  updated)
- Remove `.github/workflows/auto-resolve-outdated.yml` (no-op once
  Vercel Agent stops posting threads)
- Update `.github/PULL_REQUEST_TEMPLATE.md` self-review table header
  to reference the new file path
- Update the BL-QC-self-review-gate comment in
  `.github/workflows/pr-quality.yml`
- Drop the Tier 1 "Vercel Agent Review" row from `docs/PR_QUALITY.md`
  and the operator-setup line that suggested promoting it to a
  required check
- Drop §9 "Responding to Vercel Agent suggestions" from
  `docs/ENGINEERING_STANDARDS.md`; replace with "Author self-review
  before push"
- Drop the Vercel Agent row from §7 Tier 1 in
  `docs/ENGINEERING_STANDARDS.md`
- Update `AGENTS.md` to remove the Vercel Agent reference and correct
  the gate-count line (8 in `pr-quality.yml` + 5 in `pr.yml` +
  Vercel Preview deploy + CODEOWNERS)

**Out of scope (operator follow-up):**
- Toggle off Code Reviews + Investigations in Vercel team settings
  (done outside the PR)
- Remove "Vercel Agent Review" from branch protection's required
  status checks (was never added; nothing to remove)

**What replaces it:**
- **Static gates** (13 required, see PR_QUALITY.md) cover most of what
  the agent caught
- **`docs/PRE_PUSH_CHECKLIST.md`** is the human-discipline layer for
  what gates can't catch (audit calls, isolation in the `where`,
  export completeness, inbox parity, etc.) — same content, now
  enforced via the Pre-push self-review CI gate
- **Sentry free tier** (separate PR) covers the runtime-error gap
  Vercel Agent's Investigations toggle attempted to fill

**Acceptance:** ✅ The next PR after this lands does not show a
"Vercel Agent Review" check, and the Pre-push self-review gate keeps
passing against the renamed file. Self-review template header reads
`Concern from docs/PRE_PUSH_CHECKLIST.md`. No machinery exists in the
repo that runs only against Vercel Agent activity.

---

### BL-QC-sentry — Sentry free-tier runtime error capture — **retired**
**Priority:** P1  ·  **Effort:** S  ·  **Depends on:** BL-QC-vercel-agent-retired  ·  **Status:** ⛔ retired (PR #193 merged then reverted)

Wiring shipped in PR #193 but the user redirected to "skip Sentry and
remove any reference" before the merge happened. The merge went
through anyway by accident. Retired in BL-QC-sentry-retire (PR #195).

**Why retired:** the user's framing "Sentry is more like an audit log
than anything else" matched our existing infrastructure exactly —
we already have a tenant-scoped `audit_log` table, an `/admin/audit-log`
viewer, and email infrastructure. Building the same pattern as
`production_error` gives Sentry-equivalent functionality with zero
external SaaS dependency, no quota cap, no monthly cost (Sentry's
free tier is generous but Vercel-bundled Sentry was auto-reloading
$25/mo via "Investigations" credit even before active use).

**Replaced by:** `BL-QC-errors` — in-app `production_error` table +
`/admin/errors` viewer (shipped, PR #196).

---

### BL-QC-sentry-retire — Rip Sentry from the codebase — **shipped**
**Priority:** P0  ·  **Effort:** S  ·  **Depends on:** BL-QC-sentry  ·  **Status:** ✅ shipped

Restores the cost-conscious posture established when Vercel Agent was
retired (BL-QC-vercel-agent-retired). Sentry crept back in via PR #193
which was merged after I marked it closed but before the close took
effect. PR #195 cleanly removed every Sentry surface so future searches
of the codebase don't surface "is Sentry coming back?" ambiguity.

**Removed:**

- `@sentry/nextjs` ^10.57.0 dependency (npm uninstall)
- `sentry.client.config.ts`, `sentry.server.config.ts`,
  `sentry.edge.config.ts` at repo root
- `withSentryConfig` wrap around `next.config.mjs`
- Sentry imports + `captureRequestError` re-export from
  `src/instrumentation.ts`
- `docs/SENTRY_SETUP.md`
- Sentry mentions in `src/lib/log.ts` comments
- Sentry mentions in audit docs (`05-code-quality.md`,
  `FIX_PLAN.md`, `SUMMARY.md`); recommendations re-pointed at
  the in-app error log (BL-QC-errors)

**Not removed:** the `production_error` table from the upcoming
BL-QC-errors PR. That's the replacement, lands as a separate PR.

**Acceptance:** ✅ `grep -ri sentry .` from the repo root returns only
historical mentions in BACKLOG.md (i.e., this entry + BL-QC-sentry).
No code, no config, no docs reference Sentry as an active dependency.

---

### BL-QC-errors — In-app production error log — **shipped**
**Priority:** P1  ·  **Effort:** M  ·  **Depends on:** BL-QC-sentry-retire  ·  **Status:** ✅ shipped

Replaces what an external observability backend (e.g., Sentry —
retired in BL-QC-sentry-retire) would give us. Same mental model as
the existing `audit_log` table — uncaught exceptions land in a
platform-wide `production_error` table, deduped by a SHA-256
fingerprint of the stack trace's top 5 frames so 1000 firings of the
same bug collapse into 1 row with `occurrenceCount = 1000`.

Surfaced 2026-06-14 when `/settings` and `/notifications/rules`
silently 500'd from schema drift. The crashes were invisible until a
user clicked them. With this in place, future similar crashes appear
at `/admin/errors` immediately on the first occurrence, before
anyone has to click anything to discover them.

**What ships:**

- `drizzle/0049_production_error_log.sql` — `production_error` table
  with fingerprint-based dedup, partial index on unresolved rows,
  cascade-set-null for org / user / actor references
- `src/db/schema.ts` — `productionErrors` Drizzle binding
- `src/lib/error-log.ts` — `captureProductionError(input)` with
  SHA-256 fingerprint over top 5 stack frames (line/column markers
  stripped for cross-deploy stability), UPSERT-based dedup via
  `onConflictDoUpdate`, noise-filter (NEXT_REDIRECT, AbortError,
  ResizeObserver loops, browser-extension paths)
- `src/app/global-error.tsx` — root error boundary. POSTs to
  `/api/error-report` fire-and-forget. Minimal styled fallback
  page with the Next.js `digest` reference
- `src/app/api/error-report/route.ts` — public endpoint (allow-listed
  in `auth.config.ts`) that captures client-side errors. Returns
  204 unconditionally so the report endpoint never errors during an
  already-broken page render
- `src/app/(app)/admin/errors/page.tsx` — superadmin viewer with
  filter by status (unresolved/acknowledged/resolved/all) + env
  (production/preview/development). Top-line counts: total issues,
  unresolved, unacknowledged, total occurrences
- `src/app/(app)/admin/errors/ErrorRowActions.tsx` — per-issue
  acknowledge / resolve / re-open / add-notes
- `src/app/(app)/admin/errors/actions.ts` — server actions for the
  four triage operations. Allow-listed in `.isolation-allow.json`
  with rationale (platform-wide ops data, not tenant-scoped)
- `src/app/(app)/admin/AdminClient.tsx` — "Errors →" nav link in
  the SuperAdmin portal action bar

**What this is NOT:**

- Server-side auto-capture from server actions / route handlers /
  RSC. Next 14 doesn't have an `onRequestError` hook (Next 15
  feature). Explicit `captureProductionError(...)` calls in catch
  blocks are the migration path; can sweep the existing 99
  `log.error` sites in a follow-up if needed
- Performance monitoring / profiling — out of scope. Cron timing
  observability lives in the cron handlers' structured log lines
- Cross-tenant tenant visibility — production_error is platform-wide,
  not tenant-scoped. Tenant admins don't see it. Superadmin only.

**Cost-conscious posture:**

- Zero external SaaS dependency. Lives in the existing Neon DB.
- Dedup means runaway error storms can't balloon table size (1
  fingerprint = 1 row, even at 1M occurrences)
- Partial index on `resolved_at IS NULL` keeps the default
  "show me what needs attention" query fast even after the
  resolved-history grows large
- Pre-write `shouldIgnore` filter drops the same kinds of noise
  Sentry's `ignoreErrors` config would have dropped (Next framework
  signals, browser-extension exceptions, ResizeObserver loops,
  AbortError)

**Acceptance:** ✅ A deliberate uncaught error in a client component
shows up at `/admin/errors` within a few seconds of the page render.
Re-triggering produces `occurrenceCount = 2` on the same row, not a
new row. Acknowledge / Resolve transitions the row's status filter
group. Notes save and persist across page loads. A new occurrence on
a previously-resolved fingerprint un-resolves the row (so a "fixed"
bug coming back is visible).

---

### BL-QC-errors-autocapture — Wire `log.error` into `production_error` — **shipped**
**Priority:** P1  ·  **Effort:** XS  ·  **Depends on:** BL-QC-errors  ·  **Status:** ✅ shipped

BL-QC-errors landed the `production_error` table + admin viewer, but
the 99 existing `log.error(...)` catch sites in the codebase still
only wrote to Vercel logs — they didn't populate the new in-app
viewer. PR #198 closes that gap with a minimal-touch wiring rather
than a 99-site sweep.

**What ships:**

- `src/lib/error-log.ts` — `ErrorCaptureInput` gains an optional
  `tag` field. When set, the stored message is prefixed `[tag] ...`
  so the admin viewer surfaces the call-site identifier
- `src/lib/log.ts` — when `log.error(tag, msg, { error })` is called
  with an `Error` instance in `ctx.error`, a fire-and-forget
  `captureProductionError({ error, tag, runtime: "server" })` runs
  alongside the structured log line. Node-only (skips on Edge
  runtime where pg isn't available) + recursion-guarded (the
  meta-error path inside captureProductionError can't loop)

**Behavioral change:** every existing `log.error("[X]", "msg",
{ error: err })` call automatically populates `/admin/errors` from
now on. Same fingerprint-dedup + noise-filter applies. No DB write
on `log.error` calls without an Error (operational signals stay
just-Vercel-logs).

**Why not a 99-site sweep:** mechanical, low-value per touch. The
wiring approach gives the same effect with one file change. Sites
that need richer context (e.g., requestPath, userId) can be
upgraded later to call `captureProductionError` directly with the
extra fields.

**Acceptance:** ✅ Triggering an exception inside any server action
that has the `log.error("[tag]", "msg", { error: err })` pattern
produces a row at `/admin/errors` within seconds, with message
prefixed `[tag] ...`. Subsequent occurrences of the same error
bump `occurrenceCount` rather than duplicating rows.

---

### BL-QC-schema-repair — Repair false-applied ledger entries — **shipped**
**Priority:** P0  ·  **Effort:** S  ·  **Depends on:** BL-QC-auto-migrate  ·  **Status:** ✅ shipped

Surfaced 2026-06-15 when `/admin/orgs/[id]` started returning 500 with
Postgres error `42P01 — relation "audit_log" does not exist`. The
`_forge_migration` ledger claimed migrations 0028, 0031, 0032, 0033,
0034 were applied, but the 7 tables they create were missing. Later
migrations (0035+) HAD applied — proving the database wasn't simply
behind, but in a partial state where the ledger lied.

**Root cause:** at some point an operator clicked the "Sync ledger"
affordance on `/admin/migrations` (the "orphan candidates" panel from
`MigrationsClient.tsx:73-162`). That affordance writes ledger entries
without running the SQL — designed for the case where a database was
migrated via `scripts/apply-schema.mjs` BEFORE the runtime ledger
existed. It was applied past the actual high-water mark, marking
0028-0034 as applied when their tables didn't yet exist.

**Immediate operator fix (2026-06-15 22:19 UTC):** operator ran the
idempotent recovery SQL via the Neon SQL Editor. The 7 missing tables
now exist on production. Audit log persistence works again,
`/admin/orgs/[id]` renders, recordAudit succeeds.

**PR #202 — SDLC closure:**

- New migration `drizzle/0052_repair_false_applied_ledger.sql` that
  idempotently re-creates the 7 missing tables. Mirrors the content
  of 0028, 0031, 0032, 0033, 0034 but every CREATE uses
  `IF NOT EXISTS`, every CREATE TYPE wraps in DO/EXCEPTION, every
  ADD CONSTRAINT wraps in DO/EXCEPTION. Safe to run anywhere:
    - On production where the hotfix SQL already ran → migration
      no-ops (every guard succeeds-as-skipped)
    - On a fresh deploy / restored backup → migration creates the
      tables, restoring the schema invariant
- Bumps `EXPECTED_LATEST_MIGRATION` in `src/lib/migration-check.ts`
  to `0052_repair_false_applied_ledger.sql` (was `0034_audit_log.sql`
  — long out of date)
- Documents the incident + root cause in the migration's header
  comment block for future readers

**Why this isn't a "band-aid":**

- The fix is in version control, reviewable as a PR, run through CI
  gates (TypeScript, lint, RSC, isolation, schema/migration coupling,
  fresh-DB migration verification)
- The auto-migrate pipeline (BL-QC-auto-migrate) will apply 0052 on
  the next cold start
- Fresh-DB CI runs every migration including 0052 from scratch, so
  the migration is exercised end-to-end before merge
- Reproducible — anyone bringing up a new environment gets the same
  schema state by running migrations through the ledger

**Acceptance:** ✅ The 7 tables exist on production. /admin and
/admin/orgs/[id] load. After PR #202 merged + auto-migrate cold-starts,
the ledger has 0052 applied. Fresh-DB CI passes (proves migration
0052 is idempotent + composes with 0000-0051).

**Hardening follow-up (shipped: the drift detector PR #203; the Sync ledger button removed PR #204):**

- BL-QC-ledger-drift-detector — detect "ledger says applied but
  target table missing" on boot. Auto-recover where safe, refuse to
  start otherwise.
- Replace `/admin/migrations`'s "Sync ledger" UI with a per-file
  affordance that verifies the target table exists before marking
  applied. Or remove the UI entirely — it's a footgun.

---

### BL-QC-ledger-drift-detector — Detect + prevent ledger-vs-reality drift — **shipped**
**Priority:** P0  ·  **Effort:** S  ·  **Depends on:** BL-QC-schema-repair  ·  **Status:** ✅ shipped

Follow-up to BL-QC-schema-repair. Closes the loop on the 2026-06-15
incident by:

1. **Detecting** drift on every server cold start (so future
   "ledger says applied but target table missing" states are visible
   immediately in Vercel logs + `/admin/migrations` UI, not after
   the next user-triggered 500)
2. **Preventing** the original footgun by hardening the "Sync ledger"
   action to refuse marking migrations applied when their target
   tables don't actually exist

**Shipped:**

- `detectLedgerDrift()` in `src/lib/migration-runner.ts`:
  - For each ledger entry, reads the corresponding `drizzle/*.sql`
    file, extracts every `CREATE TABLE [IF NOT EXISTS] "name"`,
    and checks `pg_catalog.pg_tables` for each name
  - Returns `LedgerDriftFinding[]` listing `(filename, missingTables)`
    pairs
  - Read-only, never throws
- `tablesCreatedBy(content)` helper that strips comments and regex-
  matches CREATE TABLE statements. Used by both the drift detector
  and the hardened sync-ledger guard
- `markMigrationsAppliedThrough()` hardened — before inserting any
  ledger entries, verifies that the CREATE TABLE statements in each
  eligible migration target tables that actually exist. Refuses
  with a structured error message naming each violating file and its
  missing tables. The original footgun is now mechanically impossible
- `src/instrumentation.ts` — calls `detectLedgerDrift()` after the
  schema verify on every cold start. Logs `[ledger-drift]` error
  level when drift is detected
- `/admin/migrations` UI — new "⚠ Ledger drift" panel that surfaces
  the same findings inline. Operators see drift without leaving the
  admin portal

**Acceptance:** ✅ On a fresh cold start of a healthy DB, no
`[ledger-drift]` log entry appears. On a DB with the 2026-06-15
state (synthetic test), a single warn-level log line lists every
drifted migration. The hardened `markMigrationsAppliedThrough`
refuses to mark `0052` applied if `audit_log` doesn't exist
(verified via TypeScript test scenarios).

**Why this matters:** the 2026-06-15 incident was invisible for
days. By the time `/admin/orgs/[id]` 500'd, the drift had already
existed. With this in place, the next analogous drift surfaces in
the operator's Vercel logs + admin UI on the first cold start
after the drift is introduced — typically minutes after a bad sync,
not days.

---

### BL-QC-sync-ledger-retire — Remove "Sync ledger" UI affordance — **shipped**
**Priority:** P2  ·  **Effort:** XS  ·  **Depends on:** BL-QC-ledger-drift-detector  ·  **Status:** ✅ shipped

Final cleanup of the 2026-06-15 incident root cause. PR #203's
hardening (`markMigrationsAppliedThrough` refuses to mark applied
when target tables are missing) made the function safe, but the UI
affordance was still confusing and easy to misuse. PR #204 removes
the UI entry point entirely.

**Removed:**

- "Ledger sync needed?" amber panel in `MigrationsClient.tsx`
  (orphan-candidates detection, "Mark applied through" dropdown,
  "I VERIFIED" confirm input, "Sync ledger" button)
- All related client state: `syncing`, `lastSync`, `orphanCandidates`,
  `throughChoice`, `confirmText`, `confirmExpected`, `syncLedger()`
- `markMigrationsAppliedThroughAction` server action in
  `admin/migrations/actions.ts`

**Kept (intentionally):**

- `markMigrationsAppliedThrough()` low-level utility in
  `src/lib/migration-runner.ts` — hardened in PR #203 to refuse
  syncing past missing tables. Kept available for genuine
  emergencies (e.g., migrating a long-lived DB from a different
  ledger format) but no UI entry exists. Operators in such an
  emergency must deliberately construct the call, which is the
  intended friction.

Net diff: -167 LOC across 2 files.

**Acceptance:** ✅ `/admin/migrations` renders cleanly with only the
"Apply pending migrations" button + ledger list. No "Sync ledger"
panel, regardless of how many migrations are pending. The 2026-06-15
incident class is now mechanically impossible from the UI.

---

### BL-QC-auto-migrate — Auto-apply migrations on deploy with rollback gates — **shipped**
**Priority:** P0  ·  **Effort:** M  ·  **Depends on:** BL-QC  ·  **Status:** ✅ shipped; the snapshot leak fixed in PR #519

**The snapshot leak (found 2026-11-26, from the owner's Neon bill of
more than $500).** The pre-migration snapshot was named by the time of
day and never removed, and it was taken at every cold start while any
migration was pending. With migrations waiting for a manual sync for
weeks, the project reached 823 Neon branches, each billed. The fix
names the snapshot after the newest pending migration (so the same set
reuses one snapshot), deletes all but the newest three `auto-migrate-`
branches (20 per start-up, never the default or a protected branch, and
never a branch with another name), and logs a warning above ten.
Left for the owner: delete the backlog in the Neon console, and the two
settings under "Owner and operator steps outstanding".

Surfaced after the 2026-06-14 production crash: /settings and
/notifications/rules returned 500 because the production DB was
missing migrations 0036–0048. Cause: migrations are committed in PRs
but auto-applied on production has never been wired — the operator
had to remember to run /admin/migrations after each merge. Days of
schema drift accumulated, then both surfaces broke as soon as a user
clicked them.

**Structural fix: auto-apply on every server cold start** with safety
guards so a bad migration does not auto-take-down production.

**Shipped:**

- tryAutoApplyMigrations() in src/lib/migration-runner.ts:
  - Skips when DISABLE_AUTO_MIGRATE=1 (escape hatch)
  - Skips when no pending migrations (returns in <100ms — common case)
  - Refuses when any pending migration contains destructive ops
    (DROP TABLE/COLUMN/TYPE/SCHEMA/DATABASE, TRUNCATE,
    ALTER COLUMN ... TYPE) — these require manual application
  - Single-flight via pg_try_advisory_lock(7240613514)
  - Takes a Neon branch snapshot before applying (if NEON_API_KEY +
    NEON_PROJECT_ID configured)
  - Never throws
- detectDestructiveOps(content) + scanPendingForDestructive() —
  static regex scan; surfaces blockers to the admin UI
- src/lib/neon-snapshot.ts — tryCreateBranchSnapshot() Neon REST
  API call with 10s timeout. No-op when NEON_API_KEY not set
- src/instrumentation.ts — fire-and-forget call to
  tryAutoApplyMigrations() followed by the existing schema verify
- /admin/migrations UI — new Auto-apply panel showing
  enabled/disabled, snapshot configuration, destructive blockers
- docs/MIGRATION_PROTOCOL.md — authoring rules, auto-apply mechanics,
  rollback procedures (mid-batch failure / downstream broken /
  logically-bad migration), Neon snapshot + PITR mechanics

**Rollback gates (per user request):**

1. **Destructive-op block** — DROP TABLE / DROP COLUMN / TRUNCATE /
   ALTER COLUMN TYPE / DROP TYPE / DROP DATABASE / DROP SCHEMA refused
   by auto-apply
2. **Per-migration transactions** — existing pattern; partial apply
   impossible
3. **Pre-apply Neon snapshot** — branch-as-snapshot before each batch;
   restore via Neon dashboard
4. **Compensating-migration doc convention** — no down-migrations;
   write a new forward migration to undo a bad one

**Forward-only philosophy:** no -- @down blocks. Industry consensus
is that down-migrations are hard to write correctly and encourage the
wrong mental model. Compensating migrations + snapshot-based rollback
is the modern norm.

**Operator follow-up (one-time, ~5 min):**

- Add NEON_API_KEY + NEON_PROJECT_ID to Vercel env (Production) if
  not already set for the per-PR Neon branch workflow. Both needed for
  snapshot-on-apply
- Decide on snapshot retention — manual prune for now; a future
  /api/cron/prune-snapshots cron can automate

**Acceptance:** ✅ Next deploy runs tryAutoApplyMigrations() on cold
start. With no pending migrations, returns silently in <100ms. With
pending non-destructive migrations, applies them + logs
[auto-migrate] applied N pending migration(s). With pending
destructive migrations, logs a warn and refuses, preserving the
manual /admin/migrations flow.

**2026-09-23 correction (BL-QC-boot-hook):** none of this ran in
production until then — `src/instrumentation.ts` needs
`experimental.instrumentationHook: true` on Next 14 and the flag was
never set. The acceptance above was never actually observed. The hook
is now enabled, awaited before the first request, and the apply runs on
a pinned connection.

---

### BL-QC-auto-resolve — Auto-resolve outdated Vercel Agent threads — **shipped**
**Priority:** P0  ·  **Effort:** S  ·  **Depends on:** BL-QC  ·  **Status:** ✅ shipped

Fifth merge-block in a row (#143, #150, #153, #154, #155) traced
to the same pattern: Vercel Agent posts a comment, I fix in code,
the anchored line changes, GitHub marks the thread `isOutdated:
true` but leaves it `isResolved: false`. Branch protection's "All
comments must be resolved" then keeps blocking merge until someone
manually clicks Resolve.

Existing fixes (self-review gate, widened `.vercel/agent.md`) reduce
how often Vercel Agent finds something but don't eliminate it —
that's the agent's job. The remaining friction is the manual click
to acknowledge an outdated thread.

**Shipped:**
- `.github/workflows/auto-resolve-outdated.yml` — fires on PR
  `synchronize` / `opened` / `reopened`. Uses the built-in
  `GITHUB_TOKEN` to call GitHub's GraphQL `resolveReviewThread`
  mutation. Resolves threads where ALL of:
    - First comment's author is `vercel[bot]`
    - `isOutdated == true`
    - `isResolved == false`
  Leaves untouched:
    - Vercel Agent threads that are NOT outdated (live findings —
      must be addressed)
    - Human-reviewer threads (any state — preserves their authority)
    - Threads where Vercel Agent merely replied (first author is
      someone else)

**Not a bypass:**
- Vercel Agent still posts on every push
- Live (non-outdated) findings still block merge
- Human reviewer comments still block merge
- All Tier-0 + Tier-2 + Tier-3 gates unchanged
- "All comments must be resolved" branch protection rule stays
  exactly as configured

The workflow automates the click that GitHub has the data to make
(the anchored code changed) but doesn't auto-make in the general
case. For Vercel Agent specifically, an outdated thread on a fix
commit means "this was addressed."

**Operator follow-up:** none required. The workflow uses the
default `GITHUB_TOKEN`; no secret to configure. After merge, the
next PR with a Vercel Agent comment + fix-commit cycle should
auto-resolve without operator action.

**Acceptance:** ✅ Open a PR, get a Vercel Agent comment, push a
fix commit that changes the anchored line → workflow runs on the
synchronize event → thread auto-resolves → merge unblocks (assuming
other gates are green). Tested logic via the github-script @v7
GraphQL client; no separate test framework needed for a workflow
this focused.

---

### BL-QC-self-review-gate — Force the pre-push self-review checklist — **shipped**
**Priority:** P0  ·  **Effort:** S  ·  **Depends on:** BL-QC-guidelines  ·  **Status:** ✅ shipped

Surfaced after the same merge-blocking pattern hit three PRs in a
row (#143, #150, #153). Each time Vercel Agent caught a real issue
that a dry-run review against `.vercel/agent.md`'s checklist would
have caught earlier. Each time I verbally committed to running the
dry-run on the next PR. Each time I didn't.

**Shipped:**
- `.github/PULL_REQUEST_TEMPLATE.md` (new) — every PR opens with the
  required `## Pre-push self-review` section pre-populated. Author
  fills in each row with either `N/A` (category doesn't apply) or
  `addressed: <how>` (category applied + how it was handled).
- New `self-review-section` job in `.github/workflows/pr-quality.yml`
  — required Tier-2 gate that:
    1. Confirms the PR body contains `## Pre-push self-review`
    2. Confirms the section has ≥5 markdown table rows
    3. Confirms no row leaves the `<how>` placeholder unfilled
    4. Confirms no row has an empty Status cell
  Failure blocks merge with a clear error pointing at the template.
- `.vercel/agent.md` widened with three categories from real Vercel
  Agent catches: constant-condition filter/map callbacks (#153),
  Drizzle index parity gaps (#150), admin-only auth gate missing
  on server components (#150). Future dry-runs check these too.

**Why this is the structural fix:**
- Previous attempts ("I'll do the dry-run next time") were verbal
  commitments without a forcing function. The pattern repeated.
- This gate makes the dry-run a hard prerequisite: no filled-in
  section, no merge. Same mechanism that makes backlog hygiene
  actually work.

**Acceptance:** ✅ The next PR opened against `main` shows the
pre-push self-review section pre-populated; pushing without filling
it in fails the gate.

**Operator follow-up:** add `Pre-push self-review section` to
required status checks in Settings → Branches → main.

---

### BL-QC-guidelines — Engineering standards + agent guidelines docs — **shipped**
**Priority:** P1  ·  **Effort:** S  ·  **Depends on:** BL-QC  ·  **Status:** ✅ shipped

Surfaced when the stuck Vercel Agent task on PR #150 reported "No
guidelines found" — every project-level standard we'd built up
existed only as enforcement code (CI gates, CODEOWNERS, isolation
script), with no human- or bot-readable document to point at. Closed
that gap.

**Shipped:**
- `docs/ENGINEERING_STANDARDS.md` — canonical standards doc. 9
  sections: multi-tenant isolation contract, audit logging, schema
  + migration discipline, server action conventions, file
  organization, PR conventions, the pre-merge gate stack, CODEOWNERS
  routing, code review etiquette. Examples + anti-patterns for the
  critical surfaces.
- `AGENTS.md` (repo root) — bot-facing pointer in the conventional
  location AI coding tools look. Quick orientation + "what to flag /
  what NOT to flag" + authoring conventions list.
- `.vercel/agent.md` — Vercel-Agent-specific subset. Tells the agent
  what to focus on (categories no other gate catches) and what to
  skip (categories already enforced by gates) so reviews stop being
  redundant with existing checks. Should resolve future "No
  guidelines found" reports.

**Acceptance:** ✅ Next Vercel Agent Review on a FORGE PR finds the
guidelines file. Future AI tools (Claude, Cursor, etc.) have a
single rooted source of truth.

---

### BL-20 — Authorization decision logging — **shipped**
**Priority:** P2  ·  **Effort:** S  ·  **Depends on:** BL-12  ·  **Status:** ✅ shipped

Authz denials in the `require*` helpers now write an `auth_denied`
audit row so ops can spot probing / stuck users.

**Shipped:**
- ✅ `recordAuthDenied()` helper in `src/lib/audit-log.ts` — same
  shape as `recordAudit`, takes a `reason` of
  `not_member` | `not_org_admin` | `not_superadmin`, persists with
  `action="auth_denied"`, `resourceType="auth"`, `resourceId=<reason>`
- ✅ Wired into `requireOrgMember`, `requireOrgAdmin` (both deny
  paths), `requireSuperadmin` before each redirect
- ✅ Unauthenticated denials are skipped (no tenant context to
  attribute the row to — those surface in HTTP logs instead)
- ✅ "Authorization (denied)" resource preset added to both the
  per-tenant `/audit-log` viewer and the BL-18 platform viewer so
  ops can filter directly to denials

**Acceptance:** ✅ A non-superadmin hitting `/platform/audit-log`
(or `/admin/*`) is redirected and an `auth_denied` /
`reason=not_superadmin` row appears in the audit log. Same for
non-admin hitting org-admin actions, and non-member hitting another
tenant's surface.

---

### BL-21 — Help content refresh
**Priority:** P3  ·  **Effort:** S  ·  **Depends on:** —  ·  **Status:** rolling; last dedicated pass PR #331 (2026-10-04); queue empty; since then each feature PR updates the manuals itself (AGENTS.md convention 12)

PR #98 added FAQ. User Guide (`/help/user`) and Admin Guide
(`/help/admin`) markdown is updated as features ship.

**Scope:** rolling — each shipping BL adds a section to user/admin
guide. Tracked as continuous work, not a single PR.

**Completed passes:**
- ✅ Audit log family (BL-12 / BL-12c / BL-18 / BL-20) — USER_MANUAL
  §8 rewritten: new §8.12 documents `/audit-log` (filters + CSV
  export + retention + read-vs-mutation chip). Stale §8.11 bullets
  removed ("no unified feed", "no IP/UA capture" — both wrong now).
  ADMIN_MANUAL §4.5 trimmed of the same stale bullets; new §4.6
  documents `/audit-log` + `/platform/audit-log` + `auth_denied` +
  retention; new §4.7 cross-references the feature-level trails.
- ✅ Stage widgets + cross-page sync (BL-3 / BL-7) — USER_MANUAL §5.1
  rewritten to describe the 10-widget grid (count + value range +
  due hint + past-due badge + click-to-filter); USER_MANUAL §2
  gains a "Command Center vs. Opportunities Dashboard" §2.1 that
  spells out the navigate-vs-filter split and the shared snapshot.
- ✅ Multi-tenant isolation (BL-19 Phase 1) — ADMIN_MANUAL §5.4
  rewritten as "three layers" (route gates / query scope / audit
  denials) with the static-check CI gate called out by name and the
  Phase 2 runtime-test plan referenced.
- ✅ BL-13 Notification rules engine + BL-15 Phase A per-tenant
  detail page — ADMIN_MANUAL gains §3.4 (per-tenant detail page in
  the SuperAdmin portal) and a new §5 "Notification rules"
  (anatomy, default seed rules, test send, operating practices);
  troubleshooting renumbered to §6. USER_MANUAL gains §9
  "Notifications inbox" (where to find notifications, what kinds
  appear, frequency/digest semantics, test-send convention);
  sign-out renumbered to §10.
- ✅ BL-8 Proposals submenu split — USER_MANUAL §6 intro updated
  to describe the two nav entries (In-flight Proposals / New
  Proposals) under Opportunities; §2 sidebar enumeration calls out
  the Opportunities-group children; §6.1 tab list documents the
  Submitted → "Past proposals" rename and clarifies the Submitted
  stat tile vs. Past-proposals tab distinction; §6.2 mentions the
  New Proposals nav entry as an alternative entry point.
- ✅ BL-16 Subscription tiers + quotas (Phases A through C-3) —
  ADMIN_MANUAL gains a new §6 "Subscription tiers and quotas":
  §6.1 default tiers (Bronze through Custom with prices + features
  + quotas), §6.2 what each feature flag gates, §6.3 how quotas
  work (counter-backed vs live-measured + the 0 = unlimited
  convention + the failed-attempts-still-count tradeoff), §6.4
  editing tier definitions, §6.5 moving a tenant to a different
  tier, §6.6 per-tenant overrides (custom_overrides JSONB), §6.7
  safe retirement, §6.8 operating practices. Troubleshooting
  renumbered to §7 (subsections 6.1–6.8 → 7.1–7.8).
- ✅ BL-16 Phase C-4 promo codes + BL-15 Phase B-2 transfer
  ownership — ADMIN_MANUAL §3.4 mentions the new Primary admin
  field on the per-tenant detail page + tier dropdown; new §3.5
  documents the transfer-ownership flow with `tenant.transfer_ownership`
  audit. ADMIN_MANUAL §6.8 added: promo code CRUD walkthrough
  (status pills, code constraints, redemption deferral to BL-17).
  §6.9 operating practices gets a fourth bullet on promo-code
  hygiene (set valid_until + max_uses on launch codes).
- ✅ BL-15 Phase B-1 tenant data export — ADMIN_MANUAL gains §3.6
  "Exporting tenant data" documenting the **Export data ↓** button
  on the per-tenant detail page header. Spells out what's included
  (org identity + members + opportunities + proposals + knowledge
  artifacts + notification rules — all metadata, no large blobs),
  what's deliberately excluded (proposal bodies, review comments,
  knowledge raw_text, audit log rows), the JSON-file name format,
  and the `tenant.data_export` recordRead audit. Notes the async
  "full snapshot" pattern as future work.
- ✅ BL-10 Knowledge base (Phases A through D) — USER_MANUAL gains
  a new §8 "Knowledge base" (renumbering audit-trail to §9,
  notifications inbox to §10, signing out to §11). Covers:
  §8.1 corpus uploads + AI auto-detect classification + backfill;
  §8.2 group-by-kind toggle; §8.3 row-level actions
  (Open / Archive / Delete); §8.4 curated knowledge entries by
  kind; §8.5 quality score panel with tone-coding + factor
  breakdown + admin Score-unscored backfill; §8.6 tips for
  getting the most out of the corpus. Internal §8.12 cross-ref
  updated to §9.12.
- ✅ BL-22 Nav v2 polish — USER_MANUAL §2 layout bullet rewritten
  to call out the collapsible icon-rail (wide ↔ icons), tree-
  connector lines under sub-items, and the user identity card at
  the bottom of the sidebar (replaced the older FORGE Brain
  promo). New §2.1 "Sidebar navigation" enumerates every group +
  its children (with role visibility) and explains the
  collapse-to-icons toggle. Existing CC-vs-Dashboard subsection
  renumbered to §2.2.

- ✅ October 2026 pass — shipped (PR #331) (2026-10-04, after the "Work I can build next"
  run: BL-16 apiAccess / customTemplates, add-ons 2a–2c, voice 3, CRM 4,
  colour-team 4, chat presence) — USER_MANUAL gains a **What's new —
  October 2026** section under Contents pointing to each feature's
  section; FAQ gains trials, presence, Voices / house style by volume,
  a round's own reminders, add-ons and billing, templates on the plan,
  Reports, API access and contact export, and its "relation does not
  exist" answer now points to `/admin/migrations`; ADMIN_MANUAL §7.5
  gains the in-app migrations page and a table of migrations
  0104–0112 with the feature each backs and what fails without it.

**Still outstanding (queued for future passes):**
- (none — BL-21 outstanding queue is drained as of this pass)

---

### BL-22 — Nav v2 — collapsible icon rail + visual refresh
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ Merged #103

Sourced from a design reference shared by the user. Brings the nav
in line with modern SaaS patterns: a collapsible icon rail, clearer
expand/collapse affordance on groups, tree-connector lines under
sub-items, and a user identity card pinned at the bottom replacing
the FORGE Brain promo.

---

### BL-23 — AI document review + Capability Matrix + Question Generator — **shipped (primary surface)**
**Priority:** P1  ·  **Effort:** L  ·  **Status:** ✅ Primary surface delivered. Opportunity-mirror surface tracked as **BL-23b**.

When a user uploads RFP / RFI / Sources Sought / RFQ documents to a
solicitation, FORGE should provide an AI-driven review pipeline with
three actions surfaced as a button group on the solicitation detail
page (and visible on the linked opportunity if one exists):

1. **Initiate Review** — kicks off a deep AI read of every uploaded
   attachment. Extracts structured requirements (Section L
   instructions + Section M evaluation factors), capability
   areas needed, evaluation weights, period of performance, place
   of performance, mandatory certifications, set-aside details, and
   anything else the model can pin down. Persists the result so the
   review can be re-opened without re-running.

2. **Create Capability Matrix** *(disabled until review completes)* —
   takes the review output and joins it against the org's Knowledge
   entries (capabilities + past performance from `/knowledge-base`).
   Produces a matrix: each requirement on one axis, each candidate
   capability/past-perf on the other, with cell-level scoring (Strong
   / Partial / Gap / Not addressed) plus citations to the knowledge
   entries that support each cell. Output drives a recommended PWIN
   contribution: how confident the org should feel about responding
   to each requirement based on its real evidence base.

3. **Generate Questions** *(disabled until review completes)* —
   takes the review output and produces a comprehensive list of
   clarification questions the team should ask the contracting
   office. Categorized: scope ambiguity, evaluation criteria,
   submission logistics, technical constraints, security/clearance,
   subcontracting / set-aside applicability. Each question cites the
   document section that prompted it. Exportable as plain text or
   Word for the team to send back to the CO.

**Why this matters:** Current solicitation extraction (the prompt
in `solicitation-extract.ts`) returns a thin summary — title, due
date, NAICS, a short list of requirements. The user is asking for a
deeper, decision-grade analysis tied directly to PWIN scoring and
question-asking workflows that capture managers run today by hand.

**Where it lives in the UI:**
- Primary surface: solicitation detail page
  (`/solicitations/[id]`) — three-button header right after the file
  metadata, plus dedicated panels for the review output, capability
  matrix, and question list once they exist
- Mirror surface: opportunity detail page (when a solicitation is
  linked to an opportunity) — same three-button group, same three
  panels, scoped to all attached solicitation documents

**Schema:**
- `solicitation_review` (id, organization_id, solicitation_id,
  status [pending / running / complete / failed], result jsonb
  [extracted requirements, capability buckets, evaluation factors,
  open questions surfaced during review], model, stubbed, created_by,
  created_at, completed_at)
- `solicitation_capability_matrix` (id, organization_id,
  solicitation_review_id, cells jsonb [{ requirementId, capabilityRef,
  status, citation, narrative }], pwin_recommendation_low,
  pwin_recommendation_high, model, stubbed, created_at)
- `solicitation_question_set` (id, organization_id,
  solicitation_review_id, questions jsonb [{ category, text,
  rationale, sectionRef }], model, stubbed, created_at)

**Server actions:**
- `runSolicitationReviewAction(solicitationId)` — full doc read +
  extraction. Rate-limited (5/hour per solicitation). Sets
  `solicitation_review.status` to running, then complete on finish.
  Idempotent — re-running UPSERTs.
- `runCapabilityMatrixAction(solicitationId)` — requires a complete
  review. Pulls Knowledge entries, runs scoring prompt. UPSERT.
- `runQuestionGeneratorAction(solicitationId)` — requires a complete
  review. UPSERT.
- `getReviewStatusAction(solicitationId)` — returns the trio of
  states for the UI to enable/disable the buttons.

**Client UX:**
- "Initiate Review" → shows progress (uses existing notification or
  a dedicated panel state). Re-enables once complete.
- "Create Capability Matrix" + "Generate Questions" disabled with
  tooltip "Run document review first" until status === complete.
- Each output panel is collapsible; matrix supports cell drill-in
  to view the citing Knowledge entry; question list supports export.

**Acceptance:**
- Upload an RFP PDF, click Initiate Review, see progress, then a
  populated review panel with extracted requirements + evaluation
  factors visible
- Other two buttons are disabled before review, enabled after
- Capability Matrix renders a real matrix (rows × columns) with
  cell statuses citing actual Knowledge entries
- Question Generator returns categorized questions citing source
  document sections
- All three outputs persist — reload the page, they're still there

**Effort breakdown:**
- Schema + migration: 0.5 day
- Server actions + AI prompts (3 prompts): 2 days
- UI: button group, three result panels, status polling: 2 days
- Knowledge join logic for capability matrix: 1 day
- Stub-mode handling + tests: 0.5 day
- Total: ~6 days (1 week)

**Delivered files:**
- `drizzle/0033_solicitation_review_matrix_questions.sql`
- `src/db/schema.ts` — three new tables (`solicitationReviews`,
  `solicitationCapabilityMatrices`, `solicitationQuestionSets`),
  `solicitationReviewStatusEnum`, four new types
- `src/lib/ai-prompts-bl23.ts` — three prompts + zod schemas
- `src/lib/ai-prompts.ts` — re-exports BL-23 prompts
- `src/lib/solicitation-ai-review.ts` — three AI runners with stub-mode
  payloads
- `src/app/(app)/solicitations/[id]/review-actions.ts` — server
  actions: `runSolicitationReviewAction`, `runCapabilityMatrixAction`,
  `runQuestionGeneratorAction`, `getReviewStatusAction`
- `src/app/(app)/solicitations/[id]/SolicitationReviewPanel.tsx` —
  client orchestrator with three-button group + collapsible result
  sections (review output, capability matrix, question list)
- `src/app/(app)/solicitations/[id]/page.tsx` — load review state +
  embed panel above existing layout

---

### BL-23b — AI doc review: opportunity-mirror surface — **shipped**
**Priority:** P2  ·  **Effort:** M  ·  **Depends on:** BL-23  ·  **Status:** ✅ shipped

Mirror of BL-23's three-button workflow (Initiate Review / Build
Matrix / Generate Questions) on the opportunity detail page,
scoped to every solicitation linked to the opportunity.

**Shipped:**

- New `OpportunityDocsAndAIPanel` (server component) at
  `src/app/(app)/opportunities/[id]/OpportunityDocsAndAIPanel.tsx`:
  - Queries every solicitation with `opportunity_id = X` for this
    org, then loads review / matrix / questions state in parallel
  - Empty state when no solicitation is linked (with "Upload a
    solicitation →" CTA)
  - Aggregate counts in the panel header when 2+ solicitations
    ("N/M reviews · K matrices · J question sets")
- New `OpportunityDocsAndAIClient` (client component) at
  `src/app/(app)/opportunities/[id]/OpportunityDocsAndAIClient.tsx`:
  - Per-solicitation row with title (link to /solicitations/[id])
    + solicitation number + stub-mode marker
  - Status pills: review (Not started / Pending / Running /
    Reviewed / Failed) + matrix cell count + question count
  - Three compact action buttons (Initiate review / Build matrix /
    Generate questions). Downstream buttons disabled until review
    completes (same gating as the primary surface)
  - "Full results →" link to the solicitation detail page
  - Re-uses the same `runSolicitationReviewAction`,
    `runCapabilityMatrixAction`, `runQuestionGeneratorAction`
    server actions as the primary surface (single source of
    truth — no duplicated business logic)
- Wired into `src/app/(app)/opportunities/[id]/page.tsx` below
  `OpportunityBriefPanel` in the right column

**Design decision: rolled-up rows instead of inline-full-panel for
the 1-solicitation case.** The original spec asked for the full
panel inline when exactly 1 solicitation is linked. The full
`SolicitationReviewPanel` is ~700 LOC of result rendering. Mirroring
it on the opportunity page would either duplicate that code or make
the opportunity page heavy. The rolled-up row + "Full results →"
link preserves the operator's primary need (run actions without
leaving the opp page) at much lower cost. The full panel stays on
the solicitation detail page where it's clicked through.

**Acceptance:** ✅ open an opportunity with linked solicitations →
see review status for each → can run any of the three actions
without leaving the opportunity page → click-through to the full
solicitation panel for detailed results.

---

## User feedback enhancements (post-pilot, 2026-06-23)

Captured from initial pilot feedback and a strategic enhancement
review across six product surfaces (solicitation intake, compliance
matrix, winner analysis, AI scan, content generation, chat). Items
are grouped by surface and given a stable **BL-FB-*** ID. Priorities
reflect impact on **win rate** and **time saved per pursuit** — the
two outcomes federal contractors actually measure. Final prioritization
pending operator review. (2026-11-20: every item in this section has shipped, PR #245 to #330.)

### Area 1 — Solicitation intake ("RFP Command Center")

### BL-FB-SOL-BUNDLE — Multi-document solicitation bundles
**Priority:** P1  ·  **Effort:** L  ·  **Status:** ✅ shipped (PR #254)

RFP + amendments + attachments (PWS, SOW, CDRLs, J-attachments) parsed
as one cohesive solicitation, not separate uploads. Single solicitation
detail page surfaces all child documents, dedupes overlapping
requirements, merges Section L/M extractions, and tracks which child
each requirement came from. Schema: new `solicitation_document` table
with FK to `solicitation` (parent) — extractions roll up to the parent.

### BL-FB-SOL-AMEND-DIFF — Amendment diff viewer
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #248) — canonical entry under Active priorities

When Amendment 0002 drops, render a side-by-side diff vs Amendment 0001
showing what changed in due dates, page limits, and requirements.
Missed amendments are the most common cause of compliance failures.
Re-parses requirements per amendment, flags changed rows in red, adds
new rows in green, strikes deleted rows. Notification to proposal team
on amendment ingestion.

### BL-FB-SOL-QA — Auto-Q&A ingestion from SAM.gov
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #302) — canonical entry under Active priorities

Poll SAM.gov for Q&A responses on linked notice IDs. When the
contracting officer answers a question that contradicts or refines a
requirement, surface it on the solicitation review and update the
matrix. Persists Q&A history with timestamps; auto-flags the row in
the matrix as "amended by Q&A".

### BL-FB-SOL-CALENDAR — Key-date calendar with reminders
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #257)

Auto-extract every key milestone from the solicitation (Q&A cutoff,
site visit, final RFP, proposal due, oral presentation, expected award,
debrief window, protest window). Render as a per-opportunity Gantt
strip with email/in-app reminders at T-7 / T-3 / T-1 days. Integrates
with the notification rules engine (BL-13).

### BL-FB-SOL-CUSTOMER-PATTERN — Past-customer intelligence
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #260)

When a new solicitation arrives, surface "you've seen this agency
N times before — here's what they buy, who wins, average award size,
evaluator priorities, and your historical PWin against this customer".
Cross-joins solicitations + opportunities + outcomes + USAspending.

**Delivered:**
- `src/lib/customer-patterns.ts` (pure): fuzzy agency matching on
  normalised names, `summarizeCustomerHistory` (record, win rate, open
  pursuits, NAICS / set-aside mix, average estimate vs award, who beat
  us, last three Section M summaries as evaluator priorities, recent
  pursuits) and `summarizeMarket` (USAspending awards rolled up by
  recipient).
- `src/lib/customer-intelligence.ts` (server-only): loads the org's
  opportunities, newest decided outcome per opportunity and past
  solicitations for the agency; USAspending market view gated by
  `AWARDS_INTEL_ENABLED=1` and time-boxed to 4s; model PWin for the
  linked opportunity via the calibrated scorer. Scoped by
  `organizationId`.
- `CustomerHistoryPanel` on the solicitation page, above amendments:
  stat tiles, what they buy / evaluator priorities / your record,
  market view, model PWin with a "why →" link to the opportunity.
  Renders a first-time state when the agency is new.
- `tests/ai/customer-patterns.test.ts`.

---

### Area 2 — Compliance matrix ("Section L/M crosswalk that auto-builds")

### BL-FB-CM-AUTOMAP — Auto-mapping of requirements to sections
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #245) — canonical entry under Active priorities

When a proposal template is applied to an opportunity, AI assigns each
Section L/M requirement to the most appropriate proposal section
automatically. Current flow makes the human map every requirement
by hand — a 30-minute task on a 50-row matrix. Idempotent re-runnable
mapping with confidence scores per assignment and a single-click
"accept all high-confidence" action.

### BL-FB-CM-EVIDENCE — Evidence linking per requirement
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #246) — canonical entry under Active priorities

Per-row evidence dock: drag-drop a past-performance citation,
knowledge entry, or specific paragraph from a proposal section onto
a requirement to mark it covered. The matrix exports as the Section L
crosswalk in the back of the proposal volume with auto-built page
references. Replaces hand-built compliance crosswalks.

### BL-FB-CM-GATE — Pre-submission compliance gate
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #247) — canonical entry under Active priorities

Block proposal export/submit when any requirement is `not_addressed`.
Configurable per-tier (Enterprise can hard-block, Bronze can soft-warn).
Compliance crosswalk PDF auto-attaches to the export bundle.

### BL-FB-CM-OWNERS — Per-row owner assignment
**Priority:** P2  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #252) — canonical entry under Active priorities

Assign a team member to each requirement with status (assigned /
in-progress / complete / blocked) and reminder cadence. Owner dashboard
shows "my rows across all proposals" with overdue flags.

### BL-FB-CM-HEATMAP — Compliance heat-map view
**Priority:** P2  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #252) — canonical entry under Active priorities

Alternate matrix view: colored grid (rows = requirements, columns =
sections, cells = status). One screen for the capture manager to see
coverage holes. Drill-down opens the row in the full matrix.

---

### Area 3 — Winner analysis & debrief ("Loss intelligence engine")

### BL-FB-WIN-DEBRIEF-REQ — Auto-generate debrief request letter
**Priority:** P2  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #252) — canonical entry under Active priorities

One-click generation of the formal debrief request with the right FAR
citation (FAR 15.506 / 8.405-2 / 16.505) based on procurement type,
the questions a procurement attorney would ask, and the deadline math
(3 business days post-notification). Outputs a ready-to-send letter or
email. Recorded on the debrief row.

### BL-FB-WIN-PROTEST — Protest viability check
**Priority:** P2  ·  **Effort:** L  ·  **Status:** ✅ shipped (PR #255)

Given the debrief weaknesses + the awardee's USAspending profile +
the solicitation's evaluation criteria, surface "is there a credible
protest?" with the GAO precedents that match. Calibrated, not bait —
surfaces the protest **only** when grounds exist. Output: a risk-tier
summary (none / weak / colorable / strong) and the controlling cases.

### BL-FB-WIN-CROSS-LOSS — Cross-loss pattern detection
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #259)

Aggregate-level loss intelligence: "you've lost 3 of the last 5 to
Booz on defense IT — the pattern is price (18% high on average)" or
"every NAICS 541330 loss cites past performance gaps." Detects
patterns across all your debriefs + outcomes; surfaces in the loss
intelligence dashboard. Operationalizes what no single capture manager
can see across pursuits.

**Delivered:**
- `src/lib/loss-patterns.ts` (pure) — `detectLossPatterns` over decided
  pursuits. Deterministic, threshold-based, every pattern carries its
  evidence: **competitor** (named winner on ≥2 losses; "Lost N of M
  against X" where M counts tracked appearances; high at ≥3 or ≥60%),
  **segment × reason** (agency / NAICS / set-aside with ≥3 losses where
  one reason covers ≥50%; "Every … loss cites …" when unanimous; high at
  ≥75%), **price** (≥2 price-cited losses with award values; median of
  estimate-vs-award, flagged above 5%, high above 15%, worded as
  estimates not bid prices), **eligibility** (≥2 losses on set-asides
  the org profile does not qualify for), **trend** (win rate down ≥15
  points between the last two 12-month windows with ≥3 decided each),
  **debrief gap** (<50% of ≥3 losses have debrief notes). Competitor
  record (faced / lost to / won against / leading reason / last loss),
  reason totals, `parseMoney`, name normalisation. Thresholds exported
  so the UI explains them.
- `src/lib/loss-intelligence.ts` (server-only) — loads outcomes joined
  to proposal, opportunity, debrief and tracked competitors (500 most
  recent), derives estimate midpoints and set-aside eligibility via the
  PWin model's mapping, and runs the detector.
- `src/lib/ai-prompts-loss.ts` — structured narrative prompt + zod
  schema (headline, 2–4 insights each with an action and cited pattern
  ids, caveats). The model is told to use only the supplied patterns.
- `generateLossNarrativeAction` — gated, rate-limited (10/hour/org),
  needs ≥3 decided outcomes, `completeStructuredForTenant` with the new
  `loss_intelligence` feature (standard model class); pattern ids the
  detector did not produce are stripped from the result.
- `/intelligence/losses` — header stats (decided, win rate, losses,
  debrief coverage, patterns), detected patterns with severity, kind,
  detail and evidence links to each proposal's Outcome tab, competitor
  record table, loss-reason bars, and the "What to change" narrative
  panel whose insights anchor to the pattern cards. Linked from the
  FORGE Brain page and the Platform Intelligence nav.
- `tests/ai/loss-patterns.test.ts` — money parsing, name normalisation,
  clean record, each pattern's trigger and threshold, severity ordering.

### BL-FB-WIN-RECOMPETE — Re-compete radar
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #260)

When a solicitation reappears (NAICS + agency + scope similarity above
threshold), flag the past loss and the lessons learned automatically.
Surfaces in SAM.gov import results and the dashboard "needs attention"
strip. Includes the original outcome, debrief, and winner analysis.

**Delivered:**
- `src/lib/recompete-match.ts` (pure): deterministic scorer. Same
  SAM.gov notice is certain; same solicitation number is 0.95; otherwise
  agency (0.25), NAICS (0.20, family 0.10), issuing-office stem (0.10),
  scope similarity (up to 0.55; cosine over stemmed unigrams + bigrams
  with GovCon boilerplate removed) and an incumbent who is the
  competitor that beat us (0.15). Flags at 0.55, "likely" at 0.75.
  Agency + NAICS alone never flags; that is customer history.
  Thresholds and weights exported.
- `src/lib/recompete-radar.ts` (server-only): loads decided pursuits
  with outcome, debrief, winner analysis and the converted
  solicitation's requirements; matches a solicitation (excluding its
  own and its parent's pursuit), an opportunity, a page of SAM.gov
  results, or the org's open work. Text capped in SQL. Scoped by
  `organizationId`.
- `RecompeteRadarPanel` on the solicitation and opportunity pages:
  outcome chip, signals, awarded-to / value / reasons, lessons learned,
  debrief fixes, why the winner won and what to do before the next bid;
  won priors show what the evaluators credited. Renders nothing when
  clear.
- SAM.gov import results carry a "Recompete · lost to X 2024" chip and a
  "bid before as …" line with the lessons; `ImportableOpportunity`
  gains `recompete`.
- Command Center "Needs attention" strip listing flagged open
  opportunities and fresh solicitations, linking to loss intelligence.
- `tests/ai/recompete-match.test.ts`.

---

### Area 4 — AI health check ("Continuous quality layer")

The on-demand scan shipped in PR #243 is v1. The v2 is **continuous**.

### BL-FB-SCAN-CONTINUOUS — Background health scan on every save
**Priority:** P1  ·  **Effort:** L  ·  **Status:** ✅ shipped (PR #256) — canonical entry under Active priorities

Move the health scan from on-demand to background-on-save. Section
list shows live red/amber/green dots driven by the latest scan.
Debounced so a typo doesn't burn AI quota; aggregates section edits
into a single proposal-level scan every N minutes. Foundation for
all downstream scan enhancements (themes, contradiction, tone).

### BL-FB-SCAN-THEMES — Win-theme consistency check
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #256)

Set 3 win themes upfront on the proposal (e.g. "FedRAMP High depth,"
"lowest-risk transition," "DEI in workforce"). The scan checks every
section reinforces them; flags sections that drift off-theme.
Surfaces theme coverage as a per-section badge.

### BL-FB-SCAN-CONTRADICTION — Cross-volume contradiction detection
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #257)

Detect inconsistencies between volumes — e.g., Technical Volume claims
24/7 operations, Management Volume staffs only business hours.
Cross-volume claim extraction + reconciliation. High-value for
multi-volume responses where different writers own different volumes.

### BL-FB-SCAN-TONE — Reading-level + tone enforcement
**Priority:** P3  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #299) — canonical entry under Active priorities

Flag marketing-speak ("world-class," "best-in-class," "robust",
"leverage"), passive voice over a threshold, and reading-level above
college sophomore (the federal evaluator standard). Per-section
score; click-to-fix surfaces an Improve-mode draft pre-loaded with
the offending phrases.

### BL-FB-SCAN-PAGE-REALTIME — Realtime page-budget warnings
**Priority:** P3  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #299) — canonical entry under Active priorities

Section header shows live page count vs cap as the user types
(4.2 / 3 pages — over by 1.2 pages). Color-coded ring. No interruption
to typing; just constant visibility. Companion to the existing
`tighten` AI mode.

---

### Area 5 — Content generation ("Voice-aware drafting")

### BL-FB-GEN-THEMES — Win themes as first-class draft inputs
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #249) — canonical entry under Active priorities

Promote win themes from a prompt afterthought to a structured input.
Per-proposal theme editor with 1-3 themes; the section draft prompt
weaves them in explicitly. Pairs with BL-FB-SCAN-THEMES so themes
both drive drafts AND are checked post-hoc. Single biggest quality
lever on generated content.

### BL-FB-GEN-VOC — Voice-of-customer paraphrasing
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #297) — canonical entry under Active priorities

Mine the solicitation's own Section L/M language and the agency's
strategic plan / mission statement; paraphrase those phrases back
into the draft when topically relevant. Evaluators respond to
hearing their own words. Per-section toggle.

### BL-FB-GEN-BLOCKS — Reusable content block library
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #296) — canonical entry under Active priorities

Versioned, taggable boilerplate registry: "our cyber capability v3,"
"key personnel intro," "transition risk methodology." Drop into any
section by tag; each block stays version-controlled with a changelog.
Replaces the org-wide "boilerplate.docx" everyone copies from.

### BL-FB-GEN-VOICE — Per-author voice training
**Priority:** P3  ·  **Effort:** L  ·  **Status:** ✅ Slice 3 shipped (PR #327 · Slice 2 PR #312 · Slice 1 PR #308) — canonical entry under Active priorities

The AI learns each writer's voice from accepted past drafts (system
prompt fragments captured per author). Generated content for "Sarah's
sections" matches Sarah's voice; for Mike, matches Mike's. Eliminates
the "this reads like AI" tell.

### BL-FB-GEN-CITE — Citation-required draft mode
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #258)

Every concrete claim in the generated draft must link to a knowledge
entry, past performance row, or named contract. Un-cited claims are
flagged with `[NEEDS CITATION]` brackets the human must resolve.
Prevents AI-fabricated past performance.

**Delivered:**
- `src/lib/brain-retrieval.ts` (server-only) — `searchBrain` extracted
  from Brain Suggest: corpus chunks + curated entries by cosine
  similarity with the Phase 14a outcome boost and the token-overlap
  fallback. `brainSuggestForSectionAction` now calls it; behaviour
  unchanged.
- `src/lib/citations.ts` (pure) — the marker contract: `[Sn]` for a
  supported claim, `[NEEDS CITATION]` for an unsupported one;
  `extractCitationStats` (distinct sources cited, marker count,
  needs-citation count); `DraftSource`; caps (10 sources, 600-char
  excerpts).
- `prepareSectionDraft({ cite: true })` — `gatherDraftSources` composes
  a query from section title/kind, agency, NAICS, opportunity and the
  current body, ranks Brain hits, then appends the org's
  past-performance rows; attaches numbered sources to the snapshot and
  returns them for the UI. Retrieval failure degrades to
  past-performance-only sources.
- `buildSectionDraftPrompt` — "CITATION MODE IS ON" block: what counts
  as a concrete claim, marker placement, never invent a source or a
  marker number, no bibliography; sources listed with label, outcome
  and excerpt; output instruction keeps markers inline. Sources are
  omitted from the JSON snapshot so they print once.
- `/api/ai/draft` and `generateSectionDraftAction` accept `cite`;
  telemetry variant becomes `<mode>+cite`. The route streams a
  `sources` event before the first delta so markers resolve live; the
  `done` payload carries `sources`, `citations` stats and
  `sourcesStubbed`.
- `AiAssistantPanel` — "Cite sources" toggle in the Generate tab; a
  `SourceLegend` under the live preview and the finished draft shows
  each source (linked to its Brain record, outcome label, excerpt),
  highlights the ones cited, and shows an amber "N needs citation"
  badge or an emerald "no unsupported claims" badge.
- `tests/ai/citations.test.ts` — marker parsing and the prompt block.

**Design notes:** markers stay in the inserted text on purpose, like
the existing `[BRACKETS]` placeholders, so a reviewer sees provenance
in the document and the author removes them while editing. Citation
mode streams; it does not use the structured-output path, because the
markers are parseable from plain text and streaming matters more for a
2,000-token draft than a typed envelope. Sources come from what is
already in the Brain — the auto-harvest of won proposals
(BL-FB-X-BRAIN-MINE, PR #250) is what makes the legend fill up over
time.

### BL-FB-GEN-GRAPHICS — Graphics suggestions
**Priority:** P3  ·  **Effort:** L  ·  **Status:** ✅ shipped (PR #304) — canonical entry under Active priorities

Section-aware suggestions: "this Technical Approach section would
benefit from a notional architecture diagram" with a starter SVG or
Mermaid block. Embedded inline. Foundation for richer mid-doc visuals.

---

### Area 6 — Chat ("Multi-modal section co-pilot")

### BL-FB-CHAT-UPLOAD — Mid-chat document upload
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #298) — canonical entry under Active priorities

Drop a sample SOW, capability brief, or prior proposal into the chat;
the AI uses it as a reference for the current message ("model my
Technical Approach on this structure"). Document is scoped to the
conversation, not persisted to the KB unless explicitly saved.

### BL-FB-CHAT-SIDEBYSIDE — Side-by-side draft preview
**Priority:** P2  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #300) — canonical entry under Active priorities

Cursor-style two-pane layout: chat left, live section draft right.
AI-suggested edits stream into the draft in real time; user accepts
or rejects per-paragraph instead of all-or-nothing. Replaces the
current "Apply to section" full-replace flow when the user wants
surgical edits.

### BL-FB-CHAT-SLASH — Slash commands in chat
**Priority:** P3  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #301) — canonical entry under Active priorities

Power-user shortcuts: `/win-theme`, `/shrink-by 30%`, `/add-citation`,
`/check-compliance`, `/voc` (rewrite in voice-of-customer). Each maps
to a structured server action. Faster than typing the full instruction.

### BL-FB-CHAT-VOICE — Voice input
**Priority:** P3  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #303) — canonical entry under Active priorities

Push-to-talk dictation for drive-time / hands-free use. Web Speech API
on supported browsers; Anthropic audio transcription on the others.
Particularly valuable for capture managers driving between customer
meetings.

### BL-FB-CHAT-PERSIST — Persisted history per section
**Priority:** P2  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #258)

Save chat history to a per-section thread; reopen the section and pick
up where you left off. Schema: `section_chat_message` table.
Foundation for BL-FB-CHAT-MULTI (multi-user). Pairs with the existing
proposal comment threads but lives separately so AI-assist
conversations don't clutter human comment streams.

**Delivered:**
- Migration `0075_section_chat_message.sql` — `section_chat_message`
  (org, proposal, section, user, role, content, stubbed, created_at)
  with (section, created_at) and (org, created_at) indexes; cascades
  with the section.
- `src/lib/section-chat.ts` — `findSectionForOrg`,
  `loadSectionChatHistory` (last 40 turns, oldest first, author name
  and `isMine`), `loadSectionChatModelHistory` (last 6 turns as model
  context), `appendSectionChatTurns` (sequential user + assistant
  inserts), `clearSectionChat`. `prepareSectionChat` returns
  `proposalId` for persistence.
- The server owns model history: `/api/ai/chat` and
  `chatWithSectionAction` read the last turns from the thread instead
  of trusting a client-supplied list, and append the exchange after a
  non-empty reply (before `done`, so a reload is consistent). The
  route's body no longer accepts `history`; the action keeps it as an
  ignored optional field for compatibility.
- `getSectionChatHistoryAction` and `clearSectionChatAction` (audited
  as `section_chat.clear` after confirming section ownership).
- `AiAssistantPanel` loads the thread the first time the chat tab is
  shown ("Loading thread…"), labels turns from teammates by name,
  and Clear chat clears the saved thread too.
- `tests/ai/section-chat-persist.test.ts` — ownership check, append +
  display history with attribution, model-history trimming and order,
  tenant and section isolation, clear scope and count.

**Not audited per turn.** Individual messages are conversational
telemetry, same posture as `section_draft_signal`; clearing a thread
is a user action and is audited.

### BL-FB-CHAT-MULTI — Multi-user chat with @mentions
**Priority:** P3  ·  **Effort:** L  ·  **Status:** ✅ Slice 3 shipped (PR #330 · Slice 2 PR #313 · Slice 1 PR #309) — canonical entry under Active priorities

Capture manager + writer + AI in the same thread; `@mention` a team
member to pull them in. Builds on BL-FB-CHAT-PERSIST. Replaces
Slack-side-conversations about specific sections with in-platform
threads tied to the work.

---

### Cross-cutting intelligence multipliers

### BL-FB-X-BRAIN-MINE — Auto-mine past wins into the Brain
**Priority:** P1  ·  **Effort:** L  ·  **Status:** ✅ shipped (PR #250) — canonical entry under Active priorities

Every won proposal you've uploaded gets mined back into the KB as
structured knowledge entries (capability statements, past performance
citations, key personnel bios, win themes that worked). The section
drafter then retrieves from your actual wins, not generic prose. Most
direct path to "less generic content" (the issue #6 we already
addressed) becoming "deeply specific, on-brand content."

### BL-FB-X-PWIN-MODEL — Calibrated PWin model
**Priority:** P2  ·  **Effort:** L  ·  **Status:** ✅ shipped v1 (PR #258; nightly snapshots PR #291; capability factor PR #423). The trained model waits on about 100 decided outcomes per organization

Train a model on your historical outcomes (NAICS × agency × set-aside
× incumbent × company size × proposal stage × time-in-stage) to
produce a calibrated PWin number, not the current guess. Replaces
the manual slider on the opportunity record. Brier-score tracked over
time so the model is honestly graded.

**Delivered (v1):**
- `src/lib/pwin-model.ts` (pure) — additive log-odds scorer. Prior =
  org win rate blended toward a 30% default (weight n/(n+5)), clamped
  5–95%. Factors, each bounded and returned with a label and detail:
  five evaluation dimensions centred at 50/100 (customer relationship
  and competitive posture weighted highest), incumbency (we are the
  incumbent +1.0 / competitor is incumbent −0.8 / incumbent named
  −0.4), crowded field (−0.15 per competitor past two, cap −0.6),
  set-aside eligibility from the org's socio-economic profile (+0.3 /
  −2.0), NAICS in org list (±0.2), agency and NAICS track record vs the
  prior (needs ≥3 decided, caps ±0.8 / ±0.6), proposal readiness (scan
  strong +0.3 / critical −0.4, compliance coverage once ≥5 items).
  Confidence low / medium / high. `fitCalibrationShift` fits one
  per-org log-odds shift by grid search once ≥10 decided outcomes
  exist; `brierScore` grades.
- `src/lib/pwin.ts` (server-only) — `computePwin` gathers features
  (evaluation, competitors, org profile, latest proposal's scan +
  compliance, the org's decided outcomes excluding this opportunity),
  fits calibration on static features only (no history or readiness,
  so the fit cannot see the outcome it is fitted to), scores, and
  reads the grade. `recordPwinOutcome` freezes an `outcome` snapshot;
  `snapshotPwin` freezes an `apply` snapshot; `getPwinTrack` returns
  the Brier score over outcome snapshots.
- Migration `0076_pwin_snapshot.sql` — `pwin_snapshot` (org,
  opportunity, proposal, probability, pwin, manual_pwin, confidence,
  factors, prior, calibration, model_version, trigger, outcome).
- `applyPwinEstimateAction` writes the model value to `opportunity.pWin`
  (the field the pipeline, Command Center and briefs read), snapshots,
  audits `opportunity.pwin.apply`. The manual slider stays editable.
- `saveOutcomeAction` calls `recordPwinOutcome` for won/lost
  (best-effort), so every decision grades the model from now on.
- `PwinPanel` on the opportunity page: headline %, confidence, record
  value and delta, base rate and its source, calibration status, Brier
  grade, and a bar per factor (sign-coloured, relative weight) with its
  detail. "Set PWin to N%" button.
- `tests/ai/pwin-model.test.ts` (pure) and `tests/ai/pwin.test.ts`
  (runtime: default prior, evaluation effect, tenant isolation, outcome
  snapshot → Brier, apply snapshots excluded from the grade).

**What v1 is not:** a trained model. The weights are heuristic and
documented; the calibration shift corrects the org-level bias with one
parameter on purpose, because tens of outcomes cannot support more. The
`outcome` snapshots this ships are the training set a fitted model
needs; revisit when an org has ~100 decided outcomes.

### BL-FB-X-CRM — Customer relationship CRM
**Priority:** P3  ·  **Effort:** L  ·  **Status:** ✅ Slice 4 shipped (PR #328 · Slice 3 PR #314 · Slice 1 PR #307 · Slice 2 PR #311) — canonical entry under Active priorities

Per-agency contact list with last-touch / next-touch fields,
procurement history (joined to USAspending), and a relationship-warmth
score. Pre-RFP intelligence — who do we know at this customer, when
was the last conversation. Lightweight CRM scoped to capture.

### BL-FB-X-COLOR-TEAM — Color-team review workflow
**Priority:** P3  ·  **Effort:** L  ·  **Status:** ✅ Slice 4 shipped (PR #329 · Slices 1–3 PR #305 · PR #306 · PR #316) — canonical entry under Active priorities

Built-in pink / red / gold / green review templates with reviewer
assignments per section, comment consolidation, and reviewer
checklists. Automates the manual "schedule a red team for Friday"
process most contractors run in email + Word.

---

## AI substrate (2026-09-10)

Reassessment after the post-pilot feature wave. FORGE's **data**
architecture is platform-grade: outcome labels propagate onto the
Brain, retrieval boosts won content, the drafter receives winning and
losing patterns plus open compliance gaps, and every draft records how
much of it survived the user's edits. The **AI gateway** beneath it is
still single-shot text completion: JSON recovered by brace-hunting, no
tool use, no streaming, one model for every task, and no per-call
visibility beyond monthly token counters. Each further single-shot
feature compounds that debt. These items harden the substrate first;
the remaining BL-FB-* items resume after.

### BL-AI-TELEMETRY — Per-call AI telemetry
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #257)

Until now the only AI visibility was `tenant_usage_counter` (tokens +
requests per month per tenant). Nothing recorded which feature made a
call, which model answered, how long it took, or whether it failed. That
made model routing, prompt regression checks and per-feature pricing
impossible to reason about.

**Delivered:**
- Migration `0073_ai_call_log.sql` — `ai_call_log` table: org, feature,
  variant, prompt_version, provider, model, requested_model, status
  (`ok` / `error` / `quota_refused`), error, input/output tokens,
  output_chars, max_tokens, latency_ms, stubbed, cache_system,
  has_documents, created_at. Indexes on (org, created_at) and
  (feature, created_at).
- `src/lib/ai-features.ts` — append-only vocabulary of feature keys +
  labels (`AiFeature`). Keys are stored verbatim; never rename a shipped
  key.
- `src/lib/ai-telemetry.ts` (server-only) — `recordAiCall` (best-effort,
  never throws), `getAiFeatureBreakdown(since, organizationId?)`,
  `pruneAiCallLogs`, `aiCallLogRetentionDays`.
- `completeForTenant` now takes `AITenantCompleteOptions` with a
  **required** `feature` and optional `variant` / `promptVersion`. It
  writes one row per outcome: `quota_refused` at the pre-check, `error`
  when the provider throws (then rethrows), `ok` with tokens, model,
  output size and provider round-trip latency.
- All 21 call sites tagged (`section_draft` carries the draft mode as
  variant; `solicitation_extract` carries text / pdf_vision /
  image_vision; the background scan is `proposal_scan_background` so it
  can be compared against on-demand scans).
- `/admin/usage` — new "AI calls by feature" panel (30-day window, all
  tenants): calls, errors + rate, refusals, stub count, tokens in/out,
  avg and max latency, tenants, est. cost. Header meta gains "AI call
  errors (30d)".
- `/api/cron/prune-audit-logs` also prunes `ai_call_log`
  (`AI_CALL_LOG_RETENTION_DAYS`, default 90) in its own try/catch so a
  telemetry prune failure cannot mask the audit prune result.
- `tests/ai/gateway-telemetry.test.ts` — six runtime assertions: ok row
  shape, error row + rethrow, quota_refused without provider call,
  tenant isolation, per-feature aggregation for one tenant, prune window.

**Not in scope (lands with BL-AI-TOOLS):** parse-outcome tracking. Once
structured output is a gateway concern, schema-validation failures become
a gateway status rather than a caller-side regex miss.

### BL-AI-TOOLS — Native tool use + structured output in the gateway
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #257)

Every JSON-returning feature used to ask the model for JSON in prose,
then find the first `{` and last `}` and run `parseAiJson` + zod. The
gateway now turns a zod schema into a single forced tool call, so the
model returns a typed object, and validates it before the caller sees
it. This is also the prerequisite for any agentic loop: a drafter that
can call "search the Brain" mid-generation, or a scan that can pull a
full section when it suspects a contradiction.

**Delivered:**
- `src/lib/ai.ts` — `AIToolSpec` on `AICompleteOptions`; `structured` +
  `stopReason` on `AICompleteResult`. Anthropic sends `tools` +
  `tool_choice: { type: "tool", disable_parallel_tool_use }`; Azure
  OpenAI and vLLM send OpenAI function calling (`VLLM_SUPPORTS_TOOLS=1`
  opts vLLM in — tool support there depends on the served model).
  Request builders and response parsers are exported with a `__` prefix
  so tests pin the wire format without network.
- `zodToToolSchema` (zod 4 `toJSONSchema`, input mode, object root
  enforced), `validateStructured` (tool payload first, JSON-in-text
  fallback), `completeStructuredForTenant<T>` returning
  `{ ...result, data, parseError, viaTool }`. Same quota, telemetry and
  post-record semantics as `completeForTenant`; both share
  `runTenantCompletion` so the parse outcome lands on the same
  `ai_call_log` row as the call.
- Migration `0074_ai_call_log_parse.sql` — `via_tool`, `parse_ok`
  (NULL for free-text and stub), `parse_error`. `/admin/usage` gains
  "Parse fail" and "Via tool" columns.
- `proposalScanSchema` in `ai-prompts.ts` — the health scan (on-demand
  and cron) now validates through the same schema instead of a bare
  `JSON.parse` with manual coercion.
- All 16 JSON-returning call sites migrated: compliance pre-flight and
  auto-map, protest viability, winner analysis, both scan paths, eBuy /
  GSA / solicitation (text, PDF, image) extraction, knowledge classify
  and extract, solicitation review, capability matrix, question
  generator. Each carries a descriptive `toolName`. The local
  `stripCodeFences` helpers and `parseAiJson` imports are gone from
  callers; `parseAiJson` itself stays exported for anything else.
- `tests/ai/gateway-structured.test.ts` — wire-format assertions for
  both provider families, validation precedence and fallback, and
  gateway behaviour through the seam including the telemetry columns.

**Prompt note:** the "Output ONLY a single JSON object" instructions
stay in the system prompts. They are what the text fallback relies on
when a provider cannot or does not call the tool.

### BL-AI-ROUTING — Per-task model routing
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #257)  ·  **Depends on:** BL-AI-TELEMETRY

One default model used to serve classification, OCR, extraction,
drafting and scan alike. Each feature now belongs to a model class and
the gateway requests the class model unless the caller pins one.
`ai_call_log.requested_model` records the routed model and `model`
records what answered, so the before/after is measurable per feature.

**Delivered:**
- `src/lib/ai-routing.ts` (pure, no DB) — `AiModelClass` = fast |
  standard | strong; `AI_FEATURE_MODEL_CLASS: Record<AiFeature, …>` so
  every new feature forces a routing decision at compile time.
  Fast: knowledge_classify, image_ocr, ebuy_extract, gsa_extract.
  Strong: section_draft, proposal_scan(+background), winner_analysis,
  protest_viability. Everything else standard.
- `modelTableFor(provider)` from env. Anthropic: `ANTHROPIC_MODEL_FAST`
  (default claude-haiku-4-5-20251001), `ANTHROPIC_MODEL` (existing
  default), `ANTHROPIC_MODEL_STRONG` (defaults to standard — routing
  never silently raises cost). vLLM: `VLLM_MODEL_FAST` / `VLLM_MODEL` /
  `VLLM_MODEL_STRONG`. Azure is deployment-pinned; Bedrock and stub are
  not routed. `AI_MODEL_ROUTING=off` disables.
- Precedence: caller `model` › tenant override by feature key › tenant
  override by class key › provider table. Tenant overrides live in
  `tenant_subscription.custom_overrides.aiModels` (JSONB, no migration);
  `CurrentTier.overrides.aiModels` plumbs them to the gateway.
- Gateway hook in `runTenantCompletion` runs after the tier lookup and
  before telemetry so `requested_model` reflects the routed choice.
- `/admin/usage` gains a "Model routing" panel: active provider,
  routing on/off, per-class model and the features in each class.
- `tests/ai/gateway-routing.test.ts` — table defaults and env
  overrides per provider, class mapping, tenant precedence, routing
  off, and gateway behaviour through the seam including
  `requested_model`.
- `docs/FAQ.md` env table documents the new variables.

### BL-AI-STREAMING — Streaming draft + chat
**Priority:** P1  ·  **Effort:** M  ·  **Status:** ✅ shipped (PR #257)

Every AI call used to block until the full response arrived; users
watched a spinner for the whole draft. Section drafts and section chat
now stream token-by-token into the AI assist panel, with the same gates,
quota, draft-signal capture and telemetry as before.

**Delivered:**
- Gateway: `onDelta?: (text) => void` on `AICompleteOptions`;
  `streamed?: boolean` on the result. Anthropic streams natively
  (`stream: true`, SSE reducer over `message_start` /
  `content_block_delta` / `message_delta` / `error`, exported as
  `__applyAnthropicStreamEvent` for tests). Providers that do not stream
  return the whole text and the gateway delivers it through the same
  callback once, so callers never branch on provider. Stub streams its
  text as one delta. `onDelta` is ignored when `tool` is set. Quota,
  telemetry and validation run on the aggregate exactly as before.
- `src/lib/sse.ts` (pure): `encodeSseEvent`, `sseHeaders`,
  `createSseParser` (chunk-boundary safe, multi-line data, CRLF),
  `readSseStream` for the browser.
- `src/lib/ai-stream-types.ts` (pure): `DraftStreamEvent`,
  `ChatStreamEvent` wire types + guards shared by routes and panel.
- `src/lib/api-tenant.ts` (server-only): `requireApiTenant` wraps
  `requireCurrentOrg` and converts its `redirect()` into a JSON 401 so
  fetch callers get a usable error. Impersonation handling unchanged.
- `src/lib/section-draft.ts` / `src/lib/section-chat.ts` (server-only):
  the context assembly and prompt building extracted from the actions so
  the streaming routes and the actions share one implementation.
  `generateSectionDraftAction` (still used by A/B) and
  `chatWithSectionAction` now call them; behaviour unchanged except the
  request slot is refunded when preparation fails.
- `POST /api/ai/draft` and `POST /api/ai/chat`: zod-validated body,
  feature + quota gates (402), chat rate limit (429), `text/event-stream`
  of `delta` events then `done` or `error`. Refund on empty / failure.
  `maxDuration` 120 / 60.
- `AiAssistantPanel`: fetch + `readSseStream`; live preview with word
  count and a Stop button for drafts; the assistant bubble fills in as
  chat streams. Non-SSE responses (401 / 402 / 429 / middleware 403 /
  sign-in HTML) surface as readable errors. In-flight streams abort on
  Discard, Close, unmount and re-request.
- `tests/ai/gateway-streaming.test.ts`: SSE parser edge cases, encode →
  read round-trip, Anthropic reducer, gateway onDelta pass-through,
  non-streaming fallback delta, throwing consumer isolation, stub
  streaming.

**Follow-up:** Azure OpenAI and vLLM currently take the one-shot
fallback path. Native OpenAI-style streaming (`stream_options.include_usage`
for token accounting) is a small addition once either provider is in
production use.

### BL-AI-SCAN-FULLTEXT — Full-text health scan
**Priority:** P1  ·  **Effort:** S  ·  **Status:** ✅ shipped (PR #257)

The scan read a 500-character excerpt per section, so win-theme
coverage and contradiction detection (BL-FB-SCAN-THEMES /
-CONTRADICTION) could only see section openings. The two `SCAN_SYSTEM`
copies had also already drifted. Both scan paths now send full section
bodies under a shared budget through one builder.

**Delivered:**
- `src/lib/proposal-scan-input.ts` (pure) — single source of truth for
  `SCAN_SYSTEM`, `SCAN_MAX_TOKENS`, `SCAN_TEMPERATURE`, the section
  block format and `buildScanUserPrompt`. The action and the cron
  import it; their local prompt copies and excerpt builders are gone.
- Budget: `DEFAULT_SCAN_BUDGET` = 10k chars per section, 80k total
  (~20k tokens of body), 1.5k floor. Every section gets its full body up
  to the cap; when the sum exceeds the total, allowances scale
  proportionally to length but never below the floor, so a long
  Technical Volume cannot starve a short Pricing narrative. If floors
  alone exceed the budget the floor halves down to 250. Cuts land on a
  word boundary and end with
  `[… truncated: showing X of Y characters]` so the model knows it is
  reading a prefix. `allocateScanAllowances` is exported for tests.
- Prompt: sections arrive as `=== SECTION id=… | title | kind | status
  | words | FLAG ===` blocks with the body inside and a coverage note
  stating how many were truncated. `SCAN_SYSTEM` describes the block
  format, tells the model not to infer past a cut, asks theme coverage
  to judge the whole body, and widens the contradiction rule to concrete
  claims across ALL bodies (staffing and hours, dates, quantities,
  locations, tools, roles, past-performance facts) with quoted claims.
- Telemetry: both scan features set `variant` to `full` or `truncated`,
  so `/admin/usage` can show how often a proposal outgrows the budget.
- `tests/ai/scan-input.test.ts` — flags, allowance arithmetic (under
  budget, proportional scaling with floor, floor halving, empty
  sections), block format and truncation marker, bodyDoc precedence,
  prompt layout, system-prompt contract.

**Cost note:** a four-section proposal previously sent at most 2k
characters of body; it can now send up to 40k. That is the point, and
the scan already sits in the `strong` routing class. Watch
`proposal_scan_background` tokens on `/admin/usage`; lower
`DEFAULT_SCAN_BUDGET` or the cron batch size if it runs hot.

---

## Effort summary

> **History (as planned 2026-05-04).** All 23 original items have shipped
> (PR #102 to #334), except BL-9 Slice 2c (operator deploy) and Slice 6
> (gated); BL-21 is continuous. For the current state see "State of the
> backlog" at the top.

| Category | Items | Total effort |
|---|---|---|
| Cleanup / debt | BL-1, BL-2 (shipped) | ~1 day |
| Capture & pursuit | BL-3, BL-4, BL-5, BL-6, BL-7 | ~10 days |
| Proposal operations | BL-8, BL-9 (XL), BL-23 | 4-6 weeks + 1.5 weeks |
| Platform intelligence | BL-10, BL-11 | ~2 weeks |
| Operations Management | BL-12, BL-13, BL-14 | ~2.5 weeks |
| Platform Administration | BL-15, BL-16, BL-17, BL-18 | ~5 weeks |
| UX | BL-22 (shipped) | ~2 days |
| Foundation | BL-19, BL-20, BL-21 | ~2 days + ongoing |
| **Total** | **23 backlog items** | **~12–14 weeks** |

## Recommended execution order

> **History (as planned 2026-05-04).** Items 1 to 20 below have shipped;
> of BL-9 only Slices 2c and 6 remain. What comes next is under "Next"
> in "State of the backlog" at the top.

Strict P0 / P1 / P2 ordering, with parallelism where dependencies allow:

1. ~~**BL-1, BL-2**~~ — placeholder debt closed (PR #102)
2. ~~**BL-22**~~ — nav v2 visual refresh (PR #103)
3. **BL-3** — small, ships visible polish (stage widgets)
4. **BL-7** — tied to BL-3; wire the same widgets to Command Center
5. **BL-4** — pipeline funnel (visible win)
6. **BL-5** — GSA paste (mirrors existing eBuy paste; well-trodden)
7. **BL-6** — Add Source extensibility
8. **BL-23** — AI document review + Capability Matrix + Question Generator
   *(could move earlier — high user value; depends partly on BL-10 for capability join data)*
9. **BL-12** — Tenant Audit Log (P0; foundation for BL-15, BL-18, BL-20)
10. **BL-19** — isolation test suite (P0; can ship in parallel with BL-12)
11. **BL-13** — Notifications rules engine
12. **BL-14** — Settings route split
13. **BL-8** — In-flight/New menu finalization
14. **BL-10** — Knowledge ingestion improvements (unblocks BL-23 capability matrix data quality)
15. **BL-15** — Tenant Administration
16. **BL-16** — Platform Configuration / tier model
17. **BL-17** — Subscriptions module
18. **BL-18** — Platform Audit Log
19. **BL-20** — Auth decision logging
20. **BL-11** — Brain self-improvement loop
21. **BL-9 (XL)** — Word-level collab editor (the big one)
22. **BL-21** — Help content refresh (continuous)

This document is the single source of truth for backlog items.
Update it in the same PR that ships an item — mark status, link the
PR number, note any scope changes, and update "State of the backlog"
at the top. Never write "this PR" in a status.
