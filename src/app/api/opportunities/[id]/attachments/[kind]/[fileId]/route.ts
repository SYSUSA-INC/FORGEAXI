import { NextResponse } from "next/server";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { recordAuthDenied, recordRead } from "@/lib/audit-log";
import { recordStaffRead } from "@/lib/staff-audit";
import { attachmentDisposition, headerFileName, readOpportunityAttachment, type AttachmentKind } from "@/lib/opportunity-attachments";

export const dynamic = "force-dynamic";

/**
 * BL-PIPELINE-FLOW part 2 (decision 4) — open or download one document
 * attachment of an opportunity. `kind` is `solicitation` (a file filed
 * on the opportunity) or `document` (a companion file under one). A PDF
 * or a picture opens in the browser; every other file downloads as
 * plain bytes. The read is audited (`opportunity.attachment.read`).
 * BL-FILE-ACCESS part 2a — a protected document opens only for admins,
 * the pricing role, the opportunity's leads and the people named on it;
 * a refusal is audited (`auth_denied`, `protected_file`) and a super
 * admin's open is a staff read.
 */
export async function GET(_req: Request, { params }: { params: { id: string; kind: string; fileId: string } }) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (params.kind !== "solicitation" && params.kind !== "document") return NextResponse.json({ error: "File not found." }, { status: 404 });
  const kind: AttachmentKind = params.kind;
  const found = await readOpportunityAttachment({ organizationId, opportunityId: params.id, kind, id: params.fileId, viewer: user });
  if (!found) return NextResponse.json({ error: "File not found." }, { status: 404 });
  if (!found.ok && found.locked) {
    await recordAuthDenied({
      user,
      organizationId,
      reason: "protected_file",
      metadata: { action: "opportunity.attachment.read", opportunityId: params.id, kind, fileId: params.fileId, fileName: found.fileName },
    });
    return NextResponse.json({ error: "This file is protected. Ask a team lead of the opportunity for access." }, { status: 403 });
  }
  if (!found.ok) return NextResponse.json({ error: "The file is no longer in storage." }, { status: 410 });

  const how = attachmentDisposition(found.fileName, found.bytes);
  await recordRead({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "opportunity.attachment.read",
    resourceType: "opportunity",
    resourceId: params.id,
    metadata: { kind, fileId: params.fileId, fileName: found.fileName, byteSize: found.bytes.byteLength, opened: how.inline, ...(found.protected ? { protected: true } : {}) },
  });
  if (found.protected && user.isSuperadmin) {
    await recordStaffRead({
      organizationId: null,
      targetOrganizationId: organizationId,
      actor: { userId: user.id, email: user.email },
      action: "opportunity.attachment.read",
      resourceType: "opportunity",
      resourceId: params.id,
      metadata: { kind, fileId: params.fileId, fileName: found.fileName, protected: true },
    });
  }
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
