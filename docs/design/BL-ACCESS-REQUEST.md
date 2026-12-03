# BL-ACCESS-REQUEST — asking for access, routed to the right admin

**Status:** design written (PR #570, session FORGE AXI 45, 2026-12-03);
**approved by the owner on 2026-12-03 with two changes** (session FORGE AXI
46, §11 decisions 9 and 10): switching environments asks for the password
and the second step again, and a rejected person is always told the
reason. Nothing is built yet; phase 1 is next after BL-STAB-15 part 4a. Decisions 1 to 4 were answered by the
owner on 2026-12-03 (session 44) and decisions 5 to 8 on 2026-12-03
(session 45); every one is in §11. Nothing in this design deletes data.

## 1. What the owner asked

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
> (owner, 2026-12-03)

In this document an **environment** is one customer organization (one
tenant). "Company person" means someone whose email domain the
environment owns. "Partner person" means someone from another company
whom the customer brings in on one or more opportunities.

## 2. How it works today (read from the code)

- **Joining is by invitation only.** An admin invites an email address
  (`allowlist`), and the invitation becomes a membership at sign-in
  (`src/lib/invite-accept.ts`). `SIGNUP_MODE` is `invite_only` by
  default (`src/lib/signup-mode.ts`). The only public form is the trial
  request for a new workspace (`/request-trial`, rate limited by IP,
  with a honeypot and a time-to-fill check).
- **Each environment owns email domains** (`organizations.email_domains`,
  BL-AUTH-DOMAIN). They only *block*: an invitation to an address
  outside them waits for a platform admin
  (`src/lib/invite-approval.ts`). No database rule stops two
  environments listing the same domain. `findHomeOrganization` picks one
  with `.limit(1)` and no order.
- **Partners are not users.** A partner gets a private link
  (`opportunity_partner_invite`, `src/lib/partner-invite-store.ts`)
  that lasts 14 days and opens only their own answers on one
  opportunity's capability matrix (`/partner/[token]`). A partner cannot
  bring in a colleague.
- **One person can already be in several environments** (`membership`
  has one row per person and organization), but nobody can choose
  between them:
  - **Which environment you land in is not determined.** `enrichFromDb`
    in `src/auth.ts` picks one active membership with `.limit(1)` and no
    `orderBy`. It runs every time the session token is refreshed, so
    a person in two environments can, in principle, flip between them
    during one session. This is a defect, and phase 1 fixes it.
  - **Acting in another environment is allowed.** `requireOrgMember` and
    `requireOrgAdmin` (`src/lib/auth-helpers.ts`) let a person act on
    any environment they are an active member of, not only the one
    their session is in. Under decision 2 that must stop.

## 3. What the design delivers

1. **Company people ask to join** from a public page, with only their
   work email. The request goes to the admins of the environment that
   owns the domain, who approve it with a role or reject it with a
   reason. Audited. (Decision 1.)
2. **One sign-in, one environment at a time.** After the second step
   of sign-in, a person in more than one environment picks one, and
   the session sees only that one. Switching starts a fresh session.
   (Decision 2.)
3. **Partner users.** The customer can make a partner's people sign-ins
   in the customer's environment with a new **Partner** role. They see
   only the opportunities they are invited to, and only the partner
   parts of those. Partner colleagues ask to join from a link that a
   teammate sends them; the customer's admin approves. (Decisions 3, 6.)
4. **Nothing reveals who uses ForgeAXI.** The public form gives the
   same answer whatever is typed. (Decision 5.)
5. **Today's partner links keep working** next to partner users, and a
   linked contact can be made a partner user in one click. (Decision 7.)
6. **Unanswered requests** get one reminder after 3 days and close after
   14. (Decision 8.)

Out of scope: self-service sign-up of new companies (the trial request
stays as it is), single sign-on provisioning (SCIM), and moving a person
between environments.

## 4. A company person asks to join

### 4.1 The form, signed out

A new page, **Request access** (`/request-access`), linked from the
sign-in page under the password box ("No account? Request access") and
from the "invite required" notice on the sign-up page.

It asks for: **work email**, **name**, **job title** (optional) and
**a note to the admin** (optional, up to 500 characters). It has the
trial form's honeypot field and time-to-fill check.

On submit the screen always says the same thing, whatever was typed
(decision 5):

> "Check your email. We sent a link to confirm the address. If your
> company uses ForgeAXI, its admin will get your request once you
> confirm, and you will hear back by email."

Behind it:

1. The address is normalised (lower case, trimmed). A row is written to
   a new table, `access_request`, with status `unconfirmed`, and a
   confirmation email is sent through Resend with a one-time token
   (sha-256 stored, raw value only in the email, valid 24 hours; the
   `issueToken` helper the invitations use).
2. **Nothing is looked up before the address is confirmed.** The
   environment is found only after the click, so the reply and its
   timing are the same for every address.
3. **Clicking the link** confirms the address and routes the request
   (§4.3). The page then says, again the same for every case: "Thank
   you, your address is confirmed. If your company uses ForgeAXI, its
   admin has your request. We will email you when it is decided."

What the person is told by email afterwards depends on the outcome, and
only the owner of the address can read it:

| Case | Email after confirming |
|---|---|
| Routed to an environment | Nothing more until the decision; then "approved" (with the sign-in link) or "not approved" (with the admin's reason, always: decision 10) |
| Already a member there | "You already have access. Sign in here." No request is created |
| Public mailbox (gmail.com and the like), or no environment owns the domain | "We could not match your address to a company on ForgeAXI. Ask your company's ForgeAXI admin to invite you." The row is closed as `unrouted` |
| Two environments claim the domain | Held for a platform admin (§4.3); the person hears nothing until it is decided |

### 4.2 The form, signed in

A signed-in person whose own address belongs to an environment they are
not in (for example, someone invited as a partner elsewhere whose own
company has since joined) sees **Request access to my company** in the
account menu. Their address is already verified, so the confirmation
step is skipped; routing is the same. The answer on screen is the same
sentence as above.

### 4.3 Routing

- **By the address's domain, to the environment that owns it**
  (decision 1), using `findHomeOrganization` with one change: it looks
  for **all** active environments that list the domain, not the first.
  - **Exactly one:** the request goes to that environment's admins.
  - **None, or a public mailbox domain:** closed as `unrouted` (the
    email in §4.1).
  - **More than one** (a data error today's code hides): the request
    is held for the platform admins, who see it on the existing
    platform approvals screen next to the cross-domain invitations, and
    fix the domains. Phase 2 also adds a check on the tenant detail
    page that refuses saving a domain another active environment
    already owns.
- **An approved outside domain** (`approved_external_domains`) does not
  route a request: it allows invitations, not requests. A partner's
  people come in through §6.4.
- An environment with **ITAR restriction** routes as usual; the
  approving admin must tick the same "US person" attestation the invite
  form asks for, and it is copied to the membership.

### 4.4 Rate limits and spam

| Limit | Value | Why |
|---|---|---|
| Per IP | 5 requests an hour | Same scale as the trial form (3 an hour) with room for an office behind one address |
| Per address | 3 requests a day, and one open request per environment | An address cannot flood an admin |
| Per environment | 30 new requests a day reach the admins; more wait until the next day and the admins see "N more waiting" | A crafted burst against one company's domain cannot bury its admins |
| Confirmation link | One use, 24 hours | |
| Honeypot and time-to-fill | As the trial form | Bots |

The limits use `enforceRateLimit` with `failClosed: true`. A rejected
request is kept, and a new request from the same address to the same
environment within 30 days is closed automatically with the same email
as the rejection, so a rejected person cannot keep asking; the admin can
still invite them.

## 5. The admin's screen and the audit

### 5.1 Where requests appear

- **Users page, a new "Requests" tab** with a count ("Requests (3)"),
  visible to the environment's admins only. Each row: name, email, job
  title, the note, how they came (the request form, or a partner link
  and which opportunity), when asked, and when it expires.
- **The inbox:** each admin gets a notification (new kind
  `access_request`) linking to the tab, and one email through the
  existing notification email path. The email names the requester and
  says "Review in ForgeAXI"; it does not carry approve or reject
  buttons, so a forwarded email cannot decide anything.

### 5.2 Approve and reject

- **Approve** asks for a **role** (the same list as the invite form;
  for a partner request, the role is fixed at Partner and the admin
  confirms the opportunity) and, for an ITAR environment, the US-person
  attestation. On approve:
  - if the person already has a ForgeAXI sign-in, a membership is
    created at once and they are emailed "You now have access to
    *environment*";
  - otherwise an invitation (`allowlist` row) is created and the normal
    invitation email is sent, so they set a password and the second
    step exactly as an invited person does today.
- **Reject** asks for a **reason** (required, up to 500 characters; the
  screen says the person will read it). The person is emailed "Your
  request was not approved" with the reason, always (decision 10,
  owner, 2026-12-03).
- Two admins acting at once: the first decision wins; the second sees
  "Already decided by *name*".

### 5.3 The audit (convention 16)

Every step is written with `recordAudit` in the environment the request
was routed to:

| Action | Metadata |
|---|---|
| `access_request.routed` | request id, how it came (form, partner link), the opportunity for a partner request |
| `access_request.approved` | request id, the role given, the opportunity, the ITAR attestation, approving admin |
| `access_request.rejected` | request id, **the admin's reason** (always sent to the person) |
| `access_request.expired` | request id |

A request held for the platform admins (two owners of one domain) is
audited at platform level. Unrouted and unconfirmed requests are not
audited in any environment (they belong to none) and are kept 90 days
for abuse checks, then pruned by the existing audit-retention sweep.

### 5.4 Reminders and expiry (decision 8)

The existing jobs cron (`/api/cron/jobs`, already scheduled) gains one
step: an open request 3 days old sends one reminder to the admins (one
email each, and the inbox item comes back to the top); at 14 days the
request closes as `expired` and the person is emailed "Your request
expired. You can ask again." Nothing is deleted.

## 6. One environment per session (decision 2)

### 6.1 Choosing

- After the password and the second step, a person with **one**
  environment goes straight in, as today.
- A person with **more than one** sees **Choose an environment**: one
  card per environment (its name and the person's role there), the one
  used last marked "Last used". Nothing loads behind the picker.
- The choice is kept in the session token as the environment id
  (`token.organizationId`), set once by the picker and never by the
  token refresh. A new column, `user.last_organization_id`, remembers
  the last choice for the "Last used" mark; it never selects an
  environment on its own.

### 6.2 The fix for the sign-in defect

`enrichFromDb` stops choosing a membership. On each refresh it checks
that the person is still an active member of **the environment in the
token**, and that the environment is not disabled:

- still a member: the role is refreshed from that membership;
- not any more (removed, disabled, or the environment disabled): the
  session is ended and the person is sent to sign in again, where the
  picker shows what is left.

A token with no environment (a person between the second step and the
picker) can reach only the picker, sign-out and the account's security
page.

### 6.3 No reach across environments

- `requireOrgMember(orgId)` and `requireOrgAdmin(orgId)` accept **only
  the session's environment**. The fallback that looks up another
  membership is removed, and a call for another environment is denied
  and recorded with `recordAuthDenied` (`reason: "other_environment"`).
  Super-admins and impersonation keep working as today.
- Every query already scopes by `requireCurrentOrg()`'s environment
  (the isolation gate checks it). Nothing else in the code reads a
  person's other memberships except the picker and sign-in.
- Signed-in screens that are per person, not per environment, are
  checked one by one in phase 1 and scoped to the session's
  environment. Read from the code: the notifications list already
  filters by the session's environment; API tokens are already issued
  per environment; the password and the second step are the person's
  own and stay shared (they are the one sign-in the owner chose).

### 6.4 Switching

The account menu shows **Switch environment** to a person with more
than one. It:

1. ends the current session (a new session id, so no page left open in
   another tab can act on the old environment: that tab's next request
   is refused and reloads to the picker);
2. signs the person out and asks for the password and the second step
   again (decision 9, owner, 2026-12-03: "Sign in again"), then opens
   the picker;
3. loads the chosen environment with a full page load, so nothing held
   in the browser by the last one stays: no cached pages, search
   results, open drawers, AI chat or job ribbon.

Nothing carries across: search, notifications, recent items, AI chats
and background jobs all belong to an environment. The only things kept
in the browser are layout preferences (the side menu collapsed, the
theme), which hold no data.

Audited: `session.environment_selected` in the chosen environment, with
the environment it came from left **out** of the metadata, so one
environment's audit trail never names another.

## 7. Partner users (decisions 3, 6 and 7)

### 7.1 The role

- A new role, **Partner**, is added to the role list. A partner user is
  a membership in the **customer's** environment with that role.
- **Deny by default:** `requireCurrentOrg()` refuses the Partner role,
  so every existing screen, server action and API route is closed to
  partner users without touching each one. Partner users get their own
  short list of screens, under **Partner workspace** (`/partner-work`),
  guarded by a new gate, `requirePartnerOpportunity(opportunityId)`,
  which checks the session's environment, the Partner role and a grant
  for that opportunity.
- **Grants, one per opportunity:** a new table,
  `opportunity_partner_member` (environment, opportunity, the partner
  company on that opportunity, the person, granted by, granted at,
  revoked at). Taking a grant away is immediate. Removing the person's
  membership takes all of them away.

### 7.2 What a partner user sees, per opportunity

| Sees | Does not see |
|---|---|
| The opportunity's title, agency, solicitation number and due dates | Pipeline, value, win probability, pricing, the qualification scorecard |
| Their own company's capability-matrix questions and answers (what the link shows today), to read and answer | Other partners, their answers and their names |
| The solicitation documents (`solicitation_document`) the customer marks "Shared with partners" on that opportunity (a new tick box on the documents list, off by default) | Internal notes, activity, the capture plan, the charter, AI briefs |
| Their own company's people on that opportunity, and a **Invite a colleague** button (§7.4) | Users page, settings, Brain, Scout, reports, audit log |

The first version has these three things only. Later partner parts (for
example writing a section) are added one by one, each opening one more
gate; none comes free.

AI: partner users get no AI features in the first version, so they add
no AI cost.

### 7.3 How the customer adds a partner user

On the opportunity's partner list, next to each partner contact, beside
today's **Send link**: **Make partner user**. It creates an invitation
with the Partner role and the grant for this opportunity. If the person
already has a ForgeAXI sign-in (for example, from their own company's
environment), it adds the membership and the grant, and the person sees
the customer's environment in their picker. The partner's own
environment learns nothing.

### 7.4 A partner's colleague asks to join (decision 6)

- A partner user (or anyone on the customer's team) opens **Invite a
  colleague** on the opportunity and gets a **request link** for that
  opportunity and that partner company: single use, 14 days, sha-256
  stored. Partner users can create up to 10 open links an opportunity.
- The colleague opens the link, gives name, email and a note, and
  confirms the address by email (as §4.1). The link names the customer
  and the opportunity, because whoever holds it was sent it on purpose;
  no form anywhere lets anyone browse customers or opportunities.
- The request is routed to the **customer's** admins (by the link, not
  the domain), shown in their Requests tab with "Partner: *company*,
  for *opportunity*, asked via *person*'s link". Approve gives the
  Partner role and the grant; the rest is §5.
- A link is refused if the opportunity is closed, the partner was
  removed from it, or the person who made it lost their access.

### 7.5 Today's partner links (decision 7)

They stay. A quick, one-time answer still goes by link (14 days, no
account). The partner list shows both kinds side by side ("Link sent",
"Partner user"). Nothing in use today changes or is removed; the sweep
that retires expired links keeps running.

## 8. Proving it: isolation tests

New files under `tests/isolation/`, run by the Runtime isolation tests
gate:

- **access-request.test.ts:** the public form's reply and response are
  identical for an owned domain, an unowned domain, a public mailbox
  and an existing member; routing goes to the one owner; two owners go
  to the platform; one environment's admin cannot list, approve or
  reject another's request; the rate limits hold; a rejection is
  audited with its reason.
- **environment-session.test.ts:** a person in environments A and B,
  pinned to A: every server action and API route sampled from each
  area returns A's data only; `requireOrgMember(B)` and
  `requireOrgAdmin(B)` are denied and recorded; a token whose
  membership was removed is ended; the token refresh never changes the
  environment; after a switch the old session id is refused.
- **partner-user.test.ts:** a partner user is refused by
  `requireCurrentOrg()` and so by every existing action (a sweep over
  the exported server actions, as the no-files test does); sees only
  granted opportunities, only their own company's matrix questions and
  only documents marked shared; a revoked grant closes at once; a
  request link works once and only for its opportunity.
- The existing `partner-invite.test.ts` runs unchanged, proving today's
  links still work.

## 9. Manuals, platform map and cost

- **User manual:** "Requesting access", "Choosing and switching your
  environment", "Working as a partner user".
- **Admin manual:** "Access requests" (the Requests tab, approving,
  rejecting, reminders), "Partner users" (making one, what they see,
  sharing documents, taking access away), and the domain rule for
  platform admins.
- **Platform map:** the new tables, screens and the sign-in change, in
  the phase that ships each (left to the platform-map session's own
  layout).
- **Cost:** no AI. Email through Resend only: a company request uses 2
  to 4 emails (confirm, one per admin, the reminder, the decision); a
  partner request the same. At 50 requests a month with 3 admins that
  is about 400 emails, inside the current Resend plan. No new outside
  service.

## 10. Phases, each one PR under 1,500 lines

| Phase | What ships | Data |
|---|---|---|
| **1. One environment per session** | §6: the picker, the pinned token, the `enrichFromDb` fix, `requireOrgMember` / `requireOrgAdmin` limited to the session's environment, Switch environment, its tests and manuals | `user.last_organization_id` (one migration) |
| **2. Company access requests** | §4 and §5: the form (signed out and in), confirmation, routing, the domain check on the tenant page, the Requests tab, approve/reject, notifications, reminders and expiry, rate limits, audit, tests, manuals | `access_request` table, a new notification kind |
| **3. Partner users** | §7.1 to §7.3 and §7.5: the Partner role, the deny-by-default gate, `opportunity_partner_member`, the Partner workspace with its three parts, "Shared with partners" on documents, Make partner user, tests, manuals | role value `partner`, `opportunity_partner_member`, a shared flag on `solicitation_document` |
| **4. Partner colleague requests** | §7.4: request links, the partner request in the Requests tab, tests, manuals | request-link columns on `access_request` |

Phase 1 comes first because phases 2 to 4 add people to more than one
environment; it is worth shipping on its own, since it fixes today's
defect.

## 11. Decisions

Answered by the owner, 2026-12-03 (session 44), recorded in
`docs/BACKLOG.md`:

1. **Who approves a company request:** the company's admins.
2. **A person in two environments:** one sign-in, one environment at a
   time; switching starts a fresh session; nothing carries across.
3. **A partner's extra people:** limited partner users.
4. **When:** design next, before BL-STAB-15 parts 4 to 6.

Answered by the owner, 2026-12-03 (session 45), each the recommended
option:

5. **What the public form says:** "Same reply always". Nobody learns
   which companies use ForgeAXI.
6. **How a partner's colleague asks:** "Link from a teammate". A link
   for one opportunity; nothing can be browsed.
7. **Today's partner links:** "Keep both". Links for quick answers,
   partner users for ongoing work, a one-click upgrade.
8. **Unanswered requests:** "Remind, then expire". One reminder at 3
   days; closed at 14.

Settled in this design without asking (say so if any is wrong):

Asked in session FORGE AXI 46 (2026-12-03), when the owner answered
"Approve with changes":

9. **Switching environments:** "Sign in again". The password and the
   second step are asked each time (§6.4). *(It was going to keep the
   sign-in.)*
10. **A rejection's reason:** "Always shown" to the person (§5.2).
    *(It was going to be shared only if the admin ticked a box.)*
11. **Partner users and AI:** "No AI at first" (as designed).
12. **Order of the phases:** "As designed" (§10).
13. **Approval:** "Approved with these" — the design is approved with
    decisions 9 and 10.

Settled in this design without asking (say so if any is wrong):

- (Replaced by decision 10.) Rejection reasons are kept and audited; shared with the person only
  if the admin ticks the box.
- Two environments claiming one domain go to the platform admins, and
  saving a domain another environment owns is refused from phase 2.
- Partner users get no AI features at first.
