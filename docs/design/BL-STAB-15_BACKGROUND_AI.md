# BL-STAB-15 — AI work runs in the background

**Status:** design for the owner's approval (2026-12-03). Decisions A to
D answered by the owner on 2026-12-03 (§8); no code until the design
itself is approved.

## 1. What the owner asked

> "when I am on the capability page or any other page running any of
> those analysis or questionnaire tools, I cannot navigate off the page.
> I can click on any other link, but the page doesn't change. Things
> should be able to run in the background while I am doing other things,
> and a banner should pop up like a ribbon on top of the page when they
> are completed." (owner, 2026-12-01)

## 2. Why the page is held today

Read from the code, not measured. Each of these buttons calls a server
action and waits for it inside a React transition. The Next.js App
Router keeps server actions and navigations in one queue: a click on a
link is queued behind the action that is running, so it waits for the AI
to answer (up to a minute or more). Nothing is wrong with the link; the
router is waiting its turn.

Two consequences shape the design:

- **Any** server action that waits on AI holds the page, however it is
  written. The fix is to make the action return at once and do the AI
  work after the response.
- **Polling with a server action holds the page too**, for the length of
  each poll. Status checks must therefore be plain reads (a `GET` route
  handler), never server actions. (The auto-draft dialog polls with a
  server action today; its polls are short, but part 1 moves it to the
  same read.)

## 3. What FORGE already has

| Piece | Where | What it does | Used here for |
|---|---|---|---|
| `runInBackground` | `src/lib/background.ts` | Runs work after the response; on Vercel hands it to `waitUntil` so the instance stays alive until it settles (up to the route's `maxDuration`) | Starting every job at once, in the request that asked for it |
| `background_job` table + `runDurable` | `src/lib/jobs.ts`, `src/db/schema.ts` | One row per job: `queued` → `running` → `done`/`failed`, attempts, error, `requested_by_user_id`; one open job per (organization, kind, record) by a unique index | The record of every AI job, its status and its double-start guard |
| Jobs cron | `/api/cron/jobs`, every 15 minutes | Re-queues or fails rows stuck in `running`; runs due `queued` rows | Sweeping AI jobs that died (a deploy, a timeout): marks them failed and refunds |
| Auto-draft and research jobs | `src/lib/auto-draft-job.ts`, `src/lib/research-job.ts` | Already person-started AI work done as `background_job` rows, polled by the dialog | The pattern this design generalises |
| AI limits | `refuseIfOverCap`, `enforceQuota` / `refundQuota` (`src/lib/ai.ts`, `src/lib/subscription-gates.ts`) | Refuse over a monthly limit; refund a request whose call failed | Checked **at the click**, so a refusal still shows at once (BL-AI-COST part 2b) |
| Inbox | `notifications` table, bell in the header | In-app notifications | "Your analysis is ready" for a person who has left |

The jobs cron alone is too slow to start work a person is waiting for
(up to 15 minutes); it is only the safety net. Every job starts in the
request that asks for it.

## 4. The design

### 4.1 One shape for every long button

1. **Click.** The server action checks sign-in, organization, role and
   the AI limits exactly as today (a refusal still shows at once, in the
   same words). It then writes a `background_job` row (`kind` names the
   feature, `resource_id` the opportunity / proposal / record,
   `requested_by_user_id` the person, `payload` the inputs) and starts it
   with `runInBackground`. It returns `{ jobId }` in well under a second.
   The page is free again.
2. **Already running.** If the record already has an open job of that
   kind (the unique index refuses a second row), the action returns the
   open job instead of starting another: no double start, no double AI
   spend. The button says "Already running — started by Name at 2:14".
3. **Work.** The handler does exactly what the action does today (same
   prompts, same writes, same audit entries), then marks the row `done`
   with a short `result` (what to say and where to link) or `failed` with
   the reason in plain words. A failure refunds its AI request as today.
4. **Status.** The button reads its record's latest job when the page
   loads, so it shows "Running…" on return, after a reload and on any
   other tab or computer. While a job runs, the button area polls one
   `GET` endpoint every 4 seconds and refreshes the page when the job
   settles.
5. **Ribbon.** A small client component in the app shell knows the
   person's open jobs (the layout passes them in; a started job adds
   itself). While at least one is open it polls the same `GET` endpoint.
   When one finishes it shows a ribbon at the top of whatever page the
   person is on: "Analysis of *Navy logistics support* is ready —
   **View**" (green), or "Capability matrix for *…* didn't finish: the
   AI service timed out. **Try again**" (red). It stays until dismissed
   or followed; dismissing marks the job seen so it is not shown again
   on another tab. With nothing open it does not poll at all.
