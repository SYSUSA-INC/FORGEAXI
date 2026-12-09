/**
 * BL-STAB-15 part 4b — group 2's import and extraction buttons ask with
 * a plain request (a route handler), not a server action, so the page
 * is not held while the AI, SAM.gov or USAspending answers: eBuy and GSA
 * "Extract with AI", the SAM.gov import's "Search" and "Check 10 more",
 * Intelligence → Awards "Search" and Knowledge base → USAspending
 * "Search".
 *
 * Asserts: signed out, every route answers 401 and runs nothing; the
 * work runs for the session's organization; a malformed body (or more
 * than 10 notices to check) is refused with 400 before any work; a
 * crash becomes `{ ok: false }`; and the screens no longer call the old
 * server actions.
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
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const work = vi.hoisted(() => ({
  ebuy: vi.fn(),
  gsa: vi.fn(),
  samKey: vi.fn(),
  descriptions: vi.fn(),
  awards: vi.fn(),
  recipient: vi.fn(),
}));
vi.mock("@/lib/ebuy-extract", () => ({ aiExtractEbuy: (...a: unknown[]) => work.ebuy(...a) }));
vi.mock("@/lib/gsa-extract", () => ({ aiExtractGsa: (...a: unknown[]) => work.gsa(...a) }));
vi.mock("@/lib/samgov-key", async (orig) => ({
  ...(await orig<typeof import("@/lib/samgov-key")>()),
  resolveSamCredential: (...a: unknown[]) => work.samKey(...a),
}));
vi.mock("@/lib/samgov-descriptions", async (orig) => ({
  ...(await orig<typeof import("@/lib/samgov-descriptions")>()),
  descriptionsFor: (...a: unknown[]) => work.descriptions(...a),
}));
vi.mock("@/lib/usaspending", async (orig) => ({
  ...(await orig<typeof import("@/lib/usaspending")>()),
  searchAwardsByCriteria: (...a: unknown[]) => work.awards(...a),
  searchAwardsByRecipientName: (...a: unknown[]) => work.recipient(...a),
}));

import { POST as ebuyExtract } from "@/app/api/import/ebuy/route";
import { POST as gsaExtract } from "@/app/api/import/gsa/route";
import { POST as samSearch } from "@/app/api/import/sam/route";
import { POST as samDescriptions } from "@/app/api/import/sam/descriptions/route";
import { POST as awardsSearch } from "@/app/api/intelligence/awards/route";
import { POST as usaspendingSearch } from "@/app/api/knowledge-base/usaspending/route";

const post = (url: string, body: unknown) =>
  new NextRequest(`http://localhost${url}`, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
const NOTICE = "0123456789abcdef0123456789abcdef";
const EXTRACTED = { ok: true, data: { title: "RFQ" }, provider: "stub", model: "stub", stubbed: true };

describe("BL-STAB-15 part 4b — import and extraction buttons are plain requests", () => {
  let fx: TwoTenantFixture;
  const signInAs = (t: "A" | "B") => {
    const o = t === "A" ? fx.orgA : fx.orgB;
    session.current = { id: o.userId, email: `${t.toLowerCase()}@example.test`, organizationId: o.organizationId };
  };

  beforeEach(async () => {
    fx = await createTwoTenants("plain-import");
    session.current = null;
    vi.stubEnv("AWARDS_INTEL_ENABLED", "1");
    work.ebuy.mockReset().mockResolvedValue(EXTRACTED);
    work.gsa.mockReset().mockResolvedValue(EXTRACTED);
    work.samKey.mockReset().mockResolvedValue({ ok: false, failure: { error: "No SAM.gov key." } });
    work.descriptions.mockReset().mockResolvedValue(new Map([[NOTICE, { text: "Full text" }]]));
    work.awards.mockReset().mockResolvedValue({ ok: true, awards: [], totalRecords: 0 });
    work.recipient.mockReset().mockResolvedValue({ ok: true, awards: [], totalRecords: 0 });
  });

  afterEach(async () => {
    session.current = null;
    vi.unstubAllEnvs();
    await fx.cleanup();
  });

  it("answers 401 to a signed-out caller and runs nothing", async () => {
    const responses = await Promise.all([
      ebuyExtract(post("/api/import/ebuy", { text: "RFQ body" })),
      gsaExtract(post("/api/import/gsa", { text: "GSA email" })),
      samSearch(post("/api/import/sam", { keyword: "cloud" })),
      samDescriptions(post("/api/import/sam/descriptions", { noticeIds: [NOTICE] })),
      awardsSearch(post("/api/intelligence/awards", { keyword: "cloud" })),
      usaspendingSearch(post("/api/knowledge-base/usaspending", {})),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(await res.json()).toMatchObject({ ok: false });
    }
    for (const fn of Object.values(work)) expect(fn).not.toHaveBeenCalled();
  });

  it("runs the extractions and the SAM.gov reads for the session's organization", async () => {
    signInAs("B");
    expect(await (await ebuyExtract(post("/api/import/ebuy", { text: "RFQ body" }))).json()).toEqual(EXTRACTED);
    expect(work.ebuy).toHaveBeenCalledWith(fx.orgB.organizationId, "RFQ body");
    expect(await (await gsaExtract(post("/api/import/gsa", { text: "GSA email" }))).json()).toEqual(EXTRACTED);
    expect(work.gsa).toHaveBeenCalledWith(fx.orgB.organizationId, "GSA email");

    const search = await samSearch(post("/api/import/sam", { keyword: "cloud", postedDaysBack: 30 }));
    expect(await search.json()).toEqual({ ok: false, error: "No SAM.gov key." });
    expect(work.samKey).toHaveBeenCalledWith(fx.orgB.organizationId);

    work.samKey.mockResolvedValueOnce({ ok: true, cred: { key: "k" } });
    const check = await samDescriptions(post("/api/import/sam/descriptions", { noticeIds: [NOTICE] }));
    expect(await check.json()).toEqual({ ok: true, descriptions: { [NOTICE]: { text: "Full text" } } });
    expect(work.samKey).toHaveBeenLastCalledWith(fx.orgB.organizationId);
  });

  it("runs the awards and USAspending searches, the latter for the session's company name", async () => {
    signInAs("A");
    const awards = await awardsSearch(post("/api/intelligence/awards", { keyword: "cloud", limit: 100, endDateBefore: null }));
    expect(await awards.json()).toEqual({ ok: true, awards: [], totalRecords: 0 });
    expect(work.awards).toHaveBeenCalledWith(expect.objectContaining({ keyword: "cloud", limit: 100 }));

    const usa = await usaspendingSearch(post("/api/knowledge-base/usaspending", { recipientName: "Acme", includeIdv: true }));
    expect(await usa.json()).toMatchObject({ ok: true, awards: [], totalRecords: 0 });
    expect(work.recipient).toHaveBeenCalledWith("Acme", { limit: 50, includeIdv: true });
  });

  it("refuses a malformed body, or more than 10 notices to check, with 400 before any work", async () => {
    signInAs("A");
    const bad = await Promise.all([
      ebuyExtract(post("/api/import/ebuy", { text: 42 })),
      gsaExtract(post("/api/import/gsa", {})),
      samSearch(post("/api/import/sam", { postedDaysBack: "all" })),
      samDescriptions(post("/api/import/sam/descriptions", { noticeIds: Array.from({ length: 11 }, () => NOTICE) })),
      awardsSearch(post("/api/intelligence/awards", { order: "sideways" })),
      usaspendingSearch(post("/api/knowledge-base/usaspending", { includeIdv: "yes" })),
    ]);
    for (const res of bad) expect(res.status).toBe(400);
    for (const fn of Object.values(work)) expect(fn).not.toHaveBeenCalled();
  });

  it("turns a crash in the work into { ok: false } with a 500", async () => {
    signInAs("A");
    work.ebuy.mockRejectedValueOnce(new Error("boom"));
    const res = await ebuyExtract(post("/api/import/ebuy", { text: "RFQ body" }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false, error: "That did not finish. Try again." });
  });

  it("no screen calls the old server actions any more", () => {
    const root = join(__dirname, "../../src/app/(app)");
    const screens: [string, string[]][] = [
      ["opportunities/import/ebuy/EbuyPasteClient.tsx", ["parseEbuyTextAction"]],
      ["opportunities/import/gsa/GsaPasteClient.tsx", ["parseGsaTextAction"]],
      ["opportunities/import/ImportClient.tsx", ["loadSamGovOpportunitiesAction", "readSamDescriptionsAction"]],
      ["intelligence/awards/AwardsSearchClient.tsx", ["searchAwardsIntelAction"]],
      ["knowledge-base/usaspending/UsaspendingImportClient.tsx", ["searchUsaspendingAction"]],
    ];
    for (const [file, names] of screens) {
      const text = readFileSync(join(root, file), "utf8");
      for (const name of names) expect(text, `${file} still calls ${name}`).not.toContain(name);
    }
  });
});
