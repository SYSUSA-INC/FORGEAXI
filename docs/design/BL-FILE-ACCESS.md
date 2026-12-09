# BL-FILE-ACCESS — team leads, approval to share, protected files

Status: design (session FORGE AXI 67, 2026-12-09), for the owner's
approval. The owner's request (2026-12-05, answering audit question
C-13 in `docs/audits/10-multi-tenant-firewall-2026-12.md`): "We need to
create a team lead role, the proposal writer should need team lead
approval to share files. We also need to protect some files, such as
ones that have pricing from anyone unless authorized." Timing: "After
all security steps" (2026-12-05). BL-TENANT-AUDIT part 2 finished with
PR #612.

## 1. The owner's choices (2026-12-09, session 67)

| Question | Answer |
|---|---|
| Who is a team lead? | **The lead on each opportunity.** Its owner, or the proposal manager or capture manager of one of its proposals, is its team lead. Admins can act on any opportunity. No new company-wide role. |
| A writer ticks "Shared with partners" | **A request that a lead approves.** The partner sees nothing until a team lead approves it. A rejection needs a reason. Both are audited. Team leads and admins share straight away. |
| Who opens a protected file | **Named people and admins.** Whoever protects a file picks who may open it. Admins and the pricing role always can. The rest of the team sees that the file exists but cannot open it. Partners never see it. |
| Pricing files, and who marks | **Automatic, plus leads, pricing and admins.** A file filed as pricing is protected when it is added. Team leads, the pricing role and admins can protect or unprotect any file. Every change is audited with its reason. |

## 2. What exists today

- **Files.** An opportunity's files are its solicitations (`solicitation`,
  the main document) and their companion documents
  (`solicitation_document`: PWS, SOW, CDRL, J attachments, amendments,
  Q&A, **pricing**, forms, other). Both carry `shared_with_partners`
  (migration 0203). The Attachments panel on the opportunity lists them,
  with the "Shared with partners" tick (`AttachmentShareToggle.tsx`).
