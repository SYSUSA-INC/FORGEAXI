/**
 * BL-EXTRACT-FIELDS — a document's details travel from the read to the
 * opportunity. With the model mocked: reading a document keeps every
 * field it states on the solicitation (`extracted_details`, migration
 * 0201), cleaned and filled from the text; the Review page's form
 * starts from them and "Move to pipeline" puts them on the opportunity
 * (BL-STAB-14b item 7: the document page's "Convert to opportunity"
 * opens that page); another tenant's document is refused.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { opportunities, solicitations } from "@/db/schema";
import { __setCompleteImplForTest, type AICompleteOptions } from "@/lib/ai";
import { parseSolicitationFromBytes } from "@/lib/solicitation-parse";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";
import { loadSamples } from "../helpers/extract-fields";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const session = vi.hoisted(() => ({ user: { id: "", email: "a@example.test", name: "A", image: null, isSuperadmin: false, organizationId: "", role: "admin" } }));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.user,
  requireCurrentOrg: async () => ({ user: session.user, organizationId: session.user.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => session.user,
  getSessionUser: async () => session.user,
}));

import { createOpportunityAction } from "@/app/(app)/opportunities/actions";
import { initialFromDocument } from "@/app/(app)/pipeline/review/review-logic";

const sam = loadSamples().find((s) => s.name === "sam-sources-sought")!;

/** What the model answers for the Sources Sought, leaving the NAICS, PSC and link to the text. */
const frontMatter = {
  title: "Base Maintenance and Utilities Operations Support, Naval Station Norfolk", agency: "Department of the Navy", office: "NAVFAC Mid-Atlantic",
  solicitationNumber: "", type: "sources_sought", naicsCode: "", setAside: "", responseDueDate: "Dec 10, 2026", noticeId: "", sourceUrl: "",
  valueLow: "$10,000,000", valueHigh: "$25,000,000", releaseDate: "Nov 12, 2026", awardDate: null, pscCode: "", contractType: "firm-fixed-price",
  placeOfPerformance: "Naval Station Norfolk, Norfolk, VA 23511", incumbent: "Tidewater Engineering Group, Inc.",
  description: "Base maintenance and utilities operations support at Naval Station Norfolk.",
  sectionLSummary: "Capability statements of up to 10 pages.", sectionMSummary: "",
  keyDates: [{ label: "Responses due", isoDate: "2026-12-10", type: "proposal_due" }],
};

describe("BL-EXTRACT-FIELDS — the details are kept and reach the opportunity (runtime)", () => {
  let fx: TwoTenantFixture;
  const org = () => fx.orgA.organizationId;

  beforeEach(async () => {
    fx = await createTwoTenants("extract-fields-store");
    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;
    __setCompleteImplForTest(async (opts: AICompleteOptions) => ({
      text: "",
      provider: "stub" as const,
      model: "test-mock",
      inputTokens: 5,
      outputTokens: 5,
      stubbed: false,
      structured:
        opts.tool?.name === "record_solicitation"
          ? frontMatter
          : opts.tool?.name === "record_requirements"
            ? { requirements: [] }
            : {},
    }));
  });
  afterEach(async () => {
    __setCompleteImplForTest(null);
    await fx.cleanup();
  });

  async function readDocument() {
    const [row] = await db
      .insert(solicitations)
      .values({ organizationId: org(), fileName: "sources-sought.txt", contentType: "text/plain", parseStatus: "uploaded", uploadedByUserId: fx.orgA.userId })
      .returning({ id: solicitations.id });
    await parseSolicitationFromBytes(row!.id, org(), new TextEncoder().encode(sam.text));
    return row!.id;
  }

  it("keeps every field the document states, cleaned and filled from the text", async () => {
    const id = await readDocument();
    const [doc] = await db.select().from(solicitations).where(and(eq(solicitations.organizationId, org()), eq(solicitations.id, id)));
    expect(doc).toMatchObject({ parseStatus: "parsed", type: "sources_sought", naicsCode: "541330" });
    expect(doc!.responseDueDate?.toISOString().slice(0, 10)).toBe("2026-12-10");
    expect(doc!.extractedDetails).toMatchObject({
      noticeId: "8c2f61a9d04b4e7fa3b5c9e1d7f20a64",
      sourceUrl: "https://sam.gov/opp/8c2f61a9d04b4e7fa3b5c9e1d7f20a64/view",
      valueLow: "$10M",
      valueHigh: "$25M",
      releaseDate: "2026-11-12",
      pscCode: "R425",
      contractType: "FFP",
      placeOfPerformance: "Naval Station Norfolk, Norfolk, VA 23511",
      incumbent: "Tidewater Engineering Group, Inc.",
    });
  });

  it("puts them on the opportunity created from the document, and refuses another tenant", async () => {
    const id = await readDocument();

    const [doc] = await db.select().from(solicitations).where(and(eq(solicitations.organizationId, org()), eq(solicitations.id, id)));
    const initial = initialFromDocument(doc!);

    session.user.id = fx.orgB.userId;
    session.user.organizationId = fx.orgB.organizationId;
    expect(await createOpportunityAction({ ...initial, ownerUserId: null }, { solicitationId: id })).toMatchObject({ ok: false });

    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;
    const res = await createOpportunityAction({ ...initial, ownerUserId: fx.orgA.userId }, { solicitationId: id });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const [opp] = await db.select().from(opportunities).where(and(eq(opportunities.organizationId, org()), eq(opportunities.id, res.id)));
    expect(opp).toMatchObject({
      noticeId: "8c2f61a9d04b4e7fa3b5c9e1d7f20a64",
      sourceUrl: "https://sam.gov/opp/8c2f61a9d04b4e7fa3b5c9e1d7f20a64/view",
      naicsCode: "541330",
      pscCode: "R425",
      valueLow: "$10M",
      valueHigh: "$25M",
      contractType: "FFP",
      placeOfPerformance: "Naval Station Norfolk, Norfolk, VA 23511",
      incumbent: "Tidewater Engineering Group, Inc.",
    });
    expect(opp!.releaseDate?.toISOString().slice(0, 10)).toBe("2026-11-12");
  });
});
