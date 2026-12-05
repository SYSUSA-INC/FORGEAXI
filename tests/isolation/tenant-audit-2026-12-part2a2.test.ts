/**
 * BL-TENANT-AUDIT part 2a-2 (docs/audits/10-multi-tenant-firewall-2026-12.md
 * §3.2), against Postgres, two tenants:
 *
 * - R-5: a proposal render whose stored key is another organization's is
 *   not served; the HTML render is served sandboxed;
 * - R-8: review links are stored as a sha-256 and found by the raw token
 *   (migration 0206 hashes the earlier ones); an invite link shows no
 *   state, "already used" included, until its token matches.
 */
import { readFileSync } from "fs";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, randomBytes } from "crypto";
import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { allowlist, opportunityReviewRequests, proposalPdfRenders } from "@/db/schema";
import { getStorageProvider } from "@/lib/storage";
import { issueToken } from "@/lib/tokens";
import { GET as getRender } from "@/app/api/proposals/[id]/pdf/[renderId]/route";
import { getReviewRequestByTokenAction } from "@/app/(app)/opportunities/[id]/review/actions";
import { inviteLanding } from "@/lib/invite-landing";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock(), signOut: vi.fn(), signIn: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));

let fx: TwoTenantFixture;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

beforeEach(async () => {
  fx = await createTwoTenants("audit-2a2");
  authMock.mockResolvedValue({ user: { id: fx.orgA.userId, email: "admin@a.test", isSuperadmin: false, organizationId: fx.orgA.organizationId, role: "admin", mfa: "ok", pid: null } });
});

afterEach(async () => {
  await fx.cleanup();
  authMock.mockReset();
});

async function render(storagePath: string, contentType: "pdf" | "html") {
  const [row] = await db
    .insert(proposalPdfRenders)
    .values({ proposalId: fx.orgA.proposalId, organizationId: fx.orgA.organizationId, storagePath, contentType, byteSize: 5 })
    .returning({ id: proposalPdfRenders.id });
  return getRender(new Request("https://forge.test/x"), { params: { id: fx.orgA.proposalId, renderId: row!.id } });
}

describe("R-5: renders are read only from the organization's own keys", () => {
  it("refuses a render row that points at another organization's object", async () => {
    const foreign = `org/${fx.orgB.organizationId}/proposal/${fx.orgB.proposalId}/render/x.pdf`;
    await getStorageProvider().put({ key: foreign, bytes: new TextEncoder().encode("%PDF-"), contentType: "application/pdf" });
    expect((await render(foreign, "pdf")).status).toBe(404);
    expect((await render(`org/${fx.orgA.organizationId}/../${fx.orgB.organizationId}/x.pdf`, "pdf")).status).toBe(404);
  });

  it("serves its own HTML render sandboxed", async () => {
    const own = `org/${fx.orgA.organizationId}/proposal/${fx.orgA.proposalId}/render/y.html`;
    await getStorageProvider().put({ key: own, bytes: new TextEncoder().encode("<p>x</p>"), contentType: "text/html" });
    const res = await render(own, "html");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toMatch(/^sandbox;/);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("no download path compares a key with a bare startsWith alone", () => {
    for (const rel of ["src/lib/deliver-store.ts", "src/lib/correspondence.ts", "src/lib/deliver-send.ts", "src/app/api/opportunities/[id]/plan-agreement/route.ts"]) {
      const src = readFileSync(path.resolve(__dirname, "../..", rel), "utf8");
      expect(src, rel).toMatch(/isKeyInOrg|getVerifiedObject/);
      expect(src, rel).not.toMatch(/if \(!\w+(\.\w+)? \|\| !\w+\.storagePath\.startsWith\(`org\/\$\{i\.organizationId\}\/`\)\)/);
    }
  });
});

describe("R-8: review links stored hashed", () => {
  async function reviewRow(token: string) {
    await db.insert(opportunityReviewRequests).values({
      organizationId: fx.orgA.organizationId,
      opportunityId: fx.orgA.opportunityId,
      reviewerEmail: "rev@x.test",
      token,
      expiresAt: new Date(Date.now() + 3_600_000),
    });
  }

  it("finds a link by its raw token, never by the stored value", async () => {
    const raw = randomBytes(24).toString("base64url");
    await reviewRow(sha(raw));
    expect((await getReviewRequestByTokenAction(raw)).ok).toBe(true);
    expect((await getReviewRequestByTokenAction(sha(raw))).ok).toBe(false);
  });

  it("migration 0206 hashes an existing raw token so the sent link still works, and is idempotent", async () => {
    const raw = randomBytes(24).toString("base64url");
    await reviewRow(raw);
    const migration = readFileSync(path.resolve(__dirname, "../../drizzle/0206_review_token_hash.sql"), "utf8");
    await db.execute(sql.raw(migration));
    await db.execute(sql.raw(migration));
    const [row] = await db.select({ token: opportunityReviewRequests.token }).from(opportunityReviewRequests).where(eq(opportunityReviewRequests.organizationId, fx.orgA.organizationId));
    expect(row!.token).toBe(sha(raw));
    expect((await getReviewRequestByTokenAction(raw)).ok).toBe(true);
  });
});

describe("R-8: an invite link shows nothing until its token matches", () => {
  it("an already-used invite with any token shows nothing", async () => {
    const [inv] = await db
      .insert(allowlist)
      .values({ email: `used-${Date.now()}@a.test`, organizationId: fx.orgA.organizationId, consumedAt: new Date() })
      .returning({ id: allowlist.id });
    expect(await inviteLanding(inv!.id, "anything")).toBeNull();
  });

  it("a live invite shows its details only with its token", async () => {
    const email = `live-${Date.now()}@a.test`;
    const [inv] = await db.insert(allowlist).values({ email, organizationId: fx.orgA.organizationId }).returning({ id: allowlist.id });
    const raw = await issueToken("invite", inv!.id);
    expect(await inviteLanding(inv!.id, "wrong")).toBeNull();
    expect((await inviteLanding(inv!.id, raw))?.email).toBe(email);
  });
});
