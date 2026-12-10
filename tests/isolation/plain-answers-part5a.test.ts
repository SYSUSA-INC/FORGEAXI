/**
 * BL-STAB-15 part 5a — the rest of design §5's group 2 asks with a plain
 * request (a route handler), not a server action, so the page is not
 * held: the knowledge base's semantic search, Company Search's "Search
 * SAM.gov", AI Engine's retrieval check, Getting started's "Propose a
 * starting setup", the SAM.gov search's "Add N selected to pipeline"
 * and a contact's "Load awards".
 *
 * Asserts: signed out, every route answers 401 and runs nothing; the
 * work runs for the session's organization; the admin-only ones refuse
 * a member; a malformed body is refused with 400 before any work; and
 * the screens no longer call the old server actions.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; organizationId: string },
  admin: false,
}));
function redirectTo(path: string): never {
  throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;replace;${path};307;` });
}
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.current ?? redirectTo("/sign-in"),
  requireCurrentOrg: async () => {
    const u = session.current ?? redirectTo("/sign-in");
    return { user: u, organizationId: u.organizationId, isImpersonating: false };
  },
  requireOrgAdmin: async () => {
    const u = session.current ?? redirectTo("/sign-in");
    return session.admin ? u : redirectTo("/");
  },
  getSessionUser: async () => session.current,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const work = vi.hoisted(() => ({
  embed: vi.fn(),
  samKey: vi.fn(),
  entities: vi.fn(),
  retrieval: vi.fn(),
  propose: vi.fn(),
  history: vi.fn(),
}));
vi.mock("@/lib/embeddings", async (orig) => ({
  ...(await orig<typeof import("@/lib/embeddings")>()),
  embedBatch: (...a: unknown[]) => work.embed(...a),
}));
vi.mock("@/lib/samgov-key", async (orig) => ({
  ...(await orig<typeof import("@/lib/samgov-key")>()),
  resolveSamCredential: (...a: unknown[]) => work.samKey(...a),
}));
vi.mock("@/lib/samgov", async (orig) => ({
  ...(await orig<typeof import("@/lib/samgov")>()),
  searchSamGovEntities: (...a: unknown[]) => work.entities(...a),
}));
vi.mock("@/lib/retrieval-eval", async (orig) => ({
  ...(await orig<typeof import("@/lib/retrieval-eval")>()),
  runRetrievalEval: (...a: unknown[]) => work.retrieval(...a),
}));
vi.mock("@/lib/onboarding", async (orig) => ({
  ...(await orig<typeof import("@/lib/onboarding")>()),
  proposeOnboarding: (...a: unknown[]) => work.propose(...a),
}));
vi.mock("@/lib/crm-history", async (orig) => ({
  ...(await orig<typeof import("@/lib/crm-history")>()),
  agencyProcurementHistory: (...a: unknown[]) => work.history(...a),
}));

import { POST as kbSearch } from "@/app/api/knowledge-base/search/route";
import { POST as companySearch } from "@/app/api/companies/sam-search/route";
import { POST as retrievalCheck } from "@/app/api/settings/retrieval-eval/route";
import { POST as propose } from "@/app/api/onboarding/propose/route";
import { POST as samAdd } from "@/app/api/import/sam/add/route";
import { POST as agencyHistory } from "@/app/api/contacts/agency-history/route";

const post = (url: string, body: unknown) =>
  new NextRequest(`http://localhost${url}`, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });

describe("BL-STAB-15 part 5a — the rest of group 2 are plain requests", () => {
  let fx: TwoTenantFixture;
  const signInAs = (t: "A" | "B", admin = false) => {
    const o = t === "A" ? fx.orgA : fx.orgB;
    session.current = { id: o.userId, email: `${t.toLowerCase()}@example.test`, organizationId: o.organizationId };
    session.admin = admin;
  };

  beforeEach(async () => {
    fx = await createTwoTenants("plain-part5a");
    session.current = null;
    session.admin = false;
    work.embed.mockReset().mockRejectedValue(new Error("No embedding provider."));
    work.samKey.mockReset().mockResolvedValue({ ok: false, failure: { error: "No SAM.gov key." } });
    work.entities.mockReset();
    work.retrieval.mockReset().mockResolvedValue({ ok: true, run: { id: "run-1", caseCount: 3 } });
    work.propose.mockReset().mockResolvedValue({ ok: false, error: "AI is off." });
    work.history.mockReset().mockResolvedValue({ ok: false, disabled: true, error: "Awards intel is in preview." });
  });

  afterEach(async () => {
    session.current = null;
    await fx.cleanup();
  });

  it("answers 401 to a signed-out caller and runs nothing", async () => {
    const responses = await Promise.all([
      kbSearch(post("/api/knowledge-base/search", { query: "past performance" })),
      companySearch(post("/api/companies/sam-search", { name: "Acme" })),
      retrievalCheck(),
      propose(post("/api/onboarding/propose", {})),
      samAdd(post("/api/import/sam/add", { rows: [] })),
      agencyHistory(post("/api/contacts/agency-history", { agency: "Department of the Navy" })),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(await res.json()).toMatchObject({ ok: false });
    }
    for (const fn of Object.values(work)) expect(fn).not.toHaveBeenCalled();
  });

  it("runs each search for the session's organization", async () => {
    signInAs("B");
    const kb = await kbSearch(post("/api/knowledge-base/search", { query: "past performance" }));
    expect(await kb.json()).toEqual({ ok: false, error: "No embedding provider." });
    expect(work.embed).toHaveBeenCalledWith(["past performance"], { organizationId: fx.orgB.organizationId, feature: "embedding_query" });

    const firms = await companySearch(post("/api/companies/sam-search", { name: "Acme" }));
    expect(await firms.json()).toEqual({ ok: false, error: "No SAM.gov key." });
    expect(work.samKey).toHaveBeenCalledWith(fx.orgB.organizationId);
    expect(work.entities).not.toHaveBeenCalled();

    const history = await agencyHistory(post("/api/contacts/agency-history", { agency: "Department of the Navy", force: true }));
    expect(await history.json()).toEqual({ ok: false, disabled: true, error: "Awards intel is in preview." });
    expect(work.history).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: fx.orgB.organizationId, agency: "Department of the Navy", force: true }),
    );

    const add = await samAdd(post("/api/import/sam/add", { rows: [] }));
    expect(await add.json()).toEqual({ ok: false, error: "Pick at least one opportunity to import." });
  });

  it("keeps the retrieval check and the proposal for org admins", async () => {
    signInAs("A");
    expect((await retrievalCheck()).status).toBe(401);
    expect((await propose(post("/api/onboarding/propose", {}))).status).toBe(401);
    expect(work.retrieval).not.toHaveBeenCalled();
    expect(work.propose).not.toHaveBeenCalled();

    signInAs("A", true);
    expect(await (await retrievalCheck()).json()).toEqual({ ok: true, runId: "run-1", caseCount: 3 });
    expect(work.retrieval).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgA.organizationId }));
    const res = await propose(post("/api/onboarding/propose", { sbaDescriptions: ["IT services"] }));
    expect(await res.json()).toEqual({ ok: false, error: "AI is off." });
    expect(work.propose).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgA.organizationId, sbaDescriptions: ["IT services"] }));
  });

  it("refuses a malformed body with 400 before any work", async () => {
    signInAs("A", true);
    const bad = await Promise.all([
      kbSearch(post("/api/knowledge-base/search", { query: 7 })),
      companySearch(post("/api/companies/sam-search", { name: ["Acme"] })),
      propose(post("/api/onboarding/propose", { sbaDescriptions: "IT" })),
      samAdd(post("/api/import/sam/add", { rows: Array.from({ length: 101 }, () => ({})) })),
      agencyHistory(post("/api/contacts/agency-history", { force: true })),
    ]);
    for (const res of bad) expect(res.status).toBe(400);
    for (const fn of Object.values(work)) expect(fn).not.toHaveBeenCalled();
  });

  it("no screen calls the old server actions any more", () => {
    const root = join(__dirname, "../../src/app/(app)");
    const screens: [string, string[]][] = [
      ["knowledge-base/import/SemanticSearchClient.tsx", ["semanticSearchAction"]],
      ["companies/search/SearchClient.tsx", ["searchSamGovCompaniesAction"]],
      ["settings/ai-engine/RetrievalEvalPanel.tsx", ["runRetrievalEvalAction"]],
      ["GettingStartedClient.tsx", ["proposeOnboardingAction"]],
      ["opportunities/import/ImportClient.tsx", ["importSamGovOpportunitiesAction"]],
      ["contacts/AgencyHistoryPanel.tsx", ["agencyHistoryAction"]],
    ];
    for (const [file, names] of screens) {
      const text = readFileSync(join(root, file), "utf8");
      for (const name of names) expect(text, `${file} still calls ${name}`).not.toContain(name);
    }
  });
});
