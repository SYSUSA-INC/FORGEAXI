# FORGE — Multi-Tenant Data Firewall Audit (2026-12-05)

**Auditor:** Engineering (session FORGE AXI 60)
**Scope:** Every code and DB layer that could leak data between tenants, and (new this quarter) between a tenant's team and its partner users; quarterly re-run per §6 of the September report
**Status:** PASS with documented exceptions. **0 P0, 0 P1**; 9 P2 (7 fixed in this PR, 1 deferred to an owner decision, 1 tracked) and 45 P3 (8 fixed in this PR, the rest tracked as BL-TENANT-AUDIT part 2)
**Trigger:** Quarterly cadence (due 2026-12). Since September, routes went from 20 to 59 and tenant tables from 43 to 93; the Partner role, access requests and one environment per session are new
**Previous:** `07-multi-tenant-firewall-2026-09.md` (PR #261)

---

## 1. Executive Summary

Isolation between customers holds. Five parallel read-only sweeps over `main` at `89c6573` (API routes, the server libraries in two halves, actions and pages, and the schema with its allow-lists) found **no exploitable cross-tenant read or write**. Every session-gated surface takes its `organizationId` from the session gate. Every cross-tenant path is confined to `requireSuperadmin()`, the `CRON_SECRET` handlers, the signed Stripe webhook or a hashed one-use token. All 8 pgvector and full-text statements filter by org in the statement itself, and no tenant table has a global UNIQUE on a value a person chooses. The CI gates added in September (Surfaces A to E, Rule E, the firewall and drift scripts) all pass on the grown codebase: 488 action functions, 61 route handlers, 616 lib functions, 59 components and 93 tenant tables.

The risk has moved **inside the tenant**. The Partner role (BL-ACCESS-REQUEST phases 3 and 4) gives an outsider an active membership in a customer's environment. The deny-by-default gate (`requireAuth()` refuses role `partner`) holds on every route, action and page outside `/partner-work`, and the Partner workspace is scoped by grant, opportunity and partner company throughout. But code written before partners existed treated "active membership" as "the team". Partner users therefore appeared in every person picker and could be named a reviewer, owner or notification recipient (C-3). A removed partner's grants survived the removal (C-1), and ITAR environments let them in without the US-person attestation every other invitation needs (C-2). Separately, several actions stored a person id sent by the caller without checking it belonged to the environment (C-4, S-2). None of these let a tenant read another tenant's data on its own, but each could send one environment's information to the wrong person. All of them are fixed in this PR.

---

## 2. Method

| Dimension | Reviewed | Result |
|---|---|---|
| API route handlers | 61 handlers in 59 `route.ts` | 22 PASS, 37 PASS — justified (2 superadmin, 2 NextAuth, 17 cron, 7 API-token, 1 Stripe, 8 public); 1 P2, 8 P3 |
| Server libs (`src/lib`, importing `@/db`) | 165 modules, 768 async functions, about 700 tenant SELECT/join statements | 0 P1, 0 P2; 14 P3 |
| Actions and server components | 115 `"use server"` files, 135 pages/layouts, 11 DB components | 6 P2, 11 P3 |
| Schema, allow-lists, checker blind spots | migrations 0078–0205 (62 new tables, 50 tenant-scoped), `services/collab`, R2 keys, job payloads | 2 P2, 10 P3 |

Each sweep reported per-dimension, and each P2 was then verified by hand against the code before it was fixed. The per-statement SELECT rule (September follow-up #2) was applied by hand this time. It flagged 52 statements in libs and 19 in actions that lack the org predicate on their own table. 48 of those are justified (cron, superadmin, token, own-user) or false positives where the filter comes through a helper. The rest are parent-first reads and FK-only joins, listed below.

---

## 3. Findings

### 3.1 Fixed in this PR

| # | Sev | Finding | Fix |
|---|---|---|---|
| C-1 | P2 | Removing a member left their partner grants `active` (grants match by address). Making the person a partner user again later reopened every old opportunity with no admin deciding it | `revokeAllPartnerGrants` closes every active or asked-for grant of the person in that environment when an admin or a super admin removes them; audited `partner_user.revoke_all` |
| C-2 | P2 | In an ITAR-restricted environment, Make partner user and its approval asked for no US-person attestation, and the colleague-link approval asked for it but did not store it | The grant refuses without the attestation unless the person's membership already carries it; it is stored on the membership or the invitation and in the audit entry. The Partners tab shows the tick box in ITAR environments |
| C-3 | P2 | Partner users hold an active membership, so they appeared in every person picker and passed every "active member" check (reviewers, mentions, owners, notification rules, AI caps) | One predicate, `teamMemberWhere()` in `src/lib/team-members.ts` (active and not `partner`), used by 21 statements across 12 files |
| C-4 | P2 | Opportunity owner and proposal manager, capture manager and pricing lead were stored from the caller's ids with no membership check; the owner-type notification rules then notified that id | `notTeamMembers()` refuses any id not on this environment's team before the write; formula recipients are filtered to the team at send time |
| S-2 | P2 | Start review took the caller's reviewer ids unchecked, and the review email then sent the proposal title, instructions and meeting link to them | Refused unless every reviewer is on the team |
| C-5 | P2 | Outcome actions read `proposal_outcome`, `proposal_debrief` and `proposal` by proposal id only, after the ownership check | Org predicate in each statement |
| C-6 | P2 | Brain status read `knowledge_extraction_candidate` by artifact id only | Org predicate |
| L-100–102, C-8 | P3 | `protest-check`, `winner-analysis`, `proposal-scan-run`, `companies` and `createProposalAction` re-read child rows by parent id only | Org predicate in each statement |
| T-1 | P3 | 6 `.isolation-allow.json` entries no longer excused anything | Removed; `check-isolation.mjs` now fails when an entry excuses nothing |
| T-2 | P3 | The `admin/**` entry's reason claimed it exempted actions; the glob exempts components only | Reworded |
| R-9 | P3 (availability) | `/api/resend-verification` was missing from the signed-out allow-list, so "Resend verification" on the sign-in and verify-email pages always failed | Added to the allow-list; tested |

### 3.2 Tracked (BL-TENANT-AUDIT part 2, next PR)

| # | Sev | Finding | Planned fix |
|---|---|---|---|
| S-1 | P2 | 10 child tables have no `organization_id` (`proposal_section`, `proposal_review*`, `compliance_item`, `opportunity_activity/competitor/evaluation`, two from 0094); 16 statements write them by bare child id after a parent check, invisible to both checkers | A phased migration adding a NOT NULL CASCADE `organization_id` backfilled from the parent. Designed in part 2d (`docs/design/BL-TENANT-AUDIT_PART2D_S1.md`, PR #608): four parts by family (0208 to 0211), with a fill-and-check trigger; the 15 bare-id writes counted there. Part 2d-1 ✅ shipped (PR #609, merged 2026-12-07; migration 0208): the three opportunity children; the public review link no longer writes an activity on another company's opportunity. With it, the isolation check reads every function to its real body (a parameter object type on its own line had hidden the body) and watches a column added by `ADD COLUMN IF NOT EXISTS`; two writes it surfaced (`knowledge_extraction_candidate` approve, `allowlist` consume) now carry the company. Part 2d-2 ✅ shipped (PR #610, merged 2026-12-09; migration 0209): the five review tables, with the 12 bare-id review writes and the checklist upsert scoped. Part 2d-3 ✅ shipped (PR #611, merged 2026-12-09; migration 0210): `compliance_item`, with the Q&A flag write scoped. Part 2d-4 ✅ built (PR for `claude/intelligent-heisenberg-aylpwh`, migration 0211): `proposal_section`, with its two bare-id writes and the collab service's UPDATE scoped; S-1 closed |
| R-3 | P2 (only with `SIGNUP_MODE=open`) | `/api/register` tells a signed-out visitor that a company is a customer and names its workspace | Already on the open list (the sign-up page names the company); waits for the owner |
| R-1 | P3 | `CRON_SECRET` compared with `!==` in 17 copies | One constant-time `verifyCronAuth` helper |
| R-2 | P3 | `ai/chat`, `ai/draft`, `collab/token` and cron catch blocks return `err.message` | A fixed message to the client; detail in logs |
| R-4, R-7 | P3 | `forgot-password` / `resend-verification` timing and no per-address limit; `reset-password` has no rate limit | Per-address and per-IP limits, closed on failure |
| R-5 | P3 | `plan-agreement`, `pdf/[renderId]`, `deliver-store`, `correspondence` read R2 without `isKeyInOrg`; the HTML render is served inline | `getVerifiedObject`; the HTML as an attachment or sandboxed |
| R-6 | P3 | One-use tokens are SELECT-then-DELETE, so two racing requests both succeed | `DELETE … RETURNING` |
| R-8 | P3 | Invite state shown before the token is checked; review-link tokens stored in plain text | Check the token first; store `sha256` |
| L-3, L-103, C-7, C-12 | P3 | 42 joins match a tenant table on its foreign key only | ✅ Fixed in part 2b (PR #603): 55 joins found by the statement-level sweep, each now checks the joined table's `organizationId` (53 in the join condition, 2 in the WHERE); `check-isolation.mjs` rule F fails any join that does not |
| L-104, J-1 | P3 | Three AI rate limits keyed by proposal id run before the ownership check | ✅ Fixed in part 2b-2 (PR #604): the winner analysis, protest check and proposal scan check the proposal first and key the limit by organization; the compliance auto-map and pre-flight keys carry the organization too |
| L-1, L-2, L-5, L-6, L-105 | P3 | `firstWorkspaceOf` ignores status; `getAiFeatureBreakdown` org optional; three upserts without org guard; Stripe add-on lookup by a non-unique id; a shared builder with no WHERE | ✅ Fixed in part 2b-2 (PR #604): active membership, oldest first; the tenant a required argument (`null` only on the superadmin page); `setWhere` on the organization in the section-chat read, capability-matrix and eval-rating upserts; add-on and plan lookups only within the tenant bound to the Stripe customer; `selectViews` applies the organization and section itself |
| C-9, C-10, C-16, C-17 | P3 | Review-token flow not scoped by the token row's org; the super admin role change lacks the "partner stays partner" guard; 6 mutations without `recordAudit`; member actions audit even when nothing matched | ✅ Fixed in part 2c-1 (PR #605): the review submit scopes every statement after the token lookup by the row's organization and claims the review in one UPDATE; the super admin's role change refuses a partner user; `opportunity.create_from_solicitation`, `proposal.section.add` / `.remove`, `knowledge_artifact.accept_kind_suggestion` / `.classification_backfill`, `knowledge_entry.quality_backfill`; the eight member actions (tenant and super admin) and a partner request's rejection audit only a row that matched (`RETURNING`) |
| C-14, C-15 | P3 | Super admin actions unaudited without an environment; cross-tenant super admin reads not recorded | ✅ Fixed in part 2c-2 (PR #606): `staff_audit_log` (migration 0207) and `recordStaffAudit` / `recordStaffRead`; every platform-wide staff action that skipped its audit or wrote a log line now writes it, deleting a company with the company named; the certified-firm registry's pulls, imports, refresh and retention are audited; the platform audit log's list and export, the admin portal, Usage and a company's admins are recorded as staff reads. Per-read records while staff are inside a company (impersonation) are not in scope |
| C-11 | P3 | Grants keyed by address, not user id | ✅ Fixed in part 2c-3 (PR #607): a grant is matched by the account once it has one (`user_id` filled on first match), by the address only while it waits for one; removal (C-1) closes both; deleting an account closes its grants in every environment, since the account key empties on delete |
| T-3, T-4 | P3 | Per-statement read rule not in the checker; aliases and non-embedding raw writes are blind spots | T-3 ✅ fixed in part 2b-2 (PR #604): `check-isolation.mjs` rule G; two reads gained the predicate, 20 carry an `// isolation:` reason. T-4 ✅ fixed in part 2c-3 (PR #607): aliases of tenant tables are watched as the table in every rule; rule H fails a raw sql`` write on a tenant table without `organization_id` or an `isolation:` reason (3 today, all scoped) |
| S-3, S-4, S-5 | P3 | No composite `(org, id)` FKs; HNSW recall for small tenants; `tenant_subscription.stripe_customer_id` not unique (September #5) | Firewall check; tuning; manual migration |
| collab | P3 | The collab socket checks membership only at connect; the token has no `aud` | Re-check on store; add `aud` |

### 3.3 For the owner

| # | Question |
|---|---|
| C-13 | Any role, a viewer included, can tick "Shared with partners" on an opportunity's file. The design names no role. Restrict it to people who can edit the opportunity, or keep it open? **Answered 2026-12-05:** a new Team lead role approves a proposal writer's sharing, and files such as pricing are protected from everyone not authorised. Tracked as BL-FILE-ACCESS. |

---

## 4. Documented exceptions

Unchanged from September (§4 there), plus:

| Surface | Cross-tenant or pre-tenant access | Justification | Mitigation |
|---|---|---|---|
| Access requests (`access-requests.ts`) | `organization_id` null until routed | A request exists before its address is confirmed | Hashed one-use tokens; routed only to the single environment owning the domain; firewall exception `access_request:not_null` |
| Partner colleague links (`partner-request-links.ts`) | No session | The 32-byte hashed one-use 14-day token is the credential | Every read behind it is scoped by the row's environment |
| `company-security.ts` | Counts a member's memberships in other environments | Shows an admin a count only | No other environment's data is returned |

---

## 5. Threat model delta

| Threat | September | December |
|---|---|---|
| An outsider with a membership (partner user) treated as the team | Not modelled | `teamMemberWhere()` everywhere a person is chosen or told; `requireAuth()` refuses partners outside `/partner-work` |
| A removed person's grants survive and come back | Not modelled | Removal revokes them (C-1) |
| A caller names a person of another environment as owner or reviewer | Not modelled | Refused before the write (C-4, S-2) |
| A stale allow-list entry hides a future regression | Manual review | **CI fails** (T-1) |
| A child table without `organization_id` written by bare id | Not modelled | Tracked (S-1) |

---

## 6. Cadence

Next re-run due 2026-03. Before then, BL-TENANT-AUDIT part 2 closes §3.2. The next pass should add a route-level two-tenant id-manipulation test (September #4; 123 of 137 isolation test files already use two tenants).

---

## 7. Sign-off

| Approver | Role | Date | Status |
|---|---|---|---|
| Engineering | Audit owner | 2026-12-05 | PASS with documented exceptions |
| Founder | Strategic sign-off | _pending_ | _awaiting review_ |
