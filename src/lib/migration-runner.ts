import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PoolClient } from "pg";
import { db, pool } from "@/db";
import { log } from "@/lib/log";

/**
 * Runtime migration runner — same logic as scripts/apply-schema.mjs
 * but invokable from the running Next.js server. Used by the
 * "Run migrations" admin action so an operator can apply pending
 * migrations against a deployed database with one click instead
 * of needing terminal access.
 *
 * Reads SQL files from the deployed function's `drizzle/` folder.
 * Vercel only includes those files because of `outputFileTracingIncludes`
 * in next.config.mjs — without that, Next.js would strip the folder
 * during bundling.
 *
 * Each migration applies inside a transaction. The `_forge_migration`
 * ledger gets the row in the same transaction so visibility is
 * atomic. The whole batch runs on ONE pinned connection: `db` hands
 * every statement to whichever pooled connection is idle, so a
 * BEGIN on one connection and the next statement on another silently
 * ran outside the transaction (BL-QC-boot-hook).
 *
 * Bootstrap-friendly: tolerates pre-ledger DBs by treating PG
 * duplicate-object errors as no-ops on the first recorded run.
 */

export type MigrationResult = {
  ok: true;
  appliedFilenames: string[];
  skippedFilenames: string[];
};

export type MigrationError = {
  ok: false;
  error: string;
  appliedFilenames: string[];
};

const DUPLICATE_PG_CODES = new Set([
  "42P07", // duplicate_table
  "42710", // duplicate_object (enum, constraint)
  "42701", // duplicate_column
  "42P06", // duplicate_schema
  "42723", // duplicate_function
]);

/** Anything with Drizzle's `execute`: the pool-backed `db`, or a pinned client. */
export type SqlExecutor = Pick<typeof db, "execute">;

export async function runMigrations(
  executor?: SqlExecutor,
): Promise<MigrationResult | MigrationError> {
  if (executor) return runMigrationsOn(executor);

  // Pin one connection for the whole batch so BEGIN / SAVEPOINT /
  // COMMIT and the ledger insert share a session.
  let client: PoolClient;
  try {
    client = await pool.connect();
  } catch (err) {
    return {
      ok: false,
      error: `Could not open a database connection for the migration batch: ${err instanceof Error ? err.message : "unknown"}`,
      appliedFilenames: [],
    };
  }
  try {
    return await runMigrationsOn(drizzle(client));
  } finally {
    client.release();
  }
}

