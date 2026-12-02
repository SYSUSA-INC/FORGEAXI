/**
 * BL-SCOUT-WHY part 2 — Scout's settings suggestions against Postgres.
 * Five finds set aside for the same agency make a suggestion for that
 * organization only; accepting it puts the agency on the leave-out list
 * (and off the focus agencies) and is audited; declining keeps it quiet
 * and is audited; a key that is not due changes nothing.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, scoutCandidates, scoutProfiles } from "@/db/schema";
import { answerScoutSuggestion, getScoutProfile, listScoutSuggestions, saveScoutProfile } from "@/lib/scout";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const ARMY = "DEPT OF DEFENSE · DEPT OF THE ARMY";

describe("BL-SCOUT-WHY part 2 — suggestions", () => {
  let fx: TwoTenantFixture;

  beforeEach(async () => {
    fx = await createTwoTenants("scout-suggest");
    await db.insert(scoutCandidates).values(
      Array.from({ length: 5 }, (_, i) => ({
        organizationId: fx.orgA.organizationId,
        source: "org_naics" as const,
        status: "dismissed" as const,
        noticeId: `army-${i}`,
        title: `Army notice ${i}`,
        agency: ARMY,
        naicsCode: "541512",
        dismissReason: "agency",
        decidedAt: new Date(Date.UTC(2026, 11, 1, i)),
      })),
    );
    await saveScoutProfile({ organizationId: fx.orgA.organizationId, patch: { focusAgencies: ["Department of the Army", "Department of Energy"] }, actor: { userId: fx.orgA.userId } });
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("suggests for the organization whose finds repeat, and no other", async () => {
    const a = await listScoutSuggestions({ organizationId: fx.orgA.organizationId });
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ key: `agency:${ARMY.toLowerCase()}`, count: 5, button: "Leave this agency out" });
    expect(a[0]!.line).toContain("focus agencies (Department of the Army)");
    expect(a[0]!.finds).toHaveLength(5);
    expect(await listScoutSuggestions({ organizationId: fx.orgB.organizationId })).toEqual([]);
  });

  it("accepting leaves the agency out, takes it off focus, audits it, and the suggestion goes", async () => {
    const [s] = await listScoutSuggestions({ organizationId: fx.orgA.organizationId });
    expect(await answerScoutSuggestion({ organizationId: fx.orgB.organizationId, key: s!.key, accept: true, actor: { userId: fx.orgB.userId } })).toMatchObject({ ok: false });
    expect(await answerScoutSuggestion({ organizationId: fx.orgA.organizationId, key: s!.key, accept: true, actor: { userId: fx.orgA.userId } })).toEqual({ ok: true });
    const p = await getScoutProfile({ organizationId: fx.orgA.organizationId });
    expect(p.excludedAgencies).toEqual([ARMY]);
    expect(p.focusAgencies).toEqual(["Department of Energy"]);
    expect(await listScoutSuggestions({ organizationId: fx.orgA.organizationId })).toEqual([]);
    const [audit] = await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "scout.suggestion.accept")));
    expect(audit!.metadata).toMatchObject({ suggestion: s!.key, count: 5, change: "leave_out_agency" });
  });

  it("declining keeps the settings, audits it, and the suggestion stays quiet", async () => {
    const [s] = await listScoutSuggestions({ organizationId: fx.orgA.organizationId });
    expect(await answerScoutSuggestion({ organizationId: fx.orgA.organizationId, key: s!.key, accept: false, actor: { userId: fx.orgA.userId } })).toEqual({ ok: true });
    const p = await getScoutProfile({ organizationId: fx.orgA.organizationId });
    expect(p.excludedAgencies).toEqual([]);
    expect(p.focusAgencies).toHaveLength(2);
    expect(await listScoutSuggestions({ organizationId: fx.orgA.organizationId })).toEqual([]);
    const [row] = await db.select({ d: scoutProfiles.suggestionsDeclined }).from(scoutProfiles).where(eq(scoutProfiles.organizationId, fx.orgA.organizationId));
    expect(row!.d).toMatchObject([{ key: s!.key, count: 5 }]);
    const audits = await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "scout.suggestion.decline")));
    expect(audits).toHaveLength(1);
  });

  it("a key that is not due changes nothing", async () => {
    expect(await answerScoutSuggestion({ organizationId: fx.orgA.organizationId, key: "naics:999999", accept: true, actor: { userId: fx.orgA.userId } })).toMatchObject({ ok: false });
    expect((await getScoutProfile({ organizationId: fx.orgA.organizationId })).excludedNaics).toEqual([]);
  });
});
