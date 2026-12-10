# BL-STAB-14 — Older functionality that overlaps the new: the inventory

**Status:** inventory for the owner to mark, written 2026-12-10
(session FORGE AXI 74). This is part 14a. Nothing has been removed or
changed. Part 14b does only what the owner marks here, one PR per item.
Each of those PRs says what happens to data already stored and updates
both manuals.

**The ask (owner, 2026-12-01).** "why is older functionality still
there when we are making changes? So do a full platform sweep and
identify older functionalities. Any older functionality that conflicts
with new functionality should be removed or updated to integrate with
the new functionality. There are many older functionalities we are
still retaining and using, so they should not be impacted."

**How it was read.** Every screen, menu entry, button, AI feature and
stored table was swept at commit `bbe03a4`, then each finding was
checked by hand. "Unreached" means no screen, link or other code calls
it. "Data" says whether anything is stored that a removal would have to
keep, move or drop.

**How to mark.** For each item, choose **Keep**, **Merge** (fold the
older one into the newer one) or **Remove**. The proposal is a
recommendation only. Items 1 to 9 are the ones that conflict. Items 10
to 18 look alike but do different jobs, or are a choice for you. Item
19 is clean-up nobody sees.

## A. Conflicts: two things doing one job

| # | What | The older one | The newer one | Data | Proposal |
|---|---|---|---|---|---|
| 1 | **Two capability matrices** | Scoring each requirement of one document against the knowledge base, with a PWin range. Its screen was retired in PR #545. Its code is still there, reached by nothing. Its AI feature, "Requirement scoring (per document)", can still be listed for routing under Settings → AI Engine. | The Capability tab's matrix (Build, Suggest answers, partners' answers). | Old scores are stored per document. **Suggest answers still reads them** as a hint when they exist. | **Remove** the older scoring code and its AI feature. Keep the stored scores readable for Suggest answers until a later clean-up. Nothing a user sees changes. |
| 2 | **Old stage names next to the lifecycle stages** | The stored stages and their labels: Identified, Evaluated, Qualified, Captured, Developed, Submitted, Closed-Won, Archived · Lost, Archived · No bid. They are shown in the opportunity header's "Current stage" chip under the lifecycle chevron, in "Move to stage" on the Evaluation tab, in the opportunity form, on the Opportunities list, in the Dashboard's charts and in the funnels on Pipeline and Reports. | The lifecycle: Identify, Evaluate, Decide, Capture, Plan, Develop, Deliver, Measure. The labels are offset: "Qualified" is the lifecycle's **Capture**, and "Captured" is its **Plan**. | Every opportunity has a stored stage. No data changes are needed: only the labels change. | **Merge:** show lifecycle names everywhere and keep the stored values. This is BL-NAV-LIFECYCLE phase 9. It needs one answer from you: what to call the stored stages "Identified" and "Evaluated" now that Evaluate and Decide share them. |
| 3 | **The Opportunities list** | The older "Opportunities" page, a table with its own stage widget filtered by the old stage names. It is off the menu. It is still reached from the Dashboard's charts, from Next actions, and from "Back" on an opportunity. | The Pipeline page and the stage pages. | None of its own: it lists the same opportunities. | **Merge:** point those links at the Pipeline page or the stage page. Keep the list only as "See all" under Pipeline, which is where it lives now, with lifecycle names. |
| 4 | **Four ways to change an opportunity's stage or decision** | The Evaluation tab's "Move to stage" dropdown, which uses old names. The stage select in the opportunity's Edit form. | Decide (Go / No-Go / Partner, with the justification pop-up). The Pipeline page's Move button. "Send for review" (Bid / No-bid / More info). | Decisions and moves are both kept, and each is audited. | **Remove** the Evaluation tab's dropdown and the form's stage select, so a stage moves only through Move and Decide, which check the steps. Keep Send for review. |
| 5 | **Getting started's target agencies** | Getting started has the AI propose the agencies to target. They are saved only as a note on the capability statement in the knowledge base. Scout never reads them. | Scout's Focus agencies and Leave-out agencies. | A list of agency names on one knowledge entry. | **Merge:** Getting started fills Scout's Focus agencies, as it already fills Scout's keywords and NAICS codes. |
| 6 | **"Keywords used to match opportunities" in Settings** | A company keyword list in Settings. Despite its label, it matches nothing. Only the company model reads it. | Scout's Keywords, which is what the searches use. | A list of words per company. | **Merge:** one keyword list. Settings shows Scout's keywords, and the company model reads those. Or, if you prefer, keep both and relabel the Settings one "Words that describe the company". |
| 7 | **Two ways to turn a document into an opportunity** | "Convert to opportunity" on an uploaded document's own page. It creates the opportunity at once, without the review. | The Review page's "Move to pipeline", with what was read and the already-in-pipeline warning (BL-REVIEW-PAGE). | None of its own. | **Merge:** "Convert to opportunity" opens the Review page, as Create does. |
| 8 | **Two team rosters** | The document's Team panel (who writes, reviews and prices this solicitation). | The opportunity's Plan tab roles (RACI). It has the same roles plus two, and code copies the first into the second every time the Plan tab opens. | Both are stored, and kept in step by that copy. | **Merge:** one roster, the Plan tab's. The document page shows it read-only, with a link to Plan. The older rows are copied once, then retired. |
| 9 | **Two places for past performance** | The past-performance list in Settings (company profile). It is read by section drafting, Scout's fit and the company model. | Knowledge base entries of kind "past performance", including the USAspending import. | Both are stored. | **Merge:** one store, the knowledge base. Settings lists those entries. This is the largest item and needs its own short design first. |

