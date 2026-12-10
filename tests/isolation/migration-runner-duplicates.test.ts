/**
 * BL-STAB-20 — the runner behind the build-time apply, the boot-time
 * apply and /admin/migrations skips a statement whose object already
 * exists. drizzle wraps the driver's error, so the Postgres code is on
 * `cause`; reading only `code` made "already exists" fail the file.
 */
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { db, pool } from "@/db";
import { runMigrations } from "@/lib/migration-runner";

describe("runMigrations re-applying a file whose objects exist", () => {
  it("skips the duplicate constraint and records the file again", async () => {
    const file = "0015_add_proposal_pdf_renders.sql";
    await db.execute(sql`DELETE FROM "_forge_migration" WHERE filename = ${file}`);
    // One pinned connection, as the runner's callers use: BEGIN and its savepoints must share a session.
    const client = await pool.connect();
    const result = await runMigrations(drizzle(client)).finally(() => client.release());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.appliedFilenames).toContain(file);
    const back = await db.execute(sql`SELECT 1 FROM "_forge_migration" WHERE filename = ${file}`);
    expect(back.rows.length).toBe(1);
  });
});
