/**
 * BL-STAB-5b — the AI on contracting officer Q&A: a Q&A file the rules
 * can't read is read by the AI, keeping only pairs found in the file;
 * "Suggest changes" writes what the response should change because of
 * each answer, one request per run, refunded when nothing is kept.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, solicitationDocuments, solicitationQa, solicitations } from "@/db/schema";
import { validateQaRead, validateQaSuggest } from "@/lib/qa-ai-logic";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const refunds: string[] = [];
vi.mock("@/lib/subscription-gates", async (orig) => ({
  ...(await orig<typeof import("@/lib/subscription-gates")>()),
  ensureFeature: vi.fn(async () => undefined),
  enforceQuota: vi.fn(async () => undefined),
  refundQuota: vi.fn(async (_org: string, key: string) => {
    refunds.push(key);
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

let answer: { stubbed: boolean; data: unknown } = { stubbed: false, data: null };
const calls: { feature: string; content: string }[] = [];
vi.mock("@/lib/ai", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai")>()),
  completeStructuredForTenant: vi.fn(async (o: { feature: string; messages: { content: string }[] }) => {
    calls.push({ feature: o.feature, content: o.messages[0]!.content });
    return { ...answer, provider: "test", model: "test", viaTool: true };
  }),
}));

import { readQaWithAi, suggestQaChanges } from "@/lib/qa-ai";
import { listSolicitationQa } from "@/lib/solicitation-qa";
import { parseSolicitationDocumentFromBytes } from "@/lib/solicitation-document-parse";

const MIGRATION = readFileSync(join(process.cwd(), "drizzle/0227_qa_suggestions.sql"), "utf8");

describe("BL-STAB-5b — pure checks", () => {
  it("keeps only answered pairs found in the file", () => {
    const text = "Inquiry 1 regarding L.5.2: are resumes required?\nGovernment: only the program manager.\nInquiry 2: is a bond needed?";
    const res = validateQaRead(
      {
        pairs: [
          { question: "Are resumes required?", answer: "Only the program manager." },
          { question: "Is a bond needed?", answer: "" },
          { question: "Is there an incumbent?", answer: "Yes, Acme." },
        ],
      },
      text,
    );
    expect(res.pairs).toEqual([{ ordinal: 1, question: "Are resumes required?", answer: "Only the program manager." }]);
    expect(res.dropped).toBe(1);
  });

  it("keeps suggestions for the numbers asked, once each", () => {
    const m = validateQaSuggest({ suggestions: [{ n: 1, suggestion: " Cut  resumes. " }, { n: 9, suggestion: "x" }, { n: 1, suggestion: "again" }, { n: 2, suggestion: "" }] }, [1, 2]);
    expect([...m]).toEqual([[1, "Cut resumes."], [2, ""]]);
  });
});

describe("BL-STAB-5b — the AI on Q&A", () => {
  let fx: TwoTenantFixture;
  let solId = "";
  const org = () => fx.orgA.organizationId;

  beforeEach(async () => {
    fx = await createTwoTenants("qaai");
    refunds.length = 0;
    calls.length = 0;
    const [s] = await db
      .insert(solicitations)
      .values({
        organizationId: org(),
        title: "Help desk",
        parseStatus: "parsed",
        extractedRequirements: [{ kind: "shall", ref: "L.5.2", text: "Provide resumes for all key personnel." }],
      })
      .returning({ id: solicitations.id });
    solId = s!.id;
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("migration 0227 is idempotent", async () => {
    await db.execute(sql.raw(MIGRATION.replace(/^\s*--.*$/gm, "")));
    await db.execute(sql.raw(MIGRATION.replace(/^\s*--.*$/gm, "")));
  });

  it("reads a layout the rules can't, and marks the pairs read by the AI", async () => {
    const text = "Inquiry 1 regarding L.5.2: are resumes required for all key personnel?\nGovernment: only the program manager and the technical lead.";
    const [doc] = await db
      .insert(solicitationDocuments)
      .values({ organizationId: org(), solicitationId: solId, documentType: "qa", fileName: "QA.txt", fileSize: text.length, storagePath: `org/${org()}/solicitation_document/x/QA.txt`, parseStatus: "parsing" })
      .returning({ id: solicitationDocuments.id });
    answer = { stubbed: false, data: { pairs: [{ question: "Regarding L.5.2: are resumes required for all key personnel?", answer: "Only the program manager and the technical lead." }] } };
    await parseSolicitationDocumentFromBytes(doc!.id, solId, org(), new TextEncoder().encode(text), "QA.txt", "text/plain");
    expect(calls.map((c) => c.feature)).toEqual(["qa_read"]);
    const [row] = await db.select({ parseStatus: solicitationDocuments.parseStatus }).from(solicitationDocuments).where(eq(solicitationDocuments.id, doc!.id));
    expect(row!.parseStatus).toBe("parsed");
    const list = await listSolicitationQa({ organizationId: org(), solicitationId: solId });
    expect(list.map((q) => [q.answer, q.readByAi, q.suggestion, q.affectedRefs])).toEqual([["Only the program manager and the technical lead.", true, null, ["L.5.2"]]]);

    // Nothing found in the file: refunded, and the document says why.
    answer = { stubbed: false, data: { pairs: [{ question: "Invented?", answer: "Yes." }] } };
    const none = await readQaWithAi({ organizationId: org(), fileName: "QA.txt", text });
    expect(none).toEqual({ ok: false, error: "ForgeAXI found no answered questions in this file." });
    expect(refunds).toEqual(["aiRequestsPerMonth"]);
    // A scanned file is not sent at all.
    expect((await readQaWithAi({ organizationId: org(), fileName: "scan.pdf", text: "  " })).ok).toBe(false);
    expect(calls).toHaveLength(2);
  });

  it("a layout the rules read is not sent to the AI", async () => {
    const [doc] = await db
      .insert(solicitationDocuments)
      .values({ organizationId: org(), solicitationId: solId, documentType: "qa", fileName: "QA.csv", fileSize: 10, storagePath: `org/${org()}/solicitation_document/x/QA.csv`, parseStatus: "parsing" })
      .returning({ id: solicitationDocuments.id });
    await parseSolicitationDocumentFromBytes(doc!.id, solId, org(), new TextEncoder().encode("Question,Answer\nIs a bond required?,No.\n"), "QA.csv", "text/csv");
    expect(calls).toHaveLength(0);
    const list = await listSolicitationQa({ organizationId: org(), solicitationId: solId });
    expect(list.map((q) => [q.answer, q.readByAi])).toEqual([["No.", false]]);
  });

  it("Suggest changes writes a suggestion per answer, with its requirement, and audits it", async () => {
    await db.insert(solicitationQa).values([
      { organizationId: org(), solicitationId: solId, source: "manual", sourceRef: "pasted", ordinal: 1, question: "Are resumes required?", answer: "Only the program manager.", affectedRefs: ["L.5.2"], dedupeKey: "a" },
      { organizationId: org(), solicitationId: solId, source: "manual", sourceRef: "pasted", ordinal: 2, question: "Is the site visit mandatory?", answer: "No.", affectedRefs: [], dedupeKey: "b" },
    ]);
    answer = { stubbed: false, data: { suggestions: [{ n: 1, suggestion: "Provide resumes for the program manager only (L.5.2)." }, { n: 2, suggestion: "" }] } };
    const res = await suggestQaChanges({ organizationId: org(), solicitationId: solId, actor: { userId: fx.orgA.userId } });
    expect(res).toEqual({ ok: true, suggested: 1, unchanged: 1, left: 0 });
    expect(calls[0]!.feature).toBe("qa_suggest");
    expect(calls[0]!.content).toContain("L.5.2: Provide resumes for all key personnel.");
    const list = await listSolicitationQa({ organizationId: org(), solicitationId: solId });
    expect(list.map((q) => q.suggestion).sort()).toEqual(["", "Provide resumes for the program manager only (L.5.2)."]);
    const [audit] = await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, org()), eq(auditLogs.action, "solicitation.qa.suggest")));
    expect(audit?.metadata).toMatchObject({ answers: 2, suggested: 1, unchanged: 1 });

    // Run again: nothing left, no AI request.
    expect(await suggestQaChanges({ organizationId: org(), solicitationId: solId, actor: { userId: fx.orgA.userId } })).toEqual({ ok: false, error: "Every answer has a suggestion already." });
    expect(calls).toHaveLength(1);
  });

  it("a stub or unusable answer is refunded; another workspace can't reach the answers", async () => {
    await db.insert(solicitationQa).values({ organizationId: org(), solicitationId: solId, source: "manual", sourceRef: "pasted", ordinal: 1, question: "Q?", answer: "A.", affectedRefs: [], dedupeKey: "c" });
    answer = { stubbed: false, data: { suggestions: [{ n: 7, suggestion: "x" }] } };
    expect((await suggestQaChanges({ organizationId: org(), solicitationId: solId, actor: { userId: null } })).ok).toBe(false);
    expect(refunds).toEqual(["aiRequestsPerMonth"]);
    expect(await suggestQaChanges({ organizationId: fx.orgB.organizationId, solicitationId: solId, actor: { userId: null } })).toEqual({ ok: false, error: "Solicitation not found." });
    expect(calls).toHaveLength(1);
  });
});
