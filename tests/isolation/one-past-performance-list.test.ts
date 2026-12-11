/**
 * BL-STAB-14b item 9a (owner, 2026-12-10: "Knowledge base (Recommended)") —
 * one past-performance list, the Knowledge base's. Migration 0224 copies
 * Settings' records into entries once; drafting, the company model, Suggest
 * answers, Scout fit and the compliance evidence dock read the entries;
 * nothing is cited twice; a copied record keeps its old id as its ref.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, complianceItems, knowledgeEntries, organizations } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const sessionUserStub = {
  id: "PLACEHOLDER",
  email: "admin@one-pp-list.test",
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
const searchBrain = vi.fn();
vi.mock("@/lib/brain-retrieval", () => ({ searchBrain: (...a: unknown[]) => searchBrain(...a) }));

import { createKnowledgeEntryAction, updateKnowledgeEntryAction } from "@/app/(app)/knowledge-base/actions";
import { attachComplianceEvidenceAction, listAvailableEvidenceAction } from "@/app/(app)/proposals/[id]/compliance/actions";
import { saveOrgProfileAction } from "@/app/(app)/settings/actions";
import { rowToOrgProfile } from "@/lib/org-types";
import { loadCompanyModelInputs } from "@/lib/company-model-inputs";
import { scoreKnowledgeEntry } from "@/lib/knowledge-quality";
import { listPastPerformance } from "@/lib/past-performance";
import { gatherDraftSources } from "@/lib/section-draft";

const MIGRATION = readFileSync(join(process.cwd(), "drizzle/0224_one_past_performance_list.sql"), "utf8");

async function runMigration() {
  for (const stmt of MIGRATION.replace(/^\s*--.*$/gm, "").split(/;\s*$/m).map((x) => x.trim()).filter(Boolean)) {
    await db.execute(sql.raw(stmt));
  }
}

const settingsItem = {
  id: "pp_army",
  customer: "US Army",
  contract: "W91-0001",
  value: "$4.2M",
  periodStart: "2021-01",
  periodEnd: "2024-12",
  description: "Logistics modernization across 12 depots.",
};

describe("BL-STAB-14b item 9a — one past-performance list", () => {
  let fx: TwoTenantFixture;

  beforeEach(async () => {
    fx = await createTwoTenants("onepp");
    sessionUserStub.id = fx.orgA.userId;
    sessionUserStub.organizationId = fx.orgA.organizationId;
    searchBrain.mockReset();
    await db.update(organizations).set({ pastPerformance: [settingsItem] }).where(eq(organizations.id, fx.orgA.organizationId));
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  async function ppEntries(org: string) {
    return db
      .select()
      .from(knowledgeEntries)
      .where(and(eq(knowledgeEntries.organizationId, org), eq(knowledgeEntries.kind, "past_performance")));
  }

  it("migration 0224 copies each Settings record once, into its own organization", async () => {
    await runMigration();
    await runMigration();
    const rows = await ppEntries(fx.orgA.organizationId);
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("US Army · W91-0001");
    expect(rows[0].body).toBe(settingsItem.description);
    expect(rows[0].metadata).toMatchObject({ customer: "US Army", contract: "W91-0001", value: "$4.2M", periodStart: "2021-01", periodEnd: "2024-12", source: "settings", settingsId: "pp_army" });
    expect(await ppEntries(fx.orgB.organizationId)).toHaveLength(0);
    // The column is kept.
    const [org] = await db.select({ pp: organizations.pastPerformance }).from(organizations).where(eq(organizations.id, fx.orgA.organizationId));
    expect(org.pp).toHaveLength(1);
  });

  it("the list reads entries, imports included, newest first; archived and other companies' left out", async () => {
    await runMigration();
    const org = fx.orgA.organizationId;
    await db.insert(knowledgeEntries).values([
      {
        organizationId: org,
        kind: "past_performance",
        title: "NAVSEA award",
        body: "Ship maintenance.",
        metadata: { awardId: "N000-77", amount: "900000", awardingAgency: "Department of the Navy", startDate: "2020-03-01", endDate: "2022-03-01", source: "usaspending.gov" },
        updatedAt: new Date(Date.now() + 60_000),
      },
      { organizationId: org, kind: "past_performance", title: "Old", body: "x", archivedAt: new Date() },
      { organizationId: fx.orgB.organizationId, kind: "past_performance", title: "Theirs", body: "y" },
    ]);
    const list = await listPastPerformance(org);
    expect(list.map((p) => p.title)).toEqual(["NAVSEA award", "US Army · W91-0001"]);
    expect(list[0]).toMatchObject({ customer: "Department of the Navy", contract: "N000-77", value: "900000", periodStart: "2020-03-01", settingsId: null });
    expect(list[0].ref).toBe(list[0].id);
    expect(list[1]).toMatchObject({ settingsId: "pp_army", ref: "pp_army", customer: "US Army" });
  });

  it("the compliance evidence dock lists entries by ref, not twice, and refuses an unknown ref", async () => {
    await runMigration();
    const [entry] = await ppEntries(fx.orgA.organizationId);
    const res = await listAvailableEvidenceAction(fx.orgA.proposalId);
    if (!res.ok) throw new Error(res.error);
    expect(res.data.pastPerformance).toEqual([expect.objectContaining({ refId: "pp_army", customer: "US Army" })]);
    expect(res.data.knowledgeEntries.map((k) => k.id)).not.toContain(entry.id);

    const [item] = await db
      .insert(complianceItems)
      .values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, requirementText: "Show past performance" })
      .returning({ id: complianceItems.id });
    const bad = await attachComplianceEvidenceAction({ proposalId: fx.orgA.proposalId, itemId: item.id, kind: "past_performance", refId: "pp_nope", label: "x", snippet: "" });
    expect(bad.ok).toBe(false);
    const good = await attachComplianceEvidenceAction({ proposalId: fx.orgA.proposalId, itemId: item.id, kind: "past_performance", refId: "pp_army", label: "US Army", snippet: "" });
    expect(good.ok).toBe(true);
  });

  it("the company model reads entries as pp:<ref> and leaves them out of the knowledge list", async () => {
    await runMigration();
    const [entry] = await ppEntries(fx.orgA.organizationId);
    const inputs = await loadCompanyModelInputs(fx.orgA.organizationId);
    expect(inputs?.sources.pastPerformanceIds).toEqual(["pp_army"]);
    expect(inputs?.prompt.pastPerformance[0]).toMatchObject({ id: "pp_army", customer: "US Army", contract: "W91-0001" });
    expect(inputs?.allowedEvidence.get("pp:pp_army")?.label).toBe("US Army — W91-0001");
    expect(inputs?.sources.knowledgeEntryIds).not.toContain(entry.id);
  });

  it("drafting adds a past-performance entry the search missed, and not one it found", async () => {
    await runMigration();
    const [entry] = await ppEntries(fx.orgA.organizationId);
    const base = { organizationId: fx.orgA.organizationId, sectionTitle: "Past performance", sectionKind: "past_performance", agency: "", naicsCode: "", opportunityDescription: "", currentBodyPlain: "" };
    const pp = [{ id: entry.id, customer: "US Army", contract: "W91-0001", description: "Logistics" }];

    searchBrain.mockResolvedValueOnce({ ok: true, stubbed: false, hits: [{ source: "entry", id: entry.id, title: entry.title, content: "Logistics modernization", entryKind: "past_performance", outcomeLabel: "none" }] });
    const found = await gatherDraftSources({ ...base, pastPerformance: pp });
    expect(found.sources).toHaveLength(1);
    expect(found.sources[0].href).toBe(`/knowledge-base/${entry.id}`);

    searchBrain.mockResolvedValueOnce({ ok: true, stubbed: false, hits: [] });
    const missed = await gatherDraftSources({ ...base, pastPerformance: pp });
    expect(missed.sources).toEqual([expect.objectContaining({ kind: "past_performance", href: `/knowledge-base/${entry.id}` })]);
  });

  it("an imported award's amount, agency and start date count for its quality score", () => {
    const score = (metadata: Record<string, unknown>) =>
      scoreKnowledgeEntry({ kind: "past_performance", title: "Award N000-77", body: "Ship work.", tags: [], metadata }).factors.kindSpecific;
    expect(score({ amount: "900000", awardingAgency: "Department of the Navy", startDate: "2020-03-01" })).toBeGreaterThan(score({}));
  });

  it("9b: the Knowledge base form keeps Settings' fields on a past-performance entry, and audits it", async () => {
    const org = fx.orgA.organizationId;
    const created = await createKnowledgeEntryAction({
      kind: "past_performance",
      title: "DHS CISA support",
      body: "SOC operations.",
      details: { customer: " DHS ", contract: "70QS-22", value: "$1.1M", periodStart: "2022-01-01", periodEnd: "2025-01-01" },
    });
    if (!created.ok) throw new Error(created.error);
    const [row] = await db.select().from(knowledgeEntries).where(and(eq(knowledgeEntries.id, created.id), eq(knowledgeEntries.organizationId, org)));
    expect(row.metadata).toEqual({ customer: "DHS", contract: "70QS-22", value: "$1.1M", periodStart: "2022-01-01", periodEnd: "2025-01-01" });
    const audits = await db.select({ action: auditLogs.action }).from(auditLogs).where(and(eq(auditLogs.organizationId, org), eq(auditLogs.resourceId, created.id)));
    expect(audits.map((a) => a.action)).toContain("knowledge_entry.create");

    // A capability keeps no such fields.
    const cap = await createKnowledgeEntryAction({ kind: "capability", title: "Zero trust", details: { customer: "x" } });
    if (!cap.ok) throw new Error(cap.error);
    const [capRow] = await db.select({ m: knowledgeEntries.metadata }).from(knowledgeEntries).where(and(eq(knowledgeEntries.id, cap.id), eq(knowledgeEntries.organizationId, org)));
    expect(capRow.m).toEqual({});

    // Editing a copied Settings record keeps its settingsId.
    await runMigration();
    const [copied] = (await ppEntries(org)).filter((e) => e.metadata.settingsId === "pp_army");
    const upd = await updateKnowledgeEntryAction(copied.id, { details: { customer: "US Army AMC", contract: "W91-0001", value: "$4.5M", periodStart: "2021-01", periodEnd: "2025-06" } });
    if (!upd.ok) throw new Error(upd.error);
    const [after] = await db.select({ m: knowledgeEntries.metadata }).from(knowledgeEntries).where(and(eq(knowledgeEntries.id, copied.id), eq(knowledgeEntries.organizationId, org)));
    expect(after.m).toMatchObject({ customer: "US Army AMC", value: "$4.5M", settingsId: "pp_army", source: "settings" });
    expect((await listPastPerformance(org)).find((p) => p.id === copied.id)?.ref).toBe("pp_army");
  });

  it("9b: saving Settings no longer writes the old past-performance list", async () => {
    const org = fx.orgA.organizationId;
    const [orgRow] = await db.select().from(organizations).where(eq(organizations.id, org));
    const profile = rowToOrgProfile(orgRow);
    const res = await saveOrgProfileAction({ ...profile, pastPerformance: [] });
    if (!res.ok) throw new Error(res.error);
    const [after] = await db.select({ pp: organizations.pastPerformance }).from(organizations).where(eq(organizations.id, org));
    expect(after.pp).toEqual([settingsItem]);
  });
});
