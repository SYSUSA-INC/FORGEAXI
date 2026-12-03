import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { generateSectionDraftABAction } from "@/app/(app)/proposals/[id]/sections/ai/ab-actions";
import { brainSuggestForSectionAction } from "@/app/(app)/proposals/[id]/sections/ai/brain-actions";
import { suggestSectionGraphicsAction } from "@/app/(app)/proposals/[id]/sections/ai/graphics-actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 2c — the Develop panel's answers shown in place, as a
 * plain request rather than a server action, so the page is not held
 * while the AI writes:
 *
 *   { tool: "ab" }                          "A/B Compare": two drafts side by side
 *   { tool: "graphics", currentBodyPlain }  "Suggest graphics"
 *   { tool: "brain", query }                the Brain "Suggest"
 *
 * Each runs the same gated function the action ran: sign-in, the
 * section's organization check, the AI limits, the draft signals and the
 * audit entries are unchanged.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.discriminatedUnion("tool", [
  z.object({ tool: z.literal("ab") }),
  z.object({ tool: z.literal("graphics"), currentBodyPlain: z.string().max(1_000_000).optional() }),
  z.object({ tool: z.literal("brain"), query: z.string().max(5000) }),
]);

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  const sectionId = params.id;
  const b = body.data;
  if (b.tool === "ab") return plainAnswer(() => generateSectionDraftABAction({ sectionId }));
  if (b.tool === "graphics") return plainAnswer(() => suggestSectionGraphicsAction({ sectionId, currentBodyPlain: b.currentBodyPlain }));
  return plainAnswer(() => brainSuggestForSectionAction(sectionId, b.query));
}
