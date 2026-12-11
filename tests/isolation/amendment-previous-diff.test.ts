/**
 * BL-STAB-4b — each amendment is compared with the one issued before it
 * (by number, then date), the first with the base solicitation; the
 * page offers the base and every earlier amendment to compare with.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { solicitations } from "@/db/schema";
import { amendmentSequence, orderAmendments, previousAmendment } from "@/lib/amendment-order";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const sessionUserStub = {
  id: "PLACEHOLDER",
  email: "capture@amend-prev.test",
  name: "Capture Lead",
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

import { getAmendmentDiffAction, listAmendmentsAction } from "@/app/(app)/solicitations/actions";

const row = (id: string, amendmentNumber: string, created: string, posted: string | null = null) => ({
  id,
  amendmentNumber,
  postedDate: posted ? new Date(posted) : null,
  createdAt: new Date(created),
});

describe("BL-STAB-4b — the order amendments were issued in", () => {
  it("reads the number whatever its prefix", () => {
    expect(amendmentSequence("0003")).toBe(3);
    expect(amendmentSequence("P00002")).toBe(2);
    expect(amendmentSequence("A-1")).toBe(1);
    expect(amendmentSequence("")).toBeNull();
  });

  it("orders by number, then posted date, then upload time; unnumbered last", () => {
    const rows = [
      row("three", "0003", "2026-01-01"),
      row("none", "", "2025-01-01"),
      row("one", "1", "2026-03-01"),
      row("two", "P00002", "2026-02-01"),
    ];
    expect(orderAmendments(rows).map((r) => r.id)).toEqual(["one", "two", "three", "none"]);
    const sameNumber = [row("later", "2", "2026-01-01", "2026-05-02"), row("earlier", "2", "2026-02-01", "2026-05-01")];
    expect(orderAmendments(sameNumber).map((r) => r.id)).toEqual(["earlier", "later"]);
    expect(previousAmendment(rows, "three")?.id).toBe("two");
    expect(previousAmendment(rows, "one")).toBeNull();
  });
});

describe("BL-STAB-4b — the comparison", () => {
  let fx: TwoTenantFixture;
  let baseId = "";
  const ids: Record<string, string> = {};

  const insert = async (values: Partial<typeof solicitations.$inferInsert>) => {
    const [r] = await db
      .insert(solicitations)
      .values({ organizationId: fx.orgA.organizationId, parseStatus: "parsed", ...values })
      .returning({ id: solicitations.id });
    return r!.id;
  };

  beforeEach(async () => {
    fx = await createTwoTenants("amendprev");
    sessionUserStub.id = fx.orgA.userId;
    sessionUserStub.organizationId = fx.orgA.organizationId;
    baseId = await insert({
      title: "Base RFP",
      extractedRequirements: [{ kind: "shall", ref: "L.1", text: "Submit three volumes." }],
    });
    // Uploaded out of order: 0002 first.
    ids.two = await insert({
      title: "Amendment 0002",
      parentSolicitationId: baseId,
      amendmentNumber: "0002",
      extractedRequirements: [
        { kind: "shall", ref: "L.1", text: "Submit three volumes." },
        { kind: "shall", ref: "L.2", text: "The Technical Volume shall not exceed 25 pages." },
        { kind: "shall", ref: "L.3", text: "Include a staffing plan." },
      ],
    });
    ids.one = await insert({
      title: "Amendment 0001",
      parentSolicitationId: baseId,
      amendmentNumber: "0001",
      extractedRequirements: [
        { kind: "shall", ref: "L.1", text: "Submit three volumes." },
        { kind: "shall", ref: "L.2", text: "The Technical Volume shall not exceed 25 pages." },
      ],
    });
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("lists amendments in issue order", async () => {
    const list = await listAmendmentsAction(baseId);
    expect(list.map((a) => a.amendmentNumber)).toEqual(["0001", "0002"]);
  });

  it("compares an amendment with the one before it, and offers the base", async () => {
    const res = await getAmendmentDiffAction(ids.two!);
    if (!res.ok) throw new Error(res.error);
    expect(res.base).toEqual({ id: ids.one, label: "Amendment 0001" });
    // Only the staffing plan is new since 0001.
    expect(res.diff.summary.requirementsAdded).toBe(1);
    expect(res.compareOptions.map((o) => [o.id, o.kind])).toEqual([
      [ids.one, "previous"],
      [baseId, "base"],
    ]);
    expect(res.note).toBeNull();

    const vsBase = await getAmendmentDiffAction(ids.two!, baseId);
    if (!vsBase.ok) throw new Error(vsBase.error);
    expect(vsBase.base.label).toBe("Base solicitation");
    expect(vsBase.diff.summary.requirementsAdded).toBe(2);
  });

  it("compares the first amendment with the base", async () => {
    const res = await getAmendmentDiffAction(ids.one!);
    if (!res.ok) throw new Error(res.error);
    expect(res.base.id).toBe(baseId);
    expect(res.compareOptions.map((o) => o.kind)).toEqual(["base"]);
  });

  it("falls back to the base when the one before could not be read, and waits while it is reading", async () => {
    const { eq } = await import("drizzle-orm");
    await db.update(solicitations).set({ parseStatus: "failed" }).where(eq(solicitations.id, ids.one!));
    const res = await getAmendmentDiffAction(ids.two!);
    if (!res.ok) throw new Error(res.error);
    expect(res.base.id).toBe(baseId);
    expect(res.note).toBe("Amendment 0001 could not be read, so this compares with the base solicitation.");

    await db.update(solicitations).set({ parseStatus: "parsing" }).where(eq(solicitations.id, ids.one!));
    const waiting = await getAmendmentDiffAction(ids.two!);
    expect(waiting.ok).toBe(false);
    if (!waiting.ok) expect(waiting.error).toContain("Amendment 0001, the amendment before this one");
  });

  it("another workspace sees nothing", async () => {
    sessionUserStub.id = fx.orgB.userId;
    sessionUserStub.organizationId = fx.orgB.organizationId;
    expect(await getAmendmentDiffAction(ids.two!)).toEqual({ ok: false, error: "Amendment not found." });
    expect(await listAmendmentsAction(baseId)).toEqual([]);
  });
});
