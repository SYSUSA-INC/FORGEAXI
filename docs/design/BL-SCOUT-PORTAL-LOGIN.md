# BL-SCOUT-PORTAL-LOGIN — ForgeAXI signs in to the company's procurement portals

**Status:** design written (session FORGE AXI 46, 2026-12-03, PR #572); **approved by the owner on 2026-12-03** with decisions 5 to 8 (§12): any portal an admin adds is read; the number of portals comes from the company's plan. Was for the
owner's approval. Nothing is built. Decisions 1 to 4 were answered by the
owner on 2026-12-03 (session 44); every one is in §12, with the questions
still open. Part of BL-SCOUT-SOURCES. Nothing in this design deletes data
a person did not ask to delete.

## 1. What the owner asked

> "EVA doesn't have an API, but we do have usernames and passwords for
> many of these sites. Can we add functionality to our ForgeAXI where,
> under the customer's settings page, the customer admin has the ability
> to add different state-level portals, OSDBU sites, Local Portals,
> University Portals, or any procurement portal URLs and their associated
> username and passwords for these portals, and ForgeAXI can log in to
> extract the data?" (owner, 2026-12-03)

Session 44 answered that it is feasible, with three limits the owner
accepted: a portal's terms may forbid automated access even when signed
in; the passwords would be the most sensitive data ForgeAXI holds; and
two-step codes, "not a robot" checks and lockouts are never bypassed.

## 2. What ForgeAXI has today (read from the code)

- **Scout** (`src/lib/scout.ts`) searches SAM.gov and the company's
  watchlist each night and on demand, scores each find for fit and has
  the AI review the best 25 (`opportunity_triage`). Finds are
  `scout_candidate` rows, one per company and notice id (a unique index
  on `organization_id, notice_id`), with a `source`: `org_naics`,
  `keyword`, `watchlist_award` or `portal_email`.
- **The bid email address** (BL-SCOUT-INBOX): a portal that mails bid
  alerts sends them to the company's own address; the AI reads each
  email into finds (`inbound_bids`), skipping a bid whose solicitation
  number is already known. This is today's only way in for a state or
  local portal, and it needs no password.
- **Secrets at rest** (`src/lib/secret-box.ts`, BL-STAB-7b): AES-256-GCM
  with a keyring in the environment (`FORGE_SECRET_KEYS`), never in the
  database; each value is bound to its purpose, its company and the key
  id, so a row copied to another company or reused for another purpose
  does not decrypt; the ring is refused on preview deployments. The
  company's SAM.gov key uses it: stored encrypted, shown again only as
  its last four characters, set and removed by admins, every change
  audited.
- **A headless browser**: Browserless, already paid for and used for the
  PDF exports (`src/lib/pdf.ts`, `BROWSERLESS_API_KEY`).
- **Background jobs** (`background_job`, `runInBackground`, the jobs cron)
  and, from BL-STAB-15, a ribbon and an inbox notification when a job
  settles.
- **Uploads** go to storage with `uploadFile()` and are claimed by id
  (convention 11); a file never passes through a server action.

eVA (Virginia): its public portal's `robots.txt` says `Disallow: /`, and
no allowed feed of open bids exists (BL-SCOUT-SOURCES, PR #570); the
owner chose to ask eVA's customer care for permission or an official
listing. Under decision 1 an eVA portal is refused until the company
uploads that written permission.

## 3. What the design delivers

1. **Settings → Portals**, for company admins: add a portal (its sign-in
   address, its kind, a name), its username and password, the
   confirmation that the company may read it automatically, and,
   where its public pages forbid automated reading, the written
   permission.
2. **A reader** that signs in on Browserless, finds the open
   opportunities and turns them into Scout finds with the portal as
   their source, on a schedule and on demand.
3. **A person in the loop** when the portal asks for a one-time code,
   and a stop, never a retry, when the sign-in fails.
4. **Proof**: an audit entry for every use of a password, isolation tests
   that one company's passwords and finds never reach another, and a
   cost cap per company.

What it does not do: submit anything to a portal (that is FORGE II S-5),
download a solicitation's attachments behind the sign-in (a later phase,
§11), or read a portal a person cannot read with the same account.

## 4. Settings → Portals

A new tab under Settings, beside Integrations, for company admins only
(members see the list of portals and when each was last read, never the
username). Super-admins of FORGE see that a company has portals and their
health on the admin pages, never a username or password.

**The list.** Each portal: its name, its kind (**State**, **OSDBU**,
**Local**, **University**, **Other**), its address, its state (Ready,
Waiting for a code, Needs attention, Manual, Paused, Refused), when it was
last read and how many finds that read brought, and buttons **Read now**,
**Edit**, **Pause** and **Remove**.

**Adding one.**

1. **Address.** The portal's sign-in page (https only). ForgeAXI reads the
   site's `robots.txt` and its public terms page when it can find one,
   and says what it found in plain words: "This site's public pages
   allow automated reading", "This site forbids automated reading
   (robots.txt: Disallow: /)", or "Could not tell".
2. **Kind and name.** The kind is chosen; the name defaults to the site's
   title.
3. **Username and password.** Typed once. Never shown again: the screen
   shows the username's first two characters and "••••", and "Change
   password" replaces it without showing the old one.
4. **The confirmation (decision 1).** A box the admin ticks: "I confirm
   that [company] may use automated access to this portal under its
   terms of use, and that this account is ours to use this way." Saving
   records the admin's name, the date and the exact sentence in the audit
   entry (convention 16). A portal cannot be saved without it.
5. **Written permission (decision 1).** When the site forbids automated
   reading, the portal is saved as **Refused** until the admin uploads
   the permission (a PDF or an email saved as a file, through
   `uploadFile()`, filed to the portal by its upload id). The upload is
   kept with the portal; its name and who uploaded it are audited.
   ForgeAXI does not judge the letter; the admin's confirmation covers
   it.
6. **Test sign-in.** Optional at save, one sign-in and nothing more, so
   the admin sees at once whether the password works.

**Removing one** deletes its stored password and username at once (the
person asked) and stops its reads; its finds stay in Scout, marked as
from a removed portal. The audit entry is kept.

## 5. The passwords

- **Stored** with `secret-box` under a new purpose, `portal_credential`,
  bound to the company and the portal's id: a row copied to another
  company or another portal does not decrypt. The username is encrypted
  too. Nothing about a password reaches the logs, the audit metadata,
  an AI prompt or an error message.
- **Used only by the reader**, inside the job that signs in. No screen,
  API, export, AI chat or support tool returns it, to anyone, including
  FORGE's own staff. Each use writes an audit entry (§9).
- **Rotation.** The admin changes the password with **Change password**;
  when the keyring gains a new key, a one-off job re-encrypts every
  portal under it (the old key stays until nothing uses it, as today).
- **Preview deployments** refuse the keyring, so no portal can be read
  from a preview, by design.
- **A portal that fails to decrypt** is marked Needs attention: "Enter
  the password again."

## 6. The reader (decision 2)

A read is a background job (`portal_read`, one portal), run on
Browserless with a fresh browser each time:

1. **Sign in** with the stored username and password, keeping the
   portal's cookies for the next read (encrypted like the password, so a
   portal that remembers the device does not ask for a code each time).