## B. Alike on the surface: different jobs, or your choice

| # | What | The two sides | Proposal |
|---|---|---|---|
| 10 | **Questionnaire and Q&A on the document page** | The opportunity's Questionnaire tab already shows both: the questions the company sends the agency, and the agency's released Q&A. The document's own page still shows them as two separate panels, with different names. | **Keep** both. Rename the document page's panels to match the Questionnaire tab, and link to it. |
| 11 | **The Evaluation tab's five scores, coverage and PWin** | Five scores you set (0 to 100), the matrix's coverage, and the model PWin, which blends both. Beside them is the PWin you type, which "Apply estimate" fills from the model. Scout's Fit score is a separate thing: it scores a find before it is an opportunity. | **Keep**. "Strategic fit" can be confused with coverage, and the typed and the model PWin with each other. Label them "Your PWin" and "ForgeAXI's estimate". |
| 12 | **The pursuit brief and the Analysis report** | Both sit on the opportunity's Overview and each makes a recommendation. The Analysis report already reuses the brief. | **Keep**, or merge into one panel if you find two recommendations confusing. Your choice. |
| 13 | **Two lessons stores** | A free-text "Lessons learned" box on the Outcome tab, and the structured lessons on Intelligence → Lessons, which ForgeAXI drafts from that text. | **Keep**. The text box feeds the structured list. |
| 14 | **Inbox notifications with crossed names** | Some notifications travel under another kind's name. For example, an invitation is filed as "role assigned", and a won opportunity as "review completed". So a notification preference for one kind silences another. | **Merge:** each notification under its own name. Nothing a user does changes, but their preferences start matching what they get. |
| 15 | **Two partner answer pages, three partner searches** | A partner answers by an emailed link (no account) or, as a partner user, from the Partner workspace. You find partners from Company Search, the Partners tab or Intelligence → 8(a) firms. | **Keep**. These are deliberate options. |
| 16 | **Two "Security" pages** | Settings → Security is your own two-step sign-in. Administration → Security is the admin's control of members' two-step sign-in. | **Keep**. Rename to "My sign-in" and "Members' sign-in". |
| 17 | **Three stage funnels and PWin movers twice** | Funnels on Pipeline, Reports and the Dashboard. PWin movers appear on both the Dashboard and Intelligence. | **Keep** (the Dashboard stays as it is, your decision). They change with item 2's names. |
| 18 | **"Onboarding" and "Getting started"** | "Onboarding" is the page shown to a person with no active environment. Getting started is the Dashboard's first-run panel. | **Keep**. Different jobs; the shared word is internal only. |

## C. Clean-up nobody sees

| # | What | Proposal |
|---|---|---|
| 19 | **Code reached by nothing.** About 20 leftover functions that no screen calls. Among them: the old stage setter; the document's review status; the Q&A list; the brief and pipeline-brief loaders; the template, billing and section helpers; the migration and environment status readers. One of them, the saved-search "last run" stamp, means **Saved searches never update "Last run"**: that is a bug, not a leftover. Seven old addresses only redirect (Solicitations, the old Scout and New pages, Import, Help). Getting started and the shortcuts menu still link to some of them. | **Remove** the unreached functions. Fix "Last run" on Saved searches. Point Getting started and the shortcuts menu at the current pages, and keep the redirects so old bookmarks still work. |

The staff audit log is written and read by no screen. That is
deliberate: it is a compliance record, and a screen for it is already
offered. So it is not on this list.

**Checked and clean:** every AI feature but item 1's has a live caller.
Every stored table is used. Every page's request address (other than
the nightly jobs) has a caller.

## What happens after you mark

Each item you mark Merge or Remove becomes one PR, in the order you
choose, each under 1,500 lines. Each says what happens to data already
stored and updates the user and admin manuals. Items marked Keep get
nothing beyond the renames named in their row, and only if you agree to
those. Item 2 waits on your answer about the two stage names, and item
9 on a short design.
