/**
 * BL-STAB-20 — pending migrations are applied while the site is built
 * (owner, 2026-12-10: "While the site is built"), before the new version
 * goes live, so no page ever meets a column its code expects and the
 * database lacks. The boot-time apply in `src/instrumentation.ts` stays
 * as the fallback; after a build that applied everything it finds nothing
 * pending.
 *
 * Why: the boot-time apply waits 8 seconds, and its Neon snapshot alone
 * can take longer; Vercel then stops the copy's work once it has
 * answered, which can cut the apply off and leave the advisory lock
 * held, so every other copy logs "lock held" and nothing is applied
 * (2026-12-10: migrations 0217 to 0220 stayed pending and Scout's list
 * came back empty).
 *
 * The rules here are pure, so they are tested without a database; the
 * script `scripts/migrate-on-build.ts` runs them.
 */

export type BuildMigrateEnv = {
  VERCEL_ENV?: string;
  DISABLE_AUTO_MIGRATE?: string;
  FORGE_BUILD_MIGRATE?: string;
  DATABASE_URL?: string;
};

export type BuildMigrateDecision =
  | { run: true; reason: string }
  | { run: false; reason: string };

/**
 * Whether this build applies migrations. Only a production build does,
 * unless FORGE_BUILD_MIGRATE says otherwise: a preview build is a pull
 * request not yet merged, and its database may be shared or a copy, so
 * its migrations must never reach it. DISABLE_AUTO_MIGRATE=1 freezes the
 * schema here as it does at boot.
 */
export function decideBuildMigrate(env: BuildMigrateEnv): BuildMigrateDecision {
  if (env.DISABLE_AUTO_MIGRATE === "1") return { run: false, reason: "DISABLE_AUTO_MIGRATE=1 is set; apply pending migrations on /admin/migrations" };
  if (env.FORGE_BUILD_MIGRATE === "0") return { run: false, reason: "FORGE_BUILD_MIGRATE=0 is set" };
  if (env.FORGE_BUILD_MIGRATE === "1") return { run: true, reason: "FORGE_BUILD_MIGRATE=1 is set" };
  if (env.VERCEL_ENV === "production") return { run: true, reason: "a production build" };
  return { run: false, reason: env.VERCEL_ENV ? `a ${env.VERCEL_ENV} build; only production builds apply migrations` : "not a Vercel build" };
}

/** The outcomes of `tryAutoApplyMigrations`, as far as the build needs them. */
export type BuildApplyOutcome =
  | { kind: "ok"; appliedFilenames: string[] }
  | { kind: "no-pending" }
  | { kind: "blocked-destructive"; blockers: { filename: string; matches: string[] }[] }
  | { kind: "lock-held"; pending: number }
  | { kind: "disabled" }
  | { kind: "failed"; error: string };

/** How often, and how long apart, the build tries again while another copy holds the lock. */
export const BUILD_LOCK_TRIES = 12;
export const BUILD_LOCK_WAIT_MS = 10_000;

/** The files applied, named in full up to five, else the first and the last. */
export function appliedList(files: string[]): string {
  return files.length <= 5 ? files.join(", ") : `${files[0]} to ${files[files.length - 1]}`;
}

export type BuildStep =
  | { action: "done"; exitCode: 0; message: string }
  | { action: "retry"; message: string }
  | { action: "stop"; exitCode: 1; message: string };

/**
 * What the build does with an outcome. A failed apply stops the deploy,
 * so the version already live keeps serving against a database it
 * matches (owner, 2026-12-10). A destructive migration is never applied
 * automatically, here or at boot; the build goes on and says so, and it
 * is applied by hand on /admin/migrations, as before. A lock held by
 * another copy is waited for, then stops the deploy.
 */
export function nextBuildStep(outcome: BuildApplyOutcome, attempt: number): BuildStep {
  switch (outcome.kind) {
    case "ok":
      return { action: "done", exitCode: 0, message: outcome.appliedFilenames.length > 0 ? `applied ${outcome.appliedFilenames.length} migration(s): ${appliedList(outcome.appliedFilenames)}` : "nothing to apply" };
    case "no-pending":
      return { action: "done", exitCode: 0, message: "the database is up to date" };
    case "disabled":
      return { action: "done", exitCode: 0, message: "skipped: DISABLE_AUTO_MIGRATE=1" };
    case "blocked-destructive":
      return {
        action: "done",
        exitCode: 0,
        message: `not applied: ${outcome.blockers.map((b) => `${b.filename} (${b.matches.join(", ")})`).join("; ")} drop or change existing data, so they are applied by hand on /admin/migrations after this deploy`,
      };
    case "lock-held":
      return attempt < BUILD_LOCK_TRIES
        ? { action: "retry", message: `another server copy is applying ${outcome.pending} migration(s); waiting (try ${attempt} of ${BUILD_LOCK_TRIES})` }
        : { action: "stop", exitCode: 1, message: `another server copy held the migration lock for the whole wait; the deploy stops so the live version keeps serving. Apply on /admin/migrations, then deploy again` };
    case "failed":
      return { action: "stop", exitCode: 1, message: `failed: ${outcome.error}. The deploy stops so the live version keeps serving; fix the migration with a new file and deploy again` };
  }
}
