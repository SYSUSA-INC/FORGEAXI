import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { importSamGovOpportunitiesAction } from "@/app/(app)/opportunities/import/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";
import { MAX_IMPORT_ROWS } from "@/lib/sam-import-row";

/**
 * BL-STAB-15 part 5a — the SAM.gov search's "Add N selected to
 * pipeline" and each row's add. A notice without its description is
 * read from SAM.gov first (up to 30 reads), so it is a plain request,
 * not a server action: the page is not held meanwhile. Same gated
 * function as before: sign-in, the organization from the session, the
 * rows sanitised on the server, the audit entry.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({ rows: z.array(z.unknown()).max(MAX_IMPORT_ROWS) });

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => importSamGovOpportunitiesAction(body.data.rows));
}