6. **Away.** When a job finishes the person also gets an inbox
   notification with the same words and link (§8, decision A), so a
   person who closed the tab finds it in the bell.

### 4.2 What changes in the data

One migration:

- New `background_job_kind` values, one per feature moved (listed per
  part in §6).
- Two columns on `background_job`: `result jsonb` (the ribbon's words and
  link; never AI text itself) and `seen_at timestamptz` (when the
  starter dismissed or followed the ribbon).

No new table. Every read and write carries `organization_id`; the
status endpoint returns only the signed-in person's jobs in their
current organization, plus the latest job for a record the page names
(checked against the organization).

### 4.3 When a job dies part way

A deploy, a crash or the function's time limit can stop a job. The jobs
cron already finds rows stuck in `running`. For AI jobs:

- The stuck window is **6 minutes** (the longest function limit is 5),
  not the 15 used for parsing, so the person learns soon.
- **It runs once more automatically** (decision B, owner 2026-12-03).
  The cron re-queues it and starts it on its next run (within 15
  minutes); the button keeps showing "Running…". The retry is a new AI
  request, counted against the monthly limits like any other, and is
  refused, not run, if the person or company is over a limit by then.
- If the second run also fails, the job is marked failed with "This
  didn't finish — please try again", its request is refunded, and the
  ribbon and inbox say so. Never more than two runs per click.

### 4.4 Who sees a running job

Everyone who opens the record sees that a job is running and who started
it, and cannot start a second (decision C). Only the person who started
it gets the ribbon and the inbox notification.

### 4.5 What stays as it is

- Buttons that answer in a few seconds stay ordinary actions; only work
  that can take longer than about 10 seconds becomes a job (§5 says which).
- The section editor's streaming draft, its chat and dictation are
  already route handlers (`/api/ai/*`), not server actions, and do not
  hold the page; they stay.
- The prompts, the results stored, the audit entries and the AI limits
  do not change.

## 5. The long buttons

Read from the code on 2026-12-03 (not timed in a browser). **77
buttons** wait on a long call while the page is held: 42 on AI, the rest
on SAM.gov, USAspending, embeddings, PDF conversion or text extraction.
Already in the background, and unchanged: uploads and their parsing,
"Draft N sections" with its research step, the AI pre-review when a
review starts, the stale-proposal scan, the compliance auto-map after a
proposal is created, the win harvest, the SAM.gov notice files, the
inbound and correspondence email reads, and the nightly Scout triage.

The 77 fall into three groups, each handled differently.

**Group 1 — becomes a job (§4.1), with the ribbon.** The result is
stored, so it is worth telling the person when it is ready wherever they
are.

| Area | Buttons |
|---|---|
| Evaluate | Analysis "Run the analysis"; opportunity brief "Generate brief"; Docs & AI "Initiate review" and the solicitation's "Run the review"; "Generate questionnaire" (both screens); capability matrix "Build" and "Suggest answers" |
| Plan and partners | Charter "Draft with ForgeAXI"; partners "Rate the N partners" |
| Develop | "Create a Draft" / "Create proposal" (the Section L outline); "Build outline"; "Scan now"; "Mine into Brain"; review "Summarise this round"; PDF and crosswalk export ("Your PDF is ready — Download") |
| Compliance | "Run pre-flight"; "Auto-map N unmapped" |
| Measure | "Run protest check"; "Run AI competitor analysis"; "Draft lessons"; the lessons drafted quietly when an outcome or debrief is saved (moved to the background, no ribbon) |
| Intelligence | Pipeline brief; loss patterns "Explain patterns" |
| Scout | "Search" and "Search every open notice" (up to 25 AI calls in a row); Getting started's "Save" with the Scout ticked; "Read the bids" again |
| Knowledge base | "Run extraction"; "Embed for search"; "Approve all N"; "Reclassify" (up to 50 AI calls); both "Embed missing" |
| Settings and admin | "Build the model" (company model); "Run eval"; gold set "Draft annotations" and "Run accuracy check"; "Run due jobs now" |

