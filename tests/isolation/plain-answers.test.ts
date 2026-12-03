/**
 * BL-STAB-15 part 2c — the buttons whose answer is shown in place ask
 * for it with a plain request (a route handler), not a server action,
 * so the page is not held while they run.
 *
 * Asserts: signed out, every route answers 401 and runs nothing; the
 * organization is the session's, never the caller's; another tenant
 * cannot read A's auto-draft progress; a malformed body is refused with
 * 400 before any work; a crash in the work becomes `{ ok: false }`; and
 * none of the screens calls the old server actions any more.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const session = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; organizationId: string },
}));
function redirectToSignIn(): never {
  throw Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/sign-in;307;" });
}
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.current ?? redirectToSignIn(),
  requireCurrentOrg: async () => {
    const u = session.current ?? redirectToSignIn();
    return { user: u, organizationId: u.organizationId, isImpersonating: false };
  },
  getSessionUser: async () => session.current,
}));
vi.mock("@/lib/background", () => ({ runInBackground: () => undefined, backgroundIsDurable: () => false }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const work = vi.hoisted(() => ({
  rank: vi.fn(),
  search: vi.fn(),
  graphics: vi.fn(),
  answer: vi.fn(),
  palette: vi.fn(),
  rate: vi.fn(),
  automap: vi.fn(),
}));
vi.mock("@/lib/partner-rank", () => ({ rankPartners: (...a: unknown[]) => work.rank(...a) }));
vi.mock("@/lib/partner-search", () => ({ searchPartners: (...a: unknown[]) => work.search(...a), addPartnerFromSearch: vi.fn() }));
vi.mock("@/lib/graphics", () => ({ suggestSectionGraphics: (...a: unknown[]) => work.graphics(...a) }));
vi.mock("@/lib/brain-answer", () => ({ answerFromBrain: (...a: unknown[]) => work.answer(...a) }));
vi.mock("@/lib/palette-search", () => ({ searchWorkspace: (...a: unknown[]) => work.palette(...a) }));
vi.mock("@/lib/partner-rate", () => ({ ratePartners: (...a: unknown[]) => work.rate(...a) }));
vi.mock("@/lib/compliance-automap", async (orig) => ({
  ...(await orig<typeof import("@/lib/compliance-automap")>()),
  computeComplianceAutoMap: (...a: unknown[]) => work.automap(...a),
}));
vi.mock("@/lib/subscription-gates", async (orig) => ({
  ...(await orig<typeof import("@/lib/subscription-gates")>()),
  ensureFeature: async () => undefined,
  enforceQuota: async () => undefined,
  refundQuota: async () => undefined,
}));

import { POST as partnerSearch } from "@/app/api/opportunities/[id]/partner-search/route";
import { GET as paletteSearch, POST as askBrain } from "@/app/api/palette/route";
import { POST as sectionAssist } from "@/app/api/sections/[id]/assist/route";
import { GET as autoDraftProgress } from "@/app/api/proposals/[id]/auto-draft/route";
import { POST as partnerRate } from "@/app/api/opportunities/[id]/partner-rate/route";
import { POST as lossNarrative } from "@/app/api/intelligence/loss-narrative/route";
import { POST as complianceAutoMap } from "@/app/api/proposals/[id]/compliance-automap/route";

const post = (url: string, body: unknown) =>
  new NextRequest(`http://localhost${url}`, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
const get = (url: string) => new NextRequest(`http://localhost${url}`);
const SECTION = "00000000-0000-4000-8000-000000000001";

describe("BL-STAB-15 part 2c — answers shown in place are plain requests", () => {
  let fx: TwoTenantFixture;
  const signInAs = (t: "A" | "B") => {
    const o = t === "A" ? fx.orgA : fx.orgB;
    session.current = { id: o.userId, email: `${t.toLowerCase()}@example.test`, organizationId: o.organizationId };
  };

  beforeEach(async () => {
    fx = await createTwoTenants("plain-answers");
    session.current = null;
    work.rank.mockReset().mockResolvedValue({ ok: true, hits: [], notes: [], criteria: {}, ranked: [], dropped: 0 });
    work.search.mockReset().mockResolvedValue({ ok: true, hits: [], notes: [], criteria: {} });
    work.graphics.mockReset().mockResolvedValue({ ok: true, suggestions: [], stubbed: true, fallback: false });
    work.answer.mockReset().mockResolvedValue({ ok: true, view: { answer: "x", sources: [] } });
    work.palette.mockReset().mockResolvedValue([]);
    work.rate.mockReset().mockResolvedValue({ ok: true, rated: [], gaps: 0, dropped: 0 });
    work.automap.mockReset().mockResolvedValue({ ok: true, suggestions: [], unchanged: 2, totalItems: 2, stubbed: true, model: "stub" });
  });

  afterEach(async () => {
    session.current = null;
    await fx.cleanup();
  });

  it("answers 401 to a signed-out caller and runs nothing", async () => {
    const responses = await Promise.all([
      partnerSearch(post(`/api/opportunities/${fx.orgA.opportunityId}/partner-search`, { rank: true }), { params: { id: fx.orgA.opportunityId } }),
      paletteSearch(get("/api/palette?q=navy")),
      askBrain(post("/api/palette", { question: "What is our past performance?" })),
      sectionAssist(post(`/api/sections/${SECTION}/assist`, { tool: "graphics" }), { params: { id: SECTION } }),
      autoDraftProgress(get(`/api/proposals/${fx.orgA.proposalId}/auto-draft`), { params: { id: fx.orgA.proposalId } }),
      partnerRate(post(`/api/opportunities/${fx.orgA.opportunityId}/partner-rate`, {}), { params: { id: fx.orgA.opportunityId } }),
      lossNarrative(),
      complianceAutoMap(post(`/api/proposals/${fx.orgA.proposalId}/compliance-automap`, {}), { params: { id: fx.orgA.proposalId } }),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(await res.json()).toMatchObject({ ok: false });
    }
    for (const fn of Object.values(work)) expect(fn).not.toHaveBeenCalled();
  });

  it("runs the partner rank and search for the session's organization, with the path's opportunity", async () => {
    signInAs("B");
    const id = fx.orgA.opportunityId;
    const ranked = await partnerSearch(post(`/api/opportunities/${id}/partner-search`, { rank: true, state: "va", years: 5, widen: true }), { params: { id } });
    expect(await ranked.json()).toMatchObject({ ok: true });
    expect(work.rank).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgB.organizationId, opportunityId: id, state: "VA", years: 5, widen: true }));
    await partnerSearch(post(`/api/opportunities/${id}/partner-search`, { rank: false, organizationId: fx.orgA.organizationId }), { params: { id } });
    expect(work.search).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgB.organizationId }));
    // The action's own check still answers in its words.
    const bad = await partnerSearch(post(`/api/opportunities/${id}/partner-search`, { rank: true, state: "Virginia" }), { params: { id } });
    expect(await bad.json()).toEqual({ ok: false, error: "Use a two-letter state code, e.g. VA." });
    // Rate the N partners (owner, 2026-12-03: "Free the page").
    const rated = await partnerRate(post(`/api/opportunities/${id}/partner-rate`, { organizationId: fx.orgA.organizationId }), { params: { id } });
    expect(await rated.json()).toMatchObject({ ok: true });
    expect(work.rate).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgB.organizationId, opportunityId: id }));
  });

  it("auto-maps the compliance matrix for the session's organization only (BL-STAB-15 part 3d)", async () => {
    signInAs("A");
    const id = fx.orgA.proposalId;
    const own = await complianceAutoMap(post(`/api/proposals/${id}/compliance-automap`, { organizationId: fx.orgB.organizationId }), { params: { id } });
    expect(await own.json()).toEqual({ ok: true, suggestions: [], unchanged: 2, stubbed: true, model: "stub" });
    expect(work.automap).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, proposalId: id });
    signInAs("B");
    const other = await complianceAutoMap(post(`/api/proposals/${id}/compliance-automap`, {}), { params: { id } });
    expect(await other.json()).toEqual({ ok: false, error: "Proposal not found." });
    expect(work.automap).toHaveBeenCalledTimes(1);
  });

  it("asks the Brain and searches the palette as the session's organization", async () => {
    signInAs("A");
    const asked = await askBrain(post("/api/palette", { question: "What is our past performance?" }));
    expect(await asked.json()).toMatchObject({ ok: true, view: { answer: "x" } });
    expect(work.answer).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgA.organizationId, question: "What is our past performance?" }));
    const found = await paletteSearch(get("/api/palette?q=navy%20logistics"));
    expect(await found.json()).toEqual({ ok: true, results: [] });
    expect(work.palette).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgA.organizationId, query: "navy logistics" }));
  });

  it("refuses a malformed body with 400 before any work", async () => {
    signInAs("A");
    const res = await sectionAssist(post(`/api/sections/${SECTION}/assist`, { tool: "delete-everything" }), { params: { id: SECTION } });
    expect(res.status).toBe(400);
    const partner = await partnerSearch(post(`/api/opportunities/${fx.orgA.opportunityId}/partner-search`, { state: "VA" }), { params: { id: fx.orgA.opportunityId } });
    expect(partner.status).toBe(400);
    expect(work.graphics).not.toHaveBeenCalled();
    expect(work.search).not.toHaveBeenCalled();
  });

  it("does not let another tenant read A's section or auto-draft progress", async () => {
    signInAs("A");
    const own = await autoDraftProgress(get(`/api/proposals/${fx.orgA.proposalId}/auto-draft`), { params: { id: fx.orgA.proposalId } });
    expect(await own.json()).toMatchObject({ ok: true, progress: expect.any(Object) });
    signInAs("B");
    const other = await autoDraftProgress(get(`/api/proposals/${fx.orgA.proposalId}/auto-draft`), { params: { id: fx.orgA.proposalId } });
    expect(await other.json()).toEqual({ ok: false, error: "Proposal not found." });
    const brain = await sectionAssist(post(`/api/sections/${SECTION}/assist`, { tool: "brain", query: "past performance" }), { params: { id: SECTION } });
    expect(await brain.json()).toEqual({ ok: false, error: "Section not found." });
  });

  it("turns a crash in the work into { ok: false } with a 500", async () => {
    signInAs("A");
    work.graphics.mockRejectedValueOnce(new Error("boom"));
    const res = await sectionAssist(post(`/api/sections/${SECTION}/assist`, { tool: "graphics", currentBodyPlain: "Text" }), { params: { id: SECTION } });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false, error: "That did not finish. Try again." });
  });

  it("no screen calls the old server actions any more", () => {
    const root = join(__dirname, "../../src");
    const screens: [string, string[]][] = [
      ["app/(app)/opportunities/[id]/partners/PartnerSearch.tsx", ["rankPartnersAction", "searchPartnersAction"]],
      ["components/shell/CommandPalette.tsx", ["askBrainAction", "paletteSearchAction"]],
      ["app/(app)/proposals/[id]/sections/ai/AiAssistantPanel.tsx", ["generateSectionDraftABAction"]],
      ["app/(app)/proposals/[id]/sections/ai/GraphicsPanel.tsx", ["suggestSectionGraphicsAction"]],
      ["app/(app)/proposals/[id]/sections/ai/BrainSuggestPanel.tsx", ["brainSuggestForSectionAction"]],
      ["app/(app)/proposals/[id]/sections/ai/AutoDraftButton.tsx", ["autoDraftProgressAction"]],
      ["app/(app)/opportunities/[id]/partners/compare/RatePanel.tsx", ["ratePartnersAction"]],
      ["app/(app)/intelligence/losses/LossNarrativePanel.tsx", ["generateLossNarrativeAction"]],
      ["app/(app)/proposals/[id]/compliance/AutoMapPanel.tsx", ["runComplianceAutoMapAction"]],
    ];
    for (const [file, names] of screens) {
      const text = readFileSync(join(root, file), "utf8");
      for (const name of names) expect(text, `${file} still calls ${name}`).not.toContain(name);
    }
  });
});
