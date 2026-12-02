# BL-STAB-13 — the capability matrix, to FORGE II

**Status:** design for the owner, 2026-12-01. 13a shipped (PR #528).
13b part 1 (the names) and the first half of 13g (the Evaluate button
builds the matrix) shipped with this document, PR #530. 13c shipped in
PR #531, charging per batch (the default below; the owner can still
choose one request per Build). 13d shipped in PR #532 (the table,
answers entered for a partner, Compare leading to it; it also made a
rebuild move partners' answers with their rows, which it did not do
before). 13e, Export to Excel (export only), shipped in PR #533. The
rest follows in the order of §8, one PR each.

## 1. The two things, in the owner's words

- **Capability matrix.** What the RFP, RFI or Sources Sought requires
  of a bidder, extracted into a table. The company assesses itself
  against it, sends it to partners where it falls short, and the result
  feeds PWin and the go / no-go.
- **Questionnaire.** The clarification questions the company sends to
  the agency. The agency's reply is the Q&A it releases.

ForgeAXI today calls the first one a "questionnaire" and words each row
as a question ("Can we ...?"). It has the second one too, under another
name ("question sets", under Documents & AI review).

## 2. What exists today (read from the code)

| Thing | Where | Kept? |
|---|---|---|
| The opportunity's matrix: rows, our answers, suggested answers | table `opportunity_capability_matrix`; the Capability page | Kept. It becomes the one matrix |
| 9 standing rows + at most 20 drafted rows, one AI call, at most 150 requirements read | `capability-matrix-types.ts`, `capability-matrix-prompt.ts` | Replaced by §4 |
| Partner answers by emailed link, no account | `opportunity_partner_invite`, `/partner/[token]` | Kept (§5) |
| Ours and the partners' answers side by side | Partners → Compare | Folded into the one table (§5) |
| The older per-document matrix: AI scores each requirement against the knowledge base | table `solicitation_capability_matrix`, AI feature `capability_matrix`; "Create capability matrix" under Documents & AI review | Retired from the screen (§7) |
| Questions to the agency | table `solicitation_question_set`, AI feature `question_generator`; "Generate questions" under Documents & AI review | Kept, renamed "Questionnaire" (§3) |

The **Capability Matrix** button on each Pipeline → Evaluate row already
opened the Capability page, but the page said "Build questionnaire" and
waited for a second click (owner, 2026-12-01: "once you click Capability
Matrix, it should generate the capability matrix"). With part 1 of 13b
the button opens the page and starts the build when there is no matrix
yet: one AI request per click on an opportunity without a matrix,
returned if the build fails; none when a matrix exists.

## 3. 13b — names

Part 1 (with this document): every screen, email and message says
**capability matrix** and **required capability**; each row is a
statement of what the bidder must have or do, not a question. Changed:
the Capability page, the Evaluation summary, the opportunity list's
coverage tooltip, the partner invitation email and the partner's page,
Partners and Compare, the next-action cards, Settings → Company model,
Settings → AI engine, and both manuals. Internal names (the table, the
audit actions `opportunity.capability_questions.*`, the AI feature key
`capability_questions`) stay, so history and usage reports keep reading.

Rows built before this keep their question wording until **Rebuild** is
pressed; nothing is rewritten in place.

Part 2: "question sets" becomes the **Questionnaire** (questions to the
agency), with its own heading on the opportunity, beside the Q&A the
agency released (`solicitation_qa`), so the questions sent and the
answers received read as one thread.

**Part 2 as built (2026-12-02).** The opportunity has a
**Questionnaire** step under Evaluate (its page lists, per document,
the questions to send beside the answers the agency released). It is an
optional step: it carries no colour and does not hold up Decide. The
opportunity's Documents & AI review button is **Open the
questionnaire**. The document's own page keeps its questionnaire and
its Generate button, renamed, because a document not linked to an
opportunity has no other place; it is the same stored list, not a
second feature. Internal names stay (table `solicitation_question_set`,
feature `question_generator`, audit action). Not built: marking which
questions were sent, or tying a released answer to the question that
asked it; the two lists sit side by side and are matched by eye.

## 4. 13c — every requirement covered

- **No ceiling.** The 20-row limit goes. Each requirement lands in
  exactly one row; near-duplicates share a row. The page shows
  "N of N requirements covered" and lists any the AI left out, so
  "comprehensive" can be checked and is not taken on trust.
- **Several passes.** The requirements are read in batches of 40, each
  batch one AI call, three at a time. A last step without AI merges
  rows that say the same thing and sorts them by area.
- **Areas.** Rows are grouped under area headings, as in the owner's
  workbooks. The standing rows (clearances, key personnel, past
  performance, certifications, facilities, finance, place of
  performance, eligibility, incumbency) stay as the first group.
- **From whatever the opportunity has.** A parsed solicitation first;
  without one, the notice text and its attachments' text; with nothing
  to read, a plain message and no AI request spent.
- **Cost, stated.** One AI request per batch of 40 requirements:

  | Requirements | AI requests per Build |
  |---|---|
  | up to 40 | 1 |
  | 100 | 3 |
  | 200 | 5 |
  | 400 | 10 |

  Today a Build is always 1 request and silently ignores everything past
  the 150th requirement. The Build button will say the number before it
  is pressed ("Build: 5 AI requests"). A failed batch is refunded and
  retried once; the rows from the batches that worked are kept.
  **OPEN (owner):** charge per batch as above (default: it matches what
  the provider bills), or one request per Build whatever the size.
- **Time.** About 30 to 90 seconds for 200 requirements. Until
  BL-STAB-15 the page waits for it, as it does now.
- **Rebuild keeps answers** where a row still covers the same
  requirement references, not only where its text is unchanged.

## 5. 13d — one table

The Capability page becomes the table of the owner's workbooks:

| Area / required capability | Our company | Partner A | Partner B | Comments |
|---|---|---|---|---|
| **Security** | | | | |
| Facility clearance at Secret | Yes, proven | Yes | — | FCL since 2019 |

- Each company cell is an answer (Yes / Partial % / No / Not
  applicable) and a short comment. Yes / Partial / No stays the scored
  answer, so coverage and PWin are untouched.
- A partner column appears once a partner is on the opportunity; it is
  empty until the partner answers.
- A capture lead or writer can fill a partner's cell on its behalf (a
  phone call, an emailed workbook); the cell says who entered it.
