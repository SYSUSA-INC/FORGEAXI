/**
 * BL-COMPLIANCE-OPP a2 — the Compliance tab's changes against Postgres,
 * through the server actions with the session mocked: an answer saves
 * and replaces the suggestion, pressing it off clears it, rows are
 * added, reworded and deleted (never a standing row), a comment is
 * kept, every change is audited, and a caller in another company
 * changes nothing.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, like } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, opportunityComplianceMatrices } from "@/db/schema";
import type { ComplianceItem } from "@/lib/compliance-matrix-types";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const session = { id: "", email: "pm@compliance-tab.test", organizationId: "" };
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => ({ id: session.id, email: session.email }),
  requireCurrentOrg: async () => ({ organizationId: session.organizationId }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import {
  addComplianceItemAction,
  answerComplianceItemAction,
  clearComplianceAnswerAction,
  dismissComplianceSuggestionAction,
  removeComplianceItemAction,
  saveComplianceRowCommentAction,
  updateComplianceItemAction,
} from "@/app/(app)/opportunities/[id]/compliance-matrix-actions";
import { loadStepSignals } from "@/lib/opportunity-steps-store";

const items: ComplianceItem[] = [
  { id: "cs2", text: "SAM.gov registration active", kind: "eligibility", refs: [], quote: "", origin: "standing" },
  { id: "l1", text: "Volume I: 30 pages", kind: "volume", refs: [], quote: "Volume I shall not exceed 30 pages.", origin: "section_l" },
  { id: "c1", text: "Signed SF 1449 included", kind: "form", refs: ["L.4"], quote: "Offerors shall submit a signed SF 1449.", origin: "ai" },
];

describe("BL-COMPLIANCE-OPP a2 — the Compliance tab", () => {
  let fx: TwoTenantFixture;
  let opportunityId = "";
  const where = () => and(eq(opportunityComplianceMatrices.opportunityId, opportunityId), eq(opportunityComplianceMatrices.organizationId, fx.orgA.organizationId));
  const matrix = async () => (await db.select().from(opportunityComplianceMatrices).where(where()))[0]!;
  const audits = async () =>
    (await db.select({ action: auditLogs.action, metadata: auditLogs.metadata }).from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), like(auditLogs.action, "opportunity.compliance_matrix.%")))).map((a) => a.action.split(".").pop()).sort();

  beforeEach(async () => {
    fx = await createTwoTenants("compliance-tab");
    opportunityId = fx.orgA.opportunityId;
    session.id = fx.orgA.userId;
    session.organizationId = fx.orgA.organizationId;
    await db.insert(opportunityComplianceMatrices).values({
      organizationId: fx.orgA.organizationId,
      opportunityId,
      items,
      suggestions: { cs2: { value: "can_meet", reason: "Registration is active.", sources: [], suggestedAt: "2026-12-11T00:00:00.000Z" }, l1: { value: "can_meet", reason: "r", sources: [], suggestedAt: "" } },
    });
  });

  it("an answer saves with its note and who gave it, and takes the place of the suggestion; pressing it off clears it", async () => {
    expect(await answerComplianceItemAction({ opportunityId, itemId: "cs2", value: "can_meet", note: " Active through 2027. " })).toEqual({ ok: true });
    expect(await answerComplianceItemAction({ opportunityId, itemId: "c1", value: "cannot_meet" })).toEqual({ ok: true });
    let row = await matrix();
    expect(row.answers.cs2).toMatchObject({ value: "can_meet", note: "Active through 2027.", updatedByUserId: fx.orgA.userId });
    expect(row.answers.c1).toMatchObject({ value: "cannot_meet", note: "" });
    expect(Object.keys(row.suggestions)).toEqual(["l1"]);
    // The step row counts confirmed answers only: a suggestion is not one.
    const [opp] = [{ id: opportunityId, stage: "identified" as const, agency: "", responseDueDate: null, ownerUserId: null }];
    expect((await loadStepSignals(fx.orgA.organizationId, opp!)).compliance).toEqual({ rows: 3, answered: 2 });

    expect(await clearComplianceAnswerAction({ opportunityId, itemId: "c1" })).toEqual({ ok: true });
    expect(await dismissComplianceSuggestionAction({ opportunityId, itemId: "l1" })).toEqual({ ok: true });
    row = await matrix();
    expect(Object.keys(row.answers)).toEqual(["cs2"]);
    expect(row.suggestions).toEqual({});
    expect(await audits()).toEqual(["answer", "answer", "clear_answer", "dismiss_suggestion"]);
  });

  it("refuses an answer that is not on the scale or a row that is not there", async () => {
    expect(await answerComplianceItemAction({ opportunityId, itemId: "c1", value: "met" })).toMatchObject({ ok: false });
    expect(await answerComplianceItemAction({ opportunityId, itemId: "zz", value: "na" })).toMatchObject({ ok: false });
    expect((await matrix()).answers).toEqual({});
  });

  it("adds, rewords and deletes a row with what was recorded on it, and keeps a comment; a standing row stays", async () => {
    expect(await addComplianceItemAction({ opportunityId, text: "Bid bond attached", kind: "document" })).toEqual({ ok: true });
    expect(await addComplianceItemAction({ opportunityId, text: "bid bond attached", kind: "document" })).toMatchObject({ ok: false, error: expect.stringContaining("already") });
    let row = await matrix();
    const added = row.items.find((i) => i.added)!;
    expect(added).toMatchObject({ text: "Bid bond attached", kind: "document", added: true });

    expect(await updateComplianceItemAction({ opportunityId, itemId: "c1", text: "Signed SF 1449 and SF 30 included", kind: "form" })).toEqual({ ok: true });
    expect(await saveComplianceRowCommentAction({ opportunityId, itemId: "c1", comment: "ask contracts" })).toEqual({ ok: true });
    await answerComplianceItemAction({ opportunityId, itemId: "l1", value: "na" });
    expect(await removeComplianceItemAction({ opportunityId, itemId: "l1" })).toEqual({ ok: true });
    expect(await removeComplianceItemAction({ opportunityId, itemId: "cs2" })).toMatchObject({ ok: false, error: expect.stringContaining("standing") });
    expect(await updateComplianceItemAction({ opportunityId, itemId: "cs2", text: "Something else entirely", kind: "form" })).toMatchObject({ ok: false });
    row = await matrix();
    expect(row.items.map((i) => i.id)).toEqual(["cs2", "c1", added.id]);
    expect(row.items[1]!.text).toBe("Signed SF 1449 and SF 30 included");
    expect(row.rowComments).toEqual({ c1: "ask contracts" });
    expect(row.answers).toEqual({});
    expect(Object.keys(row.suggestions)).toEqual(["cs2"]);
    expect(await audits()).toEqual(["add", "answer", "comment", "edit", "remove"]);
  });

  it("a caller in another company changes nothing and is told the matrix is not built", async () => {
    session.id = fx.orgB.userId;
    session.organizationId = fx.orgB.organizationId;
    for (const res of [
      await answerComplianceItemAction({ opportunityId, itemId: "c1", value: "can_meet" }),
      await removeComplianceItemAction({ opportunityId, itemId: "c1" }),
      await addComplianceItemAction({ opportunityId, text: "Planted by another company", kind: "document" }),
      await saveComplianceRowCommentAction({ opportunityId, itemId: "c1", comment: "x" }),
    ]) {
      expect(res).toEqual({ ok: false, error: "Build the compliance matrix first." });
    }
    const row = await matrix();
    expect(row.items).toEqual(items);
    expect(row.answers).toEqual({});
    expect(row.rowComments).toEqual({});
  });
});