async function runMigrationsOn(
  conn: SqlExecutor,
): Promise<MigrationResult | MigrationError> {
  const dir = join(process.cwd(), "drizzle");
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  } catch (err) {
    log.error("[migration-runner]", "drizzle/ directory not bundled", { error: err });
    return {
      ok: false,
      error:
        "Migration files not bundled into the server function. Confirm next.config.mjs includes outputFileTracingIncludes for drizzle/*.sql, then redeploy.",
      appliedFilenames: [],
    };
  }

  if (files.length === 0) {
    return {
      ok: false,
      error: "No .sql files found in drizzle/ — bundle issue.",
      appliedFilenames: [],
    };
  }

  // Ensure ledger exists before we look at it.
  try {
    await conn.execute(sql`
      CREATE TABLE IF NOT EXISTS "_forge_migration" (
        "filename" text PRIMARY KEY,
        "sha256" text NOT NULL,
        "applied_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Could not create migration ledger: ${err.message}`
          : "Could not create migration ledger.",
      appliedFilenames: [],
    };
  }

  // Pull existing ledger entries.
  const ledgerResult = await conn.execute(
    sql`SELECT filename, sha256 FROM "_forge_migration"`,
  );
  const applied = new Map<string, string>();
  for (const row of ledgerResult.rows as { filename: string; sha256: string }[]) {
    applied.set(row.filename, row.sha256);
  }

  const appliedFilenames: string[] = [];
  const skippedFilenames: string[] = [];

  for (const file of files) {
    const path = join(dir, file);
    let content: string;
    try {
      content = readFileSync(path, "utf-8");
    } catch (err) {
      return {
        ok: false,
        error: `Could not read ${file}: ${err instanceof Error ? err.message : "unknown"}`,
        appliedFilenames,
      };
    }

    const hash = createHash("sha256").update(content).digest("hex");
    const recorded = applied.get(file);

    if (recorded) {
      if (recorded !== hash) {
        return {
          ok: false,
          error:
            `Migration ${file} has been edited after apply. ` +
            `Recorded sha256: ${recorded.slice(0, 12)}…, current: ${hash.slice(0, 12)}…. ` +
            `Migrations are immutable once applied — create a new migration file instead.`,
          appliedFilenames,
        };
      }
      skippedFilenames.push(file);
      continue;
    }

    const statements = content
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);

    let stmtsRun = 0;
    let stmtsSkipped = 0;

    try {
      // BEGIN/COMMIT semantics across Drizzle's exec wrapper. We
      // can't easily use db.transaction() because Neon's pgbouncer
      // proxy breaks long-running transactions; sequential exec
      // with manual rollback on first failure is safer here.
      await conn.execute(sql.raw("BEGIN"));

      let aborted = false;
      for (let i = 0; i < statements.length; i++) {
        const stmt = statements[i];
        // SAVEPOINT per statement so the duplicate-skip below can
        // continue. Without a savepoint, a single failed statement
        // aborts the whole Postgres transaction — every subsequent
        // statement (including the ledger insert) returns
        // "current transaction is aborted". With a savepoint we
        // ROLLBACK TO it and the transaction stays healthy.
        const sp = `s${i}`;
        await conn.execute(sql.raw(`SAVEPOINT ${sp}`));
        try {
          await conn.execute(sql.raw(stmt));
          await conn.execute(sql.raw(`RELEASE SAVEPOINT ${sp}`));
          stmtsRun += 1;
        } catch (err) {
          // drizzle wraps the driver's error, so the Postgres code is on `cause` (BL-STAB-20: a fresh database failed at 0015's "already exists").
          const e = err as { code?: string; cause?: { code?: string } };
          const code = e.code ?? e.cause?.code;
          if (code && DUPLICATE_PG_CODES.has(code)) {
            await conn
              .execute(sql.raw(`ROLLBACK TO SAVEPOINT ${sp}`))
              .catch(() => undefined);
            stmtsSkipped += 1;
            continue;
          }
          await conn.execute(sql.raw("ROLLBACK")).catch(() => undefined);
          aborted = true;
          return {
            ok: false,
            error:
              err instanceof Error
                ? `Failed applying ${file}: ${err.message}`
                : `Failed applying ${file}.`,
            appliedFilenames,
          };
        }
      }

      if (aborted) break;

      await conn.execute(
        sql`INSERT INTO "_forge_migration" (filename, sha256) VALUES (${file}, ${hash})`,
      );
      await conn.execute(sql.raw("COMMIT"));
      appliedFilenames.push(file);
      log.info("[migration-runner]", "applied", {
        filename: file,
        new: stmtsRun,
        skipped: stmtsSkipped,
      });
    } catch (err) {
      await conn.execute(sql.raw("ROLLBACK")).catch(() => undefined);
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Failed applying ${file}: ${err.message}`
            : `Failed applying ${file}.`,
        appliedFilenames,
      };
    }
  }

  return { ok: true, appliedFilenames, skippedFilenames };
}

/**
 * Quick read of the ledger so the admin UI can render
 * "schema in sync" / "N migrations pending" without firing the
 * full apply.
 */
export async function getMigrationStatus(): Promise<{
  expectedFiles: string[];
  appliedFiles: string[];
  pendingFiles: string[];
}> {
  const dir = join(process.cwd(), "drizzle");
  let expectedFiles: string[] = [];
  try {
    expectedFiles = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  } catch {
    return { expectedFiles: [], appliedFiles: [], pendingFiles: [] };
  }

  let appliedFiles: string[] = [];
  try {
    const result = await db.execute(
      sql`SELECT filename FROM "_forge_migration" ORDER BY filename`,
    );
    appliedFiles = (result.rows as { filename: string }[]).map((r) => r.filename);
  } catch {
    // Ledger doesn't exist yet — pretend nothing is applied.
  }

  const appliedSet = new Set(appliedFiles);
  const pendingFiles = expectedFiles.filter((f) => !appliedSet.has(f));

  return { expectedFiles, appliedFiles, pendingFiles };
}

/**
 * BL-QC-auto-migrate — detect destructive SQL operations.
 *
 * Auto-apply REFUSES to run a pending migration whose content matches
 * any of these patterns. The operator must apply such migrations
 * manually via `/admin/migrations` with an explicit confirmation.
 *
 * Rationale: data loss is permanent. Auto-applying a migration that
 * drops a column or table can take down production in seconds with
 * no easy undo. Catching it pre-apply forces a human review.
 *
 * Patterns we flag (data destruction, not perf/semantics):
 *   - DROP TABLE / COLUMN / TYPE / DATABASE / SCHEMA
 *   - TRUNCATE
 *   - ALTER COLUMN ... (SET DATA) TYPE (re-type can lose precision / fail)
 *
 * Patterns we do NOT flag:
 *   - DROP INDEX  (perf hit, recoverable by re-creating)
 *   - DROP CONSTRAINT  (semantics change, no data loss)
 *   - ADD/CREATE anything
 *   - INSERT / UPDATE / DELETE  (row-level — trusted to be reviewed)
 */
const DESTRUCTIVE_PATTERNS: { name: string; regex: RegExp }[] = [
  { name: "DROP TABLE", regex: /\bDROP\s+TABLE\b/i },
  { name: "DROP COLUMN", regex: /\bDROP\s+COLUMN\b/i },
  { name: "DROP TYPE", regex: /\bDROP\s+TYPE\b/i },
  { name: "DROP DATABASE", regex: /\bDROP\s+DATABASE\b/i },
  { name: "DROP SCHEMA", regex: /\bDROP\s+SCHEMA\b/i },
  { name: "TRUNCATE", regex: /\bTRUNCATE\b/i },
  {
    name: "ALTER COLUMN TYPE",
    regex: /\bALTER\s+COLUMN\s+\S+\s+(?:SET\s+DATA\s+)?TYPE\b/i,
  },
];

export type DestructiveFinding = {
  filename: string;
  matches: string[]; // human-readable list of destructive op names
};

/**
 * Scan a migration file's content for destructive ops. Strips
 * comments before scanning so a "DROP TABLE foo" inside a `--` line
 * doesn't trigger a false positive.
 */
export function detectDestructiveOps(content: string): string[] {
  // Strip both `--` line comments and `/* */` block comments.
  const stripped = content
    .replace(/--[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const matches: string[] = [];
  for (const p of DESTRUCTIVE_PATTERNS) {
    if (p.regex.test(stripped)) matches.push(p.name);
  }
  return matches;
}

/**
 * Read pending migration files and return any that contain
 * destructive operations. Used by auto-apply to refuse, and by the
 * admin UI to surface a warning panel.
 */
export async function scanPendingForDestructive(): Promise<DestructiveFinding[]> {
  const status = await getMigrationStatus();
  const findings: DestructiveFinding[] = [];
  const dir = join(process.cwd(), "drizzle");
  for (const file of status.pendingFiles) {
    try {
      const content = readFileSync(join(dir, file), "utf-8");
      const matches = detectDestructiveOps(content);
      if (matches.length > 0) findings.push({ filename: file, matches });
    } catch {
      // If we can't read the file, leave it alone — runMigrations()
      // will surface the read error.
    }
  }
  return findings;
}

/**
 * Postgres advisory-lock key for single-flight migration apply.
 * Picked arbitrarily; just needs to be unique within the database.
 * If two server processes both try to auto-apply at cold start, only
 * one acquires the lock — the other returns immediately.
 */
const ADVISORY_LOCK_KEY = 7240613514;

export type AutoApplyResult =
  | {
      kind: "ok";
      appliedFilenames: string[];
      skippedFilenames: string[];
      snapshotId: string | null;
    }
  | { kind: "no-pending" }
  | {
      kind: "blocked-destructive";
      blockers: DestructiveFinding[];
    }
  | { kind: "lock-held"; pending: number }
  | { kind: "disabled" }
  | { kind: "failed"; error: string; snapshotId: string | null };

/**
 * Cold-start hook for auto-applying pending migrations.
 *
 * Flow:
 *   1. Bail if DISABLE_AUTO_MIGRATE env var is set
 *   2. Bail if no pending migrations
 *   3. Bail if any pending migration contains destructive ops
 *   4. Acquire Postgres advisory lock (single-flight)
 *   5. Take Neon branch snapshot (if NEON_API_KEY is configured)
 *   6. Run runMigrations()
 *   7. Release lock
 *
 * Never throws. All failure modes return a structured AutoApplyResult
 * so the caller (instrumentation.ts) can log appropriately without
 * blocking server boot.
 */
export async function tryAutoApplyMigrations(): Promise<AutoApplyResult> {
  if (process.env.DISABLE_AUTO_MIGRATE === "1") {
    return { kind: "disabled" };
  }

  let status;
  try {
    status = await getMigrationStatus();
  } catch (err) {
    return {
      kind: "failed",
      error: `Could not read migration status: ${err instanceof Error ? err.message : "unknown"}`,
      snapshotId: null,
    };
  }

  if (status.pendingFiles.length === 0) {
    return { kind: "no-pending" };
  }

  const blockers = await scanPendingForDestructive();
  if (blockers.length > 0) {
    return { kind: "blocked-destructive", blockers };
  }

  // Pin one connection for the lock, the apply and the unlock. The
  // advisory lock is session-level: taken through `db` it landed on
  // whichever pooled connection was idle, the apply's BEGIN on another,
  // and the unlock on a third (which then returned false and leaked
  // the lock until that connection closed).
  let client: PoolClient;
  try {
    client = await pool.connect();
  } catch (err) {
    return {
      kind: "failed",
      error: `Could not open a database connection: ${err instanceof Error ? err.message : "unknown"}`,
      snapshotId: null,
    };
  }
  const conn = drizzle(client);

  try {
    // pg_try_advisory_lock returns immediately — true if we got it,
    // false if another process holds it. Non-blocking: a second
    // cold-start instance just sees "lock-held" and exits, letting the
    // first one finish.
    const lockResult = await conn.execute(
      sql`SELECT pg_try_advisory_lock(${ADVISORY_LOCK_KEY}) AS got`,
    );
    const got = (lockResult.rows[0] as { got?: boolean } | undefined)?.got;
    if (!got) {
      return { kind: "lock-held", pending: status.pendingFiles.length };
    }

    let snapshotId: string | null = null;
    try {
      // Try to snapshot before applying. If Neon API isn't configured
      // or the call fails, we LOG and continue — snapshotting is
      // best-effort, not a blocker. The user can also take a manual
      // snapshot via the Neon dashboard.
      // Named after the newest pending migration, not the time: a
      // start-up that finds the same migrations still pending reuses
      // the snapshot instead of leaving another billed branch.
      const { snapshotNameFor, tryCreateBranchSnapshot } = await import("./neon-snapshot");
      snapshotId = await tryCreateBranchSnapshot(snapshotNameFor(status.pendingFiles));

      const result = await runMigrations(conn);
      if (!result.ok) {
        return { kind: "failed", error: result.error, snapshotId };
      }
      return {
        kind: "ok",
        appliedFilenames: result.appliedFilenames,
        skippedFilenames: result.skippedFilenames,
        snapshotId,
      };
    } catch (err) {
      return {
        kind: "failed",
        error: err instanceof Error ? err.message : "unknown apply failure",
        snapshotId,
      };
    } finally {
      await conn
        .execute(sql`SELECT pg_advisory_unlock(${ADVISORY_LOCK_KEY})`)
        .catch(() => undefined);
    }
  } finally {
    client.release();
  }
}

export type MarkAppliedResult =
  | { ok: true; markedFilenames: string[]; alreadyPresentFilenames: string[] }
  | { ok: false; error: string };

/**
 * BL-QC-ledger-drift-detector — surface "ledger says applied but
 * target table missing" drift.
 *
 * Scans every ledger entry, parses the migration file for
 * `CREATE TABLE [IF NOT EXISTS] "?<name>"?` statements, and checks
 * `information_schema.tables` for each name. Returns the list of
 * (migration, missing_table) pairs.
 *
 * Read-only. Called from `instrumentation.ts` on boot — logs a
 * loud warn when drift is detected so the operator sees it in
 * Vercel logs instead of waiting for the next 500.
 *
 * Why this exists: the 2026-06-15 incident (BL-QC-schema-repair)
 * surfaced after `/admin/orgs/[id]` started returning 500. We had
 * NO boot-time signal for the drift even though it was present
 * for days. Detector would have flagged it on the next cold start.
 */
export type LedgerDriftFinding = {
  filename: string;
  missingTables: string[];
};

const CREATE_TABLE_RE = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)"?/gi;
const RENAME_TABLE_RE =
  /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?"?(\w+)"?\s+RENAME\s+TO\s+"?(\w+)"?/gi;
const DROP_TABLE_RE = /DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?"?(\w+)"?/gi;

function stripSqlComments(content: string): string {
  return content.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

type TableLineage = {
  createdBy: string;
  currentName: string;
  dropped: boolean;
};

/**
 * Replay every migration in `files` (in name order) and produce a map
 * from creator-filename → final names of the tables that file created,
 * after applying any subsequent RENAME TO / DROP TABLE statements.
 *
 * Why: a naive "did pg_tables contain CREATE TABLE's name?" check
 * false-positives whenever a later migration renames the table. 0036
 * renames sba_8a_participant → cert_firm; 0035's CREATE TABLE statements
 * look like drift unless we project the rename forward.
 */
function buildSchemaProjection(
  files: string[],
  dir: string,
): Map<string, string[]> {
  const byCreator = new Map<string, TableLineage[]>();
  // Multiple migrations may CREATE the same name idempotently (e.g.
  // 0052 re-creates 0028's tables with IF NOT EXISTS). Track all
  // lineages claiming a current name so RENAME / DROP updates each one.
  const byCurrent = new Map<string, TableLineage[]>();

  function attach(name: string, lineage: TableLineage) {
    const list = byCurrent.get(name);
    if (list) list.push(lineage);
    else byCurrent.set(name, [lineage]);
  }

  for (const file of files) {
    let content: string;
    try {
      content = readFileSync(join(dir, file), "utf-8");
    } catch {
      continue;
    }
    const sqlBody = stripSqlComments(content);

    for (const m of sqlBody.matchAll(CREATE_TABLE_RE)) {
      const name = m[1];
      if (!name || name === "_forge_migration") continue;
      const lineage: TableLineage = {
        createdBy: file,
        currentName: name,
        dropped: false,
      };
      const fileList = byCreator.get(file) ?? [];
      fileList.push(lineage);
      byCreator.set(file, fileList);
      attach(name, lineage);
    }

    for (const m of sqlBody.matchAll(RENAME_TABLE_RE)) {
      const oldName = m[1];
      const newName = m[2];
      if (!oldName || !newName) continue;
      const lineages = byCurrent.get(oldName);
      if (!lineages) continue;
      byCurrent.delete(oldName);
      for (const lineage of lineages) {
        lineage.currentName = newName;
        attach(newName, lineage);
      }
    }

    for (const m of sqlBody.matchAll(DROP_TABLE_RE)) {
      const name = m[1];
      if (!name) continue;
      const lineages = byCurrent.get(name);
      if (!lineages) continue;
      byCurrent.delete(name);
      for (const lineage of lineages) lineage.dropped = true;
    }
  }

  const projection = new Map<string, string[]>();
  for (const [file, lineages] of byCreator) {
    const live = lineages
      .filter((l) => !l.dropped)
      .map((l) => l.currentName);
    if (live.length > 0) projection.set(file, live);
  }
  return projection;
}

export async function detectLedgerDrift(): Promise<LedgerDriftFinding[]> {
  let appliedLedger: { filename: string }[] = [];
  try {
    const result = await db.execute(
      sql`SELECT filename FROM "_forge_migration"`,
    );
    appliedLedger = result.rows as { filename: string }[];
  } catch {
    // Ledger doesn't exist yet — nothing to verify.
    return [];
  }
  if (appliedLedger.length === 0) return [];

  // Pull every table name once.
  let existingTables = new Set<string>();
  try {
    const tableResult = await db.execute(
      sql`SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'`,
    );
    existingTables = new Set(
      (tableResult.rows as { tablename: string }[]).map((r) => r.tablename),
    );
  } catch (err) {
    log.warn("[ledger-drift]", "could not read pg_tables", { error: err });
    return [];
  }

  const dir = join(process.cwd(), "drizzle");
  let allFiles: string[] = [];
  try {
    allFiles = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  } catch {
    return [];
  }
  const projection = buildSchemaProjection(allFiles, dir);

  const findings: LedgerDriftFinding[] = [];
  for (const row of appliedLedger) {
    const expected = projection.get(row.filename);
    if (!expected || expected.length === 0) continue;
    const missing = expected.filter((t) => !existingTables.has(t));
    if (missing.length > 0) {
      findings.push({ filename: row.filename, missingTables: missing });
    }
  }
  return findings;
}

