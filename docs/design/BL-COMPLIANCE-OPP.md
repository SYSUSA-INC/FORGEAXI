# BL-COMPLIANCE-OPP — a compliance matrix on the opportunity: design for review

**Status:** written 2026-12-02 for the owner's approval. **No code
exists.** The questions in §5 are the owner's; each has a recommended
answer.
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
`opportunity_id` (unique), `items` (jsonb), `answers` (jsonb, the
pre-decision answer per item), `final_answers` (jsonb, the red-review
answer per item, with who and when), `row_comments`, `built_by`,
`built_at`.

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

### 2.2 Building it, and what a build costs

**Build** makes the rows from what ForgeAXI has already extracted, with
**no AI request**: one row per Section L volume (with its page limit),
per format rule, per submission rule, and per extracted requirement
classed as Section L, de-duplicated; plus a few standing rows that
apply to every bid and are labelled "standing: not from the document"
(submitted by the due date and time; SAM.gov registration active;
set-aside eligibility where the opportunity has a set-aside). People
add, edit and delete rows by hand, as on the Capability tab. **Rebuild**
after an amendment keeps answers on rows whose text is unchanged.

What this does **not** promise: the existing extraction was not written
to list every required attachment, form and certification, and no
session has measured how many it catches on a real solicitation. See
question 1 in §5 for the paid alternative.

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

One migration (0185, after 0184): `create table if not exists
opportunity_compliance_matrix`, and `alter table proposal_submission
add column if not exists` for the two columns. Additive and
idempotent: it changes and deletes nothing, and running it twice is
harmless. That matters because previews very likely use the production
database, so the migration can reach production before the merge.

## 3. Phases, one PR each

| PR | What a user gets |
|---|---|
| a | The Compliance tab: Build (no AI), rows, Can meet / Cannot meet / N/A, add, edit, delete, comments; the Decide check and the Evaluate button and filter (§2.1 to §2.3); migration 0185; manual |
| b | Red review: Met / Not met, the red flag in all four places, the sign-off blocker and the noncompliant-submission reason (§2.4) |
| c | The rename of the proposal tab and the reworded checklist and gate messages (§2.5), if approved; Excel export of the matrix |

## 4. Cost and risk

- **AI:** none, as recommended. Build reads data already extracted.
- **Paid services:** no SAM.gov, Stripe or storage use. One small table
  in the database.
- **Risk:** the Build may miss required attachments or forms that the
  existing extraction did not capture (§2.2); rows can be added by
  hand, and the tab will say that it lists what ForgeAXI found, not
  everything the solicitation requires.
- **Not testable in a session:** behaviour on a real solicitation, and
  anything behind sign-in in a browser, unless the owner tries a
  preview.

## 5a. The owner's answers so far (2026-12-02)

- **Later the same day (to session 33): "AI runs and populates both
  the Capability and Compliance Matrix."** So "both" is reading 2
  below: one AI run builds the opportunity's capability matrix and its
  compliance matrix together. §2.2 and §4 are to be rewritten to that
  before any code.

- To question 1 and 2 together: "2-B", then "I need separate screens,
  but AI runs once and populates both."
- **Taken as decided:** the screens stay **separate** (nothing is
  removed or merged), and the build **uses AI, run once** (not the free
  build §2.2 recommends; §2.2 and §4 change accordingly before any
  code: a Build spends AI requests from the plan, about one per 40
  source statements, not measured on a real solicitation).
- **Not yet clear, asked the same day:** which two screens "both"
  means. Reading 1: the opportunity's compliance matrix and the
  proposal's existing Compliance screen, so the proposal's screen is
  filled from the same AI run when the proposal is created, with no
  second run. Reading 2: the capability matrix and the compliance
  matrix, so one Build on an opportunity fills the two matrices. Also
  open: whether two screens keep the one name "Compliance".

## 5. Questions for the owner

1. **Build without AI (recommended), or with it?** Without: free,
   instant, from what is already extracted, and may miss attachments
   and forms. With: an AI request reads the submission instructions
   again and lists the required documents, forms and certifications,
   counted against the plan's monthly AI requests (one request per 40
   source statements, as the capability matrix; not measured on a real
   solicitation). A middle way: build free, and add a **Find missing
   items** button later that spends requests only when pressed.
2. **The old proposal screen:** keep and rename to "Requirements
   crosswalk" (recommended), replace, or carry forward (§2.5)?
3. **Existing opportunities under Decide** go back to Evaluate until
   their compliance matrix is done (§2.3). Accept (recommended), or
   apply the rule only to opportunities created after the release?
4. **"Cannot meet" before the decision:** a red line on the Decision
   panel that does not block (recommended), or should it also raise
   the full red flag of §2.4?
5. **Who may submit noncompliant with a reason:** admin and proposal
   manager, as for today's override (recommended), or admin only?
6. **Red review answers open when** the proposal reaches the red team
   stage (recommended), or from the moment a proposal exists?
