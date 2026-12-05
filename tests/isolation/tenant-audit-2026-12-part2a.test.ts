/**
 * BL-TENANT-AUDIT part 2a (docs/audits/10-multi-tenant-firewall-2026-12.md
 * §3.2), against Postgres:
 *
 * - R-1: every cron route checks its secret through the one constant-time
 *   `verifyCronAuth`;
 * - R-2: cron routes, the AI streams and the collab token never send
 *   `err.message` to the caller;
 * - R-6: a one-use token is spent by one statement, so two racing
 *   requests cannot both succeed;
 * - R-4 / R-7: forgot-password has a per-address limit, reset-password
 *   has limits at all.
 */
import { readFileSync, readdirSync } from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { like } from "drizzle-orm";

import { db } from "@/db";
import { rateLimitCounters, verificationTokens } from "@/db/schema";
import { verifyCronAuth } from "@/lib/cron-auth";
import { consumeTokenDetailed, issueToken } from "@/lib/tokens";
import { POST as forgotPassword } from "@/app/api/forgot-password/route";
import { POST as resetPassword } from "@/app/api/reset-password/route";

vi.mock("@/lib/email", async (orig) => ({ ...(await orig<typeof import("@/lib/email")>()), emailConfigured: () => false }));

const TAG = Date.now().toString(36);
const ROOT = path.resolve(__dirname, "../..");

afterEach(async () => {
  await db.delete(rateLimitCounters).where(like(rateLimitCounters.key, `%${TAG}%`));
  await db.delete(verificationTokens).where(like(verificationTokens.identifier, `%${TAG}%`));
  vi.unstubAllEnvs();
});

describe("R-1: one constant-time cron check", () => {
  const req = (auth?: string) => new Request("https://forge.test/api/cron/x", { headers: auth ? { authorization: auth } : {} });

  it("refuses to run without a secret, refuses a wrong one, passes the right one", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(verifyCronAuth(req("Bearer x"), "[t]")?.status).toBe(500);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect(verifyCronAuth(req(), "[t]")?.status).toBe(401);
    expect(verifyCronAuth(req("Bearer s3cre"), "[t]")?.status).toBe(401);
    expect(verifyCronAuth(req("Bearer s3cret!"), "[t]")?.status).toBe(401);
    expect(verifyCronAuth(req("Bearer s3cret"), "[t]")).toBeNull();
  });

  it("is the only check in every cron route, and none returns err.message", () => {
    const dir = path.join(ROOT, "src/app/api/cron");
    const routes = readdirSync(dir).map((d) => path.join(dir, d, "route.ts"));
    expect(routes.length).toBeGreaterThanOrEqual(17);
    for (const file of routes) {
      const src = readFileSync(file, "utf8");
      expect(src, file).toMatch(/verifyCronAuth\(req, "\[[a-z0-9-]+\]"\)/);
      expect(src, file).not.toMatch(/!==\s*expected|!==\s*`Bearer/);
      expect(src, file).not.toMatch(/json\(\s*\{[^}]*error:\s*(message\b|err)/);
      expect(src, file).not.toMatch(/failures\.push\(`[^`]*\$\{message\}|aiCallLog = \{ error: message/);
    }
  });
});

describe("R-2: fixed messages to the client", () => {
  it("the AI streams and the collab token send no exception text", () => {
    for (const rel of ["src/app/api/ai/chat/route.ts", "src/app/api/ai/draft/route.ts", "src/app/api/collab/token/route.ts"]) {
      const src = readFileSync(path.join(ROOT, rel), "utf8");
      expect(src, rel).not.toMatch(/err instanceof Error \? err\.message/);
    }
  });
});

describe("R-6: a one-use token is spent once", () => {
  it("two racing consumptions: exactly one succeeds", async () => {
    const subject = `race-${TAG}@x.test`;
    const raw = await issueToken("reset-password", subject);
    const results = await Promise.all([
      consumeTokenDetailed("reset-password", subject, raw),
      consumeTokenDetailed("reset-password", subject, raw),
      consumeTokenDetailed("reset-password", subject, raw),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("an expired token is refused and removed", async () => {
    const subject = `expired-${TAG}@x.test`;
    const raw = await issueToken("reset-password", subject);
    await db.update(verificationTokens).set({ expires: new Date(Date.now() - 1000) }).where(like(verificationTokens.identifier, `%${subject}`));
    expect(await consumeTokenDetailed("reset-password", subject, raw)).toEqual({ ok: false, sentByEmail: false });
    const left = await db.select().from(verificationTokens).where(like(verificationTokens.identifier, `%${subject}`));
    expect(left).toHaveLength(0);
  });
});

describe("R-4 / R-7: limits on the reset routes", () => {
  const post = (url: string, ip: string, body: unknown) =>
    new Request(`https://forge.test${url}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) });

  it("forgot-password: three an hour per address, from any IP", async () => {
    const email = `victim-${TAG}@x.test`;
    for (let i = 0; i < 3; i++) {
      expect((await forgotPassword(post("/api/forgot-password", `10.${TAG.length}.0.${i}-${TAG}`, { email }))).status).toBe(200);
    }
    expect((await forgotPassword(post("/api/forgot-password", `10.9.9.9-${TAG}`, { email }))).status).toBe(429);
  });

  it("reset-password: ten tries an hour per address", async () => {
    const email = `target-${TAG}@x.test`;
    for (let i = 0; i < 10; i++) {
      const res = await resetPassword(post("/api/reset-password", `10.1.1.${i}-${TAG}`, { email, token: "guess", password: "Long-enough-passw0rd!" }));
      expect(res.status).toBe(400);
    }
    const res = await resetPassword(post("/api/reset-password", `10.2.2.2-${TAG}`, { email, token: "guess", password: "Long-enough-passw0rd!" }));
    expect(res.status).toBe(429);
  });
});
