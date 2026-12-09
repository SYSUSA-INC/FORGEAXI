/**
 * BL-STAB-15 part 5b — the knowledge base's long buttons run as
 * background jobs: "Run extraction", "Embed for search" and "Approve all
 * N" on a file; "Reclassify" and both "Embed missing" on the company's
 * knowledge.
 *
 * Two tenants. Asserts: a click queues the job and returns before the
 * work runs; the job runs it for the session's organization and writes
 * the same audit entries as the buttons did; "Approve all" promotes every
 * pending candidate; a file not yet indexed is refused at the click;
 * another tenant's file is not found; and the screens no longer call the
 * old server actions.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLogs,
  backgroundJobs,
  knowledgeArtifactChunks,
  knowledgeArtifacts,
  knowledgeEntries,
  knowledgeExtractionCandidates,
  knowledgeExtractionRuns,
} from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const background: (() => Promise<unknown>)[] = [];
vi.mock("@/lib/background", () => ({
  runInBackground: (_label: string, work: () => Promise<unknown>) => void background.push(work),
  backgroundIsDurable: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const session = vi.hoisted(() => ({ user: { id: "", email: "a@example.test", name: "A", isSuperadmin: false, organizationId: "", role: "admin" } }));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.user,
  requireCurrentOrg: async () => ({ user: session.user, organizationId: session.user.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => session.user,
  getSessionUser: async () => session.user,
}));

const work = vi.hoisted(() => ({ extract: vi.fn(), embed: vi.fn(), entries: vi.fn(), classify: vi.fn(), embedEntry: vi.fn() }));
vi.mock("@/lib/knowledge-extraction", async (orig) => ({
  ...(await orig<typeof import("@/lib/knowledge-extraction")>()),
  runKnowledgeExtraction: (...a: unknown[]) => work.extract(...a),
}));
vi.mock("@/lib/knowledge-artifact-embed", async (orig) => ({
  ...(await orig<typeof import("@/lib/knowledge-artifact-embed")>()),
  embedArtifact: (...a: unknown[]) => work.embed(...a),
}));
vi.mock("@/lib/knowledge-entry-embed", async (orig) => ({
  ...(await orig<typeof import("@/lib/knowledge-entry-embed")>()),
  backfillEntryEmbeddings: (...a: unknown[]) => work.entries(...a),
  embedKnowledgeEntry: (...a: unknown[]) => work.embedEntry(...a),
}));
vi.mock("@/lib/knowledge-classify", async (orig) => ({
  ...(await orig<typeof import("@/lib/knowledge-classify")>()),
  classifyArtifactKind: (...a: unknown[]) => work.classify(...a),
}));

// Loaded here, after the mocks: imported first by the job runner, it would get the real work.
import "@/lib/ai-jobs-knowledge";
import { startApproveAllAction, startArtifactEmbedAction, startKnowledgeExtractionAction } from "@/app/(app)/knowledge-base/import/[id]/actions";
import { startClassificationBackfillAction } from "@/app/(app)/knowledge-base/import/actions";
import { startReembedMissingAction } from "@/app/(app)/knowledge-base/import/embed-actions";
import { startEntryEmbedBackfillAction } from "@/app/(app)/knowledge-base/actions";

async function drain() {
  while (background.length > 0) await background.shift()!();
}

describe("BL-STAB-15 part 5b — the knowledge base in the background", () => {
  let fx: TwoTenantFixture;
  let artifactId: string;
  const jobRow = async (id: string) => (await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id)))[0]!;
  const audits = async (action: string) =>
    db.select({ metadata: auditLogs.metadata }).from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, action)));
  const addArtifact = async (organizationId: string, status: "indexed" | "uploaded" = "indexed") => {
    const [a] = await db
      .insert(knowledgeArtifacts)
      .values({ organizationId, title: "Past performance volume", fileName: "pp.pdf", rawText: "We delivered help desk services.", status })
      .returning({ id: knowledgeArtifacts.id });
    return a!.id;
  };

  beforeEach(async () => {
    fx = await createTwoTenants("ai-bg-knowledge");
    background.length = 0;
    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;
    artifactId = await addArtifact(fx.orgA.organizationId);
    work.extract.mockReset().mockResolvedValue({ ok: true, runId: "00000000-0000-4000-8000-0000000000aa", candidateCount: 4, skippedDuplicates: 1, stubbed: false, provider: "p", model: "m" });
    work.embed.mockReset().mockResolvedValue({ ok: true, chunks: 6, provider: "p", model: "m", stubbed: false });
    work.entries.mockReset().mockResolvedValue({ embedded: 3, skipped: 1 });
    work.classify.mockReset().mockResolvedValue({ ok: true, stubbed: false, kind: "resume", confidence: 0.9, reasoning: "r" });
    work.embedEntry.mockReset().mockResolvedValue({ ok: true });
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("queues Run extraction, returns before it runs, then runs and audits it as a job", async () => {
    const started = await startKnowledgeExtractionAction(artifactId);
    if (!started.ok) throw new Error(started.error);
    expect(started.job).toMatchObject({ kind: "knowledge_extraction", resourceId: artifactId, open: true, mine: true });
    expect(work.extract).not.toHaveBeenCalled();

    const again = await startKnowledgeExtractionAction(artifactId);
    expect(again).toMatchObject({ ok: true, reused: true });

    await drain();
    expect(work.extract).toHaveBeenCalledTimes(1);
    expect(work.extract).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, artifactId, startedByUserId: fx.orgA.userId });
    const row = await jobRow(started.job.id);
    expect(row.status).toBe("done");
    expect(row.result).toMatchObject({ message: "4 candidates ready to review.", href: `/knowledge-base/import/${artifactId}` });
    expect(await audits("knowledge_extraction.run")).toEqual([{ metadata: expect.objectContaining({ artifactId, candidateCount: 4, jobId: started.job.id }) }]);
  });

  it("embeds the file for search as a job", async () => {
    const started = await startArtifactEmbedAction(artifactId);
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect(work.embed).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, artifactId });
    expect((await jobRow(started.job.id)).result).toMatchObject({ message: "6 chunks indexed for search." });
  });

  it("approves every pending candidate in one job, with the bulk audit entry", async () => {
    const [run] = await db.insert(knowledgeExtractionRuns).values({ organizationId: fx.orgA.organizationId, artifactId }).returning({ id: knowledgeExtractionRuns.id });
    await db.insert(knowledgeExtractionCandidates).values(
      ["Help desk", "Network ops"].map((title) => ({
        organizationId: fx.orgA.organizationId,
        runId: run!.id,
        artifactId,
        kind: "capability" as const,
        title,
        body: `${title} for the Navy.`,
      })),
    );
    const started = await startApproveAllAction(artifactId);
    if (!started.ok) throw new Error(started.error);
    await drain();
    const left = await db
      .select({ decision: knowledgeExtractionCandidates.decision })
      .from(knowledgeExtractionCandidates)
      .where(and(eq(knowledgeExtractionCandidates.artifactId, artifactId), eq(knowledgeExtractionCandidates.organizationId, fx.orgA.organizationId)));
    expect(left.map((c) => c.decision)).toEqual(["approved", "approved"]);
    const entries = await db.select({ createdByUserId: knowledgeEntries.createdByUserId }).from(knowledgeEntries).where(eq(knowledgeEntries.organizationId, fx.orgA.organizationId));
    expect(entries).toHaveLength(2);
    expect(entries.every((e) => e.createdByUserId === fx.orgA.userId)).toBe(true);
    expect(await audits("knowledge_extraction.promote")).toHaveLength(2);
    expect(await audits("knowledge_extraction.bulk_promote")).toEqual([{ metadata: { pending: 2, approved: 2 } }]);
    expect((await jobRow(started.job.id)).result).toMatchObject({ message: "2 candidates approved into the knowledge base." });
  });

  it("runs Reclassify and both Embed missing on the company's own knowledge", async () => {
    const other = await db
      .insert(knowledgeArtifacts)
      .values({ organizationId: fx.orgA.organizationId, title: "Misc", fileName: "misc.pdf", rawText: "Resume of the program manager.", status: "indexed", kind: "other" })
      .returning({ id: knowledgeArtifacts.id });
    const r = await startClassificationBackfillAction();
    const e = await startEntryEmbedBackfillAction();
    const m = await startReembedMissingAction();
    if (!r.ok || !e.ok || !m.ok) throw new Error("not started");
    expect([r.job.resourceId, e.job.resourceId, m.job.resourceId]).toEqual([fx.orgA.organizationId, fx.orgA.organizationId, fx.orgA.organizationId]);
    await drain();

    const [classified] = await db.select({ aiSuggestedKind: knowledgeArtifacts.aiSuggestedKind, kind: knowledgeArtifacts.kind }).from(knowledgeArtifacts).where(and(eq(knowledgeArtifacts.id, other[0]!.id), eq(knowledgeArtifacts.organizationId, fx.orgA.organizationId)));
    expect(classified).toEqual({ aiSuggestedKind: "resume", kind: "resume" });
    expect(await audits("knowledge_artifact.classification_backfill")).toHaveLength(1);
    expect(work.entries).toHaveBeenCalledWith(fx.orgA.organizationId);
    expect(await audits("knowledge_entry.backfill_embeddings")).toEqual([{ metadata: expect.objectContaining({ embedded: 3, skipped: 1 }) }]);
    // A's files without chunks are indexed (the real embedder, in stub mode); B's are not touched.
    expect((await jobRow(m.job.id)).result).toMatchObject({ message: expect.stringMatching(/^\d+ files indexed for search\.$/), href: "/knowledge-base/import" });
    const theirChunks = await db.select({ id: knowledgeArtifactChunks.id }).from(knowledgeArtifactChunks).where(eq(knowledgeArtifactChunks.organizationId, fx.orgB.organizationId));
    expect(theirChunks).toHaveLength(0);
    for (const j of [r, e, m]) expect((await jobRow(j.job.id)).status).toBe("done");
  });

  it("refuses a file not indexed yet, and another tenant's file, at the click", async () => {
    const waiting = await addArtifact(fx.orgA.organizationId, "uploaded");
    expect(await startKnowledgeExtractionAction(waiting)).toEqual({ ok: false, error: "The file's text is not ready yet. Try again when it shows Indexed." });
    const theirs = await addArtifact(fx.orgB.organizationId);
    expect(await startArtifactEmbedAction(theirs)).toEqual({ ok: false, error: "File not found." });
    expect(await startApproveAllAction(theirs)).toEqual({ ok: false, error: "File not found." });
    expect(background).toHaveLength(0);
  });

  it("no screen calls the old server actions any more", () => {
    const root = join(__dirname, "../../src/app/(app)/knowledge-base");
    const screens: [string, string[]][] = [
      ["import/[id]/CandidateReviewClient.tsx", ["approveAllPendingForArtifactAction", "embedArtifactAction"]],
      ["import/ClassifyBackfillButton.tsx", ["runKnowledgeClassificationBackfillAction"]],
      ["import/SemanticSearchClient.tsx", ["reembedMissingArtifactsAction"]],
      ["EmbedMissingEntriesButton.tsx", ["backfillKnowledgeEntryEmbeddingsAction"]],
    ];
    for (const [file, names] of screens) {
      const text = readFileSync(join(root, file), "utf8");
      for (const name of names) expect(text, `${file} still calls ${name}`).not.toContain(name);
    }
  });
});