2. **Find the open opportunities.**
   - **Any portal the admin adds** (decision 5: the feature is the admin's
     own list of portals, address and credentials, not a list ForgeAXI
     picks): an AI-guided browser. The AI is shown the page
     after the sign-in (its text and links, not the password) and picks
     the link to the open-opportunities list; the path it found is kept,
     so the next read follows it without the AI. When it cannot find
     the list, the portal is marked **Needs attention: show us the
     list**, and the admin pastes the list's address once.
   - **Built readers** come later and only where they pay: a portal that
     many companies add, or one the AI-guided browser reads poorly, may
     get a small module that knows its pages (faster, cheaper, checked by
     a test against saved pages). They are chosen from the portals
     companies actually save, never needed before a portal can be added.
3. **Read the list** into opportunities: title, agency, solicitation
   number, due date, link, summary and, when the page shows them, the
   NAICS code and set-aside. A built reader parses the page; any other
   portal's list is read by the AI with the same tool-and-schema checks
   as the bid emails (`inbound_bids`'s reader, reused).
4. **Sign out**, close the browser.

**Never bypassed** (decision 3): a "not a robot" check or a CAPTCHA marks
the portal **Manual** and stops; ForgeAXI never solves one, never uses a
service that does, and never changes the browser to look like a person.
Reads keep to one page at a time with a pause between pages, and never
more pages than the list holds (a cap of 20 a read).

## 7. One-time codes (decision 3)

When the portal asks for a code after the password, the read pauses: the
browser session is kept open on Browserless for up to 10 minutes, the
portal reads **Waiting for a code**, and every company admin gets an
in-app alert (the ribbon and the inbox): "eVA asks for a sign-in code.
Enter it to continue." The admin types the code into a box on the portal's
row; the read continues and the code is never stored. If no code comes in
10 minutes the browser is closed, the portal waits for the next read, and
nothing is retried on its own. A code sent to one person's phone can only
be typed by an admin who has it; ForgeAXI never reads a phone, an email
inbox or an authenticator for it.

## 8. Schedule, limits and failures

- **Schedule.** Each portal is read once a night, after the Scout, and on
  **Read now** (at most 4 a day a portal). How many portals a company
  may add comes from its **plan** (decision 6): each plan has an
  allowance (a new plan quota, `portals`), a super-admin edits it per
  plan on the plans screen, and grants a company extra portals as an
  add-on (BL-PACKAGES: manual or Stripe), for a price the owner sets.
  At the allowance, **Add portal** says so and how to get more.
- **One failed sign-in stops the portal** (the owner's rule: never retry a
  password). A wrong password, a locked or expired account, or a page
  that says the password must be changed marks the portal **Needs
  attention** with the portal's own words, and no read runs until an
  admin saves the password again or clicks **Read now**. A sign-in is
  tried once a read, never twice in a row.
- **A page ForgeAXI does not recognise** (the portal changed) marks it
  Needs attention; a built reader's failure is also logged for FORGE to
  fix the reader.
- **Slow or down**: a read that times out (3 minutes) is tried again on
  the next night, not at once.

## 9. Finds in Scout, and the audit

**Finds.** Each opportunity becomes a `scout_candidate` with a new source
`portal_login`, the portal's id, and a notice id built from the portal and
its own reference (or the solicitation number), so reading the same list
twice adds nothing. A find whose solicitation number is already a find
from SAM.gov, a bid email or another portal is skipped, as the bid emails
do today. Fit scoring, the AI review, Not for us and Add to pipeline work
as for every other find; the source bar gains the portal's name.

**Audit entries.**

| Action | When | Metadata |
|---|---|---|
| `portal.create`, `portal.update`, `portal.remove` | an admin adds, edits or removes a portal | name, kind, address; never the username or password |
| `portal.terms_confirmed` | the confirmation is ticked and saved (convention 16) | the admin, the exact sentence, the robots/terms finding |
| `portal.permission_uploaded` | written permission is filed | the upload id and file name |
| `portal.credential_set` | a password is saved or changed | that it changed; nothing of the value |
| `portal.credential_used` | each sign-in | the job id, the outcome (signed in, code asked, failed, refused) |
| `portal.code_entered` | an admin types a code | who; never the code |
| `portal.read` | a read ends | finds read, new, skipped as duplicates, pages, minutes, AI requests |

## 10. Isolation, cost and the manuals

**Isolation tests** (each a test in `tests/isolation`):

1. Company B cannot list, read, edit, read now, enter a code for, or
   remove company A's portal, by id or by guessing.
2. A's stored password does not decrypt under B's id or another portal's
   id (the binding in `secret-box`).
3. A read of A's portal writes finds for A only.
4. No screen, API response, audit entry, log line or AI prompt contains a
   stored password (a test seeds a known password and searches every
   output of a read for it).
5. A member who is not an admin cannot see the username or change
   anything.

**Cost per read** (estimates, to be measured in phase 2):

- Browserless: about 1 to 3 minutes of browser time a read. The plan in
  use for the exports includes a monthly allowance; reads beyond it are
  billed by the minute.
- AI: none for a built reader's sign-in and list; one request to read a
  list into opportunities on other portals (more when the list has
  several pages), plus one to find the list the first time. Counted
  against the company's AI limits as `portal_read`, refused at the
  monthly cap like every AI feature.
- The AI review of the new finds is the Scout's (`opportunity_triage`),
  as today.
- Caps: the plan's portal allowance plus add-ons, 4 manual reads a day a portal, 20 pages a
  read, 3 minutes a read.

**Manuals.** The User Manual: the Scout's sources (finds from a portal).
The Admin Manual: Settings → Portals, the confirmation, written
permission, codes, what a failed sign-in does, the audit entries and the
costs. The platform map: the screen, the tables, the jobs and Browserless.

## 11. Phases, each one PR under 1,500 lines

1. **Settings → Portals without reading.** The tables (`organization_portal`
   with its encrypted username, password and cookies), the plan quota
   `portals` with the super-admin's edit and the extra-portals add-on,
   the screen, the
   robots/terms check, the confirmation and written permission, the
   audit entries and isolation tests 1, 2 and 5.
2. **Sign in and read, any portal.** The `portal_read` job on Browserless,
   the AI-guided list finder and reader, the failure rules, finds in
   Scout with `portal_login`, the nightly schedule, cost metering and
   tests 3 and 4.
3. **One-time codes.** The paused session, the alert and the code box.
4. **Built readers**, only where they pay (§6), chosen from the portals
   companies save; eVA is a candidate once its permission is on file.
5. **Later, if asked:** a solicitation's attachments behind the sign-in.

## 12. Decisions

**Answered (owner, 2026-12-03, session 44):**

1. **Permission — "Customer confirms".** The admin's audited confirmation;
   a portal whose public pages forbid automated reading is refused until
   written permission is uploaded. (§4)
2. **Reader — "Built readers + AI".** (§6)
3. **Codes — "Ask a person".** A "not a robot" check is never bypassed;
   such a portal is marked manual. (§7)
4. **Timing — "After access requests".** Designed for approval before any
   code, before BL-STAB-15 parts 4b to 6.

**Answered (owner, 2026-12-03, session 46):**

5. **Which portals are read:** "I thought we were making this part of the
   admin settings where an admin can input credentials and URL for
   portals that can be accessed for pulling opportunity data." So it is:
   any portal an admin adds is read by the AI-guided browser; built
   readers are an optimisation later, never a precondition (§6).
6. **How many portals:** "This should be based on their plan; each plan
   should have some allowance. The super admin should also be able to
   edit each plan and add additional portals if the customer wants more
   (for a price that we can determine)." A plan quota, edited by the
   super-admin, plus an extra-portals add-on (§8). **Open:** the
   allowance per plan and the add-on's price, which the owner sets on
   the plans screen when phase 1 ships.
7. **Who may type a one-time code:** "Any company admin". (§7)
8. **Approval:** "Approve". Built in the phases of §11, after
   BL-ACCESS-REQUEST and BL-STAB-15 parts 4b to 6.
