# Database migration protocol — FORGE

How schema changes ship safely from PR through production, with
rollback paths when something goes wrong.

## The shape

```
PR opened ──────► PR merged ─────► Deploy starts ────► Server cold-start ──► Migration applied
                       │                                       │
                       │                                       └─► Neon snapshot taken (if configured)
                       │
                       └─► Fresh-DB CI gate proves migration applies cleanly
```

## Authoring a migration

Migrations live in `drizzle/[NNNN]_<slug>.sql`, numbered sequentially
without gaps. A migration ships in the same PR as the matching
`src/db/schema.ts` change — enforced by the **Schema / migration
coupling** CI gate (`.github/workflows/pr-quality.yml`).

### Rules

1. **Idempotent.** Use `IF NOT EXISTS` on `CREATE` statements, `ON
   CONFLICT DO NOTHING` on `INSERT` statements where appropriate, and
   guard `ALTER TYPE ... ADD VALUE` with `IF NOT EXISTS`. Auto-apply
   may re-run a migration on retry; idempotent statements are a no-op
   the second time.

2. **Header comment.** Every migration opens with a brief description
   of what's being added and why. Future you (and Vercel Agent — wait,
   we retired that, your reviewer self) will appreciate context.

3. **Forward-only.** Don't write `-- @down` blocks. To revert a bad
   migration, write a new compensating migration (e.g., `0050_revert_X.sql`
   that undoes what `0049_X.sql` did). This pattern keeps the migration
   ledger linear and avoids the down-migration maintenance debt.