/**
 * Mark migration files as already-applied in the ledger **without
 * running their SQL**. Use case: a long-lived DB whose schema is
 * already in sync with the deployed code, but whose `_forge_migration`
 * ledger never got populated (e.g. earlier migrations were applied
 * via `scripts/apply-schema.mjs` or drizzle-kit before this runner
 * existed). After the sync, `runMigrations()` will skip the synced
 * files and only execute genuinely-new migrations.
 *
 * Operator picks an upper bound (`throughFilename`); every drizzle
 * .sql file with `filename <= throughFilename` that isn't already in
 * the ledger gets a row inserted with the file's current sha256.
 * Files **after** the bound are left untouched so the operator can
 * still apply them via `runMigrations()`.
 *
 * Idempotent — re-running on an already-synced ledger is a no-op.
 *
 * **Risk-bearing operation.** Caller must verify the deployed schema
 * actually matches the files being synced. Mis-syncing a file whose
 * SQL hasn't really been applied means the corresponding tables /
 * columns won't exist and queries will fail at runtime.
 */
export async function markMigrationsAppliedThrough(
  throughFilename: string,
): Promise<MarkAppliedResult> {
  const dir = join(process.cwd(), "drizzle");
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  } catch (err) {
    return {
      ok: false,
      error: `drizzle/ directory not readable: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (!files.includes(throughFilename)) {
    return {
      ok: false,
      error: `Upper bound '${throughFilename}' isn't an existing migration file.`,
    };
  }

  // Ensure ledger exists before we look at it.
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "_forge_migration" (
        "filename" text PRIMARY KEY,
        "sha256" text NOT NULL,
        "applied_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
  } catch (err) {
    return {
      ok: false,
      error: `Could not create migration ledger: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const ledgerResult = await db.execute(
    sql`SELECT filename FROM "_forge_migration"`,
  );
  const applied = new Set(
    (ledgerResult.rows as { filename: string }[]).map((r) => r.filename),
  );

  const eligible = files.filter((f) => f <= throughFilename);

  // BL-QC-ledger-drift-detector — refuse to mark a file applied if
  // the CREATE TABLE statements inside it reference tables that
  // don't exist in the database. This is the safety guard that
  // would have prevented the 2026-06-15 incident: if the operator
  // had clicked "Sync ledger" past a too-recent file, the underlying
  // tables wouldn't have existed → this guard refuses.
  let existingTables = new Set<string>();
  try {
    const tableResult = await db.execute(
      sql`SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'`,
    );
    existingTables = new Set(
      (tableResult.rows as { tablename: string }[]).map((r) => r.tablename),
    );
  } catch (err) {
    return {
      ok: false,
      error: `Could not read pg_tables to verify sync safety: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  // Project forward only through the requested upper bound so a
  // RENAME in a file we're NOT marking can't paper over a real
  // missing-table problem in a file we ARE marking.
  const projection = buildSchemaProjection(eligible, dir);

  const safetyViolations: { file: string; missingTables: string[] }[] = [];
  for (const file of eligible) {
    if (applied.has(file)) continue;
    const expected = projection.get(file) ?? [];
    const missing = expected.filter((t) => !existingTables.has(t));
    if (missing.length > 0) {
      safetyViolations.push({ file, missingTables: missing });
    }
  }

  if (safetyViolations.length > 0) {
    const summary = safetyViolations
      .map((v) => `${v.file} (missing: ${v.missingTables.join(", ")})`)
      .join("; ");
    return {
      ok: false,
      error:
        `Refusing to sync ledger — ${safetyViolations.length} migration(s) ` +
        `create tables that don't exist in the database. Marking them as ` +
        `applied without running the SQL would leave the schema in a broken ` +
        `state (this is exactly the 2026-06-15 incident — see BL-QC-schema-repair). ` +
        `Apply the missing migrations first via runMigrations(), then retry sync. ` +
        `Violations: ${summary}`,
    };
  }

  const markedFilenames: string[] = [];
  const alreadyPresentFilenames: string[] = [];

  for (const file of eligible) {
    if (applied.has(file)) {
      alreadyPresentFilenames.push(file);
      continue;
    }
    let content: string;
    try {
      content = readFileSync(join(dir, file), "utf-8");
    } catch (err) {
      return {
        ok: false,
        error: `Could not read ${file}: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
    const hash = createHash("sha256").update(content).digest("hex");
    try {
      await db.execute(
        sql`INSERT INTO "_forge_migration" (filename, sha256) VALUES (${file}, ${hash}) ON CONFLICT (filename) DO NOTHING`,
      );
      markedFilenames.push(file);
    } catch (err) {
      return {
        ok: false,
        error: `Failed marking ${file}: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  log.info("[migration-runner]", "marked-applied-through", {
    through: throughFilename,
    marked: markedFilenames.length,
    alreadyPresent: alreadyPresentFilenames.length,
  });

  return { ok: true, markedFilenames, alreadyPresentFilenames };
}
