# ForgeAXI — User Manual

*Framework for Optimized Response Generation & Execution*

A step-by-step guide for day-to-day users. For admin tasks (inviting teammates, managing roles, platform admin), see **ADMIN_MANUAL.md**.

> This manual reflects the current shipped state of ForgeAXI. Screenshot placeholders live under `docs/images/`. When the UI changes, update both the text and the screenshot in the same PR.

ForgeAXI is built around two ideas that show up on every screen:

- **Every record has a clear owner.** Opportunities have an owner. Proposals have a manager, capture lead, and pricing lead. Sections have an author. Reviews have assigned reviewers. Compliance items have an owner. The role you sign in with controls what you're allowed to touch; the assignment on each record names the person responsible for it.
- **Every meaningful change is recorded.** Stage changes, gate decisions, evaluation saves, review verdicts, comment threads, status edits on compliance items, and organization-profile updates are all kept on a timeline you can read after the fact. You don't have to remember why a deal was no-bid'd or who closed a Red Team review — ForgeAXI writes it down.

This manual covers what each role can do and where to find the trail ForgeAXI leaves behind.

---

## Contents

1. [Getting started](#1-getting-started)
2. [The app layout](#2-the-app-layout)
3. [Roles & responsibilities](#3-roles--responsibilities)
4. [Organization settings](#4-organization-settings)
5. [Opportunities](#5-opportunities)
6. [Proposals](#6-proposals)
7. [Companies](#7-companies)
8. [Knowledge base](#8-knowledge-base)
9. [What ForgeAXI records (the audit trail)](#9-what-forgeaxi-records-the-audit-trail)
10. [Notifications inbox](#10-notifications-inbox)
11. [Signing out and switching orgs](#11-signing-out-and-switching-orgs)

---

## What's new — October 2026

A short tour of what arrived recently; each line points to the section that explains it.

- **The Scout's searches run in the background** — on the Scout tab, **Search** and **Search every open notice** (org admins) no longer hold the page: the button reads "Searching…" (or "Reading…") with who started it, you can go to any other page, and the ribbon says what the search found. The Bid inbox's **Read the bids** works the same way, and so does Getting started's **Save to ForgeAXI** with **Run the scout now** ticked: the setup is saved at once and the first search runs after it. A second click while a search runs joins it rather than starting another. See §2.2.1 and the Scout sections.
- **Scout: Reject, and a Rejected tab** — on a Scout find, **Not for us** asks why, and the button that saves your reasons and takes the find off the list now reads **Reject** (it said "Set aside"). Every rejected find is kept in the new **Rejected** tab beside Weak fit, newest first, with the reasons ticked and who rejected it: **Add to pipeline** if it was a mistake, or **Put back** to return it to Not yet reviewed and withdraw its reasons, so Scout stops learning from that rejection. See §5.2.
- **The compliance pre-flight runs in the background, and Auto-map frees the page** — on a proposal's Compliance tab, **Run pre-flight** returns at once: the button reads "Scanning…" with who started it, the ribbon says when it is done, and the verdicts appear on the rows. **Auto-map N unmapped** still shows its suggestions in place for you to apply, but you can now click elsewhere while the AI maps. See [Compliance](#compliance).
- **The Outcome tab's AI runs in the background** — on a lost proposal, **Run protest check** and **Run AI competitor analysis**, and **Draft lessons** under "Lessons from this bid", no longer hold the page: the click returns at once, the button reads "Analyzing…" or "Drafting…" with who started it, the ribbon says when it is done, and the panel shows the result. Saving an outcome or a debrief no longer waits for ForgeAXI to draft the lessons; they appear in the list a little later. See [Outcome and lessons](#outcome-and-lessons).
- **Exports and the new proposal's outline run in the background** — the Export panel's **Generate** / **Download as PDF**, **Download as Word** and **Crosswalk PDF** no longer hold the page: the click returns at once, and when the file is ready the ribbon and the line under the buttons offer **Download →**. **Create proposal** and the Develop tab's **Create a Draft** now open the proposal at once with the template's outline; the outline from Section L is built in the background and the ribbon says when it is done. See §6.2, §6.3 and §10.
- **A proposal's AI buttons run in the background** — on a proposal's Overview, **Build outline** / **Rebuild outline**, the AI Health Check's **Scan now** / **Re-scan** and **Mine into Brain** / **Re-mine**, and a review round's **Summarise this round** no longer hold the page: the click returns at once, you can go to any other page, and the ribbon says when each is ready. Anyone else on the proposal or the round sees that it is running and who started it. See §6 and §10.
- **Searches and suggestions no longer hold the page** — partner **Rank the best 10 with ForgeAXI**, **Search only** and **Find more** on the Partners tab, **Ask the Brain** and the record search in the ⌘K palette, and **A/B Compare**, **Suggest graphics** and the Brain **Suggest** in a section's AI panel; **Rate the N partners** on the partner comparison and **Explain patterns** on Intelligence → Losses: while one runs you can click any other link and it opens at once. The answer still shows in place, as before; if you leave the page before it arrives, it is not shown (run it again when you come back). The **Draft N sections** dialog's progress check no longer holds the page either. Nothing else changes: the same limits and the same AI requests. See §2, §5.3 and §6.
- **The charter draft and the pipeline brief run in the background** — **Draft with ForgeAXI** on the Plan tab and the pipeline brief's **Generate brief** on Intelligence no longer hold the page; the ribbon says when each is ready. See §5.3.1 and §10.
- **More AI buttons run in the background** — the pursuit brief's **Generate brief**, the capability matrix's **Suggest answers**, the document review's **Initiate review** and **Generate questionnaire** now work like Analyze: the click returns at once, you can go to any other page, and the ribbon says when it is ready. The review and the questionnaire show the same run on the solicitation and on the opportunity. See §5.3.1 and §10.
- **Analyze and Build run in the background** — **Run the analysis** and **Build capability matrix** no longer hold the page: the click returns at once, you can go to any other page, and a ribbon at the top of whatever page you are on says when it is ready (**View →**) or that it didn't finish (**Open and try again →**). The same message lands in your inbox. Anyone else who opens the opportunity sees that it is running and who started it, and a second click joins the run instead of paying for another. More AI buttons follow in later releases. See §5.3.1 and §10.
- **See who uses the AI** — **Settings → AI Engine** has a new **Use per person** table for org admins: this month's AI requests, their share, tokens and any requests refused at the limit, for each person, plus a line for scheduled work (the nightly Scout, background reading). Usage is shown in requests and tokens, the unit your plan includes; ForgeAXI does not show dollars here. See §4.12.
- **Warnings before the AI pauses** — when your company has used 80% of its monthly AI allowance, and again when it reaches it, every org admin gets a notice in the inbox and an email, once a month each. See §4.12.
- **Monthly AI limits per person and per feature** — on **Settings → AI Engine**, an org admin can now set **Monthly limits**: a number of AI requests a month for everyone, a different number for one person, and a limit for any one AI feature. Someone who reaches their limit is told which limit it was and that it resets on the 1st, on every screen that uses the AI: where a screen has a version that needs no AI (Ask ForgeAXI's quoted source, rule-based diagrams and review summaries, a starting setup from the registration) it shows that version with the message beside it. See §4.12.
- **Scout suggests a settings change, and can leave things out** — when finds from the same NAICS code, agency or set-aside have been set aside five times with the matching "Not for us" reason, an org admin sees **Scout suggests** above the finds, with the finds it counted, one button for the change and **No thanks**. Nothing changes until an admin clicks. Three new settings under Scout's search bar hold what is left out: **Leave out NAICS codes**, **Leave out agencies** and **Leave out set-asides we do not qualify for**; an admin can edit them there at any time. See §5.2.
- **Expired has its own place** — an opportunity at Identified or Evaluated whose response date has passed leaves its stage's list and count and is listed under **Expired**: a new tile on the Command Center and on the Opportunities list, and an **Expired** panel under the list on Pipeline → Evaluate and Decide. It moves the day after the response date and returns by itself when the date changes (an amendment, or your own edit). Nothing is deleted. See §2.2, §5.1 and §5.3.1.
- **Scout's finds are a table** — the headings now sit over their columns; the **notice ↗** link moved under the source; a new **Issued** column shows the date the notice was posted; **Fit** is now **Fit score**. See §5.2.
- **A find you add stays where you can see it** — on Scout, a find you add no longer vanishes from the list: its row stays in place reading **Added to Evaluate**, with **Open** and **Go to Evaluate** links, until you reload or leave the page; a find you set aside stays the same way with its reason. **Recently decided** moved from the foot of the page to just above the finds. See §5.2.
- **A company model you build appears at once** — Settings → Company model showed "Drafted N capabilities… then approve" over an empty panel until the page was reloaded; the draft now opens for editing and approval as soon as it is built, and a discarded draft leaves the screen.
- **Getting started says what is missing** — step 1 no longer reads Done while step 2 is locked for want of a NAICS code: it now says so and links to Settings, where you add the codes. See §2.2.1.
- **"Not for us" asks why** — setting a Scout find aside now needs a reason: tick every reason that applies (several can be true at once), with an optional short note. The reasons are in three groups: **Not a fit** (Scout shows fewer finds like it), **A good fit, but not now** (workload or time decided; Scout keeps showing finds like it and counts the find in its favour) and **About this notice only** (a duplicate, a notice type; Scout learns nothing from it). The reason is shown under **Recently decided** and kept in the Audit Log. Scout never changes your settings by itself. See §5.2.
- **The Questionnaire has its own page** — an opportunity gains a **Questionnaire** step under Evaluate: the clarification questions to send to the agency, per document, beside the answers the agency has released, so questions and answers read as one thread. **Generate questionnaire** there spends one AI request per document. Under Documents & AI review the **Generate questions** button is now **Open the questionnaire** (§5.4, §6.3).
- **One capability matrix, one door** — under **Documents & AI review** (on an opportunity and on a document's own page) the button that built a second, separate matrix of scores is replaced by **Open the capability matrix**, which goes to the opportunity's one capability matrix. The scores already made keep feeding **Suggest answers** there (§5.4, §6.3).
- **Evaluate: questions to answer come first, and "Expired"** — Pipeline → Evaluate now lists first the opportunities whose capability matrix has rows waiting for an answer, the earliest response date on top; an opportunity whose response date has passed reads **Expired** (it read "past due") and sits last in its group (§5.3.1)
- **An opportunity's pages are now steps, shown stage by stage** — the eleven tabs on an opportunity are replaced by a row of steps under the lifecycle chevron, grouped by stage and shown only up to the stage the opportunity has reached. Each step is coloured by how far along it is: green complete, orange partly done, grey not started, red blocked or overdue; each stage of the lifecycle chevron carries a dot summing up its steps. On Pipeline → Evaluate the row's button now reads **Answer capability matrix · 1 of 38** and opens the capability questions; **Decide** appears only on Pipeline → Decide (§5.4, §5.3.1)
- **The line under the name** — the foot of every page, the sign-in page and every email now read "ForgeAXI — Framework for Optimized Response Generation & Execution".
- **Capability matrix: a reference on every row, and the text behind it** — each required capability now lists every section of the solicitation it comes from, and each reference is a button: press it to read the requirement's own words in a pop-up. Rows that apply to every bid say "standing: not from the document". A matrix built before this needs **Rebuild** to fill in rows that had no reference (§5.4).
- **A new step: Decide** — the lifecycle is now Identify, Evaluate, **Decide**, Capture, Plan, Develop, Deliver, Measure. Pipeline → Decide lists the opportunities whose capability matrix is complete (built, with an answer on every row), each with a **Decide** button; they no longer appear under Evaluate. Recording a decision with a step still open (the analysis not run, or a row unanswered) asks for a written justification, which is kept with the decision (§5.3.1)
- **Find partners: change what is searched** — the Find partners panel now has a **NAICS code** box (the opportunity's code to start; type another, or two or four digits for a whole group) and **Awards from** (the last 3, 5 or 10 years), so you can broaden or redirect the search (§5.3.2)
- **Capability matrix: add rows, take an answer off, see what you missed** — add a required capability of your own under the table, press **Edit** to reword a row, press a selected answer again to take it off, and **Save report** now tells you which row numbers have no answer (§5.4)
- **Capability matrix: Export to Excel** — **Export to Excel** on the Capability tab downloads the matrix as a workbook: one sheet laid out like the table (area headings, one required capability per row, a column per company, Comments) and a second sheet with the solicitation's requirements behind each row. It uses no AI request (§5.4)
- **Capability matrix: one table, with a column per partner** — the Capability tab is now one table: rows under area headings, a column for your company, one for each partner on the opportunity and a Comments column. You can enter a partner's answer for it (the cell says who entered it), **Gaps only** keeps the rows you answered No or Partial, and **Compare** on the Partners tab now leads to this table instead of holding a second copy. A rebuild keeps each partner's answers with their rows (§5.4, §5.3.2)
- **Capability matrix: every requirement, no limit of 20 rows** — a build now reads all of the solicitation's requirements, 40 at a time, and puts each one in a row, grouped by area; the tab says how many requirements are covered and lists any that are not. A build uses one AI request per 40 requirements and the button shows the number first. With no parsed solicitation it reads the notice's description (§5.4)
- **Capability matrix, not "questionnaire"** — the Capability tab, the partner invitation and its page, Compare, the next-action cards and Settings now say **capability matrix** and **required capability**: what the solicitation requires of a bidder, which you assess the company against and send to partners. Each row is a statement, not a question (a matrix built earlier keeps its wording until **Rebuild matrix**). **Capability Matrix** on a Pipeline → Evaluate row now builds the matrix as it opens (one AI request). "Questionnaire" is kept for the questions you send to the agency (§5.4)
- **Capability: Build no longer fails on a long solicitation** — building the capability matrix used to stop with "AI returned an unexpected format" when the AI's answer was longer than expected; it now keeps the answer and trims it. If a build still fails, the message says whether the answer was cut off or could not be read, and no AI request is used.
- **Scout: choose the agencies you want finds from** — under the Scout's search bar, **Focus agencies** lists the agencies your company sells to. Their notices rank higher, or, with **Leave them out**, the scout keeps SAM.gov notices from those agencies only (§5.2).
- **Reports and AI output say ForgeAXI** — saved reports' footers, the Analysis Report's headings ("What ForgeAXI read") and the compliance crosswalk's footer carry the new name, and the AI is told it works inside ForgeAXI, so text it writes names the product correctly. Text the AI wrote before this change is not rewritten, so an older brief or report can still say FORGE in its own words.
- **Sync from SAM.gov no longer erases what you typed** — when SAM.gov's answer lacks a field (phone, email, NAICS codes, a designation), the sync keeps what your profile already has and says which fields it did not receive, on **Settings** and on Getting started's **Pull from SAM.gov** (§4.2).
- **Emails carry the ForgeAXI logo and name** — every email from the product opens with the ForgeAXI logo and says ForgeAXI in its subject, its text and its sender name (subjects that began "[FORGE]" now begin "[ForgeAXI]": update any inbox rule that looked for the old tag). The payment-failed email has the same frame as the rest. A new authenticator-app entry is labelled ForgeAXI; one you already set up keeps its old label and keeps working.
- **The name on every screen is ForgeAXI** — buttons, messages, page titles and the menu now say ForgeAXI where they said FORGE, and the assistant that was called FORGE AI is simply ForgeAXI (**Draft with ForgeAXI**, **Send from ForgeAXI**, **ForgeAXI Brain**, tracked changes "by ForgeAXI"). Nothing moved and nothing works differently. Tracked changes and review comments made before the change keep the old name. This manual now says ForgeAXI throughout.
- **FORGE is now ForgeAXI: a new logo and a new look** — the ForgeAXI logo is in the side menu, on the sign-in pages and in the browser tab. The colours are Midnight (a deep navy) and Ice (a bright cyan), the text is set in Inter, and dark mode has a Midnight ground instead of black. Nothing moved and nothing works differently (§2.0).
- **Drop a whole solicitation package at once** — on **Create → Start from a document**, select or drop several files together: ForgeAXI says what each one is (the solicitation, an amendment, Q&A, a PWS or other attachment, a pricing sheet, a form) and shows the lines it went by; you check the labels and file them all with one button (§5.3, Create).
- **Companion documents: Q&A, pricing sheets and forms** — three new types in a solicitation's **Companion documents** panel. A **Q&A** file's answers are read into **Q&A from the contracting officer** and leave with the file; a **Pricing sheet** or a **Form** is kept and readable but not read for requirements (§6.3, Compliance).
- **Pipeline → Deliver: what is ready and what was delivered** — the Deliver stage page now has two lists: **Ready to deliver**, with each proposal's sign-off line and due date, and **Delivered**, with how and when each proposal went, to whom, the newest reply and how many replies came since your last message (§2.1, The lifecycle).
- **Deliver: answer a reply from ForgeAXI** — **Reply** on a message under **Correspondence** sends your answer to its sender from the opportunity's own address, in the same email thread, so the next reply comes back to ForgeAXI too (§5.3.3).
- **Deliver: ForgeAXI reads the replies** — each reply under **Correspondence** now says what it is (a receipt, a question, an amendment, an evaluation notice, an award, an unsuccessful notice), with a two-line summary, any date it names and a suggested next step; **File as a document** puts an attachment, such as an amendment, among the opportunity's documents (§5.3.3).
- **Deliver: replies come back to the opportunity** — a reply to a proposal sent from ForgeAXI is filed on the opportunity's Deliver tab under **Correspondence**, with who sent it, what it is and its first lines; the proposal manager, the capture manager and the sender are notified (§5.3.3).
- **Deliver: receipts, extra files and the kept copy** — attach the portal's confirmation or the officer's acknowledgement to a submission (**Attach a receipt**), add a signed form or a price sheet to a send (**Add another file**), and download any kept file from the Submissions list (§5.3.3).
- **Deliver: Send from ForgeAXI** — on the opportunity's **Deliver** tab, email the proposal to the contracting officer from ForgeAXI: choose the files, name them, review, send. It goes out once from the opportunity's own address, with you copied, and a copy of every file is kept (§5.3.3).
- **Deliver: sign-off and Record submission** — the opportunity's new **Deliver** tab shows whether each colour team (Pink, Red, Green, Gold, White Gloves) has signed off, and **Record submission** keeps a copy of the file you sent with when, how and to whom. A proposal becomes Submitted there, not by a stage click (§5.3.3).
- **How your team writes** — every week ForgeAXI reads your organization's own tracked changes and reviewers' suggestions from the last 180 days and writes a short style note for each kind of section (technical, management and so on): the wording your team keeps adding, the wording it keeps cutting, passages that were cut and sentences from earlier AI drafts that did not survive. The AI drafter reads the note for the kind of section it is writing, and the proposal's **AI Draft Insights** panel shows it. A kind of section needs five decided suggestions before it gets a note. Nothing in it comes from, or goes to, another organization (§9.7).
- **How much of the AI's first draft survives each review** — when **Auto-draft** writes a section, ForgeAXI now keeps that text in the section's **Snapshots** as **AI draft** (compare it with the current text or restore it; it cannot be deleted). Each time a review round starts, ForgeAXI notes how much of that draft is still in the section, and the proposal's **AI Draft Insights** panel shows the share kept at each round and now, with how many of each colour team's tracked suggestions the section owners accepted (§9.7).
- **Web research before the first draft** — **Settings → AI Engine → AI and Search** has a switch (off until an admin turns it on), a list of sites ForgeAXI may use, a list it must not, and your own monthly search cap, with what is left of the searches your plan includes. With it on, **Auto-draft** first searches the open web for public facts about the customer and the requirement, keeps the pages it cites as numbered sources with their address and the date, and the drafts cite them next to your own records. Your company's claims never come from the web (§4.12).
- **Buy more web searches** — **Settings → Billing → Web search packs** sells a prepaid pack of 500 web searches as a one-time card payment. ForgeAXI uses your plan's monthly searches first and the pack only when those are gone; pack searches do not expire, and there is no automatic top-up or overage charge: research simply pauses when both are at zero (§4.14).
- **A meeting for each review round** — on a round's page, **Meeting** takes a link you paste from your own calendar (Teams, Zoom or Webex) and a start time. **Send invites** emails every reviewer a calendar invite (an `.ics` file) with the link and the sections they are scoped to, and the day before the meeting each reviewer gets a reminder with the link. See the review section under Reviews.
- **Develop: Create a Draft and Ready for Pink** — the opportunity's new **Develop** tab makes the proposal from the plan in one click: the proposal manager, capture manager and pricing lead from the plan's team, the outline from the solicitation's Section L and the win themes from the signed charter; with a proposal already there the button reads **Open the proposal**. The tab then lists what stands between the draft and Pink (every section drafted, every requirement mapped to a section); it advises and never blocks, and **Start Pink review** is offered at any time. **Pipeline → Develop** shows each opportunity's state line and next step (§5.3.3).
- **Plan: the freeze and Move to Develop** — on the opportunity's **Plan** tab, **Freeze matrix and outline** stamps the compliance matrix and the outline, and each later change that moves them is written to the opportunity's Activity. **Move to Develop** lists what is still missing (an A for every area, the signed charter, milestones, the freeze and, on a PARTNER bid, the signed agreement) and, once it is open, moves the opportunity to Pre-proposal. **Start review** now opens with the plan's colour team and milestone date already filled in (§5.3.3).
- **Plan: the charter, the agreement, the budget and the risks** — the opportunity's **Plan** tab gains **The charter** (bid strategy, up to three win themes, discriminators, pricing posture and, on a partner bid, the partner's share; **Draft with ForgeAXI** writes it from the decision, the capability matrix and the partners' answers, listing what it rested on; you edit it and **Sign the charter**) and **Agreement, budget and risks** (the teaming agreement's state, date and file; the bid budget in hours and dollars as an estimate; the Q&A and amendment cut-offs; a risk list). Pipeline → Plan's next step gains **Sign the charter** (§5.3.3).
- **Plan: the parts and the timeline** — on the opportunity's **Plan** tab, **The parts and their owners** lists the proposal's sections with an owner and a due date each; the owner is told with the date, and the owner of a part past its day with nothing written is told the next morning. **The schedule** is drawn as a timeline above its table, with the due date, the key dates and the parts' dates on it and today as the marker. Pipeline → Plan's next step gains **Own the parts** (§5.3.3).
- **Plan: the schedule** — on the opportunity's **Plan** tab, **Build the schedule** proposes the milestones from the response due date (the kick-off today; Pink team 30 days before the due date, Red 20, Gold 10, White Gloves 4, Submit 2) and you move any of them, give each an owner, mark it done or missed, and add milestones of your own; an owner is reminded seven, three and one days before, in the inbox and by email. Pipeline → Plan's next step gains **Build the schedule** (§5.3.3).
- **Plan: the team, the RACI and the colour teams** — **Pipeline → Plan** lists every Captured opportunity with days left, the plan's state and the next step; the opportunity's new **Plan** tab holds the team as one list with the solicitation's (seeded from it on the first visit and kept in step), a RACI letter per person for each of the six areas, and the Pink, Red, Gold and White Gloves teams named ahead of their round. Everyone named is told at once, in the inbox and by email (§5.3.3).
- **One button size, and links where a button only steps back** — every button is now the same size on every page; "Cancel", "Close", "Dismiss", "Done" and "Open" beside a main button are text links; and the rows and small forms inside a panel sit on hairlines instead of in boxes (§2.0).
- **Compare partners' answers, and ForgeAXI's rating** — **Compare answers** on the Partners tab shows your capability answers and every partner's side by side, one row per question, and marks the partner that closes each of your gaps; **Rate the partners with ForgeAXI** scores each partner on the gaps it closes, its evidence and its certifications, best first, with one reason each resting on the partner's own answers. Your inbox tells you when a partner submits. Compare also says which company you named yourself on each gap; an expired invite link is retired every morning and a partner that never answered goes back to *candidate* (§5.3.2).
- **Invite a partner to answer the capability matrix** — on the Partners tab, **Invite** emails a partner contact a personal link (no ForgeAXI account, 14 days) to the capability matrix; the partner answers Yes / Partial % / No with evidence and lists its ISO, CMMI and CMMC certifications, and the tab shows what came back (§5.3.2).
- **Several documents at once on an opportunity** — **Add a document to this opportunity** under Documents & AI review takes every file you drop or pick and files each on the opportunity (§5.4).
- **Where each opportunity came from** — every opportunity keeps its source (SAM.gov, GSA eBuy, GSA email, a GWAC, a state, local, commercial or prime portal, the bid inbox, a document) and a link back to it, shown under the title and editable on the Overview; and page titles are lighter and stay on one line (§5.4 Overview, §2.0).
- **Find partners** — on an opportunity's Partners tab, one search across federal contract awards (last five years, at the opportunity's agency first), the SBA certification registry, SAM.gov registrations and your Companies, by the opportunity's NAICS code; each firm shows the facts that put it there and whether it keeps the set-aside, and **Add** puts it in Companies and on the opportunity (§5.3.2).
- **ForgeAXI ranks your partners** — on the Partners tab, **Rank the best 10 with ForgeAXI** orders the search's firms with a reason each, shown with the facts it rests on; **Find more** widens the search (§5.3.2).
- **Capture: choose a partner and move to Plan** — Pipeline → Capture lists every GO and PARTNER opportunity with its decision, days left, partners and the next step (*Find partners*, *Choose a partner* or *Move to Plan*); the opportunity's new **Partners** tab lists the companies you are considering, lets you choose one or several, decline or remove them, and carries **Move to Plan**: at once for a GO, once a partner is chosen for a PARTNER, with the teaming agreement noted as still to do (§5.3.2).
- **Analyze and the Analysis Report** — Evaluate's **Analyze** opens the opportunity's **Analysis** tab: **Run the analysis** scores the win probability with its factors, reuses or writes the AI pursuit brief, and writes a short report (the call and why, fit, competition, risks, what would raise PWin, what ForgeAXI read), kept as a dated version you can print; the Evaluate row shows its PWin and call (§5.3.1).
- **Add to pipeline brings the documents** — a SAM.gov find or search result added to the pipeline has the notice's attachments downloaded to the new opportunity straight away, read like uploads; the Scout keeps what you just added in view with **Open** and **Go to Evaluate**; and an opportunity's **Documents & AI review** always offers **Check SAM.gov now** and **Add a document to this opportunity** (§5.2, §5.4).
- **ForgeAXI's emails and authenticator entry carry forgeaxi.com** — mail comes from `noreply@forgeaxi.com`, and a newly added authenticator app shows **ForgeAXI (forgeaxi.com)**. An entry added before still shows the old name: rename it in your authenticator app, or add the app again under Settings → Security and remove the old one (§1.6).
- **Matrix Report** — **Save report** on an opportunity's Capability tab keeps the matrix as it stands as a dated, numbered report (earlier ones are kept); it opens as a page you can print or save as a PDF, and the opportunity's Overview shows a **Reports** line with the latest report and the decision (§5.4).
- **Capability Matrix: Yes, Partial %, No** — each required capability is answered **Yes** (tick *Proven by past performance*), **Partial** with how much you cover, or **No** (tick *A partner could cover it*); coverage counts a Partial's own percentage; the capability matrix has its own **Capability** tab, which Evaluate's Capability Matrix button opens (§5.4).
- **Administration → Security** (company admins) — every member with the sign-in methods they hold (passkey, authenticator app, recovery codes left) or **Not set up yet**, and **Reset second step** for a member who lost their device, with a written reason that is emailed to them and kept in the Audit Log (Admin Manual §2.12).
- **No more lockouts at the second step** — a passkey is offered only on the address it was made on (and ForgeAXI names the ones made elsewhere instead of failing); **Email me a recovery link** gets you past the step once when neither your passkey nor your app works; platform administrators keep both a passkey and an authenticator app, and either one gets them in (§1.6).
- **Evaluate: GO, NO-GO or PARTNER** — Pipeline → Evaluate lists every opportunity waiting for the call, each with **Analyze**, **Capability Matrix** and **Decide**, filtered by what it still needs; the decision is kept with the PWin and coverage of the moment, a NO-GO needs a reason category and your own words, a PARTNER lists the teaming partners and subcontractors you already work with; the Solicitations list folded into Evaluate (§5.3.1).
- **Bid email address** — your company gets one ForgeAXI address to register on state portals, primes' supplier portals and bid services; they mail ForgeAXI directly, every email lands in the Bid inbox on Identify → Scout → Enterprise portals, and the AI reads the bids in each alert into finds on the All tab, attachments included when you add one (§5.2).
- **Scout on one page** — Identify → Scout has a source bar (All, SAM.gov, GSA eBuy, GSA email, Enterprise portals, GWACs), one search bar for the nightly scout with Search and Save as nightly scout, and one compact list for every source with Add to pipeline on each row; finds filter by Recommended, Not yet reviewed, All and Skipped; a pasted eBuy RFQ or GSA email appears as the same row, open on its fields, and adding it keeps you on the page (§5.2, §5.2.2).
- **Amendments filed for you** — for every open pursuit with a SAM.gov notice, ForgeAXI checks SAM.gov daily for amendments and new documents, files them on the opportunity to be read and compared, moves the response date when an amendment does, and tells the owner and the proposal and review teams in the app and by email; **Check SAM.gov now** on the opportunity runs it at once (§5.4 Overview).
- **Scout shows more, and says what it left out** — the Scout tab now opens on **Best first**: everything that fits your codes, the AI's Pursue and Watch with the rest, in one list ordered by fit score, unless the AI has recommended ten or more. The Finds header says **Found N · shown M** and counts the weak fits and the AI's skips separately, and each run note starts with one line saying where notices went: past due, a keyword only in passing, past the 500-find cap, Weak fit, Skipped (§5.2.1).
- **Scout learns from what you decide** — Scout now learns from what happened to its finds: the ones you passed on or marked No-Go (most strongly when the reason was that the scope isn't yours), the ones you took to Capture, Go, a plan or a partner decision, and the pursuits you won or lost. A new find that looks like work you pursued moves up a little, and one that looks like work you passed on moves down, by at most 10 points on top of the capability fit (§5.2.1). It starts only after 20 decided finds (5 or more taken forward) and is held to 5 points until 50. It never hides a find that fits what you do, and it always keeps a few new lines of work in view. An org admin can switch it off or reset it.
- **Scout judges fit to what you do** — every find is now compared with your company's own capabilities (the approved company model, past performance, what you have won), so Scout ranks by what you can do, not only by code and keyword. A find that matches nothing you do is kept under **Weak fit**, counted on the tab and in the run note, and left out of the default views and the AI's review; nothing is deleted (§5.2.1).
- **Scout reads everything that is open** — a company's first scout, and the new **Search every open notice** button on the Scout tab (org admins), read every notice SAM.gov still holds as open in your NAICS codes, up to a year back and past 1,000 per code, instead of the last three days; the best 500 by fit are kept and the run note says how many fit. The nightly scout stays the short window (§5.2.1).
- **Scout reads every notice in your codes** — the nightly scout now keeps every open SAM.gov notice in your NAICS codes and uses your keywords to rank them rather than filter them out, reads up to 1,000 notices per code (it was 100), and its run note shows where the notices went; the AI reviews the 25 best each night and leaves a fifth of your AI allowance for the rest of ForgeAXI (§5.2.1).
- **Two-step sign-in** — every sign-in now asks for a passkey or a code from your authenticator app (or a recovery code) after the password; the first sign-in sets it up; platform administrators keep both a passkey and an authenticator app; sessions end after 8 hours idle or 24 hours (§1.3, §1.6).
- **Next action** — every opportunity and proposal overview opens with what ForgeAXI proposes you do next on that pursuit and why, from rules over its state: the evaluation, the capability matrix, the gate, the proposal, its drafts, compliance, reviews and scan, the outcome and the lessons; an At risk action comes first when the deadline is close; Done and Not now for the owner, Capture and Admin (§5.4 Overview, §6.3 Overview). The Command Center lists the open ones across your pursuits, the pipeline brief builds its priorities from them, the weekly digest email carries yours, and Reports shows how many were taken (§2.2, §5.5, §5.6, §10.1). With **Prepare ahead** on, ForgeAXI does the preparable ones overnight (outline, capability matrix with suggested answers, compliance map, section drafts as tracked insertions, health scan) and the panel says what it prepared for you to review (§4.12).
- **Lessons** — every decided bid's Outcome tab gets lessons ForgeAXI drafts from the outcome, the debrief, the winner analysis and the reviews; a Capture or Admin user confirms each; the drafter, the Evaluation tab, the pursuit brief and the company model read the confirmed ones, and the Lessons page shows which closed the loop (§6.3 Outcome and lessons, §6.4).
- **Company model** — Settings → Company model is ForgeAXI's own account of what your company does, drafted from the profile, the Knowledge base, decided bids and answered capability matrices, and approved by an admin; the scout, the capability matrix's suggestions, the drafter and the pursuit brief read the approved version, and the Command Center says when it has gone stale (§4.17).
- **Capability matrix** — on an opportunity's Capability tab, ForgeAXI lists the capabilities the parsed solicitation requires and you assess the company against each; the answers give a coverage score, say whether a partner is needed, and feed PWin. **Suggest answers** pre-fills them from the solicitation's scored matrix, earlier capability matrices, past performance and the Knowledge base, and nothing counts until you confirm it (§5.4 Evaluation).
- **Stage names** — the opportunity stages now read Identified · Evaluated · Qualified · Captured · Developed · Submitted · Closed-Won · Archived; Pre-proposal and Writing became one Developed stage (§5.0).
- **The pipeline funnel** — the pipeline page draws a real funnel, one segment per stage from Identified to Won; click any segment for the opportunities behind it (§5).
- **A new look** — ForgeAXI now follows the EnableNow design system: white paper in light mode, a dark mode, Host Grotesk text and Geist Mono labels, one blue accent and a small blue diamond that marks where you are (§2.0).
- **Tabs, tags and tables** — tabs are plain text with the diamond on the current one; colour-team, stage, category and relationship tags are neutral labels; header figures sit on a hairline; lists and tables are open rows rather than boxes (§2.0).
- **Back links** — "Back" and "← …" actions are now text links beside the page's buttons (§2.0).
- **Emails** — verification, reset, invite, review and notification emails use the same light look (§1.2).
- **Sign-in limits** — 10 attempts per email in 15 minutes (§1.3).
- **Request a trial** — anyone with a company email can ask for a 14-day trial workspace; editing never stops when a trial ends, only AI pauses (§1.0).
- **API access** — admins create read-only API tokens to connect ForgeAXI to a CRM or BI tool (§4.15).
- **Your company's SAM.gov API key** — admins set the company's own key, tested with SAM.gov before it is saved (§4.16).
- **Add-ons on your plan's invoice** — token top-ups, extra seats, extra storage and feature unlocks, added, changed or removed with proration (§4.14).
- **Templates on your plan** — building and editing proposal templates is part of some plans; existing templates always keep working (§4.14).
- **Reports** — win rate by agency, NAICS and set-aside, the stage funnel and twelve months of created vs won, each downloadable as CSV (§5.6).
- **House style by volume** and the **Voices** tab — volume-specific writing rules, and a side-by-side of how each author writes on a proposal (§6).
- **Review reminders you can see** — each in-progress round shows when the next reminder goes out and to whom, and can keep its own pace (§6).
- **Who's here** — a section's header shows which teammates have it open (§6).
- **Contacts** — download the list as CSV; agency award history refreshed overnight (§7.5).

---

## 1. Getting started

### 1.0 Request a trial

New to ForgeAXI and not invited by a colleague? Open **https://www.forgeaxi.com/request-trial** (or **Request a trial** on the sign-up page) and enter your name, **company email**, company, and optionally your job title and what you'd like to try. Personal mailboxes (Gmail, Outlook, Yahoo …) and throwaway inboxes can't request a trial, and if your company is already on ForgeAXI you'll be asked to get an invitation from its admin instead. We review every request; once approved you get an email inviting you to your own workspace with a **14-day trial**. When the trial ends your work stays and editing carries on; AI features pause until your admin chooses a plan.

The same deliverability rule as sign-up applies: an address whose domain receives no email is refused with "That domain does not receive email", since the approval would be sent there.

### 1.1 Create your account

Open **https://www.forgeaxi.com/sign-up**.

![Sign-up card](docs/images/sign-up.png)

Fill in:
- **Name** — how we'll display you in the app: the name colleagues know you by, 2–80 characters of letters, spaces, hyphens and apostrophes (any alphabet; no numbers, links or email addresses)
- **Work email** — used for verification and sign-in; throwaway inboxes (Mailinator, YOPmail and the like) are not accepted, and the domain has to receive email: a misspelt or dead domain is refused with "That domain does not receive email" before anything is created, so the verification link can actually arrive
- **Password** — at least 10 characters, with an uppercase, a lowercase, and a digit
- **Confirm password**

Click **Create account**. You'll see a "Check your inbox" screen. If an account with that email was created earlier but never verified, nothing about it changes (not the password, not the name): the verification email is sent again, and the person who owns the inbox finishes with it, or with **Forgot password?**, which sets a new password and verifies the address in one step.

### 1.2 Verify your email

Emails from ForgeAXI (verification, password reset, invitations, review assignments and notifications) share one light layout: a white card on a pale background, the blue ForgeAXI mark, ink text and a blue button.

Look for an email from `ForgeAXI <noreply@forgeaxi.com>` (the address your administrator set, if different) titled **"Verify your email for ForgeAXI"**. Click **Verify email** (or paste the link into a browser). The link expires in 24 hours.

**Did not get it, or the link expired?** Sign in with your password: ForgeAXI says the address is not verified yet and offers **Resend verification**; the same button is on the page an expired link opens. The reply is the same whether or not the address has an account waiting, and three requests an hour is the limit. Until the address is verified no sign-in opens ForgeAXI, whether by password or by Google / Microsoft.

![Verification email](docs/images/verify-email.png)

After verification you land on the sign-in page with an **Email verified** confirmation.

### 1.3 Sign in

On **https://www.forgeaxi.com/sign-in** enter your email + password and click **Sign in**.

![Sign-in card](docs/images/sign-in.png)

If your organization uses SSO, use **Continue with Google** or **Continue with Microsoft** instead. A Google or Microsoft sign-in opens the ForgeAXI account it is already connected to. It never attaches itself to an existing account just because the email address matches: if you created your account with a password, sign in with the password (the page says so), and the Google or Microsoft route becomes yours only through an invitation to that address. Someone with no ForgeAXI account gets one this way only through an invitation, or where self-service sign-up is open. Microsoft sign-ins work only from the Microsoft organizations your administrator has allowed, and a provider that has not verified your address is refused.

After you sign in, ForgeAXI returns you to the page you were trying to open, but only when it is a page inside ForgeAXI; a link that points anywhere else (including one written with a backslash, such as `/\example.com`) takes you to the Command Center instead.

**Not verified yet.** With the right password on an address that never verified, the page says so and offers **Resend verification** (§1.2). A wrong password gets the usual "incorrect email or password", whatever the address's state.

**The second step (BL-STAB-8).** After your password, or after Google / Microsoft, ForgeAXI asks for the six-digit code from your authenticator app (or one of your recovery codes) before anything opens; see §1.6. You have ten minutes for it, five wrong codes lock it for 15 minutes, and the first sign-in after the release (or after an administrator's reset) takes you to a set-up page instead if you have no passkey or authenticator yet.

**Too many attempts.** To stop password guessing, ForgeAXI allows 10 sign-in attempts per email address in any 15 minutes. After that, sign-in is refused (it shows the usual "incorrect email or password" message, even with the right password) until the 15 minutes pass. Wait, then try again, or use **Forgot password?** if you are unsure of your password.

### 1.4 Forgot your password

Click **Forgot password?** below the sign-in form. Enter your email — you'll get a reset link (valid for 1 hour). This works for every account, including one you created with **Continue with Google / Microsoft** (it simply sets a password on it) and one where you were invited but never finished creating a password. If no email arrives, contact your administrator: they can issue the reset link from the admin portal and send it to you directly.

### 1.5 Accepting an invitation

If a teammate invited you, your email has a link that looks like:
```
https://www.forgeaxi.com/sign-up?invite=...&id=...
```

Clicking it lands you on a sign-up page pre-filled with your email (you can't change it). Enter your name + password and click **Accept and create account**. You'll be signed in immediately and placed in your teammate's organization with the role they assigned you.

If that email already has a ForgeAXI account, the form says so and changes nothing about it: the link proves the inbox, not the account, so it never sets a password or a name on an account that exists. Sign in with your existing password (or use **Forgot password?**, which also proves the inbox and verifies the address) and the invitation is accepted at that sign-in; the link stays valid meanwhile.

If your organization uses SSO, you can instead go to the sign-in page and use **Continue with Google / Microsoft** with the invited email address: the invitation is matched to that address and accepted automatically. Your admin may also hand you the invite link directly (for example in chat) — it is the same link the email carries.

By default you can only join the organization that owns your email domain. If you were invited to an organization from a different domain, the invitation is held until a platform administrator approves it: you will not receive the email until then, and a link that lands on **Invitation awaiting approval** means exactly that. Once approved, the invitation arrives as described above.

---

**A link you were handed, not emailed.** When your admin copied the link and sent it some other way (chat, a text), the account is created but your address is not yet verified: ForgeAXI emails you a verification link right after you set your password, and sign-in waits for it. A link that arrived in your inbox needs no further step.

### 1.6 Two-step sign-in (BL-STAB-8)

ForgeAXI asks for a second step at every sign-in: after your password (or Google / Microsoft), a passkey or a six-digit code from an authenticator app on your phone. **Settings → Security** is where you set it up.

- **Add a passkey.** Click **Add a passkey** and your browser does the rest: Touch ID, Windows Hello, a security key, or a password manager keeps the key and confirms it with a touch or a look at the second step. The button is there when your browser can make passkeys; a passkey made on a phone or in a password manager usually follows you to your other devices, one made with a security key stays on that key. Name each one if you like ("YubiKey", "MacBook").
- **Add an authenticator app.** Click **Add an authenticator app**, open any authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy and the like), scan the QR code or type the key shown beside it, then enter the six digits the app shows and click **Confirm**. The app counts only once a code has confirmed it. You can name each one ("Phone", "1Password") and hold up to three.
- **Recovery codes.** Your first authenticator comes with ten single-use recovery codes, shown once: save or **Download** them. A recovery code works in place of an authenticator code if you lose your phone, and each works once. **Replace** mints ten new ones (and voids the old) when you run low or think they were seen; it asks for a current code first.
- **Remove one.** **Remove** beside a passkey or an app asks for a current code from one of your authenticator apps (or a recovery code). Removing the last factor also voids your recovery codes; you set up again from the start. Passkeys and apps together count towards the three.
- **Platform administrators** keep two ways in: a passkey **and** an authenticator app, so one that stops working (a new phone, a site address that changed) never locks them out. Either one gets them past the second step, and they choose which at each sign-in. The first sign-in sets up both; while one is missing, a strip across the top of every page says which and links here. It never stops them getting in.
- **A passkey belongs to the address it was made on.** Made on www.forgeaxi.com, it works there; one made on an older address (www.sysgov.com) can't be used on the new one. The **Second step** page offers only the passkeys that work where you are and names the others, so use your app or a code and add a new passkey here.
- **The name in your authenticator app.** ForgeAXI names the entry after its address, **ForgeAXI (forgeaxi.com)**. The app stores the name when you scan the code, so an entry added under an older address keeps the old name. Its codes still work; to change the name, rename the entry in the app (most apps allow it) or add the app again here and remove the old one.
- **Codes and time.** A code is good for about a minute around the moment it is shown. If every code is refused, check that your phone sets its time automatically.
- **Change your email address.** The **Email address** panel shows the address you sign in with; **Change** asks for the new address and a current code, then sends a confirmation link to the new inbox and a notice to the old one. Nothing changes until the new inbox clicks the link (24 hours); until then you keep signing in as before, and **Cancel the change** withdraws it. Once confirmed, every open session is signed out and you sign in with the new address and your usual password and second step; your authenticators, recovery codes and Google / Microsoft links stay. The new address is checked like a sign-up's: a work address whose domain receives email, not one another account uses. An administrator cannot change your address for you; if you have lost access to the old inbox and have no second factor, ask a platform administrator to reset your two-step sign-in and then change the address yourself, or ask your workspace admin to invite the new address.

**At sign-in.** Every sign-in asks for the second step: after the password (or Google / Microsoft), the **Second step** page offers **Use a passkey** when you have one, and takes a code from your authenticator app or a recovery code; only then does ForgeAXI open. The step has ten minutes; after that, sign in again. Five wrong codes lock it for 15 minutes. A recovery code works once; when you are down to two, ForgeAXI sends you to Settings → Security after the sign-in so you can replace them. With no authenticator yet (your first sign-in after the release, or after a reset), sign-in takes you to **Set up two-step sign-in** first; adding the passkey, or confirming the app's first code, is the second step for that sign-in. There is no "remember this browser": the second step is asked every time.

**Sessions.** You are signed out after 8 hours without using ForgeAXI and 24 hours after signing in whatever happens; the editors save as you work, so nothing is lost. Disabling your account, resetting your password or a two-step reset by a platform administrator ends every open session at its next request, and a platform administrator can end everyone's sessions at once (you simply sign in again).

**A change of address you did not ask for?** The old inbox is told when a change is requested and again when it goes through. Cancel it under Settings → Security and change your password; if it already went through, contact your administrator at once.

**Can't use your passkey or app, and no recovery code?** On the **Second step** page, click **Email me a recovery link**. ForgeAXI sends a link to the address you sign in with. It works once, for 15 minutes, and only in the browser where you just entered your password, so your email alone is not enough. Open it, click **Continue with the recovery link**, and you land on Settings → Security to add a new passkey or app, remove the one you lost, and replace your recovery codes. You and every platform administrator get an email saying a recovery link was used, and the Audit Log records it. Three links a day at most; each new one replaces the last.

**Lost your phone, passkey and recovery codes, and your email too?** Ask a platform administrator for a two-step reset. They confirm who you are, then remove your authenticators and recovery codes and email you their reason; your password is unchanged, and your next sign-in takes you through **Set up two-step sign-in** again with new recovery codes. If you get that email without having asked, contact your administrator before signing in.

**Lost everything?** Without your phone and your recovery codes, a platform administrator resets your two-step sign-in (with a written reason, and you are emailed); you then set it up again at the next sign-in.

## 2. The app layout

### 2.0 Look and feel

The product is **ForgeAXI** (it was FORGE), and it wears the ForgeAXI brand: the logo at the top of the side menu (the emblem alone when the menu is collapsed), Midnight and Ice for colour, Inter for text. A few conventions hold on every page, in light and dark mode (the moon button in the top bar switches):

- **Midnight and Ice.** In light mode the page is white, the text and the main buttons are Midnight (a deep navy), and Ice (a bright cyan) appears sparingly; links and the marks that show where you are use a deeper shade of Ice so they stay readable on white. In dark mode the page is Midnight, the text is white, and Ice is the colour of links, marks and the main buttons. A small **diamond** in that accent marks the current sidebar item, the current tab and the page's label above its title.
- **Status colours mean one thing.** Green is done or won; red is blocked, lost or mandatory; amber is attention or partial; Ice (the accent) is in progress; indigo is analysis or review; grey is not started. They are used for status only.
- **Tags are neutral.** Colour-team and stage tags (Pink, Red, Gold, White Gloves, S1–S6) are an ink label with a small diamond in the team's colour. Compliance categories (Section L, M, C, FAR), evidence kinds, knowledge kinds, company relationships and key-date types are plain grey labels. On a solicitation's key dates, the colour shows how close a date is: grey for past, amber within 7 days, ink otherwise.
- **Tabs** are plain text; the diamond shows on the current tab and on the one under your cursor. The sidebar's group headers are small mono labels with a **+** or **−**.
- **Page titles** sit on one line at any width, at a regular weight; a long title ends in "…" and shows in full when you hover over it.
- **Figures and lists.** The tiles under a page title are ink figures on a thin line (only error counts use red). Lists and tables are open rows with a hairline between them, and hover shades a row. The same holds for the rows inside a panel that carry their own controls (a teammate with its remove button, a reviewer with its checkbox, a setting with its toggle) and for a form that opens inside a panel: a hairline above, no box around it.
- **Buttons and secondary links.** Every button is the same size, in one of three looks: solid for the main action (Midnight in light mode, Ice in dark mode), a light button for the others, and plain text for quiet toolbar actions. The action beside a main button that only steps back ("Cancel", "Close", "Dismiss", "Done", "Back", "Open …") is a text link in ink, the accent colour when you hover, not a button.
- **Text.** Running sentences are set in the body font; mono is for labels, numbers and identifiers.

After signing in you'll see the main **app shell**:

![App shell](docs/images/app-shell.png)

- **Left sidebar** — collapsible navigation with a wide mode (full labels + mono group headers with **+/−**, the current page marked with a diamond) and an icon-rail mode (icons only, hover to see labels). Click the chevron at the top to toggle. Groups: Command Center, Operations, Opportunities, Customer Relations, Platform Intelligence, Help, and Platform Administration (superadmin only). Operations + sub-pages are gated to org admins. Sub-items render with tree-connector lines so the hierarchy stays visually obvious. See §2.2 for the full nav structure.
- **Top bar** — the mobile hamburger, the **⌘K search box** (find a page or a record, or ask the Brain — see §2.1.1), live session clock, Settings shortcut, and your avatar
- **Content area** — changes with the page you're on
- **User identity card** — pinned at the bottom of the sidebar. Shows your name, email, and active org. Click your avatar in the top bar (or the identity card directly) to open the user menu.

The top-right avatar is your **user menu**. Click it to see your name/email and sign out.

### 2.1 Sidebar navigation — three workspaces

The sidebar shows one **workspace** at a time, scoped to the hat you are wearing (BL-NAV-WORKSPACES). People who wear more than one see a **Workspace** switcher under the ForgeAXI mark (three segments: Workspace · Company admin · Platform admin; lettered squares W · C · P when the sidebar is collapsed); everyone else sees only their own.

| Workspace | Who | What it contains |
|---|---|---|
| **Workspace** (subtitle "Proposal Ops") | every member | Command Center; **Opportunity Management** (Dashboard; Pipeline, and under it the eight lifecycle stages Identify, Evaluate, Decide, Capture, Plan, Develop, Deliver, Measure, with Scout and Create under Identify); Customer Relations (Customer contacts, Follow-ups owed, New contact, Import contacts); Platform Intelligence (Company Search, Add company, ForgeAXI Brain, Loss intelligence, Lessons, Awards & recompetes, 8(a) firms, Watchlist, Saved searches, Reports, Knowledge, Knowledge import, USAspending import, New knowledge entry); Operations Management (Settings, Integrations, AI Engine, Company model, Security, Notifications); **Administration — org admins only** (Users & Roles, Security, Billing, Templates, API access, Notification rules, Audit Log); Help (User guide, Admin guide for admins, FAQ) |
| **Company admin** | org admins | People (Users & Roles); Organization (Settings, Billing, Templates, Integrations, AI Engine, API access); Governance (Notification rules, Audit Log); Admin guide |
| **Platform admin** | platform superadmins | Organizations & users (Overview, Organizations, Platform users, Trial requests, Source requests — the first three are the SuperAdmin portal's tabs, in the portal's order; a menu click opens the tab and a tab click updates the menu); Commercial (Subscription tiers, AI usage & costs, Promo codes); Operations (Background jobs, Production errors, Database migrations, SBA 8(a) registry, cross-tenant Audit Log); Admin guide |

**The lifecycle (BL-NAV-LIFECYCLE).** ForgeAXI's proposal lifecycle is **Identify → Evaluate → Decide → Capture → Plan → Develop → Deliver → Measure** (Decide was added in December 2026, BL-NAV-DECIDE). Under **Opportunity Management**, **Pipeline** opens the funnel as before, and the eight stages sit under it in the sidebar: each is a page at `/pipeline/<stage>` with the **chevron** across the top showing where you are, every chevron a link to that stage. The same chevron sits on every opportunity and proposal, lit at the stage that pursuit is in. **Identify** holds two tabs: **Scout**, the nightly finds and every source to bring opportunities in from, on one page (§5.2), and **Create**, one page to start from a solicitation document or fill in an opportunity by hand (§5.3); what you add lands in the pipeline at Identified. **Evaluate** lists what was identified and still needs its capability matrix completed; **Decide**, the opportunities whose capability matrix is complete, waiting for the call; **Capture**, the Go decisions; **Plan**, the captured pursuits being planned; **Develop**, the ones with a response in the works, with the proposals list one click away; **Deliver**, two lists: **Ready to deliver** shows the opportunities still in Develop whose proposal has reached Gold or White Gloves, each with its due date and its sign-off line (for example "3 of 5 colour teams signed off; Green not run; White Gloves open"), and **Delivered** shows the submitted ones, each with how and when the proposal went and to whom, the newest reply (what it is and its date) and, in blue, how many replies came since your team's last message; **Open Deliver** on either list opens the opportunity's Deliver tab. That count is of replies received after the last submission or answer sent from ForgeAXI; ForgeAXI does not track who has read a reply, so it does not drop when a reply is only opened; **Measure**, the wins, losses and no-bids, with Reports, Lessons and Loss intelligence one click away. **Evaluate** has its own list and the GO / NO-GO / PARTNER decision (§5.3.1); the other stage pages list the opportunities at the matching pipeline stage and link to the work, and their own tools arrive stage by stage (the plan on Plan, the draft on Develop, sign-off, Send from ForgeAXI and Record submission on the opportunity's Deliver tab). The other groups are unchanged. ⌘K still finds the old pages by name (Import from SAM.gov, Paste from eBuy, Paste GSA email, New solicitation, In-flight proposals, New proposal); the Solicitations list is now part of Evaluate.

**A folding menu.** One group is open at a time: opening a group folds the others, and the group of the page you are on is always open. Inside Opportunity Management, Pipeline and Identify fold too: click the **+** beside them, and they open on their own when you are on a page inside them. The fold state of the groups is remembered in this browser.

The everyday Workspace is the complete map of the product: everything a member can open is listed there, and an admin also sees the Administration group in the same tree, so administering the organization never requires switching (BL-NAV-RESTORE). Regular members never see the Administration group or the Admin guide.

The workspace you pick with the switcher sticks: it stays while you open pages it lists (an admin opening Users & Roles from the everyday tree stays in it), and only changes when you open a page it does not list — a platform-admin URL opens the platform workspace, a bookmark opens the workspace that lists it. A superadmin with no tenant membership lands in Platform admin, which has no tenant pages at all; to work inside a tenant they use **Assume identity** on the tenant's page.

#### 2.1.1 ⌘K — find anything, ask the Brain

Press **⌘K** (Ctrl+K on Windows) anywhere in the app, or click the search box in the top bar, to open the command palette. One box does three things as you type:

- **Go to** — every page your sidebar lists, ranked by how well its name matches ("scout", "ai eng", "new prop"). You only ever see pages you can open: members never see the Administration or Platform admin pages here.
- **In your workspace** — opportunities (by title, agency or solicitation number), proposals, solicitations, companies (by name or UEI) and knowledge entries of your organization, a few per kind, most recently touched first.
- **Ask the Brain** — type a question ("What did we do for NAVSEA?", "Do we hold a CMMI appraisal?") and press Enter on the *Ask the Brain* row (it sits first when your text reads as a question, last otherwise; any text of six characters or more can be asked). The answer is written **only from your own Brain** — knowledge entries and imported documents — in a few sentences that cite their sources by number, with the cited sources listed underneath as links; a source marked *won* comes from a winning proposal. When the Brain has nothing that answers, it says so and suggests what to add. **Confidence** is how completely the sources answered. If AI is not enabled for your plan, or the monthly AI request quota is spent, the row explains why instead. While the palette searches or the Brain answers, a link you click opens at once (BL-STAB-15); the answer is then not shown.

↑/↓ move, Enter opens the highlighted page or record (or asks), Esc closes (or, on an answer, goes back to the box). Brain questions are recorded in the Audit Log as `brain.answer`.

The older single-tree description below is kept for reference; the group-visibility rules are unchanged (admin-only children still hide from members).

Each group is collapsible — click the group header (or its chevron) to fold its children. Group visibility depends on your role: Operations Management only shows for org admins; Platform Administration only shows for superadmins.

| Group | Children | Who sees it |
|---|---|---|
| **Command Center** | (none — direct link to `/`) | Everyone |
| **Operations Management** | Audit Log, Notification rules, Users | Org admins |
| **Opportunities** | Opportunities Dashboard, In-flight Proposals, New Proposals, Pipeline, Companies | Everyone |
| **Customer Relations** | Customer contacts, Follow-ups owed, New contact, Import contacts | Everyone |
| **Platform Intelligence** | Knowledge base, Watchlist, Firms, Awards, Solicitations | Everyone |
| **Brain** | (direct link) | Everyone |
| **Help** | User Guide, Admin Guide, FAQ | Everyone (admin guide only for admins) |
| **Platform Administration** | SuperAdmin portal, Audit log (cross-tenant), Tiers, Promo codes | Superadmins |

**Collapse to icons.** The chevron at the top of the sidebar toggles between **wide mode** (full labels) and **icon-rail mode** (icons only). Icon mode is what you want when you need a wider content area — the labels still appear on hover. Your preference persists across reloads.

**Tree-connector lines** render under sub-items so the hierarchy stays obvious at a glance, even in icon-rail mode.

**User identity card** at the bottom of the sidebar shows your name, email, and active org. It replaces the older ForgeAXI Brain promo card — direct way to confirm "am I in the right tenant?" before you click anything destructive.

### 2.2 Command Center vs. Opportunities Dashboard

The default landing page after sign-in is the **Command Center** (`/`). It's the at-a-glance home — a 10-tile stage grid for opportunities (count + value range + due hint per stage), a "Next deadline" panel highlighting the soonest non-past-due opportunity, and a "Proposal stages" breakdown. Clicking any tile **navigates** to the Opportunities Dashboard pre-filtered to that stage.

The last tile, **Expired**, counts the opportunities at Identified or Evaluated whose response date has passed (BL-EVAL-EXPIRED, December 2026). They are counted there and not at their stage, and "Active opportunities" at the top leaves them out; the tile opens the list of them. An opportunity moves there the day after its response date (days are counted in UTC) and returns to its stage by itself when the date is changed. Nothing is deleted.

A tile's red **past due** count means an open pursuit at a later stage (Qualified, Captured, Developed) whose response date has passed and needs cleaning up. On the due day itself the tile reads "due today". Submitted, Won, Lost and No bid tiles never show it: those pursuits are past the date by definition. The figures under the page title and on the tiles are plain counts ("6", not "06"). The Proposal stages, Recent proposals and Quick links panels are open rows with a hairline between them.

**Next actions (BL-NEXT-ACTION).** When ForgeAXI's rules propose actions on live pursuits (§5.4 Overview), the Command Center lists up to eight of them, your own pursuits first, grouped by pursuit with its stage and days to the due date; an **At risk** action is marked in red and the panel's eyebrow counts them. Each line opens where the action is done. The panel is absent when nothing is proposed.

Two panels appear only when there is something to say. **Needs attention** lists open work that looks like a recompete of a pursuit you already decided. **PWin movers** (BL-AIP-7b) lists the live pursuits whose calibrated PWin moved most over the last seven days — from → to, the stage, the model's confidence, and the one or two factor changes behind the move (an evaluation that was scored, an incumbent that appeared, a proposal whose readiness changed). Every night ForgeAXI freezes the model's estimate for each live opportunity when it changed, so a move is always explained by something that happened in your pipeline. The same panel, longer, is on **ForgeAXI Brain** (`/intelligence`).

The **Opportunities Dashboard** (`/opportunities`) is the same tile grid plus an editable filter + search + the per-opportunity list. Clicking a tile here **filters in place** rather than navigating.

Both pages source from the same `getOrganizationSnapshot()` aggregate, so the numbers can't disagree. Mutations on either page (creating an opportunity, advancing a stage, closing a review, etc.) refresh the Command Center on the next nav with no manual reload.

#### 2.2.1 Getting started from your UEI (org admins)

Until your organization has a UEI, its NAICS codes, scout keywords and a capability statement, org admins see a **Getting started** panel at the top of the Command Center (members never see it, and it disappears on its own once the four are in place): Step 1 reads **Done** only when the profile has a UEI **and** at least one NAICS code, because step 2 starts from the codes. If SAM.gov sent none, step 1 says so and links to **Settings**, where you type the primary NAICS code (and any others) and save; **Propose a starting setup** then becomes active.

1. **Your SAM.gov registration** — enter your 12-character Unique Entity ID and click **Pull from SAM.gov**. ForgeAXI fills in the company profile (name, address, CAGE, NAICS codes, set-asides) exactly as **Settings → Sync from SAM.gov** would. If the panel says SAM.gov lookups need a key, a company admin adds the company's SAM.gov API key under **Settings → Integrations** (§4.16), or fill the profile by hand under Settings.
2. **A starting setup, proposed by the AI** — click **Propose a starting setup**. From the registration alone the AI drafts a **capability statement** (bracketed placeholders such as `[contract number]` mark facts only you can supply — it never invents contracts, customers or staff), picks **scout keywords**, suggests **extra NAICS to watch** and names **target agencies** with a reason each. Edit the text, remove or add keywords (Enter adds one), remove codes or agencies, then **Save to ForgeAXI**: the keywords and extra NAICS go to the Scout profile (added to anything already there), the statement becomes a knowledge entry tagged `onboarding` that the Brain can cite, and the target agencies are kept with it. Tick **Run the scout now** to get the first overnight-style finds without waiting for the night: the setup is saved at once and the search runs in the background (BL-STAB-15); the ribbon says what it found. **Propose again** asks for a fresh proposal.

If AI is not enabled for your plan the second step explains why; when the platform runs without a live AI provider the proposal is built from the registration only and says so.

---

## 3. Roles & responsibilities

Every membership in an organization carries exactly one role. Your role decides which buttons are enabled, which tabs you can edit, and what ForgeAXI will let you submit. Roles are assigned by an organization admin on the **Users** page; you can see your own role on your row in the Members panel (or in the top-right user menu in a future release).

The seven roles, and what each is responsible for:

| Role | Owns | Can edit | Read-only |
|---|---|---|---|
| **Admin** | Organization configuration, member roster, role assignments | Everything in the org — settings, opportunities, proposals, companies, users | — |
| **Capture** | Identifying and qualifying opportunities; recommending pursue / no-bid | Opportunities (all tabs), companies, knowledge base | Settings, Users |
| **Proposal** | Running the proposal lifecycle for assigned proposals; scheduling reviews; closing them out | Proposals (all tabs), opportunities they're owner on | Settings, Users |
| **Author** | Writing the sections they're assigned | Their assigned proposal sections, their own activity notes | Other authors' sections, settings |
| **Reviewer** | Casting a verdict on color-team reviews they're assigned to | Their own review verdict + comments | Section text outside review windows, settings |
| **Pricing** | The price volume and cost narrative on assigned proposals | Pricing-kind sections, related compliance items | Other section kinds, settings |
| **Viewer** | Read-only access for stakeholders, executives, audit reviewers | — | Everything in the org |

A few things to keep in mind:

- **Roles are checked server-side, not just in the UI.** A Viewer who tries to POST to an edit endpoint gets a 403 even if they craft the request by hand. Don't rely on the absence of a button as your only safety net.
- **Assignments override role gates in one direction only.** Being named Author on a section lets you edit that section even though Authors can't edit arbitrary sections. Being named Reviewer on a review lets you cast a verdict. Assignment never *expands* you outside your role — a Viewer named as a reviewer still can't submit a verdict; they'd need to be at least a Reviewer.
- **Admins can change anyone's role at any time.** The change takes effect on the user's next request; they don't need to sign out. Your previous role's permissions are revoked immediately.
- **Your role is per-organization.** If you ever belong to more than one org, you can be Admin in one and Author in another.

If a button is greyed out and you think it shouldn't be, check your role in **Users → Members** (or ask your admin). Don't ask for a higher role just to clear a single warning — the role you carry determines what ForgeAXI expects you to be accountable for.

---

## 4. Organization settings

Go to **Settings** in the sidebar (or click Settings in the top-right).

Only organization admins can edit these fields. Everyone else sees them read-only.

![Organization settings page](docs/images/settings-org.png)

The page has four tabs. Right now only **Organization** is active.

### 4.1 Entity banner

At the top: your organization's name, UEI, CAGE code, data source (Manual / SAM.gov), and last sync time.

### 4.2 SAM.gov sync (admin only)

Paste a **UEI** and click **Sync from SAM.gov**. We pull the registered entity's name, address, registration IDs, primary NAICS, NAICS list, socio-economic certifications, and contact POC — then overwrite those fields in your org profile. A field SAM.gov does not send is left as you had it, never blanked, and a sync only ever ticks a designation, it does not untick one; the line under the button names what SAM.gov did not send (often the phone, the email and the NAICS codes) so you can fill those in and **Save changes**.

![SAM.gov sync](docs/images/settings-samgov-sync.png)

A success message confirms which entity was imported.

### 4.3 Identity & Primary contact

Legal name, website, and primary point-of-contact (name, title, phone, email). Phone and email are validated — bad formats show a red error and block Save.

### 4.4 Address

Line 1, Line 2, City, State, ZIP, Country. For US addresses State must be a 2-letter code (auto-uppercased). ZIP is 5 digits or 5+4.

### 4.5 Registration IDs

UEI (12 alphanumeric), CAGE code (5 alphanumeric), DUNS (9 digits — optional, SAM.gov is deprecating this field).

### 4.6 Security & compliance

Company and employee **security clearance level** (None / Confidential / Secret / Top Secret / TS/SCI) and **DCAA compliant** toggle.

### 4.7 Classification

- **Primary NAICS** — 6-digit code
- **NAICS list** — additional NAICS codes your org pursues
- **PSC codes** — Product/Service Codes

Used to filter SAM.gov opportunity and entity search, so keep them accurate.

### 4.8 Socio-economic

SBA 8(a), Small Business, SDB, WOSB, SDVOSB, HUBZone checkboxes.

### 4.9 Contracting vehicles

Chip selector pre-populated with civilian (GSA MAS, CIO-SP4, etc.) and DoD (SEWP, ITES-3S, SeaPort-NxG, etc.) vehicles. Add custom ones.

### 4.10 Past performance

Add rows with customer, contract name, value, period start/end, description. Used as evidence in proposals.

### 4.11 Search keywords

Tag-based editor for terms that describe your core competencies. (Future phases will use these for opportunity matching.)

### 4.12 AI Engine — budget, routing and draft quality (admins)

**Settings → AI Engine** opens with the control panel (BL-AIP-7c). Under it, org admins see **Use per person** (BL-AI-COST): for this month, each person's AI requests, their share of the company's, the tokens they used and how many of their requests were refused at the monthly limit. "Scheduled work, or not recorded" is AI that ran on its own (the nightly Scout, background reading of documents) and requests made before 2 December 2026, when ForgeAXI began recording who made each request. Members don't see the table. **Monthly limits** (BL-AI-COST part 2), also for org admins only, sets how many AI requests a month a person or a feature may make: a limit for everyone, a person's own limit (which replaces the one for everyone, higher or lower) and a limit for any AI feature, each shown beside the requests made so far this month. Leave a box blank for no limit, then **Save limits**; a new limit applies to the next request, and each change is in the Audit Log. When a person reaches their limit, or a feature reaches its limit, the AI does not run and they see why, for example "You have used your 200 AI requests for December, the monthly limit your company admin set for you. It resets on 1 January". Every screen that uses the AI says it (BL-AI-COST part 2b). Some keep a version that needs no AI and show the message beside it: Ask ForgeAXI quotes its best source ("AI limit reached · quoted source"), **Suggest graphics** and the review **AI summary** are read from the section's words or the comments, and Getting started builds its proposed setup from your registration. The others stop and say so: compliance pre-flight and auto-map (keeping what they did before the limit), Build capability matrix, **Analyze**, reading a bid email, and **Run the Scout now** ("Triage stopped: …"). A new proposal whose outline could not be read from the solicitation is created with the template's outline, and the form says why before you open it. A person's limit never stops AI that runs on its own (the nightly Scout); a feature's limit does. Your company's monthly budget still applies on top of these limits. **Warnings** (BL-AI-COST part 3): when your company has used 80% of its monthly AI tokens or requests, every org admin gets an inbox notice ("AI limit") and an email; when it reaches the limit, another, saying the AI is paused for everyone until the 1st. Each is sent once a month. To keep the AI running, an org admin can raise the budget above, up to what the plan includes. **Monthly AI budget** shows this month's tokens and requests against your cap — the lower of your tier's cap and a budget you set here — with the pace so far, the projected month-end total, the day the cap would be reached at that pace, and tokens per day as bars. An org admin can set a token and a request budget; a budget can only lower the tier cap (a value at or above it clears it), and once the lower of the two is reached the AI refuses further calls this month until the 1st. **Model routing by feature** lists every AI feature with its default model class (fast, standard or strong), the model it will actually request and this month's calls, tokens and errors; an org admin can move a feature to another class from the row — for example run section drafting on the fast class during a crunch, or opportunity triage on the strong class — and the change applies on the next call. A feature whose model was pinned by a platform admin shows "pinned by platform" and cannot be changed here. Below the panel are the configured providers and the **golden eval** (BL-AIP-5b): every section of a proposal you marked **won** with at least 150 words is a benchmark case. **Run eval (3 cases)** asks the AI drafter to write those sections again from the solicitation context alone (the saved text is withheld) and scores each draft against the text that won — shared vocabulary (45%), length fit (20%), specificity of numbers and names (20%) and placeholder-free prose (15%), plus win-theme coverage when the proposal has themes. Each run is one row keyed by the drafter's prompt version and the model, so after a prompt change you can see whether the drafter moved closer to what wins for you. Three AI requests per run; org admins only. Each case is held out: nothing from its own proposal reaches the drafter (its harvested text, its review comments, its debrief or its tracked-change history), and any other snippet that copies the winning text is dropped. Each case shows a **leak** figure, the share of the winning text that still reached the drafter. Quoted requirements account for some of it; a high figure means that case's score flatters the drafter. Runs marked **holdout** use this method. Earlier runs could see fragments of the answer and aren't comparable with them.

**Prepare ahead (BL-NEXT-ACTION).** Between the budget and the routing panels, **Prepare ahead** is the switch for what ForgeAXI does overnight on the next actions it proposes (§5.4 Overview): build a proposal's outline from Section L, build the capability matrix (one AI request per 40 requirements, like a build by hand) and suggest its answers, map the compliance matrix (high-confidence mappings only), draft the sections nobody has started as ForgeAXI tracked insertions, and queue the health scan. It is on unless an org admin switches it off; it needs AI on your plan, every call counts against the monthly AI budget, and ForgeAXI prepares at most six section drafts per organization per night and one of each other kind per pursuit per night. Everything prepared waits for a person: the outline's sections are empty, the capability matrix's answers are suggestions until confirmed, the drafts are tracked insertions a person accepts or rejects and the section stays Not started until then, and nothing prepared changes a decision, a stage, a status or a submission.

**AI and Search (BL-NAV-LIFECYCLE 5b).** Below Prepare ahead, **AI and Search** controls web research for a proposal's first draft. **Let ForgeAXI research the open web** is off until an org admin switches it on. When it is on and you press **Auto-draft proposal**, ForgeAXI first searches for a few public facts about the customer and the requirement (up to five searches a run), keeps the pages it cites as numbered sources (address, title, the cited text and the date retrieved), and then drafts the sections; a claim from the web cites its page, a claim from your records cites the record. The drafting dialog says what the research did ("5 searches, 6 cited sources", or why it did not search). Nothing about your own company is searched for, and page text is treated as untrusted: it is quoted, never obeyed, and never used for a claim about your company. **Only these sites** limits the search to the sites you list; **Never use these sites** removes sites from what comes back; with neither list the whole open web is used (not only .gov). Sites are bare domains such as agency.gov, with an optional path. **Your own cap** sets a monthly limit on searches; it can only lower what your plan includes. The panel shows searches used and left this month (resetting on the 1st, UTC). A run reserves its searches before it starts and gives back the ones it did not use; when the allowance is spent, research pauses until next month and the drafts use your own records only. If your organization holds **pack searches** (bought by an org admin under **Settings → Billing → Web search packs**, §4.14; the panel's **Buy more searches** link goes there), the panel shows how many are left: they are used only after the month's included searches are gone, they do not expire, and your own cap does not limit them. Research then pauses only when both are at zero. If your plan includes no web searches the panel says so and nothing searches. Research needs the Anthropic AI provider; with any other provider, or with no AI key, the drafts run without it. Only org admins change these settings; the change is audited.

### 4.13 Save / Reset

Changes only persist when you click **Save changes** at the top-right. **Reset** reverts unsaved changes. The Save button is disabled if any field has validation errors.

### 4.14 Billing and add-ons (admins)

**Settings → Billing** shows your plan, when it renews, and the other plans you can move to. Below the plans, **Add-ons** lists what you can add on top of any plan à la carte: a **token top-up** raises this month's AI token cap by its amount (buy several to stack them; a plan with an unlimited cap needs none), **extra seats** and **extra storage** raise your seat and storage limits the same way, and a **feature unlock** turns one feature on — for example Winner analysis on a plan that does not include it. The public pricing page lists the same add-ons under the plans. The line above the list shows your AI token cap this month and how much of it comes from add-ons. An org admin adds one with **Add …**. If you already pay for a plan by card, the add-on goes straight onto your plan's invoice: it counts immediately, your next invoice charges it for the rest of the current period, and from then on it renews with the plan. (A yearly plan with a monthly add-on is the exception: that add-on keeps its own monthly subscription.) Without a card plan, **Add …** goes through the same card checkout as a plan, and the add-on shows as **Active** within a few seconds of returning. Under each add-on you have bought, admins can change how many top-ups you hold (**Update**, prorated) or remove it: one on your plan's invoice is removed at once and the unused time is credited on your next invoice; one with its own subscription is cancelled and stays on until the end of the period you paid for. An add-on marked **Contact sales** is arranged with us and granted to your organization by hand. Everyone can see the list; only admins can buy.

**Web search packs.** Below Add-ons, **Web search packs** shows the pack searches your organization holds and the packs on sale (today one: 500 web searches). **Buy** takes an org admin to Stripe's payment page for a one-time card payment; back in ForgeAXI the searches show within a minute. A pack is extra to the web searches your plan includes each month (§4.12): ForgeAXI uses the plan's searches first and the pack only when those are gone, pack searches do not expire, and your own monthly cap does not limit them. Nothing renews and nothing is charged later: when the plan's searches and the pack are both at zero, web research pauses and Auto-draft carries on from your own records until the next month or the next pack. Packs are sold on plans that include Auto-draft. For a refund, contact support: a refund takes back the pack's unused searches; searches already used stay used.

**Trials.** A workspace on a trial shows the days left in a line under the top bar and under **Current plan**. When the trial ends without a plan, nothing you have done is lost and **editing carries on as usual** — you can still write, create proposals, invite colleagues, upload and export. Only the AI features pause (drafting, chat, analyses and AI checks) until an admin chooses a plan here.

**Default template.** On **Settings → Templates** the organization's default template carries a blue **Default** label and a blue-tinted card, in the app's accent colour (it no longer uses the template's own brand colour).

**Templates on your plan.** Building your own proposal templates (Settings → Templates: new templates, editing, uploading a Word file) is part of some plans. On a plan without it, the templates you already have keep working: they still appear when you start a proposal, and an admin can still choose the default or archive one. Only creating and editing are paused; the page links to Billing.

### 4.15 API access (admins)

**Settings → API access** lets an org admin connect ForgeAXI to other systems — a CRM, a BI dashboard, an internal report — through a read-only API. It is part of some plans (or an add-on); without it the page says so and links to Billing.

- **Create a token** with a name (say what will use it, e.g. "Salesforce sync") and a lifetime: 30 days, 90 days, 1 year or never. The token (`forge_…`) is shown **once** — copy it into the other system straight away; ForgeAXI keeps only a fingerprint and can't show it again. If it is lost, revoke it and make a new one.
- The list shows each token's first characters, who made it, when it was last used, when it expires and whether it is active, expired or revoked. **Revoke** stops it immediately. A workspace can have 20 active tokens. Tokens belong to the workspace, so they keep working if the person who made them leaves — revoke the ones you no longer need.
- **Calling the API.** Send the token on every request as `Authorization: Bearer forge_…`. Everything is read-only JSON:

| Endpoint | Returns |
|---|---|
| `GET /api/v1/me` | The workspace and token you are calling with |
| `GET /api/v1/opportunities` | Pipeline opportunities, newest change first |
| `GET /api/v1/opportunities/{id}` | One opportunity, with its description |
| `GET /api/v1/proposals` | Proposals, newest change first |
| `GET /api/v1/proposals/{id}` | One proposal with its section outline (titles, status, word counts — not the text) |
| `GET /api/v1/proposals/{id}/sections/{sectionId}` | One section with its text as plain text (`text`) and HTML (`html`), plus its Section L brief (`instructions`). The text is the final view your PDF and Word exports show: suggested insertions kept, suggested deletions dropped. `hasPendingChanges` is `true` while suggestions are still open |

  Lists take `limit` (1–100, default 50), `stage` (an opportunity or proposal stage), `updated_since` (an ISO 8601 date-time — handy for syncing only what changed) and `cursor`: each page returns `nextCursor`; pass it back to get the next page, until it is `null`. For example: `curl -H "Authorization: Bearer forge_…" "https://<your ForgeAXI address>/api/v1/opportunities?updated_since=2026-10-01T00:00:00Z"`.
- Each token can make 120 requests a minute. Answers: `401` missing, unknown, revoked or expired token; `403` the plan no longer includes API access, or the workspace is disabled; `404` no such record in your workspace; `429` too many requests (wait the seconds in `Retry-After`).
- Every answered request is recorded in your **Audit Log** under the token's name.
- **OpenAPI document.** `GET /api/v1/openapi.json` (no token needed) describes every endpoint, parameter and field in the OpenAPI 3.1 format. Import it into Postman or Insomnia, or feed it to a client generator. The quick reference on the page links to it.
- **Revoked by ForgeAXI support.** If ForgeAXI support revokes a token (say, because it was reported leaked), the list shows "revoked by ForgeAXI support" and your Audit Log records the reason. Make a new token for the integration.

---


### 4.16 Your company's SAM.gov API key (admins)

**Settings → Integrations → SAM.gov API key** (BL-STAB-7b). Import from SAM.gov, company search and sync, Getting started, the scout, the daily Q&A check and **Check SAM.gov now** use your company's own key when one is set, and ForgeAXI's shared key otherwise.

- **Get a key:** sign in to SAM.gov, open **Account Details** and request a **Public API Key**. SAM.gov sets how many requests a day a key allows, and keys expire after a period SAM.gov sets; replace yours before it does.
- **Test and save:** paste the key and click **Test and save**. **Show** reveals what you pasted (the box is never filled by your browser's password suggestions); invisible characters, quotes, a "Public API Key:" label or a line break copied with the key are removed, and if ForgeAXI still can't read it as a key the message says why (too short, symbols, or more than the key) without repeating any of it. ForgeAXI runs one search with it first and saves it only if SAM.gov recognises it; otherwise nothing changes and the message says why (rejected, refused, or SAM.gov couldn't be reached). A key at its daily limit is saved, with a note. Up to five tests per company per hour.
- **Never shown again:** ForgeAXI encrypts the key and only ever sends it to SAM.gov; the panel shows its last four characters, who added it and when SAM.gov accepted it.
- **Remove company key** goes back to ForgeAXI's shared key (or turns SAM.gov features off if there is none).
- **Members** see whether SAM.gov is connected, with whose key, and whether SAM.gov rejected, refused or limited the key — never any of its characters.
- **When SAM.gov stops accepting the key (BL-STAB-7d):** ForgeAXI notes what SAM.gov last said about it. If SAM.gov **rejected** it (invalid or expired), Import from SAM.gov, Scout, the solicitation's Q&A panel and this panel say so in red; Import no longer searches on arrival, and the daily Q&A check skips your company until a new key is saved (saving one that SAM.gov accepts clears the note). If SAM.gov **refused** a request (the key isn't allowed to use part of SAM.gov) or the key reached its **daily request limit**, the same pages show an amber note. A rejection or refusal, and the recovery from one, is recorded in the audit log as `settings.samgov_key.rejected` or `settings.samgov_key.accepted` (last four characters only); reaching the request limit only updates the status. Only SAM.gov's own answer about the key changes it: a generic refusal from a network or firewall does not.

### 4.17 Company model (BL-COMPANY-MODEL)

**Settings → Company model** (Operations Management, and Company admin → Organization) is ForgeAXI's own account of what your company does: a summary, the capabilities with the evidence for each, what the company actually does under each NAICS code, the customers it has served, its differentiators, its gaps, the partners that have covered them, and search keywords. An admin clicks **Build the model** and ForgeAXI drafts it from the organization profile (§4.3 to §4.11), the Knowledge base's capability, past-performance and personnel entries (the capability statement first), the last twenty won and lost bids with their loss reasons, and every confirmed capability matrix answer (§5.4). A capability is **proven** only with evidence ForgeAXI was shown; a claim without any is **unproven**. The draft opens as an editor: correct any field, drop an evidence tag that does not belong, add or remove rows, then **Save draft** or **Approve**. Nothing reads the model until an admin approves it; approving writes a numbered version and the scout, the capability matrix's suggested answers and the drafter will read that version (phase 1c, coming). **Rebuild from the evidence** drafts a revision of the approved model, shown beside it with how many of its eight sections differ, and **Discard** drops a draft. A new tenant with no evidence yet gets a draft from the registration alone, and the page says so. Members can read the approved model; only admins build, edit and approve. Each build, edit, approval and discard is recorded in the Audit Log.

**Staying current (phase 1b).** Every six hours ForgeAXI checks what changed since the model was approved: bids decided, capability matrices with five or more confirmed answers, capability entries added or edited, past performance added or removed, NAICS codes changed. The reasons show on the Settings page in amber and on the Command Center as a **Company model** panel for admins ("3 changes since approval — Review"); until a model is approved the panel says so instead. **Rebuild from the evidence** then drafts a revision of the approved model: each section that differs is marked **changed** in the editor and the approved version sits below for comparison. Approving clears the reasons. Nothing rebuilds or approves itself.

**What reads it (phase 1c).** Once a version is approved: the nightly scout's triage judges each find's scope against the model's summary and capabilities instead of the capability entries (the run note says so), and still recommends Watch at most when neither exists; the capability matrix's **Suggest answers** (§5.4) offers the model's capabilities as evidence, tagged "Company model: …", and a capability the model marks proven can support **Have it, proven**; the section drafter writes from the model's summary and differentiators and never claims a capability it does not list; and the pursuit brief judges fit against it and names a gap and the partner that covers it when one bears on the pursuit. With no approved model each of them reads what it read before. **Keywords the scout does not search yet** lists the model's keywords missing from §4.11; **Add to scout keywords** (admins) adds them, and the next scout run uses them. Nothing is added on approval alone.

## 5. Opportunities

### 5.0 The stages

An opportunity moves through six active stages and ends in one of three closed states. Since BL-PIPE-STAGES (2026-10-24) they carry the names of the reference funnel:

| Code | Stage | What it means |
|---|---|---|
| S1 | **Identified** | On the watchlist; not yet looked at |
| S2 | **Evaluated** | Market research done (sources sought, RFI, industry day) |
| S3 | **Qualified** | Passed the bid / no-bid gate |
| S4 | **Captured** | Positioning, teaming and the capture plan |
| S5 | **Developed** | The proposal is being planned and written (the former Pre-proposal and Writing stages, now one) |
| S6 | **Submitted** | Proposal in, waiting on the award |
| W | **Closed-Won** | Awarded to you |
| L / NB | **Archived** | Lost, or declared a no-bid. ForgeAXI keeps which of the two it was: the win rate counts won against lost, and no-bids are left out |

Saved links, API responses and exports use the stored keys (`identified`, `sources_sought`, `qualification`, `capture`, `pre_proposal`, `submitted`, `won`, `lost`, `no_bid`), which did not change.

**Opportunities** are pursuits you're tracking — from identification through submission. Each opportunity has a single named **owner**: the person accountable for advancing it through the stage gates. Capture and Admin roles can change the owner; everyone else can view it. Every meaningful change to an opportunity gets a row on its **Activity** timeline (§5.4) so the audit trail tells you not only the current state but how it got there.

Go to **Opportunities** in the sidebar.

### 5.1 List view

![Opportunities list](docs/images/opportunities-list.png)

The page leads with a **10-widget grid** of stage tiles — one per active stage (S1 through S6, spelled out as "Stage 1"… "Stage 6") plus the three closed states (Closed-Won / Archived · Lost / Archived · No bid). Each tile shows:

- The count of opportunities in that stage
- The descriptive label ("Evaluated", "Qualified", etc.)
- A **value range** — sum of `valueLow` to sum of `valueHigh` across the stage, formatted compactly (`$250k – $5M`). Tiles where every entry has no value range hide the line.
- A due-date hint — "due in 3 days" / "due today" for the soonest upcoming response date, or a red **N past due** badge if responses are stale
- An "Everything" tile at the start that clears the filter
- An **Expired** tile at the end (BL-EVAL-EXPIRED, December 2026): the opportunities at Identified or Evaluated whose response date has passed. They are counted here and not on the Stage 1 and Stage 2 tiles, and those two tiles list only the opportunities still open. Under **Everything** an expired opportunity keeps its row, with its due date in red and "expired". It moves the day after the response date (days are counted in UTC), and returns to its stage by itself when the date changes: an amendment picked up from SAM.gov, or the response due date edited on the opportunity. Nothing is deleted. An expired opportunity's own page says so at the top and how to bring it back.

Click a tile to filter the list below to that stage. The active tile gets a colored border + filled background so you can tell at a glance what's selected.

**From the pipeline (BL-PIPE-DRILL).** On **Opportunities → Pipeline**, the four numbers at the top open the opportunities behind them, for the time window you picked: **In window** (every opportunity created in it), **Active** (those in Identified through Submitted), **Win rate** (those won or lost — no-bids aren't counted) and **Pipeline value** (those with a value, largest weighted value first, each row showing its PWin × the middle of its value range; one with a PWin of 0 shows $0, which is why it adds nothing). Each stage of the funnel opens that stage in the same window, already picked.

**The funnel (BL-PIPE-FUNNEL).** The stage funnel is drawn as a funnel: one band per stage in that stage's colour, Identified at the top and Won at the tip, with the stage's name beside it. The bands narrow in even steps; the numbers are beside them: how many reached the stage, what share of the previous stage that is, and how many sit there now (or their weighted value in value mode). A lost bid counts as having reached Submitted; a no-bid as having left at Qualification, the same reading as Reports. Click any band to open those opportunities; the Qualified band's list adds a **Coverage** column, the capability matrix's score for each opportunity (§5.4) with **partner** beside it when the capability matrix says a partner is needed, and a dash where no capability matrix has been answered. Under the funnel: the win rate (won out of won plus lost), the won, lost and no-bid counts, each opening its list, and **Lessons from lost bids**, which opens Loss intelligence. A line above the list says what it holds and how the number was made — including the picked stage's count — with **Back to the pipeline** (to the same window and view) and **Show all opportunities**. In window and Active match their counts row for row; Win rate's list is the won and lost opportunities it is worked out from; Pipeline value's list adds up to its total.

Below the grid:
- **Search** — title, agency, owner, solicitation number
- **+ New opportunity** — manual create
- **Import from SAM.gov** — live SAM.gov search

Click any row to open its detail page. The same tile grid is mirrored on the **Command Center** (`/`) home page — but the Command Center tiles **navigate** to a pre-filtered dashboard view instead of filtering in place, so it's the at-a-glance read whereas Opportunities is the filter-and-drill workspace. Both views read from the same `getOrganizationSnapshot()` aggregate so the numbers can never disagree.

### 5.2 Bring in an opportunity (Scout, one page for every source)

Every way an opportunity comes in is on one page: **Opportunity Management → Pipeline → Identify**, the **Scout** tab (BL-NAV-LIFECYCLE 1b, BL-SCOUT-ONEPAGE). A **source bar** across the top picks the source, and every source lists its opportunities in the same table: **AI call**, **Opportunity** (the title, with the agency, notice type, set-aside and NAICS code under it), **Source** (with a **notice ↗** link under it that opens the notice on its source in a new tab), **Issued** (the date the notice was posted; a dash when the source gives none), **Due**, **Fit score**, and **Add to pipeline** on the row (and **Not for us** on a scout find). Each heading sits over its column. On a window too narrow for the table, each row stacks and its figures carry their own labels ("issued", "due", "fit score"). Click a row's title to open its reasons, the AI's rationale and the description. The tabs:

- **All** — the nightly scout's finds (§5.2.1), under one search bar: your keywords, your NAICS codes and the look-back window. **Search** runs the scout once with what is in the bar (its finds join the list; the nightly search stays as saved); **Save as nightly scout** makes it the nightly search. Under the bar, **Focus agencies** names the agencies you want finds from, separated by semicolons (**Add an agency** offers the departments and the larger independent agencies; you can type any name, and a department's name covers its components). **Other agencies** decides what happens to the rest: **Show them, ranked lower** keeps every find and adds 15 points and a reason ("… is one of your focus agencies") to the focus agencies' notices; **Leave them out** keeps SAM.gov notices from your focus agencies only, and the run's note says how many it left out. Your watchlist and portal emails are never filtered by agency, and finds already in the list stay until you decide them. Save before searching: **Search** uses the saved agencies. A third row holds what Scout leaves out (BL-SCOUT-WHY): **Leave out NAICS codes** (those codes are not searched and SAM.gov notices in them are not kept; your company's codes in Settings stay as they are), **Leave out agencies** (separated by semicolons, matched like focus agencies) and **Leave out set-asides we do not qualify for** (notices set aside for a status your company profile does not tick, such as 8(a) or HUBZone). These apply to SAM.gov notices from the next search; finds already waiting stay until you decide them, and the run's note says how many were left out. **Scout suggests:** when five finds with the same NAICS code, agency or set-aside have been set aside with the matching reason ("NAICS code is not really ours", "Agency or customer we do not pursue", "Set-aside we do not qualify for"), and more often than finds like them were added to the pipeline, org admins see a suggestion above the finds: one sentence, the finds it counted, a button and **No thanks**. The button puts the code or agency on its leave-out list (a code also comes off the bar's own codes, an agency off the focus agencies) or switches on the set-aside setting; a set-aside your company profile says you qualify for gets **Open Settings** instead, to check the tick. **No thanks** changes nothing, and the same suggestion comes back only after five more such finds. Each reason of a find counts, so a find set aside for its code and its agency counts towards both. Both answers are in the Audit Log. Members don't see suggestions. Org admins change the bar; members read it. The list opens on **Best first** (everything that fits, ordered by fit score) unless the AI has recommended ten or more finds, then on **Recommended** (the AI's Pursue, then Watch); **Not yet reviewed**, **All** (everything but the AI's skips, Pursue first) and **Skipped** sit beside it with their counts.
- **SAM.gov** — a live search for something specific, described in this section, with **Add to pipeline** on every row and **Add N selected to pipeline** for several at once. Here a keyword is a filter: a notice must mention it.
- **GSA eBuy** — paste an eBuy RFQ and click **Extract with AI**; the RFQ appears below as a row like every other source's, open on its fields (title, RFQ number, vehicle, agency, NAICS, set-aside, due date, scope, CLINs) for you to check and edit. **Add to pipeline** on the row creates the opportunity; the row then links to it (**Open →**) and **Paste another** clears the box. You stay on the Scout page.
- **GSA email** — paste a forwarded GSA notification and drop its attachments (§5.2.2).
- **Enterprise portals** — your company's **bid email address** (BL-SCOUT-INBOX): register it on each state portal, prime's supplier portal and bid service as the email that receives your bid notifications, and the portals mail ForgeAXI directly, with no one forwarding anything. An org admin creates the address here or under Settings → Integrations (ADMIN_MANUAL §2.11). Below it, the **Bid inbox** lists every email received, for org admins: bid alerts, and the portals' account emails (registration, verification, password) with their links, so you can finish signing up on a portal. **The bids in each alert become finds on the All tab** (BL-SCOUT-INBOX phase 2): the AI reads every bid an alert announces (a digest of ten becomes ten finds), each with its title, agency, number, due date and link, source **Portal email**, scored and reviewed with the rest. A bid whose solicitation number is already a find or in the pipeline is skipped. An email whose sender's domain did not vouch for it (no SPF or DKIM pass) is held in the Bid inbox until an admin clicks **Read the bids**; the same button reads an account email or one that failed. Adding a portal find to the pipeline files the email's attachments on the new opportunity, where they are read like uploads. The request form below asks ForgeAXI for a dedicated reader for a portal you rely on.
- **GWACs** (marked *soon*) — task orders under the contract vehicles you hold (OASIS+, Alliant, SEWP, Polaris and others) are planned; the tab opens the same request form.

Whatever you add lands in the pipeline and shows on the **Evaluate** stage page: a Sources Sought, RFI or Special Notice at stage Evaluated, anything else at Identified. After **Add to pipeline** on a Scout find, a green line above the finds keeps what you just added (or set aside) in view, with **Open** (the new opportunity) and **Go to Evaluate**; the row itself leaves the list of waiting finds. **The notice's documents come with it (BL-SCOUT-FILES).** A find or search result from SAM.gov has its notice's attachments downloaded to the new opportunity at once, in the background, and read like uploads: the opportunity's **Documents & AI review** says *Downloading this notice's attachments from SAM.gov…* and refreshes until they arrive. If they can't be downloaded (no SAM.gov key, SAM.gov down), it says why; ForgeAXI tries once more, and **Check SAM.gov now** tries at once. The old addresses (`/opportunities/import`, `/opportunities/import/ebuy`, `/opportunities/import/gsa`) open the Scout tab with that source chosen.

**SAM.gov search.** Choose the **SAM.gov** tab.

![SAM.gov import](docs/images/opportunities-import.png)

The page prefills your org's NAICS codes and returns open opportunities from the last 30 days. Adjust:
- **Notice types** — Solicitation, Combined Synopsis/Solicitation, Presolicitation, Sources Sought and Special Notice are on; tick Award Notice, Justification (J&A), Intent to Bundle or Sale of Surplus Property to include them.
- **NAICS codes** — comma-separated, up to 10 (SAM.gov is asked once per code)
- **Keyword** — optional. **Commas separate alternatives**: `ServiceNow, ITSM, Enterprise Service Management` finds notices that mention any of them, each item as a phrase (BL-STAB-10b; a semicolon works the same, up to 10 items). Without commas every word must appear (whole words; a plural counts); put a phrase in quotes (`"zero trust"`), require a word with `+` and exclude one with `-` (`-hardware`). The line under the box shows how ForgeAXI reads it ("Any of: …"), and warns about an item that would match almost everything.
- **Posted in last** — 7 / 14 / 30 / 60 / 90 days

Click **Search**. **How the keyword works (BL-STAB-10):** SAM.gov's search can't look for a keyword, so ForgeAXI asks SAM.gov for your codes' notices and checks the keyword itself — in the title and agency, then in the description. ForgeAXI keeps a nightly copy of every active notice's description from SAM.gov's public file, so most descriptions are checked for free; a notice posted since that file, or one the copy can't settle (a description longer than it holds, or with paragraphs run together around your keyword), costs one SAM.gov request (up to 30 per search on ForgeAXI's shared key, 10 on your company's own key). Only notices that really mention it are listed. Each shows **which of your keywords it mentions and where** (e.g. `ITSM · title`, `ServiceNow · description`) and **which of your NAICS codes found it**, with the passage that matched. Notices ForgeAXI hasn't read yet sit in a collapsed **Not checked** group: they aren't counted as matches or picked by **Select all**, and **Check 10 more** reads ten more from SAM.gov; the results line says how many were posted after ForgeAXI's nightly copy. The line above the results says how many notices SAM.gov has for your codes and why the rest were left out. With no NAICS codes at all, SAM.gov is asked for notices with the keyword in the title.

Results show title, agency, solicitation number, NAICS, set-aside, place of performance, description preview, due date, and a link to the SAM.gov page. A solicitation's amendments and updates are one row (the latest notice). Checkboxes let you multi-select; **Select all** picks every un-imported match. Click **Add N selected to pipeline** (or **Add to pipeline** beside one notice) to pull them into your opportunities list; ForgeAXI reads a picked notice's description if the search didn't (up to 30 per import, 10 on your company's own key), up to 100 notices at a time. The **GSA vehicle** chips keep notices that name one of the picked vehicles.

**When SAM.gov says no (BL-STAB-7a).** A failed search, sync or lookup now says what happened in one line, with SAM.gov's code and HTTP status at the end for support: SAM.gov **rejected** the key (it is invalid or expired: if it is your company's own key, a company admin replaces it under **Settings → Integrations** (§4.16); if it is ForgeAXI's shared key, ForgeAXI support is alerted), the key reached SAM.gov's **request limit** (try later; it resets daily), SAM.gov is **having trouble** or **didn't answer** in time (try again in a few minutes), or ForgeAXI **couldn't reach** SAM.gov. Company search, **Sync from SAM.gov**, Getting started, the scout's run note and **Check SAM.gov now** use the same messages.

Notices already in the pipeline are marked **In the pipeline** and can't be added twice.

### 5.2.1 The nightly scout

Scout lives under **Opportunity Management → Pipeline → Identify** (the Scout tab); the old `/opportunities/scout` address takes you there.

**The Scout tab** is the import run for you every night (BL-AIP-7b). At 09:00 UTC the scout asks SAM.gov for the open notices posted in the last few days under your NAICS codes — the codes on the Scout page first, then your organization's (Settings → Classification), ten in all, reading everything SAM.gov sends (up to 1,000 notices per code). **Every open notice in your codes is a find; your keywords rank it, they don't filter it** (BL-SCOUT-REACH): a notice that says what you do scores higher than one that only shares your code, and the AI review decides which you see first. All ten keywords count, each as a phrase; a `-word` keeps out any notice that names it, and a word that is in almost every notice ("IT") is flagged under the box. **With no NAICS codes**, the keywords are the search: SAM.gov is asked for notices with one of your first five keywords in the title, and a find must mention a keyword in the title, the agency or the description, of the notice or of an earlier notice of the same solicitation (BL-STAB-10d; the same rule as Import). Descriptions come from ForgeAXI's nightly copy of SAM.gov; one the copy can't settle is read from SAM.gov, within the run's usual reads. Notices already past their response date are left out. The run's note (open **Last run** under the search bar) lists the codes it searched, any saved code it couldn't read, and **where the notices went**: how many SAM.gov sent, how many are open solicitations once amendments are folded and awards left out, and (with keywords as the search) how many mention one. When SAM.gov holds more than the 1,000 per code it sends, the note says so; shorten **Posted in** so every notice is read. It also turns any award on your **Watchlist** whose period of performance ends within six months into a recompete candidate, and drops anything you already imported or already saw. Each find is scored 0–100 with the reasons shown as chips, and the 25 best are triaged by the AI as **Pursue**, **Watch** or **Skip** with a short rationale and next steps. The AI judges scope against what your company says it does — the capability statement and capability entries in the **Knowledge base** (BL-STAB-10e) — and the keyword the notice was found for: a matching NAICS code or set-aside alone never makes a Pursue, a notice outside your capabilities is a Skip, and with no capability statement (or too little in the notice to tell) it says Watch at most. The percentage beside the call (e.g. "Pursue · 75% sure") is how sure the AI is of its call, not a chance of winning; **Fit** is ForgeAXI's own score from the chips shown.

**Capability fit (BL-SCOUT-FIT).** Each find is compared, by meaning, with your company's capabilities: the approved **Company model** (its capabilities, the work you do under each code and its gaps), your past performance and the pursuits you won; with no model, your capability entries in the Knowledge base. A find close to a proven capability or a win is a **strong** fit (+20 on its score), close to a claimed one **related** (+5), and close to nothing **weak** (−20); the chip on the find says which capability it was closest to and how close. A find closest to a gap your model names is related at best. Weak finds are kept but out of the default views and the AI's review: open **Weak fit** on the finds list to see them (the tab and the run note say how many), and add any that Scout got wrong. A company with no model, entries, past performance or wins gets finds unscored (never penalised), and the run note says to build the Company model. Your data is compared only with your own finds; nothing crosses companies.

**Learning from what you decide (BL-SCOUT-LEARN).** The Scout tab says how many outcomes Scout is learning from. Every find you dismissed, every opportunity you marked GO, PARTNER, NO-GO or PLAN, every one you took to Capture and every pursuit you won or lost is an example, weighted by how far it got: a NO-GO because the scope isn't yours counts most against similar work, while a NO-GO for timing, teaming or a set-aside barely counts, since it says nothing about what you do; GO, PARTNER and PLAN count for it, and a win most. A new find's score moves by how much it resembles your earlier outcomes (never by more than 10 points), and its signals say why, for example *Learned: +4. Similar to “Cloud migration for VA”, which you took to Go*. Scout learns only from your own company's outcomes; nothing crosses companies, and there is no extra AI request. It stays off until 20 outcomes are decided (5 or more taken forward), and is held to 5 points until 50. It only reorders: a find that fits what you do is never hidden because of it, and the three best finds that look like nothing you decided before are always kept in view, marked *New line of work*, so Scout can still show you something new. An org admin can **Switch learning off** or **Reset what it reads** on the Scout tab; a reset only stops Scout reading the outcomes so far, and no history is deleted.

**Best first, and where the notices went (BL-SCOUT-SHOWN).** Thousands of notices are open on SAM.gov; the tab should not look like three. It opens on **Best first**: Pursue, Watch, not yet reviewed and Related finds together, best fit score first (the score already counts what your company does and what you have decided before). Only when the AI has recommended ten or more does it open on **Recommended**. The header reads **Found N · shown M**: found is every find waiting, shown is what Best first and All list, and the weak fits (**Weak fit**) and the AI's skips (**Skipped**) are counted beside it, so the numbers add up and nothing is hidden without a count. The first line of each run note says where notices went: waiting finds removed because they left your codes and keywords or went past due, notices already past the response date, notices that mention a keyword only in passing or an excluded word, notices past the 500-find cap, weak fits and the AI's skips.

**First scout and Search every open notice (BL-SCOUT-BACKFILL).** The nightly scout looks at what was posted in the last few days, so on its own it can only ever show a trickle. A company's **first** scout therefore reads everything SAM.gov still holds as open in your codes (notices posted up to a year back, up to 8,000 per code), keeps the 500 that fit best and says in its run note how many fit. **Search every open notice**, beside Save as nightly scout (org admins), does the same on demand, for example after you change your codes. It still searches only your codes: nothing is widened to other codes. **Search** and **Search every open notice** run in the background (BL-STAB-15): the click returns at once, the page stays free, and the ribbon says what was found; while one runs, both buttons wait for it.

Each run also removes waiting finds that no longer fit — outside your codes, past their due date, or (with keywords as the search) no longer mentioning one — so changing the keywords or codes cleans the list on the next run. A removed find and its AI triage are deleted; a later run finds the notice again only if it still fits and was posted within the look-back window, so restoring a keyword doesn't bring back older finds (Import still can). Finds you imported or dismissed, and watchlisted awards, are never removed. Work the list from the top. **Add to pipeline** creates the opportunity (stage Identified, or Sources sought for RFIs and sources-sought notices) and links to it: the find's row stays in the list, in place, reading **Added to Evaluate** with **Open** (the new opportunity) and **Go to Evaluate** (the Pipeline's Evaluate list, where it now waits), until you reload or leave the page. After that it is under **Recently decided**, just above the finds, and under **Pipeline → Evaluate**. A find you set aside stays in its row the same way, marked **Set aside** with the group of its reason. **Not for us** remembers the find so it is not shown again, and asks why first (BL-SCOUT-WHY): the reasons open under the find, you tick every one that applies, add a short note if it helps (up to 200 characters; "Other" needs one) and press **Set aside**; **Cancel** leaves the find waiting. At least one reason is required, and a line under the note says what Scout will do with the ones you ticked. When reasons from different groups are ticked together, any **Not a fit** reason decides (the find counts against similar ones, by its strongest reason); with none of those, a **good fit, but not now** reason makes the find count in favour; only **About this notice** reasons teach nothing. Every reason ticked is kept and shown. The reasons are in three groups, and the group decides what Scout learns. **Not a fit** (not the kind of work we do; a product or licence purchase, not services; NAICS code is not really ours; set-aside we do not qualify for; agency or customer we do not pursue; too large or too small; location or on-site requirement; a clearance, certification or contract vehicle we lack; incumbent too strong): Scout shows fewer finds like it, and a reason about the work itself counts more than one about the set-aside or the place. **A good fit, but not now** (no bandwidth; not enough time to respond; other pursuits come first): the find counts in favour of similar finds, exactly as if the work suited you, because it did. **About this notice only** (already known or a duplicate; notice type not useful; other): Scout learns nothing from it. The reason and the note appear beside the find under **Recently decided** and in the Audit Log. Scout only uses the reasons to order and review what it shows you; it never changes your keywords, codes or agencies by itself (a suggestion changes a setting only when an org admin clicks it). Finds set aside before reasons were asked have none and count as they always did. Every decision grades the scout — an import confirms a Pursue and refutes a Skip, a dismiss does the reverse, except that "a good fit, but not now" agrees with a Pursue and a reason about the notice alone grades nothing — and the newest decisions, with their reasons, are shown to the next night's run so it learns your taste; the header shows the scout's accuracy. Org admins set the keywords, the NAICS codes searched first and the look-back window at the top of the page, can pause the nightly run, and can **Run scout now**. A find marked "Scored · not triaged" was found after the run's AI budget was spent (or while the AI provider is in stub mode); its score and signals still stand. A find marked "AI triage queued" is waiting on the nightly run's triage, which is processed in bulk at half price and usually arrives within the hour.

**How the scout keeps the list clean (BL-SCOUT-QUALITY).**

- **One card per solicitation.** SAM.gov posts every amendment as its own notice; the scout shows the latest notice of a solicitation and folds the others into it. A new amendment of a solicitation that is already in your pipeline raises no find at all: the amendment watch files it on the opportunity instead (§5.4 Overview). One you set aside stays set aside.
- **The keyword has to be about the work.** In the title, or said three or more times, it is strong evidence. Said twice, once in a short notice, or in an earlier notice of the same solicitation, it counts. Said once in a long description, or only in the agency's name, it is a passing mention, worth almost nothing to the score. With keywords as the search (no NAICS codes), a find that is only a passing mention is left out, unless it is a recompete of yours or comes from an agency where you have won before. Each card's chips say which it was ("Your keyword ServiceNow is in the title", "… mentioned once, in passing").
- **The score is earned, from zero.** What is being bought counts most: the keyword in the title or said often (+30), said twice or in a short notice (+15), in passing (+3). Then your primary NAICS (+25) or another of your codes (+15), a set-aside you qualify for (+10), a recompete of a bid you won (+25) or lost (+5, +10 with lessons on file), a win at that agency (+10), a watchlisted award ending (+15). A code outside yours (−10), a set-aside you don't qualify for (−30), a due date under five days (−20) or past (−30) take points away. A notice that only shares a NAICS code with you scores about 15. Every waiting find is scored again on each run, so the deadline and the rules are always current.
- **The AI decides what you see.** The list opens on **Recommended**: what the AI recommends, **Pursue** first, then **Watch**. **Skipped** holds its skips, there so you can overrule it. **Not yet reviewed** holds the finds the AI has not reviewed yet, with the reason: AI not in your plan or its monthly quota used, AI in stub mode on the deployment, the review queued for tonight's batch, or simply waiting their turn (the scout reviews the 25 best each run, new and waiting alike). **All** is everything but the skips, Pursue first; **Best first** is the same finds ordered by fit score alone. **The scout never uses up your AI allowance:** it leaves a fifth of the month's AI requests for the rest of ForgeAXI (drafting, chat, the brief), and when it reaches that line the run's note says how many it reviewed and the rest wait. Long lists open on their best 20 (All on its best 50); **Show all** lists the rest.
- **Rejected (BL-SCOUT-REJECTED).** **Not for us** opens the reasons: tick every one that applies, add a note if it helps, then **Reject**. The find leaves the list and is kept under **Rejected**, newest first (the newest 200 are listed; the tab counts them all). Open a row (**+**) to see who rejected it, when, the reasons and the note. **Add to pipeline** makes it an opportunity as from any other tab. **Put back** returns it to **Not yet reviewed** and withdraws its reasons, so they no longer count toward Scout's learning or its suggestions; the put-back find is then like any other waiting find, and a run removes it if it no longer fits. The **Recently decided** line above the finds says "rejected" for these too.

### 5.2.2 Paste a GSA email

**Scout → GSA email** (`/pipeline/identify?tab=scout&source=gsa`) turns a forwarded GSA notice (an eBuy RFQ, a schedule or OASIS+ / Polaris / Alliant task order announcement, a sources sought) into an opportunity. Paste the email body and click **Extract with AI**; the notice appears below as a row like every other source's, open on the fields it filled, for you to check and edit. Under **Attachments**, beneath the email box, add the RFP / RFQ files that came with the email — up to 20, each up to the site's per-file limit (500 MB by default). Each file uploads straight to secure storage as soon as you pick it, with its own progress bar, **Cancel** and **Retry**; **Remove** takes a file off the list and deletes it from storage (never a file already saved on a record). **Add to pipeline** on the row waits until every file has uploaded: retry or remove any that didn't. Once you press it, the list is locked; afterwards each file is marked **filed** or **not filed**, and the row links to the new opportunity (**Open →**). Each attachment becomes a solicitation linked to the new opportunity, and their parses run one after another in the background. If a file can't be filed (for example it was uploaded more than a day ago, or was already saved elsewhere), the opportunity is still created and the row names each such file and why. To add more than 20 files, add the others as documents on one of the opportunity's solicitations.

### 5.3 Create: from a document, or by hand

**Opportunity Management → Pipeline → Identify**, the **Create** tab, is where New opportunity and New solicitation became one page (BL-NAV-LIFECYCLE 1a). The old `/opportunities/new` and `/solicitations/new` addresses take you there. Two ways in, and either lands the opportunity in the pipeline at Identified, where the **Evaluate** page lists it:

- **Start from a document.** Drop the RFP, RFI, RFQ or Sources Sought (PDF, Word, Excel, PowerPoint, text or an image). ForgeAXI reads it, as New solicitation did, and shows **Reading the document…** while it works; the page looks again every few seconds and opens the form **filled in from the document**: title, agency, office, solicitation number, NAICS, set-aside, posted and due dates. Check them, correct anything off, and save. The opportunity is created with the document attached, along with any amendment uploaded under it, so its requirements and Sections L and M are already on the opportunity for Evaluate. A big document can take a few minutes: **Don't wait: fill in the rest by hand** opens the form at once, and the document is still attached when you save. A document already turned into an opportunity offers to open that opportunity instead.
- **Several files at once (BL-STAB-3).** Select or drop the whole package together, up to 25 files: the solicitation, its amendments, the Q&A, the attachments, the pricing sheet, the forms. Each file is uploaded, then ForgeAXI reads it and a **Review** list opens with one row per file:
  - **What it is**, in a list you can change: Base solicitation, Amendment, Q&A, PWS, SOW, CDRL, J attachment, RFP (additional volume), Pricing sheet, Form or Other attachment. An amendment also shows its **number**, read from the file name or the SF 30 header; check it or type it.
  - **Why ForgeAXI thinks so:** "Rule-based" with a confidence, and up to three quoted lines (from the file's name, from its text, or from the rest of the batch). The labels come from rules, not from AI, so they use none of your AI requests. A file whose text could not be read before filing (an image, a scan, a very large file) says it was labelled from its name only.
  - **Not sure · check this one**, in brass, where the rules were thin or the name and the text point at different things. Look at those first.
  - **Remove** takes a file out of the batch and deletes the uploaded copy. **Add files** adds more; a file picked twice is taken once.

  A batch has exactly one **Base solicitation**. Where several files read as one, ForgeAXI keeps the surest and marks the others **RFP (additional volume)**, and says so on their rows; mark a different file as the base and the suggested one steps aside by itself. Nothing is filed until you press **File N files**, which stays off while a file is still uploading or being read, while one has failed (retry or remove it), or until exactly one file is the base: the line above the button says which. Then the base is filed as the solicitation, each amendment under it in number order (as **Add amendment** does), and every other file as one of its companion documents; each is parsed on its own, and you go on to the filled-in form as with one file. If some files could not be filed, the solicitation is still there: their rows say why, **Retry** sends only those again (a file already filed is never filed twice), or **Continue without them** and add them later from the solicitation's page. **Start over** discards the batch and its uploaded copies. One file alone works as before, with no review step.
- **Or fill in by hand.** The form below, for a lead, an RFI or a pre-RFP notice you have no document for yet.

**By hand, field by field:**

![New opportunity form](docs/images/opportunities-new.png)

Fill in:
- **Title** (required) — a short name like "Army NETCENTS-2 App Services task order"
- **Agency / Office** — customer agency and sub-command
- **Stage** — default Identified
- **PWin %** — your estimate (0–100)
- **Owner** — a team member to be accountable
- **Solicitation number** / **SAM.gov Notice ID**
- **Value low / high** — estimated contract value range
- **Contract type** — FFP / T&M / CPFF / etc.
- **Release date / Response due / Award date**
- **NAICS / PSC / Set-aside**
- **Place of performance / Incumbent**
- **Description**

Click **Create opportunity**. You'll land on the detail page.

### 5.3.1 Evaluate and Decide: the two lists and the decision

An opportunity you have identified is worked in two steps, each a page under **Opportunity Management → Pipeline** (BL-NAV-DECIDE):

- **Evaluate** lists every opportunity at Identified or Evaluated whose **capability matrix is not complete**: not built yet, or built with a row still unanswered. Here you analyze it, build the matrix and answer its rows.
- **Decide** lists the ones whose **capability matrix is complete**: built, with an answer on every row (N/A counts). Each has a **Decide** button. An opportunity moves from Evaluate to Decide by itself the moment the last row is answered, and back if a row loses its answer or a rebuild adds one; nothing else about it changes, and its pipeline stage (Identified or Evaluated) stays as it was. The chevron on the opportunity lights **Decide** from then on.

Both pages show one row per opportunity:

| Column | Shows |
|---|---|
| Opportunity | Title, agency, number and owner; the title opens the opportunity |
| Due | Days left, in red under five |
| Analysis | **Analyze** until the opportunity has a pursuit brief, then its PWin and the brief's call (Pursue, Watch, Consider no-bid) |
| Capability | **Capability Matrix** until the matrix is built (the button opens the capability matrix and builds it: one AI request per 40 requirements). Then, on **Evaluate**, how many rows have an answer ("1 of 38 answered"); on **Decide**, where every row has one, its coverage |
| Decision | On **Decide**: the **Decide** button; hover over it to see what is not complete yet. On **Evaluate**: **Answer capability matrix · 1 of 38**, which opens the capability questions (once every row has an answer the opportunity moves to Decide); before the matrix is built, a note of what is still needed. A decision already recorded shows as GO, NO-GO or PARTNER on both |

**The order of the list (BL-EVAL-ORDER, December 2026).** First come the opportunities whose capability matrix is built and has rows without an answer: the questions waiting for your team. The rest follow. In each of the two groups the earliest response date is on top; an opportunity with no response date comes after the dated ones; on the due day a row reads "due today". Pipeline → Decide uses the same order.

**Expired (BL-EVAL-EXPIRED, December 2026).** From the day after its response date an opportunity leaves the list and its counts and is listed in the **Expired** panel under it, on Evaluate or on Decide according to its capability matrix, with the date it was due. The row opens the opportunity. If the customer moved the date, change the response due date on the opportunity (an amendment picked up from SAM.gov does it for you) and it is back in the list above. Nothing is deleted, and expired opportunities are not removed automatically.

A row on Decide that has not been analysed keeps its **Analyze** button. The filters above each list narrow it: *Needs analysis* on both, *Needs matrix* (not built yet) on Evaluate, *Ready to decide* on Decide.

**Analyze** opens the opportunity's **Analysis** tab (BL-NAV-LIFECYCLE 2c). **Run the analysis** does three things in one go: the calibrated PWin model scores the opportunity with its factors (no AI), the AI pursuit brief is reused if it is fresh or written, and one AI request writes the **Analysis Report**: the call (Pursue, Watch or Consider no-bid) and why, the win probability with each factor and its weight, fit, competition, risks, what would raise PWin, and what ForgeAXI read. It uses one AI request for the report (counted against your plan's monthly AI requests; one that fails is not counted), and one more for the pursuit brief when the brief has to be written. Each run is kept as a dated version (**Run the analysis again** adds the next; earlier ones stay), printable from **Print or save as PDF**, and shows on the Overview's **Reports** line. On a deployment with no AI provider the report is written from ForgeAXI's facts alone and says so. **It runs in the background** (BL-STAB-15): the button reads **Analyzing…** and the line under it says it is running and when it started; you can go to any other page meanwhile. When it is done the tab shows the new report, and on any other page a ribbon at the top says so with **View →** (and your inbox has the same message). A run that fails is run once more at once; if that fails too, the ribbon and the tab say it didn't finish and why, and the request is not counted when the AI never answered. A colleague who opens the tab while it runs sees **Running — started by** your name, and their click joins your run. Once analysed, the Evaluate row shows the report's PWin and call. **Capability Matrix** opens the capability matrix on the opportunity's **Capability** tab, answered Yes, Partial with a percentage, or No (§5.4); once built, the row shows its coverage. The filters above the list are **All**, **Needs analysis**, **Needs matrix** and **Ready to decide**, each with its count.

**The decision.** **Decide** opens the **Decision** panel on the opportunity's Evaluation tab, which takes the place of the gate panel while the opportunity is in Evaluate. Choose one:
- **GO** moves the opportunity to Capture (Qualified), on its way to Plan. A note is optional.
- **NO-GO** closes it as **No bid**, which also stops ForgeAXI watching SAM.gov for its amendments. Choose why (scope isn't ours, no capacity or staff, can't win on price, competition or incumbent too strong, not enough time, no customer relationship, can't meet a requirement or set-aside, other) and say it in your own words, at least 20 characters. It can't be saved without both.
- **PARTNER** moves it to Capture (Qualified) as needing a partner. The panel lists the companies in your **Companies** marked teaming partner or subcontractor, those working under the opportunity's NAICS code first, each with why it is listed. **Find more partners** opens Company search with the opportunity's NAICS code filled in. The partners you consider and choose are kept on the opportunity's Partners tab (§5.3.2).

**The steps before the decision.** A decision is expected after three things: the analysis has been run, the capability matrix is built, and every row of the matrix has an answer (N/A counts). The Decision panel lists whichever are not complete. You can still decide, from the opportunity's Evaluation tab, wherever it is listed: when you press **Record GO** (or NO-GO, or PARTNER) with a step open, a pop-up names the open steps and asks **why you are deciding without them**, at least 20 characters. **Go back and finish** closes it with nothing saved; **Record … anyway** saves the decision with your justification. The justification and the steps it covered are kept with the decision: in its history under the panel, in the note on the Activity tab and in the Audit Log. ForgeAXI refuses a decision with an open step and no justification. (A compliance matrix on the opportunity is planned as a fourth step; it is not part of this check yet.)

Every decision is **kept**, never overwritten: who made it, when, the PWin and capability coverage at that moment, the category and the reason. The history is listed under the panel, newest first, and each decision is noted on the Activity tab and recorded in the Audit Log. Once the opportunity is in Capture the call can still change, as a new decision; after that the gate panel moves it on.

**Solicitation documents.** The Solicitations list is part of Evaluate (not Decide): under the list, **Documents not yet on an opportunity** shows each uploaded solicitation not yet attached to one, with **Create opportunity from it** (the Create tab, filled in from the document) and **+ Upload solicitation**. A document on an opportunity opens from that opportunity; its own page stays, and its **Back** link returns to the opportunity. The old `/solicitations` address opens Evaluate.

### 5.3.2 Capture: partners and Move to Plan

**Opportunity Management → Pipeline → Capture** lists every opportunity at Qualified, decided GO or PARTNER in Evaluate, one row each: the decision, days left (red under five), the partners (how many are being considered, and the names of the ones chosen) and the next step:
- **Find partners** — a PARTNER opportunity with no partner yet;
- **Choose a partner** — a PARTNER opportunity with partners being considered but none chosen;
- **Move to Plan** — a GO opportunity, or a PARTNER one with a partner chosen.

Each button opens the opportunity's **Partners** tab (BL-NAV-LIFECYCLE 3a-1):
- **The partners** being considered for this opportunity, each with its relationship, UEI, why it was added, its status (Candidate, Chosen, Declined) and who chose it when. **Choose** marks it chosen; several can be chosen, as a team. **Unchoose** and **Reconsider** put it back as a candidate, **Decline** sets it aside, **Remove** drops it from the list.
- **Add a partner**: the teaming partners and subcontractors in your **Companies** are suggested first, those under the opportunity's NAICS code ahead; any other company can be picked from the list, with a short reason. **search SAM.gov by name** opens Company search with the opportunity's NAICS code filled in.
- **Find partners** (BL-NAV-LIFECYCLE 3a-2) searches four sources at once by the opportunity's NAICS code and joins what they know about each firm by its UEI:
  - **USAspending**: contract awards under the code in the last five years (the 200 largest), and those at the opportunity's agency. Your administrator turns this source on (Admin Manual §4.2); while it is off the search says so.
  - **The SBA certification registry**: current 8(a), HUBZone, WOSB, EDWOSB, SDVOSB, veteran-owned and Native American certifications.
  - **SAM.gov**: registered, active entities under the code (SAM.gov returns ten per search).
  - **Your Companies**.

  Change what is searched with **NAICS code** and **Awards from** (BL-STAB-16). The box starts with the opportunity's code; type another six-digit code to search under it instead, or two or four digits (54, 5415) to search the whole group, which is broader. A search by a group leaves SAM.gov out and says so, because SAM.gov is searched by a full code only. **Awards from** sets how far back contract awards are read: the last 3, 5 (the starting choice) or 10 years. Neither changes the opportunity itself, and both go back to the opportunity's code and five years when you reopen the page.

  Narrow it with **Based in** (a state; a firm whose location no source gives is kept and marked *Location not on record*) and **Certification**. Each firm shows its UEI, location, certifications, where it was found, and its facts: its awards and their value, those at the agency, its certifications, its SAM.gov registration and CAGE code, and whether it is already in your Companies, with a link to its largest award. When the opportunity has a set-aside, the firm is marked **Keeps the … set-aside** when its certification matches, or **Not … on record** when the registry shows it doesn't (size isn't in the registry, so a small-business set-aside is only marked for certified firms). Firms with awards at the agency come first, then those that keep the set-aside, then by award value. A source that doesn't answer is named above the list; the others still answer. Your own company is never listed. **Add** (choose **Teaming partner** or **Subcontractor** for a firm not yet in Companies) puts the firm in **Companies** with its SAM.gov record, and on this opportunity's partners with its first two facts as the reason; if SAM.gov can't be reached, the company is saved from what the search found, with a note to refresh it from SAM.gov on its page. ForgeAXI's ranked shortlist with reasons follows in the next release.
- **Rank the best 10 with ForgeAXI** (BL-NAV-LIFECYCLE 3b) runs the same search and has ForgeAXI order the best ten, best first, with one reason each, for example *"Holds 3 awards under NAICS 541519, $4.2M; SDVOSB, which keeps the set-aside; based in Bethesda, MD."* It reads the **No** and **Partial** answers of your capability matrix to decide what matters, but the search facts don't say which requirement a firm can cover, so it never claims a firm closes a particular gap. Every reason is shown with a **Rests on** list of the search facts it cites. A pick whose reason cites no real fact, or states a figure the facts don't hold, is left out and the panel says how many. The rest of the firms stay under *The other … firms the search found*. It is advice: you choose. **Add** on a ranked firm records the AI's reason with it. **Search only** gives the plain list without the AI. It counts toward your plan's monthly AI requests, and a failed or empty answer is not counted. While the search or the ranking runs you can open any other page (BL-STAB-15); the results show only if you are still on the tab when they arrive.
- **Find more** widens the last search from the opportunity's NAICS code to its whole NAICS family (the first four digits) and drops the *Based in* limit; the panel marks the result *widened*. SAM.gov is still searched by the exact code.
- **Invite** (BL-NAV-LIFECYCLE 3c-1) sends a partner contact a personal link to the capability matrix. Click **Invite** on a partner, check the contact's email (filled in from the company's record) and name, and **Send the capability matrix**: ForgeAXI emails the link from its own address with your address as Reply-To, or, where email isn't set up, shows **Copy link** for you to send yourself. The link needs no ForgeAXI account and works for 14 days; **Re-invite** issues a fresh one and the old unanswered link stops working. It needs the capability questions built under Evaluate first. The partner becomes *invited*, and the tab shows the invite's state (sent, opened, expires when) and, once it answers, how many questions it answered and its certifications. After the 14 days the link stops working for good, including for a partner that submitted and could still have edited its answers; the tab says "invite to … expired on …", and a partner that never answered goes back to *candidate* the next morning (the answers of one that did stay, and it stays *answered*). **Re-invite** issues a fresh link whenever you want another round.
- **What the partner sees** on its page: the opportunity's title, your company's name, and the questions' text, weight (required, expected, desirable, standing) and area. Never your answers, your requirement references or your notes. For each question it answers **Yes**, **Partial** (with the share it covers, 5–95%) or **No**, with a line of evidence, and lists the certifications it holds: ISO standards, a CMMI maturity level and model, a CMMC level, and anything else in words. **Save draft** keeps the answers; **Submit answers** marks the partner *answered* on your tab, and the partner can still change its answers until the link expires.
- **Compare and rate** (BL-NAV-LIFECYCLE 3c-2; BL-STAB-13d), at the top of the Partners panel once a partner has an answer, opens a short page: each partner with how many required capabilities it answered, how many of your gaps it closes, the gaps you named it on, and whether it has submitted; a button, **Open the capability matrix: gaps only**; and ForgeAXI's rating below. The answers themselves are read in one place, the capability matrix on the **Capability** tab (§5.4), which has a column for each partner beside yours; the side-by-side table that used to be on this page is that table. A row you answered No or Partial is a *gap*; a partner **closes** it, its cell tinted and marked *closes the gap*, when it covers more than you do: Yes, or a Partial with a higher share than yours. Where you answered No, ticked *A partner could cover it* and named the company, that partner's cell says *named on your answer*. Partners you declined have no column. Each partner sees only the required capabilities and its own answers through its link, never your answers, your comments or another partner's.
- **Rate the partners with ForgeAXI** (BL-NAV-LIFECYCLE 3c-2), under the comparison, scores every partner that answered and lists them best first with a score out of 100: 70% for the gaps it closes, weighted like coverage (a required or standing question counts in full, an expected one half, a desirable one a quarter, and a Partial counts for the share it adds over yours), 15% for giving evidence on those answers, and 15% for its certifications (each ISO standard, its CMMI level, its CMMC level). The order is the score's. ForgeAXI then writes one reason per partner, for example *"Yes to the 24x7 help desk where you answered No; leaves FedRAMP open and lists no certifications."*, shown with a **Rests on** list of the partner's facts it cites; a reason that cites no fact or states a figure the facts don't hold is left out and the partner keeps its place with the score alone. It is advice: choosing stays on the Partners tab. It counts toward your plan's monthly AI requests, and a failed answer is not counted. While it rates you can open any other page (BL-STAB-15); the rating shows only if you are still on the comparison when it arrives, since it is not kept.
- **When a partner submits**, the person who sent the invitation gets a line in the Notifications inbox (§10), *"… answered the capability matrix"*, that opens the capability matrix, where its column sits beside yours.
- **Move to Plan** moves the opportunity to Captured (Plan). A GO opportunity can move at once. A PARTNER opportunity needs a chosen partner first; until then the panel says so. A NO-GO can't. The teaming agreement is shown as **to do**: it does not hold the opportunity back until ForgeAXI's agreement module exists, and the Activity tab notes the move with the chosen partners and "Teaming agreement: to do".

Every search, add, invitation, rating, choice, decline and removal, and the move to Plan, is recorded in the Audit Log; a partner opening its link and saving or submitting its answers is recorded with the contact's email; the move is also noted on the Activity tab.

### 5.3.3 Plan: the team, the RACI, the colour teams, the schedule and the parts

**Opportunity Management → Pipeline → Plan** lists every opportunity that passed Capture (stage Captured), one row each: days left (red under five), the plan's state (*4 people · A for 2 of 6 areas · 1 of 4 colour teams · no schedule · no charter*) and the next step, in the order a proposal manager fills a plan:
- **Name the team** — nobody is on the plan yet;
- **Assign the RACI** — an area still has no A;
- **Name the colour teams** — a colour team is still empty;
- **Build the schedule** — the plan has no milestones yet;
- **Own the parts** — the proposal's outline exists and a section still has no owner;
- **Sign the charter** — everything above is set; the charter is not yet signed.
- **Freeze the matrix and outline** — the charter is signed; the compliance matrix and the outline are not yet frozen;
- **Move to Develop** — the plan is complete; the button opens the Plan tab where Move to Develop waits.

Each button opens the opportunity's **Plan** tab (BL-NAV-LIFECYCLE 4a):
- **The team and the RACI.** One list with the solicitation's team: the first visit seeds it from the solicitation's assignments (marked *from the solicitation*), and every visit keeps the two in step — a person assigned on the solicitation appears here, a person removed there leaves here, and a role named here (one of the nine solicitation roles) appears on the solicitation's Team panel. Two roles live on the plan only: **Executive sponsor** and **Contracts**. For each person, one select per area — Management, Technical, Past performance, Pricing, Compliance, Production — holds the RACI letter: **R** responsible, **A** accountable, **C** consulted, **I** informed. Each area needs one A; whoever is R or A for an area owns its milestones and parts. **Name to the team** adds a person with a role and a note; **Remove** takes a row off (and, for a shared role, off the solicitation).
- **The colour teams.** Pink, Red, Gold and White Gloves side by side, each a list of reviewers with **Add** and **Remove**. Naming the teams ahead of time is the point: the schedule gives each round its date, and when the proposal reaches a colour, Start review opens with these reviewers on it and the schedule's date filled in.
- **The schedule** (BL-NAV-LIFECYCLE 4b-1). **Build the schedule** puts the kick-off today and counts back from the response due date (or, without one, the solicitation's *proposal due* key date): Pink team 30 days before, Red 20, Gold 10, White Gloves 4, Submit 2. A round that would already be past is put on today and says so in its note. Without a due date the button only adds the kick-off, and asks you to set the date on the Overview. Each milestone is a row: its date (change it to move it; *in 12 days*, *tomorrow*, or *overdue* in red), its owner (any member, or *Nobody*: a colour team's round has no owner because its reviewers are named above), and its status, **Planned**, **Done** (green) or **Missed** (red); **Remove** takes it off. **Add a milestone** adds one of your own with a title, what it marks (the same kinds, plus *Outline frozen*, *Pricing complete*, *Final production* and *Other*), a date and an owner. Building again adds only the proposed milestones the plan still lacks, so a removed round comes back and a moved one stays put. The solicitation's key dates and the due date are listed above the table.
- **The timeline** (BL-NAV-LIFECYCLE 4b-2). Above the schedule's table the same milestones are drawn as a timeline, from the earliest day (today, or an earlier milestone) to the due date: one bar per milestone, running from the milestone before it to its own day, so each round reads as the stretch of work it closes — green when done, red when missed or overdue, otherwise the colour team's own colour (plum for Pink, red for Red, brass for Gold, grey for White Gloves) and blue for the rest. The due date, the solicitation's key dates that fall inside the span and the days parts are due sit on the axis above; the vertical marker is today. Moving a milestone or a part's date redraws it.
- **The parts and their owners** (BL-NAV-LIFECYCLE 4b-2). Below the schedule, every section of the opportunity's proposal (each proposal named when there are several) is a row with its owner, the day it is due and its status. The owner is the section's author — the same person Develop's section editor shows, so naming one here is naming them there — and whoever you name is told at once, with the date when there is one (*"Pat assigned you the "Technical approach" section. It is due 2026-12-01."*), through the default rule **Proposal section assigned**; naming yourself tells nobody. The date is a day; clear it to take it off. A part whose day has passed with nothing written reads *Overdue, no draft* in red, and its owner gets an inbox line and an email the next morning, *"Overdue: Technical approach — …"*, once per date, through the default rule **Proposal section overdue** (admins can edit or switch it off under Settings → Notification rules, §10): a part that was started, however little, is left alone, and moving the date and missing it again tells them again. **Open the sections** goes to the proposal's section editor. Without a proposal, or before its outline exists, the panel says so.
- **Develop: Create a Draft and Ready for Pink** (BL-NAV-LIFECYCLE 5a). The opportunity's **Develop** tab (beside Plan) has **Create a Draft**: one click creates the proposal with the proposal manager, capture manager and pricing lead taken from the plan's team (the Proposal manager role, else the one with the A for management; the Capture lead; the Pricing lead; you when none is named), the outline built from the solicitation's Section L when it has been read, and the win themes from the signed charter. The opportunity stays in Pre-proposal. With a proposal already on the opportunity the button reads **Open the proposal**, and nothing is created twice. **Ready for Pink** lists what is missing: sections with no words written (a section counts once it left Not started with text in it) and requirements not mapped to a section. It advises and never blocks: **Start Pink review** is always offered and opens a round with the plan's reviewers and date; the AI pre-flight read runs when the round starts. **Pipeline → Develop** lists each opportunity with its draft's state (*3 of 8 sections drafted · 12 of 20 requirements mapped · Pink review 2026-12-01*) and the next step.
- **Deliver: sign-off and Record submission** (BL-NAV-LIFECYCLE 6a, 6b). The opportunity's **Deliver** tab (beside Develop) has five panels.
  - **Sign-off** lists Pink, Red, Green, Gold and White Gloves. A colour is **Signed off** when its newest round is closed as a **pass** and every reviewer assigned to it has given their own verdict, none of them a fail. A round closed *with conditions* is **Open** until the conditions are met and the round is closed again as a pass; a colour with no round reads **Not run**. Below the colours: whether a reviewer ticked *File names, formats and signatures ready for submission* on the White Gloves checklist, and whether the export gate (compliance and citations) is clean.
  - **Send from ForgeAXI** emails the proposal for you. Fill in **To** (the agency's contracting officers from Customers are offered as one-click suggestions) and, if you wish, **Cc**; **Copy me** is ticked so you hold what left and the officer sees a person. The **subject** starts with the solicitation number and your company's name; the **message** is plain text. Tick one or more rendered files and give each the **file name** the RFP asks for (letters, digits, spaces and `. _ - ( )`; the extension stays the file's own). **Add another file** uploads something that is not a render, such as a signed form or a price sheet (PDF, Word, Excel, PowerPoint, an image or text), and attaches it under the name you give it; **Remove** takes it off again. Ten files at most. Beside the form are **the RFP's submission rules**, quoted from Section L, and the due date. The total size is shown: above **20 MB** ForgeAXI warns that many agency mail systems refuse large messages, and above **35 MB** it does not send (send the files yourself and use Record submission). ForgeAXI never swaps an attachment for a download link. **Review and send** shows the recipients and the files once more; **Send now** cannot be recalled. The email goes out **once**, from *Your company via ForgeAXI* at this opportunity's own address (`sub-…@` ForgeAXI's mail domain), and replies go to that address. The submission appears under Submissions as **Sending…**, then **Sent** (the proposal and the opportunity become **Submitted**, as with Record submission) or **Not sent** with the mail service's reason; nothing left ForgeAXI in that case, so correct it and send again. If the panel says sending is not set up, your ForgeAXI administrator has not finished the mail setup: use Record submission.
  - **Record submission** is for a proposal you send yourself. Choose the rendered file (PDF or Word, made in the Export panel on the proposal's page), **Download this file**, send it from your own email or upload it to the agency's portal, then record how it was submitted, when, to whom and an optional note. ForgeAXI keeps its own copy of that file with a SHA-256 fingerprint, marks the proposal and the opportunity **Submitted**, and adds a **Submission** line to the Activity timeline. Org admins, the proposal manager and the capture manager can record a submission.
  - **If sign-off is not complete,** the panel lists what is missing and the button is blocked. An org admin or the proposal manager can still submit by writing a reason (ten characters or more): the button reads **Record submission with override**, and the reason stays on the submission and in the audit log.
  - **Submissions** lists every submission on record, newest first, with who sent it, the subject, the recipients, the note, any override reason and each kept file's name, size and fingerprint. A file's name is a link: it **downloads the kept copy**, exactly what left (each download is written to the audit log). On a sent or recorded submission, **Attach a receipt** uploads the proof that it arrived, such as the portal's confirmation page or the officer's acknowledgement (up to five per submission); it is listed as *Receipt:* with its own fingerprint. Org admins, the proposal manager and the capture manager can attach one. A resubmission after an amendment is a second line.
  - **Correspondence** shows what went out and what came back, in order. A reply to a proposal sent from ForgeAXI arrives at the opportunity's own address and is filed here within about 15 minutes: the sender, the subject, when it came, what it is and a two-line summary. ForgeAXI recognises a message that could not be delivered (**Delivery failure**) and an out-of-office notice (**Automatic reply**) by itself. Every other reply is read by ForgeAXI (one AI request each), which labels it **Receipt acknowledged**, **Question or clarification**, **Amendment**, **Evaluation notice**, **Award**, **Unsuccessful** or **Reply**, summarises it, shows **Names a date** when the message gives a deadline or a meeting date, and adds a **Suggested** next step; for an award or an unsuccessful notice that is **Record the outcome**, a link to the opportunity where you close it out yourself. The label is a reading of someone else's message and can be wrong: read the message before acting. If your plan has no AI, or the reading fails, the reply is still filed, as a **Reply** with its own first two lines. **Open** shows the full text, and each attachment's name downloads it; both are written to the audit log. **File as a document** beside an attachment adds it to the opportunity's documents, where ForgeAXI reads it like any uploaded solicitation file (an amendment, a revised form); the same file is not added twice. A reply carries **Check the sender** when it came from an address the proposal was not sent to, or when the sender's mail system did not vouch for it: confirm it by another route before acting on it. A reply is information only. ForgeAXI never changes the opportunity because of what a message says. Each reply also adds a **Correspondence** line to the Activity timeline, and the proposal manager, the capture manager and the person who sent the submission are notified (an admin can change who under Notification rules, *Reply to a submission received*). **Reply** on a message answers it from ForgeAXI (an org admin, the proposal manager or the capture manager; the button appears once the message has been read and when sending from ForgeAXI is set up). The answer goes to the person who wrote the message; you can add Cc addresses, you are copied unless you untick **Copy me**, the subject is the message's own with "RE:", the answer is plain text, and **Attach a file** adds files from your computer (35 MB together at most). **Send reply** sends it once, from the opportunity's own address and in the same email thread, so the officer's next reply comes back here; it cannot be recalled, and it does not quote the message you are answering. The answer appears in the list as **Sending reply**, then **Replied** with who sent it and to whom, its files downloadable, or **Reply not sent** with the reason (nothing left ForgeAXI: reply again). An answer is correspondence, not a submission: it needs no sign-off, changes no stage and is not listed under Submissions. It adds a **Reply sent** line to the Activity timeline. A **Delivery failure** notice cannot be answered: there is no one to answer.
- **Freeze and Move to Develop** (BL-NAV-LIFECYCLE 4c-2). **Freeze matrix and outline** stamps the compliance matrix and the outline with today's date. Both stay editable in Develop, but from then on each change that moves them is written to the opportunity's **Activity** tab, so the Red team sees what moved: a requirement added, removed, imported, mapped to a section or changed in its text, number, volume, page or section, and a section added, removed or the outline rebuilt from Section L (a status, note or owner change is not noted). **Unfreeze** clears the stamp. **Move to Develop** is offered when every area has an A, the charter is signed, the schedule has milestones, both are frozen and, on a PARTNER bid, the teaming agreement is recorded as signed; until then the panel lists what is missing. Moving records a *PLAN* decision in the Evaluation tab's history and moves the opportunity from Captured to Pre-proposal, which Develop lists.
- **The colour teams' rounds.** When you start a review on the proposal (Reviews → Start review), the colour you pick fills in the reviewers the plan named for it and the date of its milestone; change either to start another way. Each reviewer the plan named is told they are on the round.
- **Being reminded.** A milestone's owner gets an inbox line and an email seven, three and one days before its date, *"[T-3] Pricing complete — …"*, through the default rule **Milestone due soon** (admins can edit or switch it off under Settings → Notification rules, §10). A milestone with no owner, or one already marked done or missed, reminds nobody.
- **Being told.** Whoever is named to a role or a colour team gets an inbox line, *"Named Technical lead on the plan for …"*, and an email, at once, through the default rule **Plan role assigned** (admins can edit or switch it off under Settings → Notification rules, §10). Naming yourself tells nobody; seeding from the solicitation tells nobody either, because the solicitation already did.

- **The charter** (BL-NAV-LIFECYCLE 4c-1). One record for how the team means to win: the **bid strategy**, up to three **win themes** (a title and a sentence each; when the charter has none, the proposal's own themes are offered), the **discriminators** (one per line), the **pricing posture** and, when the decision was PARTNER, **the partner's share**. **Draft with ForgeAXI** fills the strategy, pricing posture, partner's share and discriminators from ForgeAXI's own records — the decision, the capability matrix, the chosen partners' answers, the key dates and the proposal's themes — and every sentence must cite those records: a sentence that cites nothing, or states a figure the cited records don't, is left out (the note says how many), and **What the draft rested on** lists the records it kept. A draft never overwrites a signed charter. The draft is written in the background (BL-STAB-15): the link reads **Drafting…** with who started it underneath, you can leave the page, and the ribbon says when it is ready (unsaved edits in the panel are replaced by the draft, as before). Edit the words, then **Sign the charter**: it needs the strategy, a win theme and the pricing posture (and the partner's share on a partner bid), records your name and the day, and writes the charter's win themes to the opportunity's proposal if that has none. A signed charter is one of the gates to Develop. **Reopen the charter** withdraws the signature; so does saving changed words.
- **The teaming agreement** (BL-NAV-LIFECYCLE 4c-1). Until the partner portal, you record the agreement by hand: *To do*, *In negotiation* or *Signed* (signed needs the day it was signed), and **Attach the file** (the signed agreement, uploaded straight to storage; **Replace the file** swaps it, and the name opens it). A partner opportunity can move to Develop only once the agreement is *Signed*.
- **The budget, the cut-offs and the risks** (BL-NAV-LIFECYCLE 4c-1). The **bid budget** is hours and dollars, an estimate only: ForgeAXI does not log time. The **Q&A cut-off** and **amendment cut-off** show the solicitation's key dates (*qa cutoff* and *final RFP*) until you set your own; clearing yours goes back to them. The **risk list** has a title, likelihood and impact (low, medium, high), an owner and a mitigation each, and comes back highest exposure first.

Creating the plan, seeding the team, every naming, removal and RACI letter, building the schedule, every milestone added, moved, marked or removed, every part's owner and due date set, and every charter save, draft, signature and reopening, agreement record and file, budget and risk-list save is recorded in the Audit Log.

### 5.4 Opportunity detail — steps

An opportunity's pages are a **row of steps** under the lifecycle chevron (BL-NAV-OPP-STEPS, December 2026; it replaces the row of eleven tabs). The steps are grouped by stage, and a stage's steps appear when the opportunity reaches it:

| Stage reached | Steps added |
|---|---|
| Evaluate | **Overview**, **Analysis** (the Analysis Report, §5.3.1), **Capability matrix** (below), **Questionnaire** (the questions to the agency; optional, so it carries no colour), **Partners** (§5.3.2) |
| Decide (every row of the capability matrix has an answer) | **Scorecard** and **Decision** (both on the Evaluation page: the qualification scorecard, and under it GO / NO-GO / PARTNER) |
| Capture | **Competitors**, **Similar awards** |
| Plan, Develop, Deliver | **Plan**, **Develop**, **Deliver**, one each |

**Activity** is a plain link at the right of the row, at every stage. An opportunity that was won or lost shows every step; a no-bid shows the steps up to the Decision. A page of a later stage is not removed: a link or an email that points to it still opens it, and the row then shows that step too, marked **later stage**.

**What the colours mean.** Each step carries a dot and a tint; hover over a step to read why.

| Step | Green: complete | Orange: partly done | Grey: not started |
|---|---|---|---|
| Overview | Agency, response date and owner are all set | One of the three is not set (the hover says which) | never |
| Analysis | The analysis has run | never | It has not run |
| Capability matrix | Every row has an answer (N/A counts) | Built, with rows unanswered ("1 of 38 answered") | Not built |
| Partners | A partner is chosen | Partners are listed, none chosen | None listed |
| Scorecard | The scorecard is saved | never | Not saved |
| Decision | GO, NO-GO or PARTNER is recorded | never | No decision |
| Competitors | At least one competitor is recorded | never | None recorded |
| Plan | The opportunity moved on to Develop | A person, a milestone or a charter is on the plan | Nothing on the plan |
| Develop | The response was submitted | A draft proposal exists | No draft |
| Deliver | The response was submitted | never | Not submitted |

**Red** is kept for blocked or overdue: Partners turns red when the decision was PARTNER and no partner is listed (the plan cannot start without one), and any step that is not complete turns red once the response date has passed on a pursuit that is still open. **Similar awards** is a reference page with nothing to complete, so it has no colour; Partners has none either when the decision was GO and no partner is listed, because none is required. The step for the page you are on is in bold with a line under it.

**A dot on each stage of the lifecycle chevron.** On an opportunity, each stage of the chevron above the row that the opportunity has reached, and that has steps, carries one dot that sums up its steps: red if any step under it is blocked or overdue; green when every step is complete; grey when none is begun; orange otherwise. So a stage left with something unfinished still shows it after the opportunity has moved on. Identify and Measure have no steps and no dot; reference steps do not count.

![Opportunity detail tabs](docs/images/opportunity-detail.png)

#### Overview

Same form as New opportunity, but with every field editable. Save persists.

**Source (BL-OPP-SOURCE).** Every opportunity keeps where it came from and a link back to it, shown under the title as **Source: SAM.gov · sam.gov ↗** (the link opens in a new tab), and on the opportunity's row in every list, from Evaluate through Measure and on the Opportunities list, as **notice ↗** (SAM.gov), **award ↗** (USAspending) or the portal's address, the same way Scout shows it. ForgeAXI fills it in for you: an opportunity added from Scout or the SAM.gov search links to its SAM.gov notice; one from a portal email in the bid inbox links to the portal page the email named; an eBuy or GSA email paste takes the eBuy or gsa.gov link in the pasted text; one created from a document is marked *Uploaded document*; an expiring award from the watchlist links to it on USAspending. The **Source** and **Source link** fields on this form let you set or correct it: choose SAM.gov, GSA eBuy, GSA email, GWAC, State portal, Local portal, Commercial or prime portal, Portal email, USAspending recompete, Uploaded document or Entered by hand, and paste the page's address (it must start with https:// or http://). A SAM.gov opportunity saved without a link takes its notice's page from the Notice ID. Opportunities created before this release were filled in the same way where ForgeAXI could tell.

**Next action (BL-NEXT-ACTION).** The first panel on the right is what ForgeAXI proposes you do next on this pursuit, with the reason and a **Go** button to where it is done: at Identified, parse the attached solicitation, score the evaluation, write the brief, and take the gate when the due date is within two weeks; at Evaluated, build the capability matrix once the solicitation is parsed, answer its open questions (with how many suggested answers wait), then take the gate once the evaluation is saved and the capability matrix counts; at Qualified, find a partner when the capability matrix says one is needed, record the incumbent, and create the proposal when the due date is within 45 days; at Captured, create the proposal and build its outline; at Developed, the proposal's work (§6.3); at Submitted, record the outcome once the award date has passed or 60 days after submission, and hold the debrief when lost; once closed, confirm the lessons ForgeAXI proposed. An **At risk** action (due within 7 days before red team, or within 14 with no proposal) always comes first. Two more actions follow the first. Rules over the pursuit's state decide them, not an AI call, so each reason names what was read; the rules run when you open the page and overnight. An action closes itself when the state shows it was done (an evaluation saved, a capability matrix built); the pursuit's owner, Capture and Admin users can also click **Done**, or **Not now** to quiet it for 14 days or until the stage changes. The Audit Log records each proposal and decision.

When **Prepare ahead** is on (§4.12), an action ForgeAXI can do itself is done overnight and the panel says so first, marked **Prepared overnight** with what was done ("ForgeAXI drafted 3 sections overnight as tracked insertions; accept or reject them in the editor") and a **Review** button to where it waits. A prepared action stays on the panel for a week after the state shows it done, so nobody misses it; **Done** closes it sooner.

**Documents on an opportunity.** **Documents & AI review** on the Overview always shows **Check SAM.gov now** for an open opportunity with a SAM.gov notice ID or solicitation number (it used to appear only once a document was already there), and **Add a document to this opportunity**: drop one or several PDF, Word, Excel, PowerPoint, text or image files (or pick several at once with **Select files**) and each is filed on this opportunity and read, one after another, without creating a new one. The panel counts the documents filed; a file that fails names why and offers **Retry**. "The file did not reach storage" means the browser could not reach file storage at all (the network, or the storage setup): an administrator checks **Admin → Jobs → File storage** (admin manual, File storage).

**Amendments from SAM.gov (BL-SCOUT-AMEND).** While a pursuit is open (not won, lost or no-bid) and the opportunity has a SAM.gov notice ID or solicitation number, ForgeAXI checks SAM.gov every day at 09:45 UTC for every notice of its solicitation (SAM.gov posts each amendment as its own notice) and for documents added since. Each new document is downloaded (up to 20 MB each, ten per check, within your plan's storage) and filed on the opportunity under **Documents & AI review**, where it is read like an upload; an amendment's documents are filed as amendments of the opportunity's first solicitation, so the solicitation page compares them. When a new amendment changes the response date, the opportunity takes the new date. The opportunity's owner and everyone assigned to its proposals (proposal manager, capture lead, pricing lead, section authors), its reviews and its solicitations are told in the app and by email: which amendment, the date that moved, the documents filed, and any that could not be downloaded. Documents of notices posted before the opportunity was added are filed without a message. The Activity tab notes each filing. The panel says when SAM.gov was last checked; **Check SAM.gov now** runs the check at once. The nightly scout puts an opportunity first in the next check when it sees a new notice of its solicitation. The check uses your company's SAM.gov key, or ForgeAXI's shared one.

**AI pursuit brief (BL-AIP-7a).** The panel on the right gives a **Pursue / Watch / Consider no-bid** call with a confidence, a 5–8 sentence brief, the signals that drove the call and next actions. It is grounded in what ForgeAXI already knows: the calibrated PWin and its factors (and how well that model has predicted your past outcomes), past bids that look like this one with what the team wrote down afterwards, your record at this agency and who beat you there, the patterns you have lost on, and matching passages from your own corpus. Briefs are kept — the last one shows when you open the page — and a new one is only written when something that matters has changed (or you click **Regenerate**). The brief is written in the background (BL-STAB-15): the button reads **Reading the record…** with who started it and when, you can leave the page, and the ribbon says when it is ready. Answer **Was this useful?** to record feedback. When the pursuit closes (gate decision or proposal outcome), every brief that made a call on it is graded against the result; the panel's eyebrow shows the running track ("3 right, 1 wrong · 75%"). A "Watch" call is a hedge and is never counted right or wrong.

#### Evaluation

A qualification scorecard with 5 weighted dimensions (0–100 sliders):
- Strategic fit
- Customer relationship
- Competitive posture
- Resource availability
- Financial attractiveness

![Evaluation scorecard](docs/images/opportunity-evaluation.png)

**Capability matrix (BL-CAP-MATRIX).** The **Capability** tab (`/opportunities/{id}/capability`; the Evaluation tab shows its summary and **Open the Capability Matrix**) is the table of what the solicitation requires of a bidder, which you assess the company against (BL-STAB-13b; it was called a "questionnaire" before 2026-12, a word ForgeAXI now keeps for the questions you send to the agency). **Capability Matrix** on a Pipeline → Evaluate row, or **Build the Capability Matrix** on the Evaluation tab, opens the tab and starts the build at once when there is no matrix yet; on the tab itself the button is **Build capability matrix**. **Every requirement is covered (BL-STAB-13c).** ForgeAXI reads all of the parsed solicitation's shall / should / may requirements, 40 at a time, with the Section L and M summaries; there is no longer a limit of 20 rows or of 150 requirements read. A build uses **one AI request per 40 requirements** (up to 40: 1; 100: 3; 200: 5; 400: 10), and the button says the number before you press it (**Build capability matrix · 5 AI requests**); the Evaluate row's button builds without showing it first. A part of the solicitation that cannot be read is tried once more, then left out and not charged, and the message says so. Under the heading the tab says **All N requirements of the solicitation are covered by a row**, or how many are in no row, with the list. A long solicitation takes a minute or two. The build runs in the background (BL-STAB-15): you can leave the page, a ribbon at the top of any page says when the matrix is ready, and the tab shows the build's summary when you come back. With no parsed solicitation, the notice's own description is read instead (1 AI request) when it has at least 200 characters; with neither, the tab says there is nothing to read and uses no request. Rows that ask for the same thing are merged and rows are grouped by area. **Rebuild matrix** keeps an answer when its row has the same text or covers exactly the same requirements. ForgeAXI lists the required capabilities, each a statement ("Migration of all ITSM workflows within 12 months"), each tagged with the requirement references it covers, after nine standing ones every bid needs (incumbency, clearances, key personnel, past performance, certifications, facilities, financial capacity, geography, eligibility). A matrix built earlier keeps its question wording until you press **Rebuild matrix**. Click a required capability to reword it; **Remove** drops one. Answer each **Yes**, **Partial** or **No** (BL-NAV-LIFECYCLE 2b): **Yes** with **Proven by past performance** ticked when a past performance or knowledge entry shows it (add it as evidence), **Partial** with how much you cover (**We cover … %**, 5 to 95 in steps of 5), **No** with **A partner could cover it** ticked when one could (then name a teaming partner or subcontractor from Companies, or leave it for later), or **N/A** when the requirement doesn't apply. Underneath these are the six answers ForgeAXI has always kept (Yes proven or unproven, Partial, No with or without a partner, Not applicable), so older answers read the same. Each answer saves at once and is recorded in the Audit Log. Above the questions, four figures sum the answers up (phase B): **Coverage**, the weighted share of what you answered that you can do (Yes proven 100%, Yes unproven 75%, Partial its own percentage (an older Partial with none counts 50%), a No with a named partner 60%, a No 0%; shall and standing questions weigh twice a should and four times a may, and N/A is left out), with the share of shall questions beside it; **Partner**, **Needed** when any shall-level question is a partner gap or shall coverage is under 70%; **Gaps**, the questions answered as a gap, listed underneath with their references and whether a partner is named; and **PWin**, **Counting** once at least five questions and 60% of them are answered. From then the PWin panel shows a **Capability coverage** factor, worth up to about ±20 PWin points between no coverage and full, and a further **Capability gap without a partner** factor while a shall-level gap has no partner named. Your five evaluation scores are never changed by it. If the solicitation is re-parsed later, the panel says so; **Rebuild matrix** drafts them again and keeps your answers to questions that did not change. **Suggest answers** (phase C) pre-fills the unanswered questions with what ForgeAXI can show evidence for, each marked **Suggested** under the question with the reason, the evidence line and the sources it used: first the solicitation's AI-scored capability matrix (§6, BL-STAB-9b: a question's requirements scored strong read as proven when a knowledge entry is cited, else unproven; partial as partial; gap as a gap with no plan; a question is only as covered as its weakest requirement), then the answers you gave to the clearances, certifications, facilities and financial-capacity questions on an earlier capability matrix, then one AI pass over the organization's past performance (Settings) and the Knowledge base for the rest, which may only answer **Have it, proven** with a source it cites. Click **Confirm** to take a suggestion as your answer (you can still edit the evidence), pick a different answer to replace it, or **Dismiss** it; the eyebrow counts the suggestions still waiting. A suggestion never counts: Coverage, Partner, Gaps and PWin read confirmed answers only, and the Audit Log records a confirmed answer as such. Suggest answers runs in the background like the build, and its summary shows under the buttons when it is done. Running Suggest answers again replaces the suggestions you have not acted on, and Rebuild matrix clears them. **Matrix Report (BL-NAV-LIFECYCLE 2b-2).** Once at least one question is answered, **Save report** keeps the matrix as it stands now as the next **Matrix Report** (v1, v2, …), with the date and who saved it: each requirement with its answer, percentage, evidence and named partner, the coverage, the gaps and whether a partner is needed. A later change to the matrix never changes a saved report. **Matrix Report vN** beside the button opens the latest: a page of its own with **Print or save as PDF** (the print leaves out the buttons) and links to the earlier versions. The opportunity's **Overview** opens with a **Reports** line: the latest Analysis Report and Matrix Report with their dates, and the Evaluate decision once made. The pipeline funnel's Qualified band opens a list that shows each opportunity's coverage, so the stage reads as who is ready to bid and who needs a partner.

**One table (BL-STAB-13d).** The matrix is one table, laid out like a capability workbook. Rows sit under **area** headings (Security, Staffing, Technical, and so on), one required capability per row. The columns are: the **required capability** (click it to reword; its weight, the requirement references and **Remove** sit under it); **Our company**, where you answer Yes / Partial % / No / N/A with a comment or evidence, which is the only answer coverage and PWin read; one column for **each partner on the opportunity** (every partner on the Partners tab that is not declined, from the moment it is added; the heading gives its status, how many rows it has answered, how many of your gaps it closes, and *not submitted* when its answers have not been submitted through its link); and **Comments**, one free note per row (500 characters) that is yours alone and is never shown to a partner. A partner's column fills as the partner answers through its emailed link (§5.3.2). You can also fill a cell yourself, for an answer given by phone or in an emailed workbook: **Enter for partner** (or **Change**) opens Yes / Partial % / No and a comment, and after **Save** the cell says *Entered by <your name>, <date>*. **Clear** removes the answer. Entering an answer for a partner does not mark the partner as *answered* and uses no AI request; the partner can still change it through its own link, and the *Entered by* note goes when it does. **Share with partners**, at the top of the tab, opens the **Partners** tab, where you add a partner and press **Invite** to email it a personal link to the matrix (§5.3.2); the link shows the partner the required capabilities only, never your answers. Above the table, **Show: All rows / Gaps only** switches between every row and the rows you answered No or Partial; with many partners the table scrolls sideways. **Rebuild matrix** re-numbers the rows, so each partner's answers, the *Entered by* notes and the comments move with their rows by the rule your own answers follow (the same wording, or exactly the same requirements); an answer whose row is no longer in the matrix is dropped, and the message after the rebuild says how many partner answers were kept and how many dropped. Before 2026-12 a rebuild left partners' answers on their old row numbers, so they could be read against a different capability: if a matrix was rebuilt after partners answered, check their columns once.

**Editing the table (BL-STAB-13h).** Every row has a number (**#1**, **#2**, …) in the matrix's order. **Edit** under a row (or a click on its text) rewords it; **Remove** drops it. **Add a required capability**, under the table, adds a row of your own: type what the bidder must have or do (at least 8 characters), pick or type an **Area** (an existing one puts the row under that heading), choose its **Weight** (Required, Expected or Desirable) and press **Add row**. A row you add is marked *added by hand*, counts in coverage and PWin like any other once answered, is shown to partners with the rest, cites no solicitation requirement, and stays when you press **Rebuild matrix** (up to 100 such rows). To **take an answer off**, press the selected Yes / Partial / No / N/A again: the row is unanswered again and stops counting. While any row has no answer, the tab lists them (*Not answered yet: #2, #7*), and **Save report** first shows a pop-up, *N required capabilities have no answer — Missed rows: #2, #7*, with **Go back and answer** and **Save anyway**. An unanswered row is left out of coverage; mark a row **N/A** when the requirement does not apply.

**Where each row comes from (BL-STAB-13i).** Under every required capability built from the solicitation sit its **references**: the section, or sections, of the solicitation its requirements are in (for example *SOW Section 3.1*, *SOW Section 4.2*). A row that covers requirements in several sections lists them all. **Click a reference** to open a pop-up with the solicitation's requirements behind it, as ForgeAXI read them from the document: each with its kind (shall, should, may), its section and its text. When the solicitation gives a requirement no section, the row shows **Solicitation text** instead, which opens the same pop-up. Two kinds of row have no reference because they do not come from the document: the **standing** rows that are on every matrix (marked *standing: not from the document*) and rows you **added by hand**. A matrix built before December 2026 keeps the references it had; clicking one shows everything ForgeAXI read under that section, and a row it left without a reference is marked *no reference: rebuild to add*. **Rebuild** gives every row its own requirements (a rebuild uses AI requests as the button says; your answers are kept). The line that says how many requirements are covered now counts requirement by requirement, so several requirements under one section are no longer counted as one.

**Export to Excel (BL-STAB-13e).** **Export to Excel**, beside Save report, downloads the matrix as an `.xlsx` workbook named after the opportunity. The first sheet, **Capability matrix**, is the table: a title and the export date, then area headings, one required capability per row with its weight (Required, Expected, Desirable or Standing), a column for your company (the answer, with your comment or evidence on the line below), a column for each partner on the opportunity (its answer and comment, and *(entered by <name>, <date>)* where one of you entered it), and **Comments**. The second sheet, **Requirements**, lists under each required capability the solicitation requirements it covers (reference, shall / should / may, and the requirement's text), and ends with **Requirements in no row** when any are not covered. Every row is exported whatever the *Gaps only* switch shows. The workbook holds your own answers and comments, so remove your column and Comments before sending it to a partner. The export is one-way: a workbook filled in outside ForgeAXI is not read back in; enter a partner's answers with **Enter for partner**. It uses no AI request, and each download is recorded in the audit log.

A live **Rollup score** with a verdict label — **Strong pursue** (≥70), **Watch** (50–69), or **Consider no-bid** (<50). Add a rationale and click **Save evaluation**. The save is stamped with your user id and a timestamp, so anyone reviewing the deal later can see who scored it that way and when.

While the opportunity is in Evaluate (Identified or Evaluated), the right side shows the **Decision** panel instead: GO, NO-GO or PARTNER, with the decisions so far (§5.3.1). From Capture on, the **Gate decision** panel moves it along, with the decision history above it. The gate panel lets you:
- **Advance stage** to any non-closed stage
- **Declare no-bid** (stage → Archived · No bid)
- **Record as lost** (stage → Lost)

Each gate decision **requires a reasoning note**. The note becomes a permanent entry on the Activity timeline, attributed to you. This is the trail you'll lean on at quarterly pipeline reviews when somebody asks "why did we walk away from this one?" — open the opportunity, scroll Activity, read the note. No tribal knowledge.

Capture and Admin roles can take gate decisions. Other roles see the panel but the buttons are disabled.

#### Competitors

Track competitors (including incumbent). Per competitor: name, incumbent flag, past performance, strengths, weaknesses, notes.

![Competitors tab](docs/images/opportunity-competitors.png)

#### Activity

Reverse-chronological timeline. **Auto-logs**: stage changes (with the prior stage and the reason note), gate decisions, evaluation saves, and competitor adds/removes. **Manually log**: Note, Meeting, or Action entries — anyone with edit access on the opportunity can post.

Each entry shows the author's avatar, name, kind, body, and timestamp. You can delete entries you posted yourself; you cannot edit or delete auto-logged system entries (stage changes, gate decisions) — those are part of the permanent record. If a stage was advanced in error, advance it again with a corrective note explaining what happened. The timeline tells the truth even when the truth is "we made a mistake and corrected it."

![Activity timeline](docs/images/opportunity-activity.png)

---

### 5.5 Pipeline brief (ForgeAXI Brain page)

**Intelligence → Pipeline brief** writes a 4–7 sentence take on your whole portfolio — what to chase, what to abandon, what is at risk this week — with **Priorities this week** and **Risks** listed underneath. Since BL-AIP-7a it is grounded in the PWin model's track record and your loss intelligence (the patterns and competitors you keep losing to), it is stored (the last one shows on load; a new one is written when the pipeline changes or you click **Regenerate**; it is written in the background, so you can leave the page and the ribbon says when it is ready; one run at a time for the whole company, and a colleague's click joins it), and you can mark it useful or not. Since BL-NEXT-ACTION it also reads the open next actions ForgeAXI's rules propose on your pursuits, so **Priorities this week** names those actions and their pursuits rather than guessing; a change in them is reason enough for a new brief.

### 5.6 Reports

**Platform Intelligence → Reports** (`/reports`) shows how your pursuits turn out. It's part of some plans (or an add-on); without it the page says so and links to Billing.

- **Range** — Last 12 months (default), Last 24 months or All time, counted by when each opportunity was created. The header shows the totals for the range: opportunities, win rate, value won, open pipeline value, the lessons that closed the loop, and **Next actions taken**: of the actions ForgeAXI proposed that a person decided in the range, how many were marked done rather than Not now (a dash until someone has decided one; actions that closed themselves from the state are not counted either way), and **Prepared drafts taken up**: of the sections ForgeAXI drafted overnight in the range, how many a person has since moved out of Not started.
- **Win rate by agency, by NAICS and by set-aside** — won, lost and no-bid counts, the win rate (won ÷ (won + lost); no-bids are shown beside it, not in the rate) and the value won. Blank values are grouped as "(not set)". Busiest first.
- **Stage funnel** — for each stage, how many opportunities sit there now, how many got at least that far, and what share of the previous stage got there. A lost bid counts as having reached Submitted; a no-bid as having left at Qualification.
- **Created and won by month** — the last 12 months: opportunities added and won each month and the value won (won month = award date, or when it was marked won).
- **Download CSV** on each table saves exactly what the table shows. Each download is recorded in the Audit Log.

Values come from each opportunity's value range (the high figure, else the low one).

## 6. Proposals

A **Proposal** is tied to an opportunity and tracks the color-team review lifecycle. Proposals carry three named roles on the record itself, separate from your platform role:

- **Proposal manager** — schedules and closes color-team reviews, advances the proposal stage, owns the final submission
- **Capture manager** — typically the person who shepherded the opportunity through pursuit; stays on the proposal as the customer-relationship lead
- **Pricing lead** — owns the price volume and any cost-narrative sections

Anyone in the org can read every proposal. Editing is gated by role *and* assignment: Proposal-role users can edit proposals where they're the manager; Authors can edit sections they're listed as author on; Reviewers can submit verdicts on reviews they're assigned to. Admins can edit any proposal, full stop.

The proposals area lives under the **Opportunities** sidebar group as two siblings:

- **In-flight Proposals** (`/proposals`) — the proposals list with all the filters and tabs described below
- **New Proposals** (`/proposals/new`) — the launcher for creating a new proposal from an existing opportunity

Use whichever entry matches the task you're about to do; both lead to the same underlying records.

### 6.1 List view

![Proposals list](docs/images/proposals-list.png)

- **Tabs**: `All` / `Draft` / `In review` / **`Past proposals`** (rolls up Submitted / Awarded / Lost / No Bid / Archived — the underlying stage filter still drills further within each tab).
- Stage filter chips (Draft / Pink / Red / Gold / White / Submitted / Awarded / Lost / No Bid / Archived)
- Search by title, agency, PM
- Stat tiles: Total / Draft / In review / Submitted. The **Submitted** stat tile is the count of proposals at the `submitted` stage specifically — distinct from the **Past proposals** tab, which is the broader "everything done" rollup. The tile and the tab don't disagree; they're measuring different things.

### 6.2 Create a proposal

Click **+ New proposal**, or use the **New Proposals** nav entry under Opportunities — both lead to the same launcher.

![New proposal form](docs/images/proposal-new.png)

Pick an **Opportunity** (dropdown of your org's opportunities), optionally override the **Title**, and assign **Proposal manager**, **Capture manager**, **Pricing lead**. Click **Create proposal**. The app seeds six default sections:
- Executive Summary
- Technical Approach
- Management Approach
- Past Performance
- Price Volume
- Compliance Matrix

**Outline from Section L (BL-AIP-5b).** When the opportunity has a parsed solicitation with instructions to offerors, the form offers **Build the outline from the solicitation's Section L** (on by default). The AI reads Section L, Section M, the extracted requirements and key dates and replaces the template's list with the sections the instructions actually ask for — in their order, with each section's page cap and a short brief of what it must contain — sets the opportunity's due date when it was blank, and proposes one to three win themes grounded in the evaluation factors (only when the proposal has none). It costs one AI request; if it fails, the template is used and the overview says why. The proposal opens at once with the template's outline while the outline from Section L is built in the background: the Overview's **Outline from Section L** panel shows it running and who started it, the ribbon says when it is done, and the compliance matrix's rows are mapped to the sections after it. When the proposal is made from **Create a Draft**, the signed charter's win themes go in first; the themes the AI proposes are only used when the charter has none. The brief travels with the section: the AI drafter treats it as that section's contract.

### 6.3 Proposal detail — tabs

![Proposal detail header](docs/images/proposal-detail-header.png)

#### Overview

Edit title, roles, notes. Above the Workflow panel, **Next action** (BL-NEXT-ACTION; §5.4 Overview) shows what ForgeAXI proposes next for the pursuit this proposal belongs to; at Developed that is the proposal's own work: draft the sections not started, map the compliance matrix while under 80% of requirements are mapped to a section, start the pink team once every section has a draft, resolve open review comments, tighten sections over their page cap (at 350 words a page), run the health scan when sections changed since the last one, and submit when the gold team passed and the due date is within three days.

Right-side **Workflow** panel shows:
- Color-team progression bar with your current stage highlighted
- **Advance to next stage** button
- Close-out buttons (Awarded, Lost, No Bid, Archived). **Submitted** is not a button: at White Gloves the panel offers **Submit on the Deliver tab**, and recording the submission there marks the proposal Submitted

Quick section rollup below shows which sections are Not started / In progress / Draft complete / In review / Approved.

**Outline from Section L** panel shows what the AI read in the instructions — each section with its page cap, source clause and brief, the due date, the proposed themes and any formatting notes — and offers **Build outline** / **Rebuild outline** for proposals created before this or after a solicitation was re-parsed. A rebuild never deletes a section that has text: it refreshes the page cap and brief of matching sections, adds missing ones, removes only empty ones the instructions do not ask for, and orders the rest after the instructed sections. The build runs in the background: the button reads **Reading Section L…** with who started it underneath, you can leave the page, and the ribbon says when it is done. The **AI Health Check**'s **Scan now** and the **Brain mining** panel's **Mine into Brain** work the same way.

#### Sections

![Proposal sections](docs/images/proposal-sections.png)

Click any section to expand and edit:
- **Title**, **Status**, **Page cap**, **Author**
- Large textarea for prose with live word count

Add custom sections with **+ Add** at the top (specify kind — Technical / Management / etc.). Remove sections from inside the editor.

**AI edits arrive as tracked changes (BL-AIP-6).** When a section already has text, the AI assistant's **Improve**, **Tighten** and **Draft** results, the chat's **Apply**, and the Brain's **Insert** no longer replace the section. They land as tracked changes authored **ForgeAXI** — the same green insertions and red strikethroughs a teammate leaves in Suggest mode — and the Track changes panel opens so you accept or reject each change. Tables, lists, links and formatting outside the edited words are untouched, and pending suggestions from teammates are settled to their original text first so there is one consistent set to review. Every accept or reject is recorded against the AI author, which is how the Draft Insights panel and the drafter itself learn what this team keeps. **Replace section** is still there as the secondary button when you really do want the whole thing swapped.

**Research while you write.** Under the editor, the **Research while you write** rail refreshes a couple of seconds after you pause: Brain passages for the paragraph your cursor is in (winning proposals first — click into another paragraph and, after the same pause, the passages follow it), requirements mapped to this section that the draft does not cover yet (with the missing terms named), win themes it does not reinforce, and any contradiction the last health scan raised between this section and another. **Insert as suggestion** drops a passage in as a tracked ForgeAXI insertion. The rail uses one embedding lookup per refresh and no drafting calls, and is rate-limited per user.

**Open review comments in the editor.** When a colour-team review — or the ForgeAXI pre-review that runs as a review starts — has left comments on a section, the section row shows a ✎ count and the expanded section lists them above the AI panel: the review colour, the reviewer (or **ForgeAXI** with the finding's severity), the text, **Resolve**, and a link to the review. Resolving here is the same as resolving on the review page and is recorded in the Audit Log; a resolved comment also stops appearing in what the drafter reads as open feedback for that section.

**Their words.** Evaluators respond to hearing their own language. Once a solicitation is parsed, ForgeAXI reads the agency's own phrases out of it — the evaluation language of Section M first, then the recurring phrases of the requirements and the mission words of the opportunity — and the rail's **Their words** group shows how many of them this section already echoes and which it does not yet (hover a phrase to see the sentence it came from). With **echo in AI drafts** on (the default, per section), Draft, Improve, Tighten and the section chat say the same thing in the customer's words where a paragraph is about the same topic; they never force a phrase into an unrelated paragraph or quote the solicitation at length. Untick it for sections where you want your own vocabulary only.

**Documents in the chat.** Under the chat thread, 📎 **Attach a document** takes a PDF, Word, Excel, PowerPoint, CSV or text file (up to 50 MB, five per section; the label shows the upload's progress). ForgeAXI extracts its text and keeps it with this section's conversation only, and deletes the file itself once read (older .doc, .xls and .ppt files: save them in the current format first; a very large spreadsheet or text file is refused with the size the chat reads, so attach an excerpt): the AI reads it as a reference for your next messages ("model my Technical Approach on this structure", "use the terminology from the attached SOW"), quoting at most short phrases and never presenting the document's facts as yours. Each attachment shows as a chip with its size; **Save to Knowledge** turns it into a Knowledge artifact the Brain can search (the chip then links to it), and × removes it. **Clear chat** removes the attachments with the thread.

**Pages against the cap, as you type.** When a section has a page cap, its header and the line above the editor show a small ring with the live estimate — "1.8 / 3 pages" — at 350 words per page, the density Draft, Tighten and the health scan assume. The ring is grey while the section is still thin, green within the cap, amber from 90% of it and red once over ("4.2 / 3 pages · over by 1.2"); hover it for the words of room left or the overrun. It follows the cap field as you change it, before you save. Nothing interrupts your typing; when you are over, **Tighten** is the way back.

**Tone.** Under the editor, the **Tone** line checks the section in your browser as you type (no AI call): marketing language that claims without evidence ("world-class", "leverage", "seamless" and about thirty more, with technical uses such as "unique identifier" left alone), the share of sentences in the passive voice, and the reading level as a Flesch-Kincaid grade against the federal evaluator standard of grade 14 (college sophomore). The line is green when nothing is flagged, amber or red otherwise; open it for the three rows — the grade and average sentence length, the passive sentences with examples, and each flagged phrase with what to write instead. **✨ Fix with AI** opens the AI panel on **Improve** with those findings as its guidance — replace these phrases, recast the passive sentences, bring the grade down, change no facts — and the result arrives as tracked changes you accept or reject. The reading level needs about 40 words and the passive share five sentences before they are judged; the heuristics are approximate (an adjective such as "is experienced" counts as passive), so treat the panel as a second reader, not a gate.

**The thread is the team's.** Every section's chat is one thread for everyone on the proposal: the AI exchanges show who asked, and **Note** beside **Send** posts a message to your teammates without asking the AI (it shows in its own colour as "Ana · note to team" and the AI never reads it). Type `@` in the chat box to mention a teammate by name or email (arrow keys, Tab or Enter pick one); anyone you mention in a note or a question gets a notification, in-app and by email under the default rules, that opens the editor on that section with the chat showing. Use it where you used to open a Slack thread about a section: the conversation stays with the work. When teammates have the same section open, its header shows their initials and "Ana is here" (or "Ana and Ben are here"), so you know before you both rewrite the same paragraph.

**Keeping up with the thread.** A section whose thread has messages from teammates since you last looked shows **💬 3 new** in its header, and the thread itself draws a "3 new since you looked" line where they start; opening the chat marks it read. **↩ Reply** on a note or question quotes it above your next **Send** or **Note**, and clicking the quote jumps back to the original. A mention notification now opens the chat scrolled to the exact message. The AI never reads team notes unless you ask: the switch **Let the AI read the team's notes on this section** hands it the last few notes as context about what the team decided, labelled as such, so "draft it the way we agreed above" works.

**Side by side.** **⇆ Side by side** in the AI panel's header (or next to the word count) puts the chat on the left and the draft on the right, so you talk to the AI while you watch the section. When a reply reads as a rewrite of the draft — it keeps or edits at least one of your paragraphs — the right pane switches to **Edits preview** as the reply streams in: each paragraph is marked kept, new, removed or edited, with the changed words highlighted. Untick the paragraphs you do not want and **Apply n of m as tracked changes**; the ones you took land as ForgeAXI tracked changes in the editor, the rest stay exactly as you wrote them, and you accept or reject each change in Track changes as usual. A reply that answers a question rather than rewriting leaves the editor in view; **Preview as edits →** on any reply opens the preview anyway. **Draft** returns to the editor, **⇆ Stacked** returns to one column, and the choice is remembered on this browser.

**Slash commands.** Type `/` in the chat box and the commands appear; arrow keys, Tab or Enter pick one, and the chips under the box start one with a click. `/win-theme` rewrites the draft to reinforce every win theme (or `/win-theme 2`, `/win-theme Zero trust by default` for one); `/shrink-by 30%` cuts it by a share, or by `200 words` or `1 page`, keeping every fact, number, marker and requirement reference; `/add-citation` marks every concrete claim with its source or `[NEEDS CITATION]`; `/check-compliance` lists each requirement mapped to the section as addressed, partly or missing with the sentence that answers it, then the gaps to close first, without rewriting; `/voc` rewrites in the customer's own words where the topic matches. The thread shows the command you typed with its meaning beneath; the AI receives the full instruction behind it. A command without what it needs ("/shrink-by" alone) is explained in place, with your text left to fix, and costs nothing.

**Dictate.** The 🎙 button beside **Send** turns speech into text in the chat box: click it, talk, click ■ to stop. In Chrome, Edge and Safari the browser itself does the transcription, so nothing leaves your device, the words you are saying show under the box as they are heard, and finished phrases drop into the box as prose (a new sentence starts with a capital; a slash command you dictated stays a command). Other browsers record a clip of up to two minutes and send it to be transcribed, which works only when your organization's server has a transcription provider configured; without one the button is disabled and its tooltip says why. The first use asks for microphone permission. Dictated text is ordinary text: edit it, add a slash command, then **Send**.

**Graphics.** Evaluators remember a good diagram longer than a paragraph. Under the editor, **Graphics → Suggest graphics** reads the section and proposes up to three diagrams drawn only from what you have written: a notional architecture when the text names components (users, portal, API, database, cloud), a process flow when it walks through steps, an organization chart when it names roles, a timeline when it names periods or milestones. Each arrives with one sentence on what the evaluator gains and a preview. **Insert into section** adds it at the end as an image — drag it where it belongs, then save; it prints in the PDF export, is not a tracked change, and the Word export does not carry images yet. **Copy Mermaid** gives the same diagram as text for other drawing tools; **Download SVG** saves the file for a designer to finish. The suggestions are starters: check every box against the facts, since the AI only arranges what the section says, and a sparse section yields nothing. **Suggest graphics**, **A/B Compare** (two drafts of the section side by side, pick one) and the Brain's **Suggest** (passages from your knowledge to drop in) no longer hold the page while they run (BL-STAB-15): another link opens at once, and the answer shows only if you are still on the section when it arrives.

**The drafter and the chat write in the author's voice.** When a section has an author (the owner picked in the editor) and that author has built a voice profile, the AI writes it the way they write: sentence length and rhythm, active or passive, plain or technical words, "we" or "you", contractions, numbers, lists, their typical openers and phrases. Build yours under **Settings → My writing voice**: it reads the sections you own in this organization (120+ words each) plus anything you paste there (an email thread, a white paper), shows the traits it found and exactly what the AI is told, and takes your own notes ("never say leverage"). Switch it off any time; voice changes how things are said, never the facts.

**Your voice learns from your own words.** The profile reads what you wrote, not what you accepted: sentences the AI drafted and you kept are left out when it is built, and a save on a section you author rebuilds it quietly once an hour. In the editor, a section whose author has a profile shows **✦ in Sarah's voice** in its header, and a **Voice** panel under the editor compares the draft with the author's profile as you type: sentences running long or short, more passive than they write, heavier vocabulary, fewer "we", contractions where they use none. **Rewrite in Sarah's voice** sends those differences to Improve mode and the result comes back as tracked changes.

**House style.** Admins can set the team's writing rules under **Settings → House style**, one per line ("never say leverage", "open with the customer's outcome"). The drafter and chat follow them for every section, whoever the author is, under each author's own voice; a section with no author profile shows **✦ house style** in its header. Everyone can read the rules and see exactly what the AI is told. **Settings → House style by volume** adds rules for one volume only — say, the Price volume's conventions — on top of the team's rules; a section's volume is its kind (technical, management, past performance, price, …), and those sections follow both.

**Voices tab.** Each proposal has a **Voices** tab: every author's sections on this proposal measured side by side (sentence length, passive voice, long words, "we" and "you", plain traits). **Compare two authors** shows where their sections read differently enough for an evaluator to notice the change of hands — the fix is usually a line in the house style, which the drafter and chat then follow for everyone.

**The drafter and the chat read what the team has learned.** Open reviewer comments on the section, weaknesses the agency cited in past debriefs, gaps found against past winners (same agency first) and how much of past AI drafts this team kept now reach the AI, with instructions to resolve comments in the text and answer criticisms with evidence rather than mention them.

#### Reviews

Run formal color-team reviews. **Start review** panel:
- Pick color team (Pink / Red / Gold / White Gloves / Green — the price-volume review)
- Due date (optional) and **instructions to reviewers** — what this round should concentrate on
- Check reviewers, and for each one tick the sections they read (no ticks = the whole proposal)
- **Checklist** — the colour's template of what to check, which you can trim or extend; the round keeps its own copy
- **Carry open comments from** — when an earlier round closed with comments still open, pick it here and they reopen on the new round (marked "from Pink Team") and close on the old one, so nothing raised at Pink is lost by Red

When you click Start, the review is in progress and reviewers get access. Clicking into a review shows:
- **Section coverage** — a sections × reviewers grid; sections nobody covers are flagged, and the lead can re-scope anyone while the round is open
- **Reviewer checklist** — assigned reviewers tick their own copy and can leave a note per line; everyone sees each reviewer's progress
- **Reviewer list** with each person's verdict badge and submission state
- **Comments panel** — add section-scoped or general comments, resolve them (the resolve action is recorded with your name)
- **Consolidated comments** — every reviewer's comments folded into one per-section summary (open / resolved, who said what) with **Copy report**: the Markdown hand-off the writers work from after the round
- **Round debrief** — **Summarise this round** reads every comment, verdict and checklist tick and writes the debrief: a headline, themes that cut across reviewers, the must-fix list, strengths to keep and the lead's next steps. It is stored on the round and copies as Markdown; it counts one AI request and needs AI drafting on your tier. Without a live model it is built from the comments themselves. It is written in the background: you can leave the page, the ribbon says when it is ready, and the line under the panel says if a monthly limit or stub mode meant it was read from the comments themselves.

**Reviewers are nudged before the due date, at your pace.** If a round has a due date, the reviewers who have not yet submitted a verdict get a reminder (in-app and email by default). By default it arrives the day before, or once if the round is already overdue; admins set the cadence under **Settings → Review reminders**: how many days before the due date the first reminder goes out (0 = on the day), and whether it repeats every N days while the round stays overdue. The channels come from the "Color-team review due soon" rule under notification rules, which admins can change or switch off. On a round in progress, the **Reminders** panel shows when the next reminder goes out (the daily 08:00 UTC run), who still gets it and the exact subject line; tick **Give this round its own cadence** to set a different pace for that round only — say, a week's notice for a big red team — and untick it to go back to the team default.

**A meeting for the round.** On the round's page the **Meeting** panel takes a **Meeting link** and a start time (shown in your local time). ForgeAXI does not create the meeting: open your own calendar, make the Teams, Zoom or Webex meeting, and paste its link here. Save it, then **Send invites**: every reviewer on the round gets an email with a **Join the meeting** button and a calendar invite (`.ics`, one hour) carrying the link, your instructions and their sections (the whole proposal when a reviewer has no section scope). The day before the meeting (or the same day, if you set it later), every reviewer is emailed a reminder with the link. If you move the time, save it and **Send invites again**: the new invite replaces the old one in their calendars, and a fresh reminder goes. Clearing the link and time removes the meeting. A closed or cancelled round can no longer change it. Reviewers outside your company cannot be invited yet; they wait for the partner portal.

**Carried comments show their origin.** When a round's open comments are carried into the next one, the section editor's **Open review comments** panel marks each with **↪ carried from Pink Team** (or whichever round it came from); the chip opens that round. A comment that has survived a round unanswered is the one to deal with first.
- **Submit your verdict** (if you're an assigned reviewer) — Pass / Conditional / Fail + summary
- **Close review** (final verdict + summary) or **Cancel review** — only the proposal manager (or an admin) can close or cancel; the action is stamped with their name and a timestamp

![Reviews tab](docs/images/proposal-reviews.png)

**ForgeAXI reviews first.** When you start a review, the AI reads each drafted section (up to eight) against its mapped requirements and the win themes for that colour — pink for structure and compliance shape, red as the evaluator scoring against Section M, gold for polish and consistency — and leaves up to three findings and a verdict per section as comments authored **ForgeAXI**. Human reviewers open the review to findings rather than a blank thread; resolve a comment once it is addressed, because open ones are fed to the section's drafter and chat. This needs AI drafting enabled on your tier and counts one AI request per review.

Verdicts roll up: any **Fail** → Fail; any **Conditional** → Conditional; else **Pass**. Once a review is closed, the per-reviewer verdicts and the comment thread become read-only history. Open it any time later to see who voted what, what comments were raised, and which were resolved before close.

This is where the responsibility split shows up clearly: the **proposal manager** runs the meeting and closes it; **reviewers** cast individual verdicts; **authors** address comments on their sections; **pricing leads** speak to cost questions. Every one of those actions writes its own row.

#### Compliance

Section L/M traceability matrix. Every shall-statement from the RFP gets a row:

![Compliance matrix](docs/images/proposal-compliance.png)

- **Category** — Section L, M, C, FAR clause, or Other (shown as a neutral grey label)
- **Number** — the RFP reference (e.g., "L.3.2")
- **Requirement text** — the shall statement
- **Volume** — proposal volume this lives in
- **RFP page / Proposal page** — traceability
- **Mapped section** — which proposal section addresses this
- **Status** — Not addressed / Partial / Complete / N/A
- **Owner** — who's responsible

**Rollup panel** shows weighted completion (`complete = 1.0, partial = 0.5, N/A excluded`). **Bulk paste** mode parses one shall statement per line and auto-extracts leading numbers like `L.3.1` or `M-1`.

**Amendments join the opportunity.** An amendment you upload against a solicitation joins the same opportunity, and converting a solicitation to an opportunity brings along the amendments already uploaded. So an amendment's requirements reach the compliance-matrix seed, the AI drafter and Q&A matching. Before, an amendment stood on its own until someone linked it by hand.

**Answers from the contracting officer (BL-FB-SOL-QA).** When the agency answers industry questions, the answers often change what a requirement means. On the solicitation page, **Q&A from the contracting officer** collects them: ForgeAXI checks the SAM.gov notice once a day for new "Questions and Answers" attachments (and Q&A written into the notice itself) when the solicitation has a notice ID, and **Check SAM.gov now** reads it on demand; **Paste Q&A** takes answers you received by email, in the usual `Q1:` / `A1:`, `Question:` / `Answer:` or `Government Response:` forms. Each answer shows its source and date and the requirements it refines — matched by the section reference it names (`L.5.2.1`, `PWS 3.2`) or by the words it shares with the clause — and the requirement list marks those clauses **amended by Q&A**. In the compliance matrix, the matching rows of your proposals on that opportunity carry the answer with a link back, so nobody writes to the original wording after the agency has changed it. The team assigned to the solicitation is notified when new answers land. An answer is stored once even if the same document is read again.

**The matrix starts full (BL-AIP-5).** When you create a proposal on an opportunity whose solicitation has been parsed, every requirement the intake pipeline extracted becomes a row automatically, categorised from its reference (`L.…` → Section L, `M-…` → Section M, `C.…` / `PWS` / `SOW` → Section C, `FAR …` → FAR clause), and the rows are mapped to your seeded sections in the background where the AI is confident. Intake itself now reads the **whole** document in windows rather than the first 80,000 characters and a "top 25" sample, and merges the clauses from companion PWS / SOW / attachment uploads, so a requirement on page 140 reaches the matrix. For proposals created before this, or when a solicitation was parsed later, click **Seed from solicitation** (it skips rows that already exist) and then **Auto-map**. Deleting a companion document removes its clauses on the next merge; re-parsing the main RFP keeps them.

**AI pre-flight and auto-map.** **Run pre-flight** has the AI read each mapped section's draft and judge whether it meets each requirement mapped to it; the verdicts appear on the rows with **Accept** and **Dismiss**. It runs in the background (BL-STAB-15): you can leave the tab, and the ribbon says when it is done. **Auto-map N unmapped** suggests a section for each unmapped row; nothing is kept until you apply the suggestions, and the page stays free while the AI works.

**Deleted rows stay deleted.** When you delete a matrix row, ForgeAXI remembers its text for that proposal, so **Seed from solicitation** won't add it back; the result message says how many it left out.

**When intake couldn't read everything.** Above the requirement list, the solicitation page shows a **Not everything was read** banner when:
- a very long document was only partly read, with the share and character counts;
- part of a document couldn't be read;
- more requirements were found than the list keeps;
- a scanned PDF could only be read by an image pass.

It covers the main file and each companion document. The fix is usually to upload the long parts (the PWS, Sections L and M, attachments) as separate companion documents so each is read in full.

**Where each requirement comes from (BL-AIX Phase 2a).** Intake now finds the parts of a solicitation by their headings (Sections B to M, attachments such as J-1, numbered paragraphs) and reads it part by part. Each requirement in the list shows where it sits, for example **§C · p. 42 · C.3.2**: the section or attachment, the PDF page (not shown for Word or text files) and the paragraph number. The list's header says how many requirements the document states **word for word**. A requirement marked **not found in source** could not be found in the document's text: the AI may have paraphrased it, merged two clauses or misread it, so check it against the document before you rely on it. Re-parse an older solicitation to get these markers.

**Sections L and M, item by item (BL-AIX Phase 2b).** When a solicitation has a Section L or M (or a companion document does), the solicitation page shows **Instructions and evaluation**:
- **Section L:** each volume to submit with its page limit and contents, then the format rules (font, margins, spacing, file type) and the submission rules (deadline, method, copies).
- **Section M:** the award basis (best-value tradeoff or lowest price technically acceptable) and the evaluation factors in the order Section M lists them, with their stated importance and subfactors.

Each item shows where it sits in the document, or **not found in source** when its wording couldn't be found. **Outline from Section L** on a proposal uses these page limits and this factor order. Re-parse an older solicitation to fill the panel.

**Verify the requirements (BL-AIX Phase 2c).** **Verify** on the requirement list opens a page listing every extracted requirement, with the document text around each one, so you can check it quickly. Requirements most likely to be wrong come first: those not found in the document, then those found only in part.
- **Confirm** marks a requirement as checked.
- **Edit** fixes its wording, kind or reference. The extracted wording stays visible beneath the edit.
- **Reject** removes a requirement that isn't one. It then stays out of the compliance matrix seed, the drafter and the health scan. Rows already in a matrix are not changed.
- **Undo** reverses any of these.
- **Confirm all found word for word** checks off, in one click, every requirement the document states exactly.
- **Add a requirement** at the bottom records one the extraction missed.

Your team's verdicts are kept if the solicitation is re-parsed, and an amendment that repeats a rejected or edited clause is treated the same way. When intake found nothing, **Add requirements** on the solicitation opens the same page.

**Large solicitations and amendments upload (BL-STAB-2c).** On **Create → Start from a document** (once New solicitation) and **Add amendment**, the file now goes from your browser straight to ForgeAXI's secure storage, so a file is no longer refused for size: documents up to 500 MB are accepted (PDF, Word, Excel, PowerPoint, text, CSV and images). Each upload shows its progress, speed and time left, with **Cancel** while it runs and **Retry** if it fails; keep the page open until it finishes. ForgeAXI then checks the file (that it arrived whole and is the kind of file its name says) before creating the solicitation and starting the parse. Some messages you may see:
- *"This is an older Office format…"*: save the file as .docx, .xlsx or .pptx and upload that.
- *"Stored (412 MB). ForgeAXI reads files of this type up to 150 MB automatically…"*: the file is kept but too large to read automatically; split it (for example by volume) and upload the parts.
- *"This file is password-protected…"* (or *"…password-protected or in an older Office format"*), *"This isn't a Word file inside…"* or *"This file expands to far more than its size…"*: ForgeAXI checks Word, Excel and PowerPoint files when they arrive. Remove the password (or save an old .doc/.xls/.ppt as .docx/.xlsx/.pptx), or open the file in its program and save it again, then upload that.
- *"The file arrived, but ForgeAXI didn't answer while checking it"*: press **Retry**; it checks the file that arrived rather than sending it again.
- *"Storage limit reached on the … tier"*: your plan's storage (all your stored files together) is full; delete files you no longer need or ask your administrator about more storage. *"This workspace has no plan assigned…"*: ask your administrator to have ForgeAXI assign a plan.
- *"The file did not reach storage…"*: your network, or the storage setup, blocked the upload; a ForgeAXI platform admin can check it on Admin → Jobs → File storage.
- *"File storage isn't set up on this site…"*: the site has no file storage connected yet; a ForgeAXI platform admin sets it up.
- **Retry and Cancel.** If saving fails after the file arrived, **Retry saving** files the same upload again without sending the file twice. **Cancel** works until saving starts. If ForgeAXI doesn't answer (for example it timed out), the row says so and offers **Retry** instead of waiting forever.

**Several amendments at once (BL-STAB-4).** On a solicitation's **Amendments** panel, **Add amendment** now takes several files at once. Each file's amendment number is read from its name where the name states one ("Amendment 0003.pdf", "…_A0002.pdf", "Mod 2.pdf", "P00003…"); check or type the number on each row, then **Upload N amendments**. They upload two at a time, each with its own progress, and each is filed under the solicitation with its number and parsed on its own.

**Several companion documents at once (BL-STAB-6).** On a solicitation's **Companion documents** panel, the file picker now takes several files at once, and companion documents go straight to storage like solicitations, so the old 25 MB limit is gone. Each picked file gets a type read from its name ("PWS…", "Statement of Work…", "SOO…", "CDRL…" or "DD 1423…", "Attachment J-3…" or "J1…", "Amendment…" or "SF30…", "RFP…" or "Volume…"; anything else is **Other**); change any row's type, or **Remove** it, then **Add N documents**. A file ForgeAXI can't accept is marked on its row and skipped. They upload two at a time with progress, **Retry** and **Cancel**, and each is parsed on its own; when every document has finished, **Recompute merged requirements** adds their requirements to the solicitation's set as before. A failed parse shows its reason under the file name. **Reparse** now says whether the stored file is gone (re-upload it) or storage just couldn't be reached (try again in a minute).

**Q&A files, pricing sheets and forms as companion documents (BL-STAB-3).** The **Companion documents** panel has three more types, and reads them from a file's name like the others: **Q&A** ("Questions and Answers…", "Q&A…", "Clarifications…"), **Pricing sheet** ("Pricing…", "Price…", "Cost…", "CLIN…") and **Form** ("SF LLL…", "DD254…", "…form", "Questionnaire…"). A named attachment keeps its own type ("Attachment J-3 Pricing" stays a J attachment), and the cover forms SF 1449, SF 33, SF 18 and SF 1442 read as **RFP**. What each does once added:

- **Q&A:** ForgeAXI reads the file's question/answer pairs with the same reader as **Paste Q&A** and lists them under **Q&A from the contracting officer**, each showing the file as its source. It is not read for requirements: its answers mark the requirements they refine instead. Removing the file removes its answers. If ForgeAXI finds no pairs (the reader expects `Q1:` / `A1:`, `Question:` / `Answer:` or `Government Response:` lines), the document shows **failed** with that reason; its text is kept, and you can paste the answers in the Q&A panel.
- **Pricing sheet** and **Form:** the file is stored and its text kept, but ForgeAXI does not read it for requirements, so it adds nothing to the requirement list and uses no AI request.

A Q&A file, pricing sheet or form dropped with the rest of a solicitation package on **Create → Start from a document** is filed as one of these types (§5.3, "Several files at once").

**Word templates upload like documents; deleted files leave storage (BL-STAB-2f).** On a template's page (Settings → Templates), the Word file now goes straight to secure storage with a progress bar, **Retry** and **Cancel**, up to 50 MB (about 4.5 MB fitted before). ForgeAXI checks it is a readable .docx and lists the placeholders it found; a damaged file is refused with the reason. When you replace or remove a template's Word file, or delete a solicitation (with its amendments and companion documents), a companion document or a knowledge file, its stored file is removed within a few minutes and stops counting toward your storage. Archiving keeps the file, so unarchiving brings everything back.

**The AI document review works on any size of RFP (BL-STAB-9).** On a solicitation page, **AI document review → Initiate review** now builds on what the parse found:
- **What comes from the parse.** The requirements are the full, whole-document list in the Requirements panel, with your team's verdicts applied (a rejected clause is left out, an edit is used as edited). Sections L and M and the evaluation factors come from the structured Sections L and M.
- **What the AI adds.** A summary, the period and place of performance, the set-aside, mandatory certifications and the questions it would raise.
- **Waits for the parse.** The review is available once the parse has finished.
- **When the review is out of date.** If the requirements or factors change afterwards (a re-parse, an amendment, a verdict), the panel says the review is out of date; re-run it. A review made before this change asks to be re-run once.
- **Capability matrix (BL-STAB-13f).** There is one capability matrix per opportunity, on its **Capability** page (§5.4). **Open the capability matrix** here, and beside each document under the opportunity's Documents & AI review, goes to it; opening it this way never starts an AI request by itself. On a document not yet linked to an opportunity the panel says to link it first. The earlier **Create capability matrix** / **Re-build** / **Score remaining** buttons and the strong / partial / gap list they produced are gone from this screen (2026-12). Nothing was deleted: scores made before the change still feed **Suggest answers** on the capability matrix, each with its Knowledge base citation. A document reviewed after the change gets no such scores; Suggest answers then draws on your earlier capability matrices, past performance and the Knowledge base. Re-running the review keeps the stored scores.
- **The Questionnaire (BL-STAB-13b).** The questionnaire is the list of clarification questions to send to the contracting officer; it used to be called "clarification questions" or a "question set". Its own place is the opportunity's **Questionnaire** step (`/opportunities/{id}/questionnaire`): one block per document of the opportunity, with **Questions to send** on the left (grouped by kind, each with why it is asked and its section, and **Copy all**) and **Answers the agency released** on the right (the Q&A from the contracting officer, with the file and date each came from and the requirements it refines). The review and **Generate questionnaire** run in the background (BL-STAB-15): you can leave the page, the ribbon says when each is ready, and the solicitation and the opportunity's Documents & AI review and Questionnaire tab show the same run. **Generate questionnaire** (one AI request; it needs the document's review) reads up to 60 requirements, mandatory ones first, and returns up to 25 questions; one malformed question is dropped rather than failing the list. **Re-generate** replaces the list. Checking SAM.gov for answers and pasting answers stay on the document's page, which the Questionnaire links to. The document's page still shows its own questionnaire and can generate it, which is how a document not yet linked to an opportunity gets one. The Questionnaire is not the **capability matrix**, which is what the solicitation requires of a bidder (§5.4).
- **If the AI's answer is cut off,** the message now says so ("The AI's answer was cut off at its output limit…") instead of a list of missing fields.

**Parses finish, or say why not (BL-AIP-4c).** Each solicitation or companion-document parse (and each harvest of a submitted or won proposal into the Brain) is recorded as a background job the moment you upload. If the server instance running it dies mid-way, the platform retries it automatically within about 15 minutes from the stored file (up to three attempts); the solicitation page shows the state next to **Parse** — "retry at 14:05 UTC (attempt 2 of 3)", "stuck (awaiting recovery)", or "failed after 3 attempts" with the reason. **Re-parse** always starts a fresh job.

**Requirements follow you into the editor.** The rows mapped to a section are handed to the AI drafter and the section chat verbatim as that section's contract ("address every one; reference its number inline"), ahead of the general requirement list, and the health scan judges compliance against the full list rather than a 20-clause sample.

**Auto-draft the whole proposal.** **Auto-draft proposal** on the sections page drafts every empty section, with citations, on the server. With **AI and Search** on (§4.12), it first researches the customer on the web: the dialog shows "Researching the customer on the web before drafting…", then what it found (searches run, cited sources) or why it did not search, and the drafts cite those pages next to your own records. The sections wait for the research to finish; if it fails, they are drafted from your own records.
- **It keeps running if you leave.** You can close the dialog or the page and the run carries on; reopen the dialog to see each section as queued, drafting, done or failed (with the reason).
- **Sections that already have text are skipped** unless you tick **Overwrite**. Then ForgeAXI keeps a snapshot of the old text in version history and lands the new draft as ForgeAXI suggestions for you to accept or reject.
- **A draft that stopped at the AI's length limit** ends with a [CONTINUE] marker so nobody mistakes it for finished.
- **When AI is in stub mode, nothing is written.**
- **Each drafted section queues a background health scan.**

**Citations are on by default.** In the AI assistant, **Cite sources** is checked unless you turn it off, including Auto-draft. Supported claims carry `[S#]` markers; a verifier pass then checks every cited sentence against its source excerpt, turns any marker that names no listed source into `[NEEDS CITATION]`, and does the same to sentences the source does not support. It also flags a sentence that states a hard figure and cites nothing. A hard figure is a dollar amount, a percentage, a year, a count of 10 or more, a contract number or a certification such as ISO 9001. This runs even when no sources were found. Figures from the solicitation or your own section text aren't flagged, and neither are requirement numbers or promises ("we will…"). Like any `[NEEDS CITATION]`, these flags block export until you add a source or remove the marker. A draft that hit the model's output limit is labelled as cut short so you tighten it rather than ship half a section.

**The export gate is real.** Generate PDF / Word / Word→PDF refuses while any row is *Not addressed* or *Partial*, or while any section still contains `[NEEDS CITATION]` (the Export panel names the sections). There is no "force export" checkbox any more: an **org admin or the proposal manager** can override by writing a reason of at least ten characters, and the override is recorded in the audit log with the counts it waved through. The gate and the override are checked when you click; the file is then made in the background: the button reads **Generating…** with who started it underneath, you can leave the page, and the ribbon and the line under the buttons offer **Download →** when it is ready (for a day, like the file's link). The crosswalk works the same way and is never gated.

Each compliance item has its own **owner** field — the person responsible for making sure the proposal addresses that requirement. Status changes are stamped with the editor's user id and updated_at, so you can see at a glance which rows have moved and who moved them. Use this view in pre-submission checks: filter by status = Not addressed, look at owner, walk down the list. Nothing falls through the cracks.

---

#### Outcome and lessons

Record how the bid ended (won, lost, no-bid, withdrawn) with the reasons, the award value, the competitor it went to, and the debrief (requested, scheduled, held, declined) with the strengths, weaknesses and improvements the agency gave. Below it, **Lessons from this bid** (BL-LESSONS-LOOP) is what the bid taught the company: one sentence each, marked **Do**, **Avoid** or **Watch**, with what it applies to (an agency, a NAICS code, a section kind, a capability). When you record a won or lost outcome, and again when a debrief is marked held, ForgeAXI drafts up to eight lessons from the outcome, the debrief, the winner analysis, the open reviewer comments and the loss patterns across your decided bids; **Draft lessons** does the same on demand. The drafting happens in the background: saving the outcome or debrief returns at once and the proposed lessons appear shortly after (refresh the page); **Draft lessons** reads "Drafting…" until they are in. **Run AI competitor analysis** and **Run protest check** (lost bids) also run in the background: you can leave the tab, and the ribbon says when the result is ready. They arrive as **proposed**: a Capture or Admin user clicks **Confirm**, or **Edit** to reword it and set what it applies to before confirming, or **Retire**. Anyone can **Add lesson** by hand; a Capture or Admin user's lesson is confirmed at once, anyone else's waits. Only confirmed lessons are read by anything (phase 4b): the section drafter gets the ones that bear on the section (its kind, the agency, the NAICS code), applies them in the text and marks the sentence with the lesson's number, "[Lesson 2]"; a draft that cites a lesson records an **application** of it, which the Lessons page shows (phase 4c). The opportunity's Evaluation tab shows **Lessons that apply** (same agency or NAICS) beside the gate, each with the bid it came from; the pursuit brief names a lesson when it bears on the call; and the company model's build reads confirmed **Avoid** and **Watch** lessons as gap evidence. Proposed and retired lessons are read by nothing, and retired ones stay greyed. Every draft, confirmation, edit and retirement is in the Audit Log.

### 6.4 Lessons (Platform Intelligence → Lessons)

**Platform Intelligence → Lessons** lists every lesson the organization has recorded, proposed first, each with its kind, source, what it applies to and the bid it came from. Confirm, edit or retire from here as on the Outcome tab. Under each confirmed lesson is the loop (phase 4c): the bids it was applied in (a draft that cited it) and how each ended, read as **Closed the loop** (applied in a later bid that was won), **Did not help** (applied and lost again, never won), **Applied, bid undecided** or **Not yet applied**; the panel's eyebrow counts the applied and closed ones. When a proposal's outcome is recorded, every lesson applied in it learns the result. On the Command Center, Capture and Admin users see **Lessons waiting** while ForgeAXI's proposed lessons wait for confirmation, with Confirm →; Reports shows **Lessons closed the loop** beside the win rate.

## 7. Companies

Per-org directory of customers, primes, subs, competitors, teaming partners, and watchlist targets. Companies are visible to every member of the org. Editing (add / edit / sync / delete) is reserved for Capture, Proposal, and Admin roles — Authors, Reviewers, Pricing, and Viewers see the directory read-only.

### 7.1 List view

![Companies list](docs/images/companies-list.png)

Filter by relationship type. Search by name / UEI / CAGE / NAICS / location / SBA certs.

### 7.2 Search SAM.gov

Click **Search SAM.gov**.

![SAM.gov entity search](docs/images/companies-search.png)

Form prefilled with your org's primary NAICS. Chip row shows all your configured NAICS — click any to swap it into the NAICS field. Filter by company name, UEI, CAGE, state. Pick a **Tag imports as** default (Competitor / Prime / Teaming partner / etc.).

Click **Search SAM.gov**. Results show each match's name, UEI, CAGE, NAICS, location, SBA certifications. Click **Import** on each row to pull its full profile into your directory.

### 7.3 Add manually

Click **+ Add company** on the list view. Same full SAM.gov-aligned form without requiring a UEI.

### 7.4 Company detail

Click any company row.

![Company detail](docs/images/company-detail.png)

Edit any field, change relationship, add notes. **Sync from SAM.gov** button refreshes the profile from the live API (requires a UEI). **Delete** removes it from your directory.

---

### 7.5 Customer contacts (CRM)

**Customer Relations → Customer contacts** (`/contacts`) is the capture-side address book (the Customer Relations menu also deep-links to **Follow-ups owed**, **New contact** and **Import contacts**): the contracting officers, CORs, program managers and executives you know at each agency, grouped by agency and ordered by how warm the relationship is.

- **Add contact** — agency and office, name, title, role, email, phone, who on your side owns the relationship, an optional next-touch date, and notes. The agency is normalised behind the scenes so "Department of the Navy", "Navy" and "U.S. Dept. of the Navy" group together.
- **Warmth** — a 0–100 score from how recently and how often you have been in touch, weighted by the contact's role (hot ≥ 70, warm ≥ 40, cool ≥ 15). It is only as good as the touches you log.
- **Log a touch** — on the contact page: meeting, call, email, industry day or note, with the date, what was said, the opportunity it served and the follow-up you agreed. The newest touch sets "last touch"; the agreed follow-up becomes the next touch and shows as **due** the week before and **overdue** after.
- **Follow-up owed** — the page header counts overdue and due-this-week follow-ups; the filter shows only those.
- **On the opportunity and the solicitation** — the **Who we know at <agency>** panel on the opportunity overview and on the solicitation page lists the matched contacts warmest first with their owner and follow-up state, or offers to add the first one when nobody is known. Check it before a bid decision: a warm name is pre-RFP intelligence.
- **What they buy** — each agency card and each contact page has **Load awards**: the agency's recent contract awards from USAspending (largest first), summarised as obligated total, who wins there, the NAICS mix, offices seen and how many awards end within a year, with the full list and links underneath. It loads only when you click, and your workspace's NAICS codes are tried first so you see the part of their spend you can compete for. If the button says awards intel is in preview, ask an admin to enable it.
- **Follow-up reminders** — the morning before an agreed next touch (and again if a new date is agreed), the relationship owner gets a notification "Follow-up with <name> (<agency>) is due tomorrow" linking to the contact; an overdue date says so. The reminder goes through **Settings → Notification rules** (trigger "Customer contact follow-up due"), so admins can change channels or switch it off. Contacts with no owner are not reminded — set one.

- **Import** — bring your spreadsheet or address book in: paste a CSV with a header row (name and agency are required; office, title, role, email, phone, notes and next touch are read when present) or choose a `.csv` or `.vcf` export from Outlook, Google or Apple Contacts (up to 50 MB, including UTF-16 exports; the file is read in your browser, and 500 people go in one import — a longer file says at which line reading stopped, and you import from there as a second file). The preview marks every row **new** or **already known** (by email, or by agency and name) before anything is written; you choose whether known people are skipped or updated with the file's fields. Roles are read from a role column or guessed from the title.
- **What they buy, remembered** — once anyone on the team has loaded an agency's awards, the panel opens with that answer at once and says when it was fetched; **Refresh** asks USAspending again, and an answer older than a day is marked so.

- **Warm every morning** — ForgeAXI refreshes the awards of the agencies your team has contacts at overnight, so the panel is fresh when you open it (when awards intelligence is switched on for your workspace).
- **Download CSV** — the button in the page header saves the contacts shown below — all of them, or just the ones your search, role filter or "follow-ups owed" leaves — with role, agency, owner, last and next touch, warmth and follow-up state.

Every add, edit, delete, touch, import and download is recorded in the audit log; so is each procurement lookup, including the overnight refresh.

## 8. Knowledge base

The Knowledge base is the corpus the ForgeAXI Brain reads when it drafts sections, answers RFP questions, or proposes capabilities. Think of it as your company's institutional memory in a form the AI can actually use.

Two surfaces live here:

- **`/knowledge-base`** — curated **knowledge entries**: hand-authored or AI-promoted capabilities, past performance, named personnel, and boilerplate text that the Brain ranks and quotes from when drafting.
- **`/knowledge-base/import`** — the **corpus**: raw uploaded artifacts (old proposals, RFPs, contracts, debriefs, capability briefs, resumes, brochures, whitepapers, etc.) that the Brain reads to extract knowledge candidates from.

### 8.1 Drop anything in the corpus

Go to **Knowledge base → Import corpus**. Drag files onto the dropzone or click to pick, choose the batch's kind, tags and outcome, then press **Upload**. Files go straight to secure storage, three at a time, each with its own progress bar, **Cancel** and **Retry**; up to the site's per-file limit (500 MB by default). Accepted: PDF, DOCX, XLSX, PPTX, TXT/MD/CSV, images. Each file becomes a **knowledge artifact** with a kind tag (proposal, rfp, contract, etc.), file metadata, and plain text that ForgeAXI reads in the background — the artifact shows "uploaded", then "indexed" a moment later (refresh the list), or "failed" with the reason. A file too large to read automatically (for example a PDF over 150 MB) is kept and marked so; split it to have it read. **Re-extract** on an artifact's page reads it again the same way. Your organization's storage limit (which counts every file it stores) is checked when each upload starts.

**Outcome.** For past proposals and debriefs, pick how the pursuit ended (won / lost / no-bid / withdrawn) in the **Outcome** field before uploading, or change it later from the dropdown on the artifact row. The Brain favours content from won pursuits when it drafts and slightly demotes lost ones, so labelling your history is the fastest way to make its suggestions sound like your winners. Knowledge entries promoted from a labelled artifact inherit the label; you can also set it in the entry editor.

You don't have to press anything for the Brain to learn from an upload: a background indexer runs every few hours, embeds anything new, and mines candidate knowledge entries into the review queue on **Knowledge base → Import → artifact**. Uploads still index immediately on their own; the background pass catches whatever was missed. The same pass harvests any submitted or won proposal that never made it into the corpus, so a win is in the Brain even if nobody clicked **Harvest now**.

**Searching the Brain matches words as well as meaning.** Suggest from Brain, the drafter's cited sources and the research rail search two ways at once — by meaning (embeddings) and by the exact terms in your query — and merge the rankings. Ask for "FA8-123" or "CMMC Level 2" and the passage that literally contains it ranks first; ask for "how we handled surge staffing" and the semantically closest passages still come up. Hits from won pursuits keep their boost.

**AI-assisted kind classification (auto-detect)**: leave the default "Auto-detect" kind selected. After text extraction completes, the Brain reads the document and classifies it into one of the 15 kinds. High-confidence classifications (≥ 60%) overwrite the heuristic kind directly. Lower-confidence suggestions appear as a violet **AI suggests: <kind>** pill on the row, with an **Accept** button and a tooltip showing the AI's reasoning. Click Accept to apply, or leave it alone if you disagree.

**Backfill old uploads**: if you have artifacts uploaded before AI classification existed (they sit at `kind="other"`), the **AI classification backfill** panel appears with a Reclassify button. Each click processes up to 50 candidates. Run it until the panel disappears.

### 8.2 Group the corpus by kind

The corpus list has a **Group by: Flat / By kind** toggle:

- **Flat** (default) — newest-first list, every artifact in one stream.
- **By kind** — artifacts bucket under collapsible kind headers, largest bucket first. Useful when reviewing a single document type at a time ("show me all our debriefs") without manually filtering.

The toggle is per-session and resets on reload.

### 8.3 Open / archive / delete from a row

Each artifact row has three actions:

- **Open** — drill into the artifact's extraction queue: the Brain has already pulled candidate knowledge entries out; you review them and promote the ones worth keeping into real `/knowledge-base` entries.
- **Archive** / **Restore** — hide from the active list without deleting. Useful for keeping a historical record without cluttering the day-to-day view.
- **Delete** — permanent. The file is removed from storage and the row from the DB. Use Archive instead unless the artifact was uploaded by mistake.

### 8.4 Knowledge entries — the curated layer

`/knowledge-base` shows entries by kind:

- **Capabilities** — what your company does. Used when the Brain needs to answer "do we have experience in X?".
- **Past performance** — specific contract / project references with dates, customer, value, outcome. The strongest grounding the Brain can quote.
- **Personnel** — named people with roles, certifications, clearances. Surfaced when the proposal needs key-personnel narratives or resume cross-references.
- **Boilerplate** — reusable language: company overview, security posture statements, compliance affirmations. Anything you find yourself pasting into every proposal.

Click any entry to open the editor.

### 8.5 Entry quality score

The editor shows a **Quality score** panel (violet-bordered) with a tone-coded percentage:

- **Emerald ≥ 70%** — strong asset, Brain will surface it confidently.
- **Amber 40–69%** — usable but light on signals; the Brain will quote it with less weight.
- **Rose < 40%** — bare-minimum row; consider adding content or archiving.

Below the percentage is the **per-factor breakdown**:

| Factor | What it measures |
|---|---|
| Body length | Long enough to be reusable (curve: 200 chars = 0.3, 1000 = 0.7, 4000+ = 1.0) |
| Body structure | Paragraph breaks, bullets, headings |
| Title | Non-trivial title length (5–128 chars sweet spot) |
| Tags | At least one tag attached |
| Metadata | Structured metadata fields (e.g., year, agency, value) |
| Kind-specific signals | Kind-aware bonus: dates + agency for past performance; deliverables / outcomes for capability; certifications / experience for personnel |

The score re-computes on every save. Low scores aren't a verdict on the entry — they're a hint about what to add. An entry can be excellent at any score; the percentage just reflects how many signals the Brain can pin down.

**Org admin only**: there's a **Score unscored** button in the `/knowledge-base` header that retroactively scores entries that predate the quality-scoring feature (i.e., `quality_scored_at IS NULL`). Same idempotent backfill pattern as "Embed missing". Click as many times as needed; processes 100 entries per click.

### 8.5.1 Content blocks and version history

**Boilerplate entries are your content blocks.** Anything the team used to copy out of a shared "boilerplate.docx" — the company overview, the security posture statement, the transition risk methodology — belongs here as a **Boilerplate** entry with tags. In the section editor, **▣ Insert a content block** lists every live boilerplate entry with its version and how often it has been used; filter by a tag chip or by typing part of the title, a tag or the text, then **Insert**. The block arrives as a tracked suggestion by ForgeAXI, so you accept or edit it in Track changes before saving, and the entry's **Used N times** counter goes up. **History** opens the entry.

**Every entry keeps a version history.** Each save that changes the title, body or tags becomes a new version; the optional **What changed?** line on the editor is the changelog note. The **Version history** panel under the editor lists versions newest first — number, date, author, words added and removed, the note — and **Show** reveals the full text of any version. **Restore** writes an older version back (the current text is kept as a version too, and the restore shows up as "Restored v2"). Entries created before version history start theirs on the next edit, with the pre-edit text kept as v1.

### 8.6 Tips for getting the most out of the Knowledge base

- **Upload everything**. The Brain ranks by relevance, not recency. Old contracts from five years ago still ground the Brain when you're pursuing a similar deal today.
- **Don't fight the AI suggestion**. The classifier is conservative; high-confidence suggestions are usually right. If you disagree, just don't click Accept — your manually-set kind stays.
- **Fill in metadata for past performance**. Year, agency, customer, value — each adds a measurable bump to the quality score AND gives the Brain something concrete to quote. A past-performance entry without dates is a paragraph, not a reference.
- **Tag liberally**. Tags are how you (and the Brain) find entries again. NAICS codes, set-aside types, technology stacks, agency abbreviations — all useful tags.
- **Archive rather than delete**. The Brain learns from outcome patterns; deleting an entry erases that signal. Archive keeps the history while removing the entry from active recommendations.

---

## 9. What ForgeAXI records (the audit trail)

ForgeAXI has two complementary trails. **Feature-level activity** lives next to the record it describes — stage changes on the opportunity's Activity timeline, review verdicts inside the review, compliance status next to the line. **`/audit-log`** is the unified org-wide stream that records every mutating action (and sensitive reads like PDF exports and share-link loads). Each entry stamps the actor, the action verb, the resource, IP, user-agent, structured metadata, and a timestamp.

The two trails answer different questions. For "what happened to *this* deal?", read the timeline on the record. For "what did our team do this week?" or "did anyone outside the org load our share-link?", filter `/audit-log`.

The inventory below covers the feature-level trails. `/audit-log` is described in §9.12.

### 9.1 Stage history on opportunities

Every stage change writes a row to the **opportunity Activity** timeline (§5.4). The row includes the actor, the prior stage, the new stage, the reasoning note, and a timestamp. You cannot delete or edit these rows. If a deal moved Identified → Capture → Submitted → Lost, you will see four entries in order with the rationale for each.

### 9.2 Gate decisions

No-bid and lost decisions are required to carry a reasoning note (§5.4 Evaluation tab). The Evaluate decision (GO, NO-GO, PARTNER) is kept as its own record too, with who, when, the PWin and coverage of the moment, and for a NO-GO its category and reason (§5.3.1). Like stage history, they live on the Activity timeline and cannot be edited or removed. This is the single most useful trail when leadership asks "why did we walk away?".

### 9.3 Evaluation saves

Saving the qualification scorecard writes a system-attributed entry recording the new rollup score and the rationale field. Re-scoring later writes another entry — you can read the timeline to see how your assessment of the deal evolved.

### 9.4 Competitor changes

Adding or removing a competitor on an opportunity writes a row. The competitor record itself carries a created_at and updated_at, so you can tell when a competitor was first identified and when their notes were last revised.

### 9.5 Manual notes, meetings, actions

Anyone with edit access can post Note / Meeting / Action entries on an opportunity. They show the author, kind, body, and timestamp. The author can delete their own entries; nobody (not even an admin) can edit them after posting. If something needs correcting, post a follow-up.

### 9.6 Proposal review history

Reviews are first-class records. For each one ForgeAXI keeps:

- The color (Pink / Red / Gold / White Gloves), schedule date, and who started it
- The full assigned reviewer list
- Each reviewer's verdict (Pass / Conditional / Fail), summary text, and submission timestamp
- Every comment, the section it was anchored to, who posted it, and whether/when it was resolved
- The closing verdict, summary, and who closed (or cancelled) the review

Closed reviews are read-only. You can open a closed review months later and replay exactly how the team voted and what changed between rounds.

### 9.7 Section status changes

Every proposal section carries `status`, `author`, `updatedAt`, and a free-text body. Updates to any of those bump `updatedAt` and stamp the editor. Prior versions of the body live in the editor's **Snapshots** sidebar: take one manually, or let ForgeAXI capture one automatically when the section crosses a status milestone; every create, restore and delete is audited, and any snapshot can be diffed against the current text. When **Auto-draft** writes a section, the text it wrote is kept there too, marked **AI draft**: you can compare it with the current text or restore it, but not delete it, because it is what ForgeAXI measures the finished section against.

Tracked changes leave a trail too. When a section owner accepts or rejects a suggestion (one at a time or with Accept all / Reject all), ForgeAXI records each decision — what was inserted or deleted, who suggested it, who resolved it — and writes an audit entry for the batch (`proposal_section.changes_resolved`). The Brain reads those decisions: phrasing owners keep becomes the register the AI drafter matches for your team, struck text becomes what it avoids. Two kinds of decision are kept apart:
- **ForgeAXI's own suggestions** are judged, never imitated. Text you accept from ForgeAXI doesn't become "your team's phrasing", and doesn't count towards your author voice profile. Text you reject from ForgeAXI is what the drafter avoids.
- **Accept all / Reject all** counts for less than deciding one suggestion at a time.

The proposal overview's **AI Draft Insights** panel shows:
- **ForgeAXI suggestions accepted**, measured by words;
- how often teammates' insertions and deletions are kept;
- **AI content retained**: how many of a draft's phrases survive. A draft is graded only once it has been reviewed (no open suggestions, and at least 30 minutes after it was written), so merely saving right after drafting no longer scores it as fully kept.
- **AI first draft kept, through each review**: for the sections Auto-draft wrote, the share of that first draft still in the text when each review round started (Pink Team, Red Team and so on) and now. Longer drafts weigh more. A falling line is normal: it shows how much your writers and reviewers rewrote at each step. A round started before any section had an AI draft is not listed.
- **Reviewers' suggestions accepted**: of the tracked changes that a colour team's reviewers suggested, the share the section owners accepted, per colour team. A suggestion counts for the latest started round its author was a reviewer on.

- **How your team writes**: one style note for each kind of section in this proposal, opened by clicking its name. **Wording preferred** lists words and word pairs that turn up again and again in text your people added and the owners kept, and never in text that was cut. **Wording cut** is the reverse. **Added and kept**, **Cut** and **Dropped from AI drafts** show up to three example passages each. The line beside the name says how many decisions the note rests on, how many of those were colour-team reviewers' suggestions, and when it was last rebuilt.

  The notes are rebuilt every Monday from the last 180 days. A kind of section gets a note once it has five accepted or rejected suggestions, and loses it when it no longer has five. Text you accepted from ForgeAXI, and anything resolved with Accept all or Reject all, never counts as your team's wording. The drafter treats the note as taste, not fact: it uses the preferred wording where it fits, leaves the cut wording out, and never copies a passage.

These measures stay inside your organization: no other ForgeAXI customer's edits or drafts are read, and yours are never shown to them.

### 9.8 Compliance matrix history

Each compliance item carries an owner, status, mapped section, and updatedAt. Status flips are stamped with the editor. The Rollup panel always reflects the current state; the per-row updated_at lets you see how recently each shall statement moved.

### 9.9 Organization profile

Saving the **Settings** page updates `organization.updatedAt`. The previous values are not retained as a separate history (intentional — most edits are corrections, not policy changes), but every save is gated to admins, so the set of people who *could* have changed a field is bounded by who carries the Admin role.

### 9.10 Membership changes

Inviting, role-changing, disabling, or removing a member updates the membership row, stamps `updated_at`, and (for invites) sends an email that becomes a record in your Resend dashboard. The audit picture is: who was a member, with what role, between when and when. Disabled rows are kept rather than deleted so the historical record stays intact.

### 9.11 What's *not* recorded yet

Be honest about the limits:

- We don't keep prior versions of section prose, organization-profile fields, or compliance text.
- We don't keep a history of org-profile field edits — only the current value.

Where these are needed, ask in the next planning round and we'll add them.

### 9.12 `/audit-log` — the unified stream

Open **Operations Management → Audit Log** from the sidebar. The page shows every recorded action across your tenant, newest first, with filters for:

- Free-text search (action verb, resource type/id, actor email)
- Actor (any member who appears in the log)
- Resource type (Opportunities, Proposals, Solicitations, Knowledge, Users, Settings, Templates, Companies, Notifications, **Authorization (denied)**)
- Date range
- CSV export of the filtered set (for offline analysis or external audit; capped at 50,000 rows per export)

Each row carries the actor, what they did, the resource id, IP address, user-agent, and a free-form metadata object that captures useful fields like the new value of an updated field or the count of imported items. Click **Detail** on a row to inspect the metadata JSON.

Retention defaults to 365 days; admins can adjust this between 90 and 3,650 days under **Settings → Audit log retention**. A nightly job prunes rows older than your window.

Sensitive reads (PDF / DOCX render, downloads of a render, share-link loads, USAspending lookups) are recorded too — they carry a `read` chip next to the action so you can distinguish them from mutations at a glance.

### 9.13 How to use the trail

Three habits make the audit trail actually work:

1. **Write meaningful reason notes.** "Moved to Lost" is a wasted note; "Lost — incumbent's price came in 18% below our floor; debrief scheduled 5/12" is a useful one.
2. **Don't hand off informally.** If you're handing an opportunity to a different owner, change the owner field on the record (not just in chat). The change is reflected on the Activity timeline.
3. **Read the timeline before status meetings.** It's faster than re-asking the team where things stand, and it forces the team to keep the record current.

---

## 10. Notifications inbox

Click the **bell icon** in the top-right of any page to open the notifications panel, or navigate to `/notifications` from the sidebar's **Operations Management** group.

What lands in your inbox:

- **Color-team reviews you've been assigned to** (pending) and **reviews you participated in** (completed)
- **@-mentions** in review comments — when a teammate writes `@you` in a comment thread, ForgeAXI notifies you with a deep link to the exact comment
- **Opportunity bid/no-bid review responses** (when you sent the opportunity out for an external bid/no-bid recommendation, and the reviewer submits theirs)
- **Solicitation role assignments** — when a teammate assigns you to a role on a solicitation (e.g., Pricing lead, Capture lead)
- **A partner answered the capability matrix** — when a partner you invited submits its answers (§5.3.2), with a link to the capability matrix
- **AI work you started finished** (BL-STAB-15) — when an analysis, a capability matrix build or its suggested answers, a pursuit brief, a document review, a questionnaire, a charter draft or a pipeline brief you started is ready, or didn't finish, with a link to it. The same message shows as a ribbon at the top of the page you are on; **Dismiss** or **View** takes it off the ribbon (the inbox keeps it).
- Anything else covered by your tenant's notification rules (see ADMIN_MANUAL §5)

Each row shows who triggered it, when it happened, a short subject, and (when present) a click-through link to the record. Acknowledge a notification by opening it — the inbox tracks which rows you've read and which are still new (a numeric badge on the bell icon shows the unread count).

Notifications are kept indefinitely; there's no auto-prune. If you want to clear visual clutter, mark a row as read by opening it.

### 10.1 Frequency and digest

Your tenant admin decides whether each kind of notification arrives **immediately**, in a **daily digest** (one row per recipient per day rolling up all matching events), or a **weekly digest** (one row per recipient per Sunday rolling up the week). A weekly digest email also lists up to five open **next actions** on the pursuits you own, of priority now or this week, each linking to where it is done (BL-NEXT-ACTION). Defaults are immediate for everything; admins can tune this under `/notifications/rules`. If you're getting too many or too few, that's where to ask them to adjust.

### 10.2 Test sends

A `[Test send]` prefix on the subject means an admin fired a test from the rule editor to verify the rule's recipient + channel wiring. The body explains who fired it and that the event is synthetic — you can safely ignore the contents.

---

## 11. Signing out and switching orgs

### 11.1 Sign out

Click your avatar at the top-right → **Sign out**.

### 11.2 Switching organizations

If you belong to multiple organizations, your active org is the first one you joined. (Multi-org switching ships in a future release.) If you need to change orgs right now, ask your admin to adjust your membership directly.

---

## Getting help

If something's not working as described here, capture a screenshot and send it to your admin. They can see Vercel logs and Neon data directly; most issues are env-var or permission misconfiguration we can fix quickly.

For the in-app version of this manual, click **Help** in the sidebar — the markdown is rendered there with the same content you're reading here, so updates ship together with the code that changes the UI.