- **One gatekeeper.** Every route that hands out a file's bytes goes
  through `src/lib/opportunity-attachments.ts`:
  `readOpportunityAttachment` (the team's Attachments panel),
  `readSolicitationFile` (`/api/solicitations/[id]/file`) and the
  partner route (`sharedOnly: true`). Each checks the signed-in user's
  company, **never the role**. Opening is audited
  (`opportunity.attachment.read`, `solicitation.file.read`,
  `partner.file.read`).
- **The tick.** `setAttachmentSharedAction` checks the company only, so
  a viewer can share a file (C-13). It is audited as
  `opportunity.attachment.share` / `.unshare`.
- **Text, not bytes.** The solicitation page shows the first 2,000
  characters of the main document's text. The Verify page shows source
  snippets from both tables. A companion document's own text is never
  sent to the AI. Its extracted requirements and its Section L/M
  structure are merged into what the whole team and the AI see
  (`loadOpportunityRequirements`, `solicitation-review-run.ts`,
  `proposal-bootstrap.ts`). A pricing document gives no requirements
  (BL-STAB-3), but its L/M structure is merged without a type check.
- **Leads today.** `opportunity.owner_user_id` already decides who may
  set the next action (`mayDecideNextAction`). A proposal's
  `proposal_manager_user_id` and `capture_manager_user_id` decide who
  may submit (`deliver-logic.ts`). No other code checks them.
- **Approvals today.** `access_request` (`access-request-admin.ts`)
  holds a request until an admin approves it, or rejects it with a
  reason. Its claim is atomic, so two admins cannot both decide the
  same request. The share request copies this pattern.

## 3. Team lead

`src/lib/opportunity-lead.ts` (new, `server-only`):

```ts
isOpportunityLead({ organizationId, opportunityId, user }): Promise<boolean>
opportunityLeadIds({ organizationId, opportunityId }): Promise<string[]>
```

A user is a lead of an opportunity when any of these is true:
- they are its owner;
- they are the proposal manager or capture manager of any of its
  proposals;
- their role is `admin`, or they are a super admin acting in the company.

The partner role is never a lead, even if it is named in one of those
places. The team-member check of PR #600 already keeps it out.

The lead has no other new powers. They approve sharing and they manage
protection. Everything else stays with their role as it is today.

**When no lead is named** (no owner and no proposal yet), the
opportunity's requests go to the admins. The Attachments panel shows
"No team lead yet: set an owner on the opportunity", linked to the
owner field.

## 4. Sharing with partners needs approval

### 4.1 Who does what

| Person | Ticks "Shared with partners" | Unticks |
|---|---|---|
| A lead of this opportunity, or an admin | Shared at once (as today) | At once |
| capture, proposal, author, reviewer, pricing | A **request**. The file shows "Waiting for approval". | At once. If a request is still open, unticking withdraws it. |
| viewer | No tick: the box is disabled, "Ask a team lead to share this file" | No |
| partner | Never reaches the page (already) | — |

Unsharing never waits, because it only narrows access.

### 4.2 The request

A new table, `file_share_request` (migration 0212):

| Column | Note |
|---|---|
| `id`, `organization_id` (NOT NULL, CASCADE) | |
| `opportunity_id` | CASCADE |
| `file_kind` (`solicitation` / `document`), `file_id` | the file. A delete of the file deletes the request (trigger, or cleanup in the delete path) |
| `requested_by_user_id`, `requested_at`, `note` | the note is optional and kept in the audit entry |
| `status` | `open`, `approved`, `rejected`, `withdrawn` |
| `decided_by_user_id`, `decided_at`, `decision_reason` | the reason is required to reject |

There is a unique index on (`organization_id`, `file_kind`, `file_id`)
where `status = 'open'`, so a file has at most one open request.

**Flow:**
1. The writer ticks the box. A pop-up asks "Why should partners see
   this file?" (optional note). The request is saved.
2. Each lead is notified in the app and by email: "<name> asks to share
   <file> with partners on <opportunity>". With no lead, the admins
   are notified. This uses the `notifyAdmins` pattern, with the new
   notification kind `file_share_request` (in the same migration).
3. A lead sees the request in two places. On the Attachments panel it
   is a row marked "Waiting for your approval", with Approve and
   Reject. It is also in their notifications. Approve sets
   `shared_with_partners` and closes the request in one statement (the
   `claimAccessRequest` pattern). Reject asks for a reason.
4. The writer is notified of the decision. A rejection shows its reason.
5. A protected file cannot be requested or shared (§5.4).

Requests do not expire. When a writer leaves the company, the request
stays open for a lead to decide.

### 4.3 Audit (convention 16)

| Action | Metadata |
|---|---|
| `opportunity.attachment.share_requested` | file, note |
| `opportunity.attachment.share_approved` | file, request id, requester |
| `opportunity.attachment.share_rejected` | file, request id, requester, **reason** |
| `opportunity.attachment.share_withdrawn` | file, request id |
| `opportunity.attachment.share` / `.unshare` | unchanged. `via: "lead"` or `via: "request"` is added |

## 5. Protected files

### 5.1 Data (migration 0213)

The same three columns go on `solicitation` and `solicitation_document`:
- `protected boolean NOT NULL DEFAULT false`
- `protected_at timestamptz`
- `protected_by_user_id text` (SET NULL)

A new table, `file_access_grant`, lists the named people:
- `organization_id` (CASCADE), `file_kind`, `file_id`, `user_id`
  (CASCADE), `granted_by_user_id`, `granted_at`
- primary key (`file_kind`, `file_id`, `user_id`)

**Backfill:** every existing `solicitation_document` whose type is
`pricing` becomes protected. When it is protected automatically, no
person is recorded as the one who protected it.

### 5.2 Who may open a protected file

A user may open a protected file when any of these is true:
- their role is `admin`, or they are a super admin acting in the company;
- their role is `pricing`;
- they are a lead of the file's opportunity;
- they are named in `file_access_grant`.

A lead can add themselves to the list anyway, so letting leads open the
file saves a step and hides nothing. The owner can say no to this when
approving the design.

Everyone else on the team sees the file's name, size and a lock, with
"Protected. Ask <lead's name> for access". They get no link. Partners
never see it: it is left out of `sharedOnly` lists whatever the tick
says.

One helper, `mayOpenFile(user, file)` in `opportunity-lead.ts`, makes
the decision. It is called in `readOpportunityAttachment`,
`readSolicitationFile` and `listOpportunityAttachments` (to set
`locked`). A refused open is recorded with `recordAuthDenied` (action
`opportunity.attachment.read`, reason `protected`). An open by a super
admin is recorded with `recordStaffRead`.

### 5.3 Who may protect, unprotect and name people

Leads of the opportunity, the pricing role and admins. On the
Attachments panel, each file has a "Protect" item in its menu. Choosing
it opens a list of the company's team (partners left out) with ticks,
so the person protecting can name who else may open the file.
Unprotecting asks for a reason.

| Action | Metadata |
|---|---|
| `opportunity.attachment.protect` | file, `automatic` (true for pricing on upload) |
| `opportunity.attachment.unprotect` | file, **reason** |
| `opportunity.attachment.access_granted` / `.access_removed` | file, user |

**Automatic:** a companion document filed as pricing is protected when
it is added, whether by an upload, an email, a SAM.gov amendment or a
later change of its type. Changing the type away from pricing does not
unprotect it. Only an unprotect with a reason does.

### 5.4 Protection beats sharing

- When a file that is shared with partners is protected, it is unshared
  in the same statement. The audit entry records that.
- A protected file cannot be ticked or requested for partners. Its box
  is disabled, with "Protected files are never shared with partners".
- When a file is protected, its open share request is withdrawn.

### 5.5 Text and the AI

A protected file must not leak through its text:
- **Its text is not shown on screen** to anyone who may not open it.
  This covers the 2,000-character preview on the solicitation page, the
  snippets on the Verify page, and the solicitation's file name link.
- **It is left out of what the whole team and the AI share.** A
  protected companion document's requirements and L/M structure are
  left out of `loadOpportunityRequirements` and of the L/M merges in
  `solicitation-review-run.ts` and `proposal-bootstrap.ts`. A pricing
  document gives no requirements today, so for pricing this changes
  only the L/M merge. For any other file someone protects, its
  requirements leave the compliance matrix and the AI. The Protect
  pop-up says so.
- **The main solicitation document cannot be protected in this
  version.** It is the government's own RFP. Its text drives Analyze,
  drafting, the review and many other features. Protecting it would
  hide most of the opportunity from the team. Its menu has no Protect
  item. Pricing, which is the owner's case, arrives as a companion
  document. If the owner needs to protect a main document later, that
  is its own item.

## 6. Beyond the opportunity's files (not in this version)

The company library (`knowledge_artifact`), files attached to section
chat, and proposal exports are not shared with partners, and none is
typed as pricing. They stay as they are. If the owner wants pricing
protected there too, that is a later item. The Protect helper and the
grant table are written so that they can take another `file_kind`.

## 7. Parts

Each part is one PR, under 1,500 lines:

| Part | What | Migration |
|---|---|---|
| **1** | `opportunity-lead.ts`. The tick by role. `file_share_request`, the pop-up, Approve / Reject on the Attachments panel, the notification and email, the notification kind, audit. Manuals, platform map, tests. | 0212 |
| **2a** | The protected columns and `file_access_grant`, the pricing backfill, automatic protection on add. `mayOpenFile` in every reader. The lock on the panel, refused opens audited, "protection beats sharing", the text and AI exclusions (§5.5). | 0213 |
| **2b** | The Protect / Unprotect menu with the people list and the reason pop-up, and the "Ask <lead>" line. Manuals, platform map, tests. | none |

Between 2a and 2b, pricing files are protected and openable by admins,
the pricing role and leads. There is no screen to name others until 2b.

## 8. Tests

- `tests/isolation/file-share-request.test.ts`:
  - A writer's tick makes a request, not a share.
  - A lead's tick shares at once, and so does an admin's.
  - A viewer is refused.
  - A lead of another opportunity cannot approve.
  - A request in company A cannot be approved from company B.
  - Two approvals of one request: only the first wins.
  - A rejection needs a reason, and the reason reaches the audit entry.
  - Unticking withdraws the request.
- `tests/isolation/protected-files.test.ts`:
  - Each reader refuses an unnamed author, and the refusal is audited.
  - Each reader admits the pricing role, an admin, a lead and a named
    person.
  - The partner list never includes a protected file.
  - Protecting a file unshares it.
  - A pricing document is protected on add and by the backfill.
  - Requirements from a protected document are left out of
    `loadOpportunityRequirements`.
  - Unprotecting needs a reason.

Each test is shown to fail on `main` first.

## 9. What a user sees (manuals)

- USER_MANUAL, "Attachments":
  - the tick for leads and for everyone else;
  - "Waiting for approval";
  - Approve and Reject;
  - the lock, and who to ask for access;
  - the Protect menu;
  - that pricing files are protected on arrival.
- ADMIN_MANUAL:
  - who is a team lead;
  - who opens a protected file;
  - the audit actions.

## 10. Open for the owner when approving

1. May a team lead open a protected file without naming themselves?
   (§5.2: proposed yes.)
2. Is it right that the main RFP document cannot be protected in this
   version? (§5.5: proposed yes.)