- Partners → Compare stays as a link to the same table filtered to
  gaps, with the AI rating; it is no longer a second place to read the
  answers.
- **OPEN (owner), default kept:** partners answer through the emailed
  link (no account), not by signing in to the shared table. The link
  shows them the rows and their own column only, never ours or another
  partner's.

No new table is needed: partner answers already hang off the invited
partner. One additive column records who entered an answer on a
partner's behalf.

## 6. 13e — Excel

**Export to Excel** on the Capability page: one sheet in the samples'
layout (area heading rows, one required capability per row, a column
per company, Comments), a second sheet with the solicitation
references behind each row. Written with `exceljs`, already used to
read workbooks. **OPEN (owner), default:** export only; a filled
workbook is not read back in.

## 7. 13f and 13g — one matrix, one door

- The **Create capability matrix** button under Documents & AI review
  is replaced by **Open the capability matrix**, which goes to the
  Capability page. So does every other "Capability Matrix" control.
- The older per-document scores are not thrown away: they already feed
  the suggested answers on the one matrix, and Build will run that
  scoring step itself where it is useful. The table
  `solicitation_capability_matrix` stays (nothing is deleted from the
  database); its screen goes.
- Risk named: a company that used the older screen on its own loses
  that view. Its content (strong / partial / gap per requirement, with
  the knowledge-base citation) appears as suggested answers and
  evidence on the one matrix.

**As built (2026-12-02).** Both Documents & AI review panels (the
opportunity's and the document's own page) show **Open the capability
matrix**, a plain link to the Capability page: it does not start a
build. The strong / partial / gap list, its buttons and the "N matrix
cells" badge are gone from the screen. Stored scores still feed Suggest
answers. Two things were NOT done, on purpose:

- Build does **not** run the older scoring step. It would add one AI
  request per 20 requirements to every Build, and no owner answer asks
  for that. A document reviewed from now on therefore has no such
  scores; Suggest answers falls back to earlier matrices, past
  performance and the knowledge base (one AI request, as before).
- The scoring code (its server action, the runner and the prompt) is
  still in the codebase with its tests, reached by no screen. Whether
  to delete it or have Build use it goes on the BL-STAB-14 inventory.

## 8. Order of work

1. 13b part 1, the names (with this document).
2. 13c, every requirement, in passes (prompt version bump).
3. 13d, the one table.
4. 13e, Excel export.
5. 13f + 13g, retire the older screen and repoint its button.
6. 13b part 2, the Questionnaire's own place.

Each is one PR under 1,500 lines with the manuals updated. 13d adds one
additive, idempotent migration; the others add none.

## 9. Not tested by any session

No session can sign in, so the pages behind sign-in are checked by
tests and by reading, not seen. Whether Build now succeeds on the Navy
opportunity (N5523627Q0003) since PR #528 is known only to the owner.
