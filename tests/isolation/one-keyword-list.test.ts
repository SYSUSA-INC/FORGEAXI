/**
 * BL-STAB-14b item 6 (owner, 2026-12-10) — one keyword list. Settings'
 * "Keywords used to match opportunities" matched nothing; the Scout's
 * keywords are now the one list. Migration 0222 copies the Settings
 * words into the Scout's list once; the company model reads the Scout's
 * list and adds its keywords there.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, organizationModels, organizations, scoutProfiles } from "@/db/schema";
import type { CompanyModelBody } from "@/lib/company-model";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const sessionUserStub = {
  id: "PLACEHOLDER",
  email: "admin@one-keyword-list.test",
  name: "Admin",
  image: null as null,
  isSuperadmin: false as const,
  organizationId: "PLACEHOLDER",
  role: "admin" as const,
};

vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => sessionUserStub,
  requireCurrentOrg: async () => ({ user: sessionUserStub, organizationId: sessionUserStub.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => sessionUserStub,
  getSessionUser: async () => sessionUserStub,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { adoptCompanyModelKeywordsAction } from "@/app/(app)/settings/company-model/actions";
import { loadCompanyModelInputs } from "@/lib/company-model-inputs";
import { getScoutProfile } from "@/lib/scout";

const MIGRATION = readFileSync(join(process.cwd(), "drizzle/0222_one_keyword_list.sql"), "utf8");

async function runMigration() {
  const body = MIGRATION.replace(/^\s*--.*$/gm, "").trim();
  await db.execute(sql.raw(body));
}

function body(keywords: string[]): CompanyModelBody {
  return { summary: "", capabilities: [], naicsWork: [], customers: [], differentiators: [], gaps: [], partners: [], keywords };
}

describe("BL-STAB-14b item 6 — one keyword list", () => {
  let fx: TwoTenantFixture;

  beforeEach(async () => {
    fx = await createTwoTenants("onekeywords");
    sessionUserStub.id = fx.orgA.userId;
    sessionUserStub.organizationId = fx.orgA.organizationId;
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("migration 0222 copies each company's Settings words into its own Scout list once, up to 10", async () => {
    const a = fx.orgA.organizationId;
    const b = fx.orgB.organizationId;
    await db.insert(scoutProfiles).values({ organizationId: a, keywords: ["zero trust", "cloud"] });
    const extra = Array.from({ length: 9 }, (_, i) => `word${i + 1}`);
    await db.update(organizations).set({ searchKeywords: ["Cloud", "  devsecops ", "", ...extra] }).where(eq(organizations.id, a));
    await db.update(organizations).set({ searchKeywords: ["rfid"] }).where(eq(organizations.id, b));

    await runMigration();

    const [rowA] = await db.select({ keywords: scoutProfiles.keywords, enabled: scoutProfiles.enabled }).from(scoutProfiles).where(eq(scoutProfiles.organizationId, a));
    expect(rowA?.keywords).toEqual(["zero trust", "cloud", "devsecops", "word1", "word2", "word3", "word4", "word5", "word6", "word7"]);
    const [rowB] = await db.select({ keywords: scoutProfiles.keywords, enabled: scoutProfiles.enabled }).from(scoutProfiles).where(eq(scoutProfiles.organizationId, b));
    expect(rowB).toEqual({ keywords: ["rfid"], enabled: true });
    // The Settings column is kept, so words beyond the limit are not deleted.
    const [orgA] = await db.select({ searchKeywords: organizations.searchKeywords }).from(organizations).where(eq(organizations.id, a));
    expect(orgA?.searchKeywords).toHaveLength(12);
  });

  it("the company model reads the Scout's keywords and adds its own there", async () => {
    const a = fx.orgA.organizationId;
    await db.insert(scoutProfiles).values({ organizationId: a, keywords: ["zero trust"] });
    await db.update(organizations).set({ searchKeywords: ["old settings word"] }).where(eq(organizations.id, a));
    await db.insert(scoutProfiles).values({ organizationId: fx.orgB.organizationId, keywords: ["other tenant"] });

    const inputs = await loadCompanyModelInputs(a);
    expect(inputs?.prompt.organization.keywords).toEqual(["zero trust"]);

    await db.insert(organizationModels).values({ organizationId: a, approved: body(["Zero Trust", "edge computing", "rfid"]) });
    const res = await adoptCompanyModelKeywordsAction();
    expect(res).toEqual({ ok: true, added: 2, notAdded: 0 });
    expect((await getScoutProfile({ organizationId: a })).keywords).toEqual(["zero trust", "edge computing", "rfid"]);
    expect((await getScoutProfile({ organizationId: fx.orgB.organizationId })).keywords).toEqual(["other tenant"]);
    const [org] = await db.select({ searchKeywords: organizations.searchKeywords }).from(organizations).where(eq(organizations.id, a));
    expect(org?.searchKeywords).toEqual(["old settings word"]);
    const [audit] = await db
      .select({ metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, a), eq(auditLogs.action, "organization.model.keywords")));
    expect(audit?.metadata).toMatchObject({ added: ["edge computing", "rfid"], notAdded: 0, list: "scout" });
  });
});
