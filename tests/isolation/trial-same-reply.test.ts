/**
 * BL-TRIAL-SAME-REPLY (owner, 2026-12-04, "Same reply always") against
 * Postgres, through the public endpoint: an address at a company that is
 * already on ForgeAXI gets exactly the answer a new company gets, nothing
 * is queued for it, and only that address is emailed the company's name
 * and the Request access link. More than 3 a day to one address answer
 * the same and send nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({ companyExists: [] as { to: string; organizationName: string }[], ip: `trial-same-${Math.random().toString(36).slice(2)}` }));

vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/email")>()),
  emailConfigured: () => false,
  sendTrialCompanyExistsEmail: async (o: { to: string; organizationName: string }) => void sent.companyExists.push(o),
}));
vi.mock("@/lib/email-deliverability", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/email-deliverability")>()),
  domainRefusesMail: async () => false,
}));

import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { organizations, trialRequests } from "@/db/schema";
import { POST } from "@/app/api/trial-request/route";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

describe("BL-TRIAL-SAME-REPLY — the trial form answers the same for every address", () => {
  let fx: TwoTenantFixture;
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const owned = `owned-${tag}.example`;
  const fresh = `fresh-${tag}.example`;
  let n = 0;

  async function ask(email: string) {
    n += 1;
    const req = new Request("http://localhost/api/trial-request", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `${sent.ip}-${n}` },
      body: JSON.stringify({ name: "Ana Rivera", email, company: "Some Co", jobTitle: "Capture lead", message: "Hi", elapsedMs: 10_000 }),
    });
    const res = await POST(req);
    return { status: res.status, body: await res.json() };
  }

  beforeEach(async () => {
    fx = await createTwoTenants("trial-same");
    await db.update(organizations).set({ emailDomains: [owned] }).where(eq(organizations.id, fx.orgA.organizationId));
    sent.companyExists.length = 0;
  });

  afterEach(async () => {
    await db.delete(trialRequests).where(inArray(trialRequests.emailDomain, [owned, fresh]));
    await fx.cleanup();
  });

  it("gives an existing customer's address the new company's answer, and emails only that address", async () => {
    const newcomer = await ask(`ana@${fresh}`);
    const customer = await ask(`bob@${owned}`);
    expect(customer).toEqual(newcomer);
    expect(customer).toEqual({ status: 200, body: { ok: true } });

    const [orgA] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, fx.orgA.organizationId));
    expect(sent.companyExists).toEqual([{ to: `bob@${owned}`, organizationName: orgA!.name }]);
    expect(await db.select({ id: trialRequests.id }).from(trialRequests).where(eq(trialRequests.emailDomain, owned))).toEqual([]);
    expect(await db.select({ id: trialRequests.id }).from(trialRequests).where(eq(trialRequests.emailDomain, fresh))).toHaveLength(1);
  });

  it("sends at most 3 emails a day to one address, with the same answer after", async () => {
    for (let i = 0; i < 5; i += 1) expect(await ask(`cara@${owned}`)).toEqual({ status: 200, body: { ok: true } });
    expect(sent.companyExists).toHaveLength(3);
  });
});
