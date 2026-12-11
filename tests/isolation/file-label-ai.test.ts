/**
 * BL-STAB-3c — the AI check of an unsure file label on New Solicitation:
 * only an unsure label is sent, the answer is kept only when it rests on
 * the file, nothing is charged against the monthly AI requests, a
 * person's cap neither counts nor refuses it, and another organization's
 * upload is refused. Postgres; memory storage stands in for R2.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiCallLogs, fileUploads } from "@/db/schema";
import { getStorageProvider } from "@/lib/storage";
import { completeUpload, createUploadIntent } from "@/lib/uploads";
import { createTwoTenants, type TwoTenantFixture, withUploadPlans } from "../helpers/fixtures";

const charged: string[] = [];
let planHasAi = true;
vi.mock("@/lib/subscription-gates", async (orig) => {
  const real = await orig<typeof import("@/lib/subscription-gates")>();
  return {
    ...real,
    ensureFeature: vi.fn(async () => {
      if (!planHasAi) throw new real.FeatureGateError("aiAutoDraft", "Starter");
    }),
    enforceQuota: vi.fn(async (_org: string, key: string) => {
      charged.push(key);
    }),
  };
});

let answer: { stubbed: boolean; data: unknown } = { stubbed: false, data: null };
const calls: { feature: string; content: string }[] = [];
vi.mock("@/lib/ai", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai")>()),
  completeStructuredForTenant: vi.fn(async (o: { feature: string; messages: { content: string }[] }) => {
    calls.push({ feature: o.feature, content: o.messages[0]!.content });
    return { ...answer, provider: "test", model: "test", viaTool: true };
  }),
}));

import { checkFileLabelWithAi } from "@/lib/file-label-ai";
import { countMonthRequests } from "@/lib/ai-telemetry";

const enc = (lines: string[]) => new TextEncoder().encode(lines.join("\n"));
const PWS = enc(["ATTACHMENT 3", "Help desk staffing and hours", "1. Scope. The contractor shall operate the help desk from 7 a.m. to 7 p.m."]);
const SF30 = enc(["AMENDMENT OF SOLICITATION/MODIFICATION OF CONTRACT", "2. AMENDMENT/MODIFICATION NO. 0002", "The above numbered solicitation is amended as set forth in Item 14."]);

describe("BL-STAB-3c — the AI check of an unsure file label (runtime)", () => {
  let fx: TwoTenantFixture;
  let plans: (() => Promise<void>) | null = null;

  beforeEach(async () => {
    fx = await createTwoTenants("label-ai");
    plans = await withUploadPlans(fx);
    answer = { stubbed: false, data: null };
    calls.length = 0;
    charged.length = 0;
    planHasAi = true;
  });
  afterEach(async () => {
    await plans?.();
    await fx.cleanup();
  });

  async function storedUpload(name: string, bytes: Uint8Array, org = fx.orgA) {
    const actor = { userId: org.userId, email: null };
    const intent = await createUploadIntent({ organizationId: org.organizationId, actor, purpose: "document", fileName: name, size: bytes.byteLength, origin: "" });
    if (!intent.ok) throw new Error(intent.error);
    const [row] = await db.select().from(fileUploads).where(and(eq(fileUploads.organizationId, org.organizationId), eq(fileUploads.id, intent.uploadId)));
    await getStorageProvider().put({ key: row!.storageKey, bytes, contentType: row!.contentType });
    const done = await completeUpload({ organizationId: org.organizationId, actor, uploadId: intent.uploadId });
    if (!done.ok) throw new Error(done.error);
    return intent.uploadId;
  }
  const check = (uploadId: string, org = fx.orgA) => checkFileLabelWithAi({ organizationId: org.organizationId, userId: org.userId, uploadId });

  it("an unsure label is sent once, and the AI's label is kept with the line it quoted; nothing is charged", async () => {
    const uploadId = await storedUpload("Attachment 3.txt", PWS);
    answer = { stubbed: false, data: { label: "pws", confidence: 0.9, quote: "Help desk staffing and hours", amendmentNumber: "" } };
    const res = await check(uploadId);
    expect(res).toMatchObject({ ok: true, checked: true, file: { uploadId, fileName: "Attachment 3.txt", label: "pws", basis: "ai", weak: false, note: "" } });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.feature).toBe("file_label_check");
    expect(calls[0]!.content).toContain("Help desk staffing and hours");
    expect(charged).toEqual([]);
  });

  it("a sure label is returned as the rules read it, without an AI request", async () => {
    const uploadId = await storedUpload("Amendment 0002.txt", SF30);
    const res = await check(uploadId);
    expect(res).toMatchObject({ ok: true, checked: false, file: { label: "amendment", basis: "rules", amendmentNumber: "0002" } });
    expect(calls).toHaveLength(0);
  });

  it("an answer that does not rest on the file leaves the rule-based label, and a plan without AI says so quietly", async () => {
    const uploadId = await storedUpload("Attachment 3.txt", PWS);
    answer = { stubbed: false, data: { label: "sow", confidence: 0.9, quote: "STATEMENT OF WORK", amendmentNumber: "" } };
    expect(await check(uploadId)).toEqual({ ok: false, error: "The AI check did not settle it: the rule-based label stands." });

    planHasAi = false;
    calls.length = 0;
    expect(await check(uploadId)).toMatchObject({ ok: false, off: true });
    expect(calls).toHaveLength(0);
  });

  it("another organization's upload is refused before anything is read or sent", async () => {
    const uploadId = await storedUpload("Attachment 3.txt", PWS);
    const res = await check(uploadId, fx.orgB);
    expect(res.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("the check does not count toward a person's monthly AI requests", async () => {
    const organizationId = fx.orgA.organizationId;
    const userId = fx.orgA.userId;
    await db.insert(aiCallLogs).values([
      { organizationId, userId, feature: "file_label_check", status: "ok" },
      { organizationId, userId, feature: "file_label_check", status: "ok" },
      { organizationId, userId, feature: "section_chat", status: "ok" },
    ]);
    expect(await countMonthRequests({ organizationId, userId, feature: "file_label_check" })).toEqual({ person: 1, feature: 2 });
  });
});
