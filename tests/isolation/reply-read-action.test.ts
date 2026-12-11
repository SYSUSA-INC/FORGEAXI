/**
 * Decision 3 (owner, 2026-12-11) — unread replies per person. Opening a
 * reply on the Deliver tab marks it opened for the person who opened it,
 * in their own tenant, and records the read; a reply that is not found
 * marks nothing.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  readReplyText: vi.fn(async (..._args: unknown[]): Promise<{ text: string; truncated: boolean; from: string } | null> => null),
  markReplyOpened: vi.fn(async (..._args: unknown[]) => undefined),
  recordRead: vi.fn(async (..._args: unknown[]) => undefined),
}));
const sessionUserStub = { id: "user-1", email: "pm@reply-read.test", name: "PM", image: null as null, isSuperadmin: false as const, organizationId: "org-1", role: "admin" as const };

vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => sessionUserStub,
  requireCurrentOrg: async () => ({ user: sessionUserStub, organizationId: "org-1", isImpersonating: false }),
  requireOrgAdmin: async () => sessionUserStub,
  getSessionUser: async () => sessionUserStub,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/correspondence", async (original) => ({
  ...(await original<typeof import("@/lib/correspondence")>()),
  readReplyText: mocks.readReplyText,
  markReplyOpened: mocks.markReplyOpened,
}));
vi.mock("@/lib/audit-log", async (original) => ({ ...(await original<typeof import("@/lib/audit-log")>()), recordRead: mocks.recordRead }));

import { readReplyAction } from "@/app/(app)/opportunities/[id]/deliver/actions";

describe("Decision 3 — Open marks a reply read for that person", () => {
  beforeEach(() => vi.clearAllMocks());

  it("marks the opened reply for the person and tenant, and audits the read", async () => {
    mocks.readReplyText.mockResolvedValueOnce({ text: "We received your proposal.", truncated: false, from: "co@agency.gov" });
    const res = await readReplyAction({ opportunityId: "opp-1", emailId: "email-1" });
    expect(res).toEqual({ ok: true, text: "We received your proposal.", truncated: false });
    expect(mocks.readReplyText).toHaveBeenCalledWith({ organizationId: "org-1", opportunityId: "opp-1", emailId: "email-1" });
    expect(mocks.markReplyOpened).toHaveBeenCalledWith({ organizationId: "org-1", emailId: "email-1", userId: "user-1" });
    expect(mocks.recordRead).toHaveBeenCalledWith(expect.objectContaining({ action: "opportunity.correspondence.read", resourceId: "opp-1" }));
  });

  it("marks nothing when the reply is not found in the tenant", async () => {
    const res = await readReplyAction({ opportunityId: "opp-1", emailId: "someone-elses" });
    expect(res.ok).toBe(false);
    expect(mocks.markReplyOpened).not.toHaveBeenCalled();
    expect(mocks.recordRead).not.toHaveBeenCalled();
  });
});
