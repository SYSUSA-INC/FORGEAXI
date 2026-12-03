import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { rankPartnersAction, searchPartnersAction } from "@/app/(app)/opportunities/[id]/partners/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 2c — the partner search on an opportunity: "Rank the
 * best 10 with ForgeAXI" (`rank: true`) and "Search only". A plain
 * request, not a server action, so the page is not held while SAM.gov,
 * USAspending and the AI answer. It runs the same gated functions the
 * actions ran: sign-in, organization, the opportunity's check, the AI
 * limits and the audit entries are unchanged.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({
  rank: z.boolean(),
  state: z.string().max(10).optional(),
  cert: z.string().max(40).optional(),
  widen: z.boolean().optional(),
  naics: z.string().max(20).optional(),
  years: z.number().int().min(1).max(20).optional(),
});

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  const { rank, ...filters } = body.data;
  const input = { opportunityId: params.id, ...filters };
  return plainAnswer(() => (rank ? rankPartnersAction(input) : searchPartnersAction(input)));
}