**Group 2 — the answer is shown in place, not stored.** Searches,
suggestions and one-off extractions the person reads on the spot. They
do not need a job or a ribbon: they move from a server action to a
plain request (a route handler), which does not hold the page. If the
person leaves, the answer is simply not shown, as with any search. This
covers partner "Rank the best 10" and "Search only", "A/B Compare",
"Suggest graphics", the Brain "Suggest", "Ask the Brain" in the command
palette, eBuy and GSA "Extract with AI", the SAM.gov import "Search" and
"Check 10 more", the awards and USAspending searches, the knowledge-base
semantic search, "Search SAM.gov" for companies, the retrieval check and
"Propose a starting setup".

**Group 3 — stays as it is.** A single lookup of a few seconds (one
SAM.gov record, one embedding when a knowledge entry is saved, a key
test) or an admin-only tool: "Check SAM.gov now", "Sync from SAM.gov",
"Pull from SAM.gov", "Add" and "Import" a company, "Test and save",
knowledge entry create and save, single candidate "Approve", and the
SBA 8(a), SAM notice load and spot-check, and gold-set "Add" admin tools.
Part 6 measures these on production; any that takes more than about 10
seconds moves to group 2.

## 6. Parts (one PR each, each under 1,500 lines, manuals in the same PR)

1. **Part 1 — the machinery and the two screens the owner hit.** The
   migration, the job runner for AI kinds, the status endpoint, the
   ribbon and inbox notification, the shared "running" button state, and
   the first two features moved: **Analyze** on an opportunity and the
   capability matrix's **Build**. Tests: a click returns before the AI
   answers; a second click attaches to the running job; a refused limit
   still shows at once; a failed job refunds; a stuck job is failed and
   refunded by the cron; the status endpoint never returns another
   organization's or another person's job.
2. **Part 2** — the rest of Evaluate, Plan and partners, and
   Intelligence (group 1), and group 2's partner, palette and
   Develop-panel buttons.
3. **Part 3** — Develop, Compliance and Measure (group 1).
4. **Part 4** — the Scout and Getting started (group 1), and group 2's
   import and extraction buttons.
5. **Part 5** — knowledge base, settings and admin (group 1), and the
   rest of group 2.
6. **Part 6** — BL-STAB-15 complete: group 3 timed on production; a test
   that fails if a server action called from a button awaits an AI call
   (a new one must be a job or a plain request); both manuals.

## 7. Cost

- **No new outside service** and no new paid product.
- **AI spend:** unchanged. The same calls, once each. Decision B (retry once)
  adds at most one more AI request for a job that dies part way, which
  is rare (a deploy or a crash mid-run); a job that fails with an
  error the AI service returned is retried the same way.
- **Hosting:** the same function time as today (the work moves from
  "while you wait" to "after the reply", in the same function). Polling
  adds one small indexed database read every 4 seconds per person, only
  while that person has a job running.

## 8. Decisions for the owner

Answered by the owner on 2026-12-03:

- **A — ribbon and an inbox notification** (no email).
- **B — run it once more automatically** (not the recommended choice;
  §4.3 and §7 updated).
- **C — everyone on the record sees it and who started it; only the
  starter gets the ribbon.**
- **D — Analyze and the capability matrix first, then the rest in
  batches.**

The choices as they were put:

- **A. Where the "done" message appears.** Ribbon only; **ribbon and an
  inbox notification (recommended)**; or ribbon, inbox and an email.
- **B. When a job dies part way.** **Tell the person and let them press
  again (recommended)**, or run it once more automatically.
- **C. Who sees a running job.** **Everyone on the record sees it and who
  started it; only the starter gets the ribbon (recommended)**, or only
  the starter sees it at all (a colleague could then start a second run).
- **D. Order.** **Analyze and the capability matrix first, then the rest
  in batches (recommended)**, or every screen in one go (several PRs
  before anything is better).
