/**
 * BL-STAB-8c part 1 — the Security page's phone actions: each acts on
 * the signed-in person only, and the audit rows carry the number
 * masked, never whole, and never the code.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requestPhoneCode: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({ ok: true, pendingPhone: "+12025550143" })),
  confirmPhoneCode: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({ ok: true, phone: "+12025550143", replaced: "+442079460958" })),
  removePhone: vi.fn(async (..._a: unknown[]): Promise<string | null> => "+12025550143"),
  cancelPhoneCode: vi.fn(async (..._a: unknown[]) => undefined),
  recordAudit: vi.fn(async (..._a: unknown[]) => undefined),
}));
const sessionUserStub = { id: "user-1", email: "pm@phone.test", name: "PM", image: null as null, isSuperadmin: false as const, organizationId: "org-1", role: "admin" as const };

vi.mock("@/auth", () => ({ unstable_update: async () => undefined }));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => sessionUserStub,
  requireAuthOrPending: async () => sessionUserStub,
  getSessionUser: async () => sessionUserStub,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/phone-store", () => ({ requestPhoneCode: mocks.requestPhoneCode, confirmPhoneCode: mocks.confirmPhoneCode, removePhone: mocks.removePhone, cancelPhoneCode: mocks.cancelPhoneCode }));
vi.mock("@/lib/audit-log", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("@/lib/passkeys", () => ({ beginPasskeyRegistration: vi.fn(), finishPasskeyRegistration: vi.fn() }));

import { confirmPhoneCodeAction, removePhoneAction, requestPhoneCodeAction } from "@/app/(app)/settings/security/actions";

const audited = () => mocks.recordAudit.mock.calls.map((c) => c[0] as { action: string; resourceId: string; organizationId: string; metadata: Record<string, unknown> });

describe("BL-STAB-8c — the phone actions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends, verifies and removes for the signed-in person, auditing the number masked", async () => {
    expect(await requestPhoneCodeAction({ phone: "(202) 555-0143" })).toEqual({ ok: true, pendingPhone: "+1 ••• ••• 0143" });
    expect(mocks.requestPhoneCode).toHaveBeenCalledWith({ userId: "user-1", phone: "(202) 555-0143" });
    expect(await confirmPhoneCodeAction({ code: "123456" })).toEqual({ ok: true });
    expect(mocks.confirmPhoneCode).toHaveBeenCalledWith({ userId: "user-1", code: "123456" });
    expect(await removePhoneAction()).toEqual({ ok: true });

    const rows = audited();
    expect(rows.map((r) => r.action)).toEqual(["user.phone.code_sent", "user.phone.verified", "user.phone.removed"]);
    expect(rows.every((r) => r.resourceId === "user-1" && r.organizationId === "org-1")).toBe(true);
    const text = JSON.stringify(rows);
    expect(text).not.toContain("2025550143");
    expect(text).not.toContain("123456");
    expect(rows[1]!.metadata).toEqual({ phone: "+1 ••• ••• 0143", replaced: "+44 ••• ••• 0958" });
  });

  it("audits nothing when the store refuses", async () => {
    mocks.requestPhoneCode.mockResolvedValueOnce({ ok: false, error: "Text messages are not switched on yet." });
    mocks.confirmPhoneCode.mockResolvedValueOnce({ ok: false, error: "That code is not right." });
    mocks.removePhone.mockResolvedValueOnce(null);
    expect((await requestPhoneCodeAction({ phone: "x" })).ok).toBe(false);
    expect((await confirmPhoneCodeAction({ code: "000000" })).ok).toBe(false);
    await removePhoneAction();
    expect(mocks.recordAudit).not.toHaveBeenCalled();
  });
});
