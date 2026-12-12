# BL-COMPLIANCE-OPP — a compliance matrix on the opportunity: design for review

**Status:** written 2026-12-02; **updated 2026-12-11 (session FORGE
AXI 81) to the owner's answers**: one AI run fills the capability
matrix and the compliance matrix together, with suggested answers for
both (§2.2, §4), and questions 3 to 6 are answered (§5). **PR a is
split in two: a1 (the table, migration 0230, and the joint Build; no
screen) and a2 (the Compliance tab) are built, session FORGE AXI 82;
b and c are left.** Two
things differ from this text as built: the two `proposal_submission`
columns ship with PR c, not in 0230; and a rebuild reads every part
again (it does not read only the parts that failed), as the capability
Build always has. One question is still open (§5, the name of the proposal's
existing Compliance screen); it holds up only the last PR.
**Asked (owner, 2026-12-02):** the words and answers are in the backlog
entry BL-COMPLIANCE-OPP. In short: a compliance matrix is "what is
required for submission to be accepted, and what the different
attachments, documents, etc. are that are required"; it is separate
from the capability matrix; both, when completed, move the opportunity
to Decide; it "reappears again before submission at red review" with
Met / Not Met and no N/A; Not Met "should raise a red flag
immediately"; a noncompliant submission needs the submitter's
reasoning.

## 1. What ForgeAXI already has

| Piece | Where | What it is |
|---|---|---|
| "Compliance" on a **proposal** | table `compliance_item`, `proposals/[id]/compliance/`, seeded by `compliance-seed.ts` (no AI) from every extracted requirement, up to 400 rows | A **crosswalk**: each requirement of the solicitation (Sections L, M, C, FAR clauses) mapped to the proposal section that answers it, with status Not addressed / Partial / Complete / N/A, an owner, evidence, AI auto-map and preflight. It exists only after the decision, because it needs a proposal |
| The export gate | `compliance-gate.ts` | Refuses the PDF/DOCX while a crosswalk row is Not addressed or Partial, or a `[NEEDS CITATION]` marker remains; an admin or the proposal manager can override with a reason |
| The sign-off gate | `deliver-logic.ts` `signoffGate`, `deliver-store.ts` | Before Submit: five colour reviews signed off, the White Gloves submission-pack tick, and a clean export gate. A submission with a blocker needs a reason (10+ characters) from an admin or the proposal manager, kept in `proposal_submission.override_reason` |
| Red review | `proposal_review` (colour `red`), checklist line "Compliance matrix shows no open gaps" (`review-workflow-logic.ts`) | A tick box. The review screens show no compliance status |
| Submission instructions, already extracted | `solicitation.lm_structure.sectionL`: `volumes` (name, page limit, contents), `formatRules`, `submission` rules, each with the quoted sentence; requirements whose reference or wording puts them in Section L (`categoryFromRef`) | Extracted when a solicitation is analysed (that AI request is already spent). Deliver shows the submission rules beside the Send form. Nothing lists required attachments, forms or certifications as items to tick |
| The steps before a decision | `opportunity-decision.ts`: `decisionGaps`, `matrixComplete`; `lifecycle.ts` Evaluate/Decide split | Analysis run, capability matrix built, every capability row answered |

**The overlap, plainly.** The existing proposal screen and the matrix
the owner asked for answer two different questions. The existing one
asks "where in our proposal is each requirement answered?". The new one
asks "will the submission be accepted: is every required document,
attachment, form, format rule and submission rule met?". Both are
called "compliance" today in the product or in the request, and that
must not stay so (§2.5).

## 2. The design

### 2.1 One matrix per opportunity, used twice

A new table, `opportunity_compliance_matrix`, one row per opportunity
(the same shape as `opportunity_capability_matrix`): `organization_id`,
`opportunity_id` (unique), `parse_version` (which reading of the
solicitation the rows came from, as on the capability matrix), `items`
(jsonb), `answers` (jsonb, the pre-decision answer per item),
`suggestions` (jsonb, ForgeAXI's suggested answer per item; never
counted until a person confirms it), `final_answers` (jsonb, the
red-review answer per item, with who and when), `row_comments`,
`built_by`, `built_at`.

An item is: text, kind (**document or attachment**, **form or
certification**, **volume and page limit**, **format rule**,
**submission rule**, **eligibility**), the section reference(s), the
quoted sentence from the solicitation, and whether a person added it.

The same rows are answered at two moments. It is one matrix, not two,
and red review does not get a third:

| Moment | Answers | Where |
|---|---|---|
| Before the decision (Evaluate) | **Can meet / Cannot meet / N/A**, with a note | A **Compliance** tab on the opportunity, beside Capability |
| Red review, before submission | **Met / Not met** (no N/A), with a note | The same tab, a second answer column that opens when the proposal reaches red team; a panel on the red review screen and the Deliver sign-off link to it |

