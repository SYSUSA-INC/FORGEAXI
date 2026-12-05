import { NextResponse } from "next/server";
import { requirePartnerOpportunity } from "@/lib/auth-helpers";
import { recordRead } from "@/lib/audit-log";
import { attachmentDisposition, headerFileName, readOpportunityAttachment, type AttachmentKind } from "@/lib/opportunity-attachments";

export const dynamic = "force-dynamic";

/**
 * BL-ACCESS-REQUEST phase 3b (design §7.2) — a partner user opens one file
 * the customer ticked "Shared with partners" on an opportunity they hold a
 * grant for. Anything not shared (or not on that opportunity) is a 404,
 * the same as a file that does not exist. Each open is audited
 * (`partner.file.read`) with the partner company it was opened for.
 */
export async function GET(_req: Request, { params }: { params: { opportunityId: string; kind: string; fileId: string } }) {
  if (params.kind !== "solicitation" && params.kind !== "document") return NextResponse.json({ error: "File not found." }, { status: 404 });
  const { user, organizationId, partnerId } = await requirePartnerOpportunity(params.opportunityId);
  const kind = params.kind as AttachmentKind;
  const found = await readOpportunityAttachment({ organizationId, opportunityId: params.opportunityId, kind, id: params.fileId, sharedOnly: true });
  if (!found) return NextResponse.json({ error: "File not found." }, { status: 404 });
  if (!found.ok) return NextResponse.json({ error: "The file is no longer in storage." }, { status: 410 });

  const how = attachmentDisposition(found.fileName, found.bytes);
  await recordRead({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "partner.file.read",
    resourceType: "opportunity",
    resourceId: params.opportunityId,
    metadata: { kind, fileId: params.fileId, fileName: found.fileName, partnerId, byteSize: found.bytes.byteLength, opened: how.inline },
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
