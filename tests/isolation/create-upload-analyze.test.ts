/**
 * BL-CREATE-UPLOAD part 2 (owner, 2026-12-04) — Create → Start from a
 * document stores an upload without reading it; "Analyze / Add to
 * pipeline" reads it as a background AI job (BL-STAB-15).
 *
 * Two tenants. Asserts: an upload with `read: false` (one file, or a
 * batch's base) is filed as "uploaded" with no job queued and the audit
 * says so; Analyze queues a `solicitation_read` job and returns before
 * it runs; a second click joins it; the run reads the document, links to
 * Create's check form and tells the person in their inbox; another
 * tenant, an amendment and a document already on an opportunity are
 * refused.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, backgroundJobs, fileUploads, notifications, opportunities, solicitations } from "@/db/schema";
import { getStorageProvider } from "@/lib/storage";
import { completeUpload, createUploadIntent } from "@/lib/uploads";
import { createTwoTenants, type TwoTenantFixture, withUploadPlans } from "../helpers/fixtures";

const background: (() => Promise<unknown>)[] = [];
vi.mock("@/lib/background", () => ({
  runInBackground: (_label: string, work: () => Promise<unknown>) => void background.push(work),
  backgroundIsDurable: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const session = vi.hoisted(() => ({ user: { id: "", email: "a@example.test", name: "A", image: null, isSuperadmin: false, organizationId: "", role: "admin" } }));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.user,
  requireCurrentOrg: async () => ({ user: session.user, organizationId: session.user.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => session.user,
  getSessionUser: async () => session.user,
}));

import { createSolicitationFromUploadAction, startSolicitationReadAction } from "@/app/(app)/solicitations/actions";
import { fileSolicitationBatchAction } from "@/app/(app)/solicitations/batch-actions";

const RFP = new TextEncoder().encode(
  [
    "REQUEST FOR PROPOSAL 506818 — ITSM and SPM Migration and Implementation to ServiceNow",
    "Denver Water. Proposals are due 3 December 2026 at 2 p.m. Mountain.",
    "The contractor must migrate the ITSM platform to ServiceNow.",
  ].join("\n"),
);

async function drain() {
  while (background.length > 0) await background.shift()!();
}

describe("BL-CREATE-UPLOAD part 2 — upload first, read on Analyze", () => {
  let fx: TwoTenantFixture;
  let plans: (() => Promise<void>) | null = null;
  const org = () => fx.orgA.organizationId;
  const jobsFor = (resourceId: string) =>
    db.select().from(backgroundJobs).where(and(eq(backgroundJobs.organizationId, org()), eq(backgroundJobs.resourceId, resourceId)));
  const doc = async (id: string) => (await db.select().from(solicitations).where(and(eq(solicitations.organizationId, org()), eq(solicitations.id, id))))[0]!;

  beforeEach(async () => {
    fx = await createTwoTenants("create-upload");
    plans = await withUploadPlans(fx);
    background.length = 0;
    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;
  });
  afterEach(async () => {
    await plans?.();
    await fx.cleanup();
  });

  async function storedUpload(name = "506818_RFP.txt") {
    const actor = { userId: fx.orgA.userId, email: null };
    const intent = await createUploadIntent({ organizationId: org(), actor, purpose: "document", fileName: name, size: RFP.byteLength, origin: "" });
    if (!intent.ok) throw new Error(intent.error);
    const [row] = await db.select().from(fileUploads).where(and(eq(fileUploads.organizationId, org()), eq(fileUploads.id, intent.uploadId)));
    await getStorageProvider().put({ key: row!.storageKey, bytes: RFP, contentType: row!.contentType });
    const done = await completeUpload({ organizationId: org(), actor, uploadId: intent.uploadId });
    if (!done.ok) throw new Error(done.error);
    return intent.uploadId;
  }

  async function uploadedOnly(): Promise<string> {
    const res = await createSolicitationFromUploadAction({ uploadId: await storedUpload(), read: false });
    if (!res.ok) throw new Error(res.error);
    return res.id;
  }

  it("stores an upload without reading it, and says so in the audit", async () => {
    const id = await uploadedOnly();
    expect(await doc(id)).toMatchObject({ parseStatus: "uploaded", title: "506818_RFP", opportunityId: null });
    expect(await jobsFor(id)).toEqual([]);
    expect(background).toHaveLength(0);
    const [audit] = await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, org()), eq(auditLogs.action, "solicitation.upload"), eq(auditLogs.resourceId, id)));
    expect(audit?.metadata).toMatchObject({ readLater: true, fileName: "506818_RFP.txt" });
  });

  it("stores a batch's base without reading it", async () => {
    const res = await fileSolicitationBatchAction({ files: [{ uploadId: await storedUpload("base.txt"), label: "base" }], read: false });
    if (!res.ok) throw new Error(res.error);
    expect((await doc(res.solicitationId)).parseStatus).toBe("uploaded");
    expect(await jobsFor(res.solicitationId)).toEqual([]);
  });

  it("Analyze reads it in the background and links to Create's check form", async () => {
    const id = await uploadedOnly();
    const started = await startSolicitationReadAction(id);
    if (!started.ok) throw new Error(started.error);
    expect(started.job).toMatchObject({ kind: "solicitation_read", open: true, mine: true });
    expect((await doc(id)).parseStatus).toBe("uploaded");
    // A second click while it reads joins it.
    expect(await startSolicitationReadAction(id)).toMatchObject({ ok: true, reused: true, job: { id: started.job.id } });

    await drain();
    expect(await doc(id)).toMatchObject({ parseStatus: "parsed" });
    expect((await doc(id)).rawText).toContain("ServiceNow");
    const [job] = (await jobsFor(id)).filter((j) => j.kind === "solicitation_read");
    expect(job).toMatchObject({ status: "done", requestedByUserId: fx.orgA.userId });
    expect(job!.result).toMatchObject({ href: `/pipeline/identify?tab=create&from=${id}&wait=0` });
    expect(String(job!.result.message)).toMatch(/Move to pipeline/);

    const [note] = await db.select().from(notifications).where(and(eq(notifications.organizationId, org()), eq(notifications.recipientUserId, fx.orgA.userId), eq(notifications.kind, "ai_job_finished")));
    expect(note).toMatchObject({ linkPath: `/pipeline/identify?tab=create&from=${id}&wait=0` });
    expect(note!.subject).toMatch(/^The document read for .+ is ready$/);
    const started_ = await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, org()), eq(auditLogs.action, "ai_job.started"), eq(auditLogs.resourceId, id)));
    expect(started_).toHaveLength(1);
    expect(started_[0]!.metadata).toMatchObject({ kind: "solicitation_read" });
  });

  it("refuses another tenant's document, an amendment and one already on an opportunity", async () => {
    const id = await uploadedOnly();

    session.user.id = fx.orgB.userId;
    session.user.organizationId = fx.orgB.organizationId;
    expect(await startSolicitationReadAction(id)).toEqual({ ok: false, error: "Solicitation not found." });
    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;

    const amendment = await createSolicitationFromUploadAction({ uploadId: await storedUpload("amendment.txt"), parentSolicitationId: id, read: false });
    if (!amendment.ok) throw new Error(amendment.error);
    // An amendment is always read with its solicitation: `read: false` does not apply.
    expect((await jobsFor(amendment.id)).map((j) => j.kind)).toEqual(["solicitation_parse"]);
    expect(await startSolicitationReadAction(amendment.id)).toMatchObject({ ok: false, error: expect.stringMatching(/amendment/) });

    const [opp] = await db.insert(opportunities).values({ organizationId: org(), title: "On the pipeline" }).returning({ id: opportunities.id });
    await db.update(solicitations).set({ opportunityId: opp!.id }).where(and(eq(solicitations.organizationId, org()), eq(solicitations.id, id)));
    expect(await startSolicitationReadAction(id)).toMatchObject({ ok: false, error: expect.stringMatching(/already on an opportunity/) });
    expect((await jobsFor(id)).filter((j) => j.kind === "solicitation_read")).toEqual([]);
  });
});
