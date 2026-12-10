/**
 * BL-STAB-20 — pending migrations are applied while the site is built
 * (owner, 2026-12-10), only on a production build, and a failed apply
 * stops the deploy.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILD_LOCK_TRIES, appliedList, decideBuildMigrate, nextBuildStep } from "@/lib/build-migrate";

describe("decideBuildMigrate", () => {
  it("applies on a production build", () => {
    expect(decideBuildMigrate({ VERCEL_ENV: "production" }).run).toBe(true);
  });
  it("never applies on a preview build or outside Vercel", () => {
    expect(decideBuildMigrate({ VERCEL_ENV: "preview" }).run).toBe(false);
    expect(decideBuildMigrate({ VERCEL_ENV: "development" }).run).toBe(false);
    expect(decideBuildMigrate({}).run).toBe(false);
  });
  it("DISABLE_AUTO_MIGRATE=1 freezes the schema even on production", () => {
    expect(decideBuildMigrate({ VERCEL_ENV: "production", DISABLE_AUTO_MIGRATE: "1" }).run).toBe(false);
    expect(decideBuildMigrate({ FORGE_BUILD_MIGRATE: "1", DISABLE_AUTO_MIGRATE: "1" }).run).toBe(false);
  });
  it("FORGE_BUILD_MIGRATE overrides the environment either way", () => {
    expect(decideBuildMigrate({ VERCEL_ENV: "preview", FORGE_BUILD_MIGRATE: "1" }).run).toBe(true);
    expect(decideBuildMigrate({ VERCEL_ENV: "production", FORGE_BUILD_MIGRATE: "0" }).run).toBe(false);
  });
});

describe("nextBuildStep", () => {
  it("goes on when applied or nothing is pending", () => {
    expect(nextBuildStep({ kind: "ok", appliedFilenames: ["0222_x.sql"] }, 1)).toMatchObject({ action: "done", exitCode: 0 });
    expect(nextBuildStep({ kind: "no-pending" }, 1)).toMatchObject({ action: "done", exitCode: 0 });
  });
  it("stops the deploy when the apply fails", () => {
    const step = nextBuildStep({ kind: "failed", error: "boom" }, 1);
    expect(step).toMatchObject({ action: "stop", exitCode: 1 });
    expect(step.message).toContain("boom");
  });
  it("leaves a destructive migration to /admin/migrations and goes on", () => {
    const step = nextBuildStep({ kind: "blocked-destructive", blockers: [{ filename: "0300_drop.sql", matches: ["DROP COLUMN"] }] }, 1);
    expect(step).toMatchObject({ action: "done", exitCode: 0 });
    expect(step.message).toContain("0300_drop.sql");
    expect(step.message).toContain("/admin/migrations");
  });
  it("waits while another copy holds the lock, then stops", () => {
    expect(nextBuildStep({ kind: "lock-held", pending: 2 }, 1).action).toBe("retry");
    expect(nextBuildStep({ kind: "lock-held", pending: 2 }, BUILD_LOCK_TRIES - 1).action).toBe("retry");
    expect(nextBuildStep({ kind: "lock-held", pending: 2 }, BUILD_LOCK_TRIES)).toMatchObject({ action: "stop", exitCode: 1 });
  });
  it("names up to five files, else the first and the last", () => {
    expect(appliedList(["a", "b"])).toBe("a, b");
    expect(appliedList(["a", "b", "c", "d", "e", "f"])).toBe("a to f");
  });
});

describe("npm run build", () => {
  it("applies migrations before next build", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string>; devDependencies: Record<string, string> };
    expect(pkg.scripts.build).toBe("tsx scripts/migrate-on-build.ts && next build");
    expect(pkg.devDependencies.tsx).toBeTruthy();
  });
});
