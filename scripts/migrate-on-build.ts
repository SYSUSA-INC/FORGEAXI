/**
 * BL-STAB-20 — apply pending migrations before `next build` (owner,
 * 2026-12-10). Run by `npm run build`; the rules are in
 * `src/lib/build-migrate.ts`. Only a production build applies; any other
 * build prints why it skipped and goes on. The apply itself is the same
 * one the boot-time hook and /admin/migrations use
 * (`tryAutoApplyMigrations`: the ledger, the destructive-op refusal, the
 * advisory lock, the Neon snapshot when NEON_API_KEY is set, one
 * transaction per file).
 */
import { BUILD_LOCK_WAIT_MS, decideBuildMigrate, nextBuildStep } from "../src/lib/build-migrate";

async function main(): Promise<number> {
  const { VERCEL_ENV, DISABLE_AUTO_MIGRATE, FORGE_BUILD_MIGRATE } = process.env;
  const decision = decideBuildMigrate({ VERCEL_ENV, DISABLE_AUTO_MIGRATE, FORGE_BUILD_MIGRATE });
  if (!decision.run) {
    console.log(`[build-migrate] skipped: ${decision.reason}`);
    return 0;
  }
  if (!process.env.DATABASE_URL) {
    console.error("[build-migrate] DATABASE_URL is not set for this production build; migrations cannot be applied, so the deploy stops.");
    return 1;
  }
  console.log(`[build-migrate] applying pending migrations (${decision.reason})`);
  const { tryAutoApplyMigrations } = await import("../src/lib/migration-runner");
  const { pool } = await import("../src/db");
  try {
    for (let attempt = 1; ; attempt++) {
      const step = nextBuildStep(await tryAutoApplyMigrations(), attempt);
      if (step.action === "retry") {
        console.log(`[build-migrate] ${step.message}`);
        await new Promise((r) => setTimeout(r, BUILD_LOCK_WAIT_MS));
        continue;
      }
      (step.exitCode === 0 ? console.log : console.error)(`[build-migrate] ${step.message}`);
      return step.exitCode;
    }
  } finally {
    await pool.end().catch(() => undefined);
  }
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error("[build-migrate] unexpected error; the deploy stops:", err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