4. **Avoid destructive ops if possible.** The auto-apply guard
   (see below) will refuse to apply `DROP TABLE`, `DROP COLUMN`, `DROP
   TYPE`, `TRUNCATE`, and `ALTER COLUMN ... TYPE`. They require manual
   application. If you can express the change additively (e.g., add a
   nullable replacement column, deprecate the old one in code, drop in
   a later cleanup migration once you've verified nothing reads it),
   prefer the additive path.

5. **Hash immutability.** Once a migration file has been applied on
   any environment, never edit its content. The runner stores a sha256
   of every applied migration in the `_forge_migration` ledger and
   refuses to proceed if the hash drifts. To fix a bug in an already-
   applied migration, write a new follow-up.

## Applied while the site is built (BL-STAB-20, 2026-12-10)

**Lives in:** `scripts/migrate-on-build.ts` (run by `npm run build` before
`next build`) and `src/lib/build-migrate.ts` (the rules, tested in
`tests/ai/build-migrate.test.ts`).

A production build (`VERCEL_ENV=production`) applies pending migrations
with `tryAutoApplyMigrations`, the same runner, destructive-op refusal,
advisory lock and Neon snapshot as the boot-time apply below, before the
new version goes live. The old version keeps serving meanwhile, which is
safe because automatic migrations are additive only.

| Outcome | The build |
|---|---|
| Applied, or nothing pending | goes on |
| A destructive migration pending | goes on, names it; apply it on `/admin/migrations` |
| Lock held by another copy | tries again every 10 s, 12 times, then stops the deploy |
| Apply failed | stops the deploy; the live version keeps serving |

Preview and local builds skip it (a pull request's migrations must never
reach a shared database). `DISABLE_AUTO_MIGRATE=1` skips it;
`FORGE_BUILD_MIGRATE=1` or `0` forces it on or off.

Why (owner, 2026-12-10, "the database has been automatically syncing;
why didnt it do so"): the boot-time apply below waits at most 8 s, and
its Neon snapshot can take longer; Vercel then stops the copy's work
after it answers, which can cut the apply off and leave the lock held.
Migrations 0217 to 0220 stayed pending and Scout's list read empty until
they were applied by hand. The boot-time apply stays as the fallback.

The same change fixed the runner's "already exists" skip: drizzle wraps
the driver's error, so the Postgres code is read from `cause` as well
(`tests/isolation/migration-runner-duplicates.test.ts`).

## Auto-apply on deploy

**Lives in:** `src/instrumentation.ts` → `register()`

**Prerequisite:** `experimental.instrumentationHook: true` in
`next.config.mjs`. On Next 14 the hook is opt-in and the file is
silently ignored without it — which is how production ran with none
of this executing until BL-QC-boot-hook (the ledger sat at 0 of 76
applied). `tests/ai/instrumentation-hook.test.ts` pins the flag.

**Triggered on:** every Node.js runtime cold start (i.e., every fresh
server function boot). Not during `next build` — the hook returns
immediately when `NEXT_PHASE` is the production build phase.

**Awaited, with a budget:** Next runs `register()` to completion before
it serves the first request, so a normal deploy (zero or one pending
migration, well under a second) is migrated before any page renders.
The wait is bounded by `AUTO_MIGRATE_BOOT_BUDGET_MS` (default 8 s):
a large catch-up batch keeps running in the background after that and
is reported with a `[boot]` error; check `/admin/migrations`.

**Single-flight:** uses a Postgres advisory lock
(`pg_try_advisory_lock(7240613514)`). Only one server instance applies
at a time; others see "lock-held" and exit cleanly without retrying.
The lock, every per-file transaction and the unlock run on **one
pinned connection** (`pool.connect()`), never through the pool-backed
`db` — statements handed to the pool can land on different
connections, which put `SAVEPOINT`s outside their `BEGIN` and leaked
the lock on a connection that never ran the unlock.

**Flow:**

1. Skip if `DISABLE_AUTO_MIGRATE=1` env var is set
2. Skip if no pending migrations (the common case)
3. Refuse + log an error if any pending migration contains
   destructive ops — operator must apply manually via `/admin/migrations`
4. Pin a connection and acquire the advisory lock on it (non-blocking try)
5. Take a Neon branch snapshot (if `NEON_API_KEY` is configured)
6. Apply pending migrations sequentially on that connection, each in
   its own transaction
7. Release the lock, release the connection

**What gets logged:**

`log.error` lines are also captured into `/admin/errors`
(BL-QC-errors-autocapture), so every state that needs an operator is
visible in the app, not only in Vercel's logs.

| Outcome | Log level | Where to look |
|---|---|---|
| Applied 1+ migrations | `info` | Vercel logs, tag `[auto-migrate]` |
| Nothing pending | (silent — common case) | — |
| Destructive ops blocked | `error` | `/admin/errors` + `/admin/migrations` UI |
| Lock held by another instance | `warn` (with the pending count) | Vercel logs |
| Apply failed | `error` | `/admin/errors` + Vercel logs |
| Boot budget exceeded, batch still running | `error`, tag `[boot]` | `/admin/errors`; then `/admin/migrations` |
| Schema still behind after boot | `error`, tag `[migration-check]` | `/admin/errors` |

## What auto-apply refuses

Static regex scan flags these patterns as destructive:

- `DROP TABLE`
- `DROP COLUMN`
- `DROP TYPE`
- `DROP DATABASE`
- `DROP SCHEMA`
- `TRUNCATE`
- `ALTER COLUMN ... (SET DATA) TYPE`

These can lose data, fail in production with already-populated tables,
or take down dependent code paths in ways that aren't recoverable
without a snapshot. The refusal forces a human to ack the risk.

**NOT refused** (auto-apply runs these):

- `ADD COLUMN`, `ADD CONSTRAINT`, `CREATE INDEX`, `CREATE TABLE`
- `ALTER TYPE ... ADD VALUE`
- `DROP INDEX` (perf hit, recoverable)
- `DROP CONSTRAINT` (semantics change, no data loss)
- `INSERT`, `UPDATE`, `DELETE` (row-level — trusted to be reviewed in PR)

If a migration legitimately needs to be destructive, run it manually
via `/admin/migrations` after explicitly reviewing the impact.

## Rollback procedure

The right path depends on what failed.

### Scenario A — Auto-apply failed mid-batch

`tryAutoApplyMigrations` returns `kind: "failed"`. Some migrations
applied, others didn't.

1. Open `/admin/migrations` — the ledger shows which files made it in
2. Find the latest-applied file
3. Check the failed migration's SQL — fix the bug in a NEW migration
4. Push the fix; next cold start picks up from where the batch failed

If the failure left the schema in a state code can't run against:

1. Promote a previous Vercel deployment (Vercel → Deployments → ⋯ →
   Promote to Production)
2. Restore the Neon snapshot taken at the start of auto-apply (if
   `NEON_API_KEY` was set; otherwise use Neon PITR — see below)
3. Investigate, fix forward in a new PR

### Scenario B — Migration applied but downstream code is broken

The migration succeeded but a bug in the code is causing crashes
(e.g., a NULL value where the code assumed non-NULL).

1. **Promote previous Vercel deployment.** Instant code rollback.
2. If the schema change is **additive** (nullable column added, new
   table, enum value extended), the old code typically still works
   against the new schema — no Neon restore needed.
3. If the schema change is **breaking** (column removed, type
   changed), and the old code expects the old schema:
   - Restore from the auto-apply Neon snapshot (Neon dashboard →
     Branches → find `auto-migrate-<timestamp>` → Promote to primary)
   - OR use Neon PITR to restore the primary branch to a moment
     before the apply (Neon Pro plan, 7-day window)
4. Fix forward in a new PR

### Scenario C — Need to revert a logically-bad migration

The migration applied cleanly, the deploy succeeded, but you realize
the schema decision was wrong (e.g., column name mistake, wrong type).

1. **Don't roll back the original migration.** Write a compensating
   one: `00NN_rename_X_to_Y.sql` or `00NN_drop_misnamed_column.sql`.
2. Ship the compensating migration as a new PR.
3. If the compensating migration is destructive (very likely — fixing
   a rename probably needs `DROP COLUMN`), auto-apply will refuse and
   you'll apply it via `/admin/migrations` with explicit ack.

## Neon snapshot mechanics

When configured (`NEON_API_KEY` + `NEON_PROJECT_ID` set in Vercel
env), auto-apply calls `tryCreateBranchSnapshot()` before running any
SQL. The snapshot is a Neon branch named after the newest pending
migration, for example `auto-migrate-0181_solicitation_batch_types`,
parented off the production branch.

**One snapshot per set of migrations.** If the same migration is still
pending at the next start-up (the apply failed, ran out of time, or
waits for a manual sync), the snapshot of that name is reused; no new
branch is made.

**Snapshots are not free.** Storage is copy-on-write, but Neon counts
every branch, and a plan charges for each one beyond the few it
includes. Until 2026-11 the snapshot's name carried the time of day and
nothing was ever removed, so every cold start with a migration pending
left another branch: the owner's project reached 820 of them and a bill
of more than $500 before it was noticed.

**Restore:**

1. Neon console → Project → Branches
2. Find the snapshot (`auto-migrate-0181_…`; older ones are named by date)
3. Click the three-dot menu → **Promote to primary**
4. Vercel will reconnect to the new primary on the next cold start
   (or trigger a redeploy to force it)

**Cleanup is automatic.** Each time a snapshot is taken or reused, the
`auto-migrate-` branches beyond the newest three are deleted, up to 20
per start-up, oldest first. Only branches whose name starts with
`auto-migrate-` are ever touched, and never the default branch or a
protected one. More than ten snapshots logs a warning
(`[neon-snapshot] many migration snapshots exist`). To clear a backlog
at once, use **Clean up branches** on the Neon console's Branches page.
A snapshot you want to keep past the next three: rename it, or mark it
protected in Neon.

## Neon PITR (fallback when snapshots aren't configured)

Neon's Pro plan includes 7-day point-in-time recovery without any
explicit snapshot. To use:

1. Neon console → Project → **Restore**
2. Pick a target timestamp (just before the bad apply)
3. **Restore to a new branch** (recommended — gives you a side-by-side
   comparison before swapping primary) or **Restore in place**
   (faster but loses all changes since the target time)
4. Promote the restored branch to primary (Vercel reconnects on next
   boot)

PITR is fine for emergencies but explicit snapshots are preferred
because (a) they're tagged with the apply timestamp, (b) they don't
roll back unrelated user data between the apply and "now."

## Disabling auto-apply temporarily

Set `DISABLE_AUTO_MIGRATE=1` in Vercel env. Useful for:

- Forensic investigation after a failed apply (you want to inspect
  the half-migrated state without auto-apply trying to "fix" it on
  every cold start)
- Coordinated multi-environment rollouts where you apply migrations
  in a specific order across staging → preview → production
- Emergency freeze while you make a manual repair via `psql`

After the override is set:

- Cold start logs `[auto-migrate] skipped — DISABLE_AUTO_MIGRATE=1 set`
- `/admin/migrations` UI shows "Auto-apply: Disabled (env override)"
- Manual apply via the UI still works

Remember to unset the env var after the issue is resolved, or you
silently lose protection against future drift.

## Operator setup checklist

To get full benefit of the auto-apply + snapshot pipeline:

1. ✅ **`outputFileTracingIncludes`** for `drizzle/*.sql` in
   `next.config.mjs` — already set. Migrations need to be bundled into
   the Vercel function for the runner to find them.

2. ⏳ **`NEON_API_KEY`** in Vercel env — same key used for per-PR Neon
   branch lifecycle (`.github/workflows/neon-branch.yml`). Production
   scope.

3. ⏳ **`NEON_PROJECT_ID`** in Vercel env — your Neon project's id.

4. ⏳ **`NEON_BRANCH_PARENT`** (optional) — defaults to `main`. Set
   only if your Neon primary branch has a different name.

5. ⏳ **Snapshot retention plan** — decide whether you'll prune
   `auto-migrate-*` branches manually or build the prune cron. Out of
   scope for the initial PR; flagged in BACKLOG.

## Audit trail

Each apply is recorded in two places:

- **`_forge_migration` ledger** in Postgres — filename + sha256 +
  applied_at timestamp
- **Vercel logs** — structured `[auto-migrate]` entries with the
  applied filenames + the snapshot id (if taken)

Neither place captures *who* triggered the apply because auto-apply
runs without a session context. Manual applies via `/admin/migrations`
do record the actor in the audit log (BL-12 audit infrastructure).
