import { NextResponse } from "next/server";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { recordRead } from "@/lib/audit-log";
import { attachmentDisposition, headerFileName, readSolicitationFile } from "@/lib/opportunity-attachments";

export const dynamic = "force-dynamic";

/**
 * BL-REVIEW-PAGE (owner, 2026-12-04: "Open the original") — open or
 * download the uploaded file of one solicitation in the caller's
 * company, whether or not it is on an opportunity yet. A PDF or a
 * picture opens in the browser; every other file downloads as plain
 * bytes. The read is audited (`solicitation.file.read`).
 */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const found = await readSolicitationFile({ organizationId, id: params.id });
  if (!found) return NextResponse.json({ error: "File not found." }, { status: 404 });
  if (!found.ok) return NextResponse.json({ error: "The file is no longer in storage." }, { status: 410 });

  const how = attachmentDisposition(found.fileName, found.bytes);
  await recordRead({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "solicitation.file.read",
    resourceType: "solicitation",
    resourceId: params.id,
    metadata: { fileName: found.fileName, byteSize: found.bytes.byteLength, opened: how.inline },
  });
  return new NextResponse(Buffer.from(found.bytes), {
    headers: {
      "content-type": how.contentType,
      "content-length": String(found.bytes.byteLength),
      "content-disposition": `${how.inline ? "inline" : "attachment"}; filename="${headerFileName(found.fileName)}"`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
    },
  });
}