An item answered N/A before the decision starts red review with **no**
final answer: the reviewer confirms it as Met (nothing was required) or
marks it Not met. Nothing is carried over silently.

### 2.2 Building it: one AI run for both matrices

**Decided (owner, 2026-12-02): "I need separate screens, but AI runs
once and populates both", and "AI runs and populates both the
Capability and Compliance Matrix."** So there is one Build, not two.

**How one run fills both.** Today **Build** on the Capability tab
starts one background job. It reads the solicitation's extracted
requirements in parts of 40, one AI request a part, and each request
returns capability rows. After this change the **same request returns
two lists from the same statements**: the capability rows, and the
compliance items (what the submission must contain or obey to be
accepted: a document, a form, a certification, a volume and its page
limit, a format rule, a submission rule, an eligibility condition),
each with its section and the sentence it was read from. The Build
button sits on both tabs and does the same thing from either; the
nightly prepare step that builds a capability matrix by itself builds
both.

- **AI requests: the same as today.** One per 40 requirements, plus
  one for suggested answers. The compliance matrix adds **no** request
  to a Build. (Not measured on a real solicitation: a response now
  carries two lists, so if it is cut short the part size is lowered,
  which raises the count. PR a reports what the test fixtures show.)
- **Every requirement lands once.** Today a requirement that asks
  nothing of the bidder's capability ("a form to sign, a page limit, a
  due date") is folded into one capability row such as "Proposal
  submitted in the required format". Those now become compliance
  items, each on its own row, and that catch-all row leaves the
  capability matrix. A requirement is cited by exactly one capability
  row or one compliance item; the check that lists requirements no row
  covers counts both lists.
- **What needs no AI is added without it.** The volumes, page limits,
  format rules and submission rules already extracted when the
  solicitation was analysed (`lm_structure.sectionL`) become items
  directly and are given to the model as "already listed", so it does
  not repeat them. A few standing rows that apply to every bid are
  added and labelled "standing: not from the document" (submitted by
  the due date and time; SAM.gov registration active; set-aside
  eligibility where the opportunity has a set-aside).
- **The answers, suggested in the same run.** The one request that
  today suggests capability answers also receives the compliance items
  and suggests **Can meet / Cannot meet / N/A** with a one-line reason
  where the company model, the knowledge base or an earlier answer
  supports it, and suggests nothing where they do not (most forms and
  format rules: a person answers those). As on the Capability tab, a
  suggestion sits beside the row until a person confirms, changes or
  dismisses it; only confirmed answers count toward Decide.
- **By hand.** People add, edit and delete rows, and comment on them,
  as on the Capability tab.
- **Rebuild** (after an amendment, or pressed again) keeps the answers
  on rows whose text is unchanged, on both matrices, as the capability
  matrix does today.
- **A part that fails** leaves both tabs saying "N of M parts read";
  Build again reads the missing parts into both. Requests that failed
  are refunded, as today.
- **Opportunities whose capability matrix was built before this
  ships** have no compliance matrix. Build on the Compliance tab runs
  the joint Build again: it spends the same requests a capability
  rebuild does, and capability answers are kept as on any rebuild.

### 2.3 Joining the Decide check

- `matrixComplete` becomes "the capability matrix is complete **and**
  the compliance matrix is built with every item answered". An
  opportunity is listed under Decide only then.
- `decisionGaps` gains two lines ("The compliance matrix has not been
  built", "N of M compliance items have no answer"). A decision with
  either open needs the same 20-character justification as today, kept
  the same way (`bypassed_steps`).
- The Decision panel shows, in red, "N compliance items cannot be met"
  with the items. It does not block: it informs a No-Go.
- Evaluate gains a **Compliance Matrix** button on each row and a
  **Needs compliance** filter.

**What changes for existing opportunities:** every opportunity now
listed under Decide moves back to Evaluate until its compliance matrix
is built and answered, and a decision on it asks for a justification
until then.

### 2.4 Not met: the red flag, and submitting noncompliant

When a final answer is saved as **Not met**:

1. A red banner on every tab of the opportunity and on the proposal:
   "Noncompliant: N items not met", linking to the items.
2. A red "Noncompliant" pill on the opportunity's row in Pipeline
   (Develop, Deliver) and a line in Command Center → Needs attention.
3. A notification to the proposal manager and the capture manager
   (in-app at once; email follows the company's notification rules).
4. A note on the Activity tab and an Audit Log entry, naming the item
   and who marked it.

The flag clears only when the item is changed to Met (remediated),
which is also noted and audited.

**At Submit** (the Deliver tab): the sign-off gate gains one blocker,
"Compliance: N items not met, M not answered". While it stands, Submit
requires a **reason for submitting noncompliant**, 20+ characters, in a
pop-up that lists the items. It is kept on the submission record (new
columns `proposal_submission.noncompliance_reason` and
`noncompliant_items`), in the Activity note and in the Audit Log. This
is separate from the existing general override reason, and the same
people may give it (admin, proposal manager). The server refuses a
noncompliant submission without it.

### 2.5 The existing proposal "Compliance" screen (recommended: keep, rename)

Three choices:

| Choice | What happens | What a user of the old screen loses |
|---|---|---|
| **Keep and rename (recommended)** | The proposal tab becomes **Requirements crosswalk** (its PDF is already called the crosswalk). Its rows, owners, evidence, AI auto-map, preflight and the export gate stay as they are. "Compliance matrix" then means one thing: the opportunity's | Only the name. The red checklist line "Compliance matrix shows no open gaps" is reworded to point at the new matrix; the export gate message says "crosswalk rows" |
| Replace | The old screen is retired; the new matrix takes its place | The requirement-to-section mapping, owners, evidence, auto-map, preflight, the crosswalk PDF and the export gate, all in use by drafting and review AI today. Not recommended |
| Carry forward | The opportunity's items are copied into `compliance_item` when a proposal is created | Nothing at first, but the same item then lives in two places with two sets of statuses, which is the duplication the owner has asked not to have. Not recommended |

### 2.6 Migration

One migration (0230 at the time of this update, or the next free
number): `create table if not exists
opportunity_compliance_matrix`, and `alter table proposal_submission
add column if not exists` for the two columns. Additive and
idempotent: it changes and deletes nothing, and running it twice is
harmless. That matters because previews very likely use the production
database, so the migration can reach production before the merge.

## 3. Phases, one PR each

| PR | What a user gets |
|---|---|
| a | The joint Build (one run fills both matrices and suggests answers for both, §2.2); the Compliance tab beside Capability: rows, Can meet / Cannot meet / N/A, suggestions to confirm, add, edit, delete, comments (§2.1); the migration; manuals and the platform map. Nothing about Decide changes yet |
| b | Decide (§2.3): the two matrices together gate Decide; the gaps and the justification; the red "cannot be met" line on the Decision panel (it does not block); the **Compliance Matrix** button and **Needs compliance** filter on Evaluate; opportunities already at Decide go back to Evaluate until their compliance matrix is answered (owner's answer 3) |
| c | Red review (§2.4): Met / Not met from the red team stage (answer 6), the red flag in all four places, the sign-off blocker, and the reason for submitting noncompliant, asked in a pop-up and audited with the items it covered (admins and proposal managers, answer 5); Excel export of the matrix; the rename of the proposal's existing screen (§2.5) once the owner has named it |

## 4. Cost and risk

- **AI:** a Build spends what a capability Build spends today (one
  request per 40 requirements, plus one for suggestions), counted
  against the plan's monthly AI requests; the compliance matrix adds
  none. Not measured on a real solicitation (§2.2).
- **Paid services:** no SAM.gov, Stripe or storage use. One small table
  in the database.
- **Risk:** the model may miss a required attachment or form, or class
  a capability as a compliance item or the reverse. Rows can be added
  and deleted by hand; the tab says it lists what ForgeAXI found, not
  everything the solicitation requires; the requirements no row covers
  are listed, as on the Capability tab.
- **A visible change to the capability matrix:** rows such as "Proposal
  submitted in the required format" stop appearing there on the next
  Build; their requirements are on the Compliance tab.
- **Not testable in a session:** behaviour on a real solicitation with
  the real model (the session's AI is a stub).

## 5. The owner's answers, and the one question left

| # | Question | Answer |
|---|---|---|
| 1 | Build without AI, or with it? | **With AI, run once for both matrices** (owner, 2026-12-02: "2-B", then "I need separate screens, but AI runs once and populates both", then, to session 33, "AI runs and populates both the Capability and Compliance Matrix"). §2.2 |
| 2 | The proposal's existing Compliance screen: keep, replace or carry forward? | **Keep, as a separate screen** (the same answers). **Its name is still open**: two screens called "Compliance" is the confusion §1 describes. Recommended: **Requirements crosswalk** (its PDF already uses the word). Needed only for PR c |
| 3 | Opportunities already at Decide | **Go back to Evaluate** until their compliance matrix is done (owner, 2026-12-11, "Accept all four") |
| 4 | "Cannot meet" before the decision | **A red line on the Decision panel that does not block** (same answer) |
| 5 | Who may submit noncompliant with a reason | **Admins and proposal managers** (same answer) |
| 6 | When red review answers open | **At the red team stage** (same answer) |
