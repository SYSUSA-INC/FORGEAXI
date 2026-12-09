/**
 * A proposal's exports: the PDF, the Word file, the Word file as a PDF and
 * the compliance crosswalk, each stored with a `proposal_pdf_render` row
 * and downloaded through `/api/proposals/[id]/pdf/[renderId]`.
 * BL-STAB-15 part 3b — moved out of the page's server actions so the
 * renders can run as background jobs (`src/lib/ai-jobs-export.ts`); the
 * gated entries are in `src/app/(app)/proposals/[id]/pdf/export-actions.ts`.
 * Every function takes the organization the caller has already checked;
 * the compliance gate is checked at the click (`enforceExportGate`).
 */
import "server-only";

import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  complianceItemEvidence,
  complianceItems,
  opportunities,
  organizations,
  proposalPdfRenders,
  proposalSections,
  proposalTemplates,
  proposals,
  users,
} from "@/db/schema";
import type { SessionUser } from "@/lib/auth-helpers";
import { recordAudit, recordRead } from "@/lib/audit-log";
import {
  complianceGateBlockMessage,
  getComplianceGateStatus,
} from "@/lib/compliance-gate";

/**
 * BL-AIP-5 — the compliance gate is hard. It blocks on open matrix rows
 * and on "[NEEDS CITATION]" markers left in section bodies. The only way
 * past it is a written reason from an org admin, the proposal manager or
 * a platform admin, and that override is written to the audit log.
 * Returns the refusal message, or null when the export may proceed.
 */
export type ExportGateOptions = { override?: { reason: string } };

export async function enforceExportGate(
  proposalId: string,
  organizationId: string,
  user: SessionUser,
  options: ExportGateOptions | undefined,
  format: string,
): Promise<string | null> {
  const gate = await getComplianceGateStatus(proposalId, organizationId);
  if (!gate.blocked) return null;

  const reason = options?.override?.reason?.trim() ?? "";
  if (reason.length < 10) return complianceGateBlockMessage(gate);

  const [prop] = await db
    .select({ managerId: proposals.proposalManagerUserId })
    .from(proposals)
    .where(and(eq(proposals.id, proposalId), eq(proposals.organizationId, organizationId)))
    .limit(1);
  const allowed =
    user.isSuperadmin || user.role === "admin" || (prop?.managerId != null && prop.managerId === user.id);
  if (!allowed) {
    return (
      "Only an org admin or this proposal's manager can override the compliance gate. " +
      complianceGateBlockMessage(gate)
    );
  }

  await recordAudit({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "proposal.export.gate_override",
    resourceType: "proposal",
    resourceId: proposalId,
    metadata: {
      format,
      reason: reason.slice(0, 1000),
      notAddressed: gate.notAddressedCount,
      partial: gate.partialCount,
      needsCitation: gate.needsCitationCount,
      needsCitationSections: gate.needsCitationSections,
    },
  });
  return null;
}
import { getPdfProvider, getPdfProviderStatus } from "@/lib/pdf";
import {
  getStorageProvider,
  getStorageProviderStatus,
} from "@/lib/storage";
import { renderCrosswalkHtml } from "@/lib/compliance-crosswalk-render";
import { renderProposalHtml } from "@/lib/pdf-template-render";
import { renderProposalToDocx } from "@/lib/docx-render";
import {
  getDocxToPdfProvider,
  getDocxToPdfProviderStatus,
} from "@/lib/docx-to-pdf";
import { log } from "@/lib/log";
import { getVerifiedObject } from "@/lib/uploads";

export type PdfRenderResult =
  | {
      ok: true;
      id: string;
      contentType: string;
      provider: string;
      stubbed: boolean;
      byteSize: number;
      downloadUrl: string;
      renderedAt: string;
    }
  | { ok: false; error: string };

/** The person an export runs for: the render row and the read audit name them. */
export type ExportActor = { id: string; email: string | null };

export async function renderProposalPdf(
  organizationId: string,
  user: ExportActor,
  proposalId: string,
): Promise<PdfRenderResult> {

  // 1. Load proposal + its opportunity + template + sections + org.
  const [propRow] = await db
    .select({
      proposal: proposals,
      opportunityTitle: opportunities.title,
      opportunityAgency: opportunities.agency,
      opportunitySolicitation: opportunities.solicitationNumber,
    })
    .from(proposals)
    .innerJoin(
      opportunities,
      and(eq(opportunities.id, proposals.opportunityId), eq(opportunities.organizationId, proposals.organizationId)),
    )
    .where(
      and(
        eq(proposals.id, proposalId),
        eq(proposals.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!propRow) return { ok: false, error: "Proposal not found." };

  const [orgRow] = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      uei: organizations.uei,
      cageCode: organizations.cageCode,
    })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (!orgRow) return { ok: false, error: "Organization not found." };

  const sections = await db
    .select({
      id: proposalSections.id,
      title: proposalSections.title,
      ordering: proposalSections.ordering,
      bodyDoc: proposalSections.bodyDoc,
      status: proposalSections.status,
      wordCount: proposalSections.wordCount,
      kind: proposalSections.kind,
      pageLimit: proposalSections.pageLimit,
      content: proposalSections.content,
      authorUserId: proposalSections.authorUserId,
      proposalId: proposalSections.proposalId,
      createdAt: proposalSections.createdAt,
      updatedAt: proposalSections.updatedAt,
    })
    .from(proposalSections)
    .where(and(eq(proposalSections.proposalId, proposalId), eq(proposalSections.organizationId, organizationId)))
    .orderBy(asc(proposalSections.ordering));

  let template: typeof proposalTemplates.$inferSelect | null = null;
  if (propRow.proposal.templateId) {
    const [t] = await db
      .select()
      .from(proposalTemplates)
      .where(and(eq(proposalTemplates.id, propRow.proposal.templateId), eq(proposalTemplates.organizationId, organizationId)))
      .limit(1);
    template = t ?? null;
  }

  // 2. Compose the HTML document.
  const html = renderProposalHtml({
    organization: orgRow,
    proposal: {
      id: propRow.proposal.id,
      title: propRow.proposal.title,
      submittedAt: propRow.proposal.submittedAt,
      agency: propRow.opportunityAgency,
      solicitationNumber: propRow.opportunitySolicitation,
    },
    sections,
    template,
  });

  // 3. Render via the PDF provider (Browserless live, or stub returns HTML).
  let rendered;
  try {
    const provider = getPdfProvider();
    rendered = await provider.render(html);
  } catch (err) {
    log.error("[renderProposalPdfAction]", "provider.render failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "PDF render failed.",
    };
  }

  // 4. Persist the bytes via the storage provider.
  const renderId = crypto.randomUUID();
  const storageKey = `org/${organizationId}/proposal/${proposalId}/render/${renderId}.${
    rendered.contentType === "application/pdf" ? "pdf" : "html"
  }`;
  let stored;
  try {
    const storage = getStorageProvider();
    stored = await storage.put({
      key: storageKey,
      bytes: rendered.bytes,
      contentType: rendered.contentType,
    });
  } catch (err) {
    log.error("[renderProposalPdfAction]", "storage.put failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Storage write failed.",
    };
  }

  // 5. Insert the render row. Download URL is our internal download
  //    route so we abstract over storage providers.
  const downloadUrl = `/api/proposals/${proposalId}/pdf/${renderId}`;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60_000);

  try {
    await db.insert(proposalPdfRenders).values({
      id: renderId,
      proposalId,
      organizationId,
      templateId: propRow.proposal.templateId,
      renderedByUserId: user.id,
      storagePath: stored.storagePath,
      contentType: rendered.contentType === "application/pdf" ? "pdf" : "html",
      byteSize: stored.byteSize,
      pageCount: rendered.pageCount,
      provider: rendered.provider,
      downloadUrl,
      expiresAt,
    });
  } catch (err) {
    log.error("[renderProposalPdfAction]", "insert failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to record render.",
    };
  }

  await recordRead({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "proposal.export.render",
    resourceType: "proposal",
    resourceId: proposalId,
    metadata: {
      renderId,
      contentType: rendered.contentType,
      provider: rendered.provider,
      byteSize: stored.byteSize,
      format: rendered.contentType === "application/pdf" ? "pdf" : "html",
    },
  });

  return {
    ok: true,
    id: renderId,
    contentType: rendered.contentType,
    provider: rendered.provider,
    stubbed: rendered.stubbed,
    byteSize: stored.byteSize,
    downloadUrl,
    renderedAt: new Date().toISOString(),
  };
}

export type RecentRenderRow = {
  id: string;
  contentType: string;
  byteSize: number;
  pageCount: number;
  provider: string;
  downloadUrl: string;
  renderedAt: string;
  authorName: string | null;
  authorEmail: string | null;
};

export async function listRecentRenders(
  organizationId: string,
  proposalId: string,
  limit = 10,
): Promise<RecentRenderRow[]> {
  const rows = await db
    .select({
      id: proposalPdfRenders.id,
      contentType: proposalPdfRenders.contentType,
      byteSize: proposalPdfRenders.byteSize,
      pageCount: proposalPdfRenders.pageCount,
      provider: proposalPdfRenders.provider,
      downloadUrl: proposalPdfRenders.downloadUrl,
      renderedAt: proposalPdfRenders.renderedAt,
      authorName: users.name,
      authorEmail: users.email,
    })
    .from(proposalPdfRenders)
    .leftJoin(users, eq(users.id, proposalPdfRenders.renderedByUserId))
    .where(
      and(
        eq(proposalPdfRenders.proposalId, proposalId),
        eq(proposalPdfRenders.organizationId, organizationId),
      ),
    )
    .orderBy(desc(proposalPdfRenders.renderedAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    contentType: r.contentType,
    byteSize: r.byteSize,
    pageCount: r.pageCount,
    provider: r.provider,
    downloadUrl: r.downloadUrl,
    renderedAt: r.renderedAt.toISOString(),
    authorName: r.authorName,
    authorEmail: r.authorEmail,
  }));
}

export function getProviderStatus() {
  return {
    pdf: getPdfProviderStatus(),
    storage: getStorageProviderStatus(),
  };
}

export type DocxRenderActionResult =
  | {
      ok: true;
      id: string;
      byteSize: number;
      downloadUrl: string;
      renderedAt: string;
    }
  | { ok: false; error: string };

/**
 * Generate a .docx export of the proposal using the template's
 * uploaded Word file (Phase 12a). docxtemplater fills the placeholders
 * and we persist + return a download URL through the existing
 * proposal_pdf_render row + /api/proposals/.../pdf/... route. The
 * route already content-type-switches by the row's `contentType`.
 */
export async function renderProposalDocx(
  organizationId: string,
  user: ExportActor,
  proposalId: string,
): Promise<DocxRenderActionResult> {

  // Pull proposal + opportunity inline; we need the opportunity for
  // agency / NAICS / set-aside variables.
  const [propRow] = await db
    .select({ proposal: proposals, opportunity: opportunities })
    .from(proposals)
    .innerJoin(
      opportunities,
      and(eq(opportunities.id, proposals.opportunityId), eq(opportunities.organizationId, proposals.organizationId)),
    )
    .where(
      and(
        eq(proposals.id, proposalId),
        eq(proposals.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!propRow) return { ok: false, error: "Proposal not found." };

  if (!propRow.proposal.templateId) {
    return {
      ok: false,
      error:
        "This proposal has no template assigned. Pick a Word template under Settings → Templates first.",
    };
  }

  const [template] = await db
    .select()
    .from(proposalTemplates)
    .where(and(eq(proposalTemplates.id, propRow.proposal.templateId), eq(proposalTemplates.organizationId, organizationId)))
    .limit(1);
  if (!template) return { ok: false, error: "Template not found." };

  if (template.kind !== "docx") {
    return {
      ok: false,
      error:
        "This template is in legacy HTML/CSS mode. Switch it to Word and upload a .docx, then try again.",
    };
  }
  if (!template.docxStoragePath) {
    return {
      ok: false,
      error:
        "Template has no .docx file uploaded yet. Upload one on the template settings page.",
    };
  }

  const [orgRow] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (!orgRow) return { ok: false, error: "Organization not found." };

  const sections = await db
    .select()
    .from(proposalSections)
    .where(and(eq(proposalSections.proposalId, proposalId), eq(proposalSections.organizationId, organizationId)))
    .orderBy(asc(proposalSections.ordering));

  // Pull template bytes from storage. If the storage provider is the
  // memory stub and the bytes are gone (post-deploy), surface a clear
  // error rather than crashing.
  const storage = getStorageProvider();
  const templateObj = await readTemplateFile(organizationId, template.docxStoragePath);
  if (!templateObj.ok) return { ok: false, error: templateObj.error };

  // Render. Synchronous + cheap (docxtemplater runs in-memory).
  const result = renderProposalToDocx({
    template,
    templateBytes: templateObj.bytes,
    proposal: propRow.proposal,
    opportunity: propRow.opportunity,
    organization: orgRow,
    sections,
  });
  if (!result.ok) return { ok: false, error: result.error };

  // Persist to storage so downloads can be served via the same route.
  const renderId = crypto.randomUUID();
  const storageKey = `org/${organizationId}/proposal/${proposalId}/render/${renderId}.docx`;
  let stored;
  try {
    stored = await storage.put({
      key: storageKey,
      bytes: result.bytes,
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
  } catch (err) {
    log.error("[renderProposalDocxAction]", "storage.put failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Storage write failed.",
    };
  }

  const downloadUrl = `/api/proposals/${proposalId}/pdf/${renderId}`;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60_000);

  try {
    await db.insert(proposalPdfRenders).values({
      id: renderId,
      proposalId,
      organizationId,
      templateId: template.id,
      renderedByUserId: user.id,
      storagePath: stored.storagePath,
      contentType: "docx",
      byteSize: stored.byteSize,
      pageCount: 0, // Word doesn't expose final page count without rendering; left as 0.
      provider: "docxtemplater",
      downloadUrl,
      expiresAt,
    });
  } catch (err) {
    log.error("[renderProposalDocxAction]", "insert failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to record render.",
    };
  }

  await recordRead({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "proposal.export.render",
    resourceType: "proposal",
    resourceId: proposalId,
    metadata: {
      renderId,
      format: "docx",
      provider: "docxtemplater",
      byteSize: stored.byteSize,
      templateId: template.id,
    },
  });

  return {
    ok: true,
    id: renderId,
    byteSize: stored.byteSize,
    downloadUrl,
    renderedAt: new Date().toISOString(),
  };
}

export type DocxAsPdfResult =
  | {
      ok: true;
      id: string;
      contentType: "pdf" | "docx";
      byteSize: number;
      downloadUrl: string;
      renderedAt: string;
      provider: string;
      stubbed: boolean;
    }
  | { ok: false; error: string };

/**
 * Phase 12d — render the proposal through the Word template AND
 * convert the resulting .docx into a .pdf using the docx-to-pdf
 * provider gateway. Preserves all the Word fidelity (header, footer,
 * cover page, TOC, page numbering) since the conversion runs through
 * an Office-grade renderer (CloudConvert / LibreOffice).
 *
 * If the conversion provider is in stub mode, we record + return the
 * .docx bytes so the user still gets a usable file and the UI can
 * tell them to set CLOUDCONVERT_API_KEY.
 */
export async function renderProposalDocxAsPdf(
  organizationId: string,
  user: ExportActor,
  proposalId: string,
): Promise<DocxAsPdfResult> {

  // Reuse the same loaders as the docx render. Inline duplication
  // would be cleaner if extracted, but keeping symmetry with the
  // existing docx flow makes this PR small and reviewable.
  const [propRow] = await db
    .select({ proposal: proposals, opportunity: opportunities })
    .from(proposals)
    .innerJoin(
      opportunities,
      and(eq(opportunities.id, proposals.opportunityId), eq(opportunities.organizationId, proposals.organizationId)),
    )
    .where(
      and(
        eq(proposals.id, proposalId),
        eq(proposals.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!propRow) return { ok: false, error: "Proposal not found." };

  if (!propRow.proposal.templateId) {
    return {
      ok: false,
      error:
        "This proposal has no template assigned. Pick a Word template under Settings → Templates first.",
    };
  }

  const [template] = await db
    .select()
    .from(proposalTemplates)
    .where(and(eq(proposalTemplates.id, propRow.proposal.templateId), eq(proposalTemplates.organizationId, organizationId)))
    .limit(1);
  if (!template) return { ok: false, error: "Template not found." };
  if (template.kind !== "docx") {
    return {
      ok: false,
      error:
        "This template is in legacy HTML/CSS mode. Use the regular Generate button for HTML→PDF.",
    };
  }
  if (!template.docxStoragePath) {
    return {
      ok: false,
      error:
        "Template has no .docx file uploaded yet. Upload one on the template settings page.",
    };
  }

  const [orgRow] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (!orgRow) return { ok: false, error: "Organization not found." };

  const sections = await db
    .select()
    .from(proposalSections)
    .where(and(eq(proposalSections.proposalId, proposalId), eq(proposalSections.organizationId, organizationId)))
    .orderBy(asc(proposalSections.ordering));

  // Pull the template .docx bytes and render the proposal-as-docx.
  const storage = getStorageProvider();
  const templateObj = await readTemplateFile(organizationId, template.docxStoragePath);
  if (!templateObj.ok) return { ok: false, error: templateObj.error };

  const docxResult = renderProposalToDocx({
    template,
    templateBytes: templateObj.bytes,
    proposal: propRow.proposal,
    opportunity: propRow.opportunity,
    organization: orgRow,
    sections,
  });
  if (!docxResult.ok) return { ok: false, error: docxResult.error };

  // Hand the rendered .docx to the conversion provider.
  let converted;
  try {
    const provider = getDocxToPdfProvider();
    converted = await provider.convert({
      docxBytes: docxResult.bytes,
      fileName: `${proposalId}.docx`,
    });
  } catch (err) {
    log.error("[renderProposalDocxAsPdfAction]", "convert failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "DOCX→PDF conversion failed.",
    };
  }

  // Persist whichever bytes we got. Stub mode returns the .docx —
  // we mark contentType accordingly so the download endpoint serves
  // it with the right MIME + extension.
  const isPdf = converted.contentType === "application/pdf";
  const renderId = crypto.randomUUID();
  const ext = isPdf ? "pdf" : "docx";
  const storageKey = `org/${organizationId}/proposal/${proposalId}/render/${renderId}.${ext}`;

  let stored;
  try {
    stored = await storage.put({
      key: storageKey,
      bytes: converted.bytes,
      contentType: converted.contentType,
    });
  } catch (err) {
    log.error("[renderProposalDocxAsPdfAction]", "storage.put failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Storage write failed.",
    };
  }

  const downloadUrl = `/api/proposals/${proposalId}/pdf/${renderId}`;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60_000);

  try {
    await db.insert(proposalPdfRenders).values({
      id: renderId,
      proposalId,
      organizationId,
      templateId: template.id,
      renderedByUserId: user.id,
      storagePath: stored.storagePath,
      contentType: ext,
      byteSize: stored.byteSize,
      pageCount: converted.pageCount ?? 0,
      provider: converted.provider,
      downloadUrl,
      expiresAt,
    });
  } catch (err) {
    log.error("[renderProposalDocxAsPdfAction]", "insert failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to record render.",
    };
  }

  await recordRead({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "proposal.export.render",
    resourceType: "proposal",
    resourceId: proposalId,
    metadata: {
      renderId,
      format: ext,
      provider: converted.provider,
      byteSize: stored.byteSize,
      templateId: template.id,
      stubbed: converted.stubbed,
    },
  });

  return {
    ok: true,
    id: renderId,
    contentType: ext,
    byteSize: stored.byteSize,
    downloadUrl,
    renderedAt: new Date().toISOString(),
    provider: converted.provider,
    stubbed: converted.stubbed,
  };
}

/** DOCX→PDF provider status for the export panel banner. */
export { getDocxToPdfProviderStatus };

/**
 * Lightweight check for the export panel — tells the UI whether the
 * proposal's template supports the .docx render path so we can show
 * the right buttons.
 */
// BL-FB-CM-GATE — surface the gate state so the ExportPanel can show
// the user why a render might refuse and offer the override toggle.
export { getComplianceGateStatus };

// BL-FB-CM-GATE — render the compliance crosswalk as a standalone PDF.
// Designed to ship with the proposal submission package as evidence of
// Section L/M traceability. The crosswalk is NEVER gated — operators
// often need to print it precisely to discuss the unaddressed rows.
export async function renderComplianceCrosswalk(
  organizationId: string,
  user: ExportActor,
  proposalId: string,
): Promise<PdfRenderResult> {
  // Verify ownership + load proposal + opportunity context.
  const [propRow] = await db
    .select({
      id: proposals.id,
      title: proposals.title,
      agency: opportunities.agency,
      solicitationNumber: opportunities.solicitationNumber,
    })
    .from(proposals)
    .innerJoin(
      opportunities,
      and(eq(opportunities.id, proposals.opportunityId), eq(opportunities.organizationId, proposals.organizationId)),
    )
    .where(
      and(
        eq(proposals.id, proposalId),
        eq(proposals.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!propRow) return { ok: false, error: "Proposal not found." };

  const [orgRow] = await db
    .select({ name: organizations.name })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (!orgRow) return { ok: false, error: "Organization not found." };

  // Pull every compliance item + its mapped section title + attached
  // evidence in a single pass per table (no N+1).
  const itemRows = await db
    .select({
      id: complianceItems.id,
      category: complianceItems.category,
      number: complianceItems.number,
      requirementText: complianceItems.requirementText,
      rfpPageReference: complianceItems.rfpPageReference,
      proposalSectionId: complianceItems.proposalSectionId,
      proposalPageReference: complianceItems.proposalPageReference,
      status: complianceItems.status,
      ordering: complianceItems.ordering,
      sectionTitle: proposalSections.title,
      sectionOrdering: proposalSections.ordering,
    })
    .from(complianceItems)
    .leftJoin(
      proposalSections,
      eq(proposalSections.id, complianceItems.proposalSectionId),
    )
    .where(and(eq(proposalSections.organizationId, organizationId), eq(complianceItems.proposalId, proposalId), eq(complianceItems.organizationId, organizationId)))
    .orderBy(asc(complianceItems.ordering));

  const evidenceByItem = new Map<
    string,
    { kind: string; label: string }[]
  >();
  if (itemRows.length > 0) {
    const evidenceRows = await db
      .select({
        complianceItemId: complianceItemEvidence.complianceItemId,
        kind: complianceItemEvidence.kind,
        label: complianceItemEvidence.label,
      })
      .from(complianceItemEvidence)
      .where(
        eq(
          complianceItemEvidence.organizationId,
          organizationId,
        ),
      );
    for (const e of evidenceRows) {
      const arr = evidenceByItem.get(e.complianceItemId) ?? [];
      arr.push({ kind: e.kind, label: e.label });
      evidenceByItem.set(e.complianceItemId, arr);
    }
  }

  const html = renderCrosswalkHtml({
    organization: { name: orgRow.name },
    proposal: {
      title: propRow.title,
      agency: propRow.agency ?? "",
      solicitationNumber: propRow.solicitationNumber ?? "",
    },
    items: itemRows.map((r) => ({
      id: r.id,
      category: r.category,
      number: r.number,
      requirementText: r.requirementText,
      rfpPageReference: r.rfpPageReference,
      sectionTitle: r.sectionTitle ?? null,
      sectionOrdering: r.sectionOrdering ?? null,
      proposalPageReference: r.proposalPageReference,
      status: r.status,
      evidence: evidenceByItem.get(r.id) ?? [],
    })),
    generatedAt: new Date(),
  });

  // Render via the PDF provider (stub → returns HTML; live → real PDF).
  let rendered;
  try {
    const provider = getPdfProvider();
    rendered = await provider.render(html);
  } catch (err) {
    log.error("[renderComplianceCrosswalkAction]", "provider.render failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "PDF render failed.",
    };
  }

  const renderId = crypto.randomUUID();
  const storageKey = `org/${organizationId}/proposal/${proposalId}/crosswalk/${renderId}.${
    rendered.contentType === "application/pdf" ? "pdf" : "html"
  }`;
  let stored;
  try {
    const storage = getStorageProvider();
    stored = await storage.put({
      key: storageKey,
      bytes: rendered.bytes,
      contentType: rendered.contentType,
    });
  } catch (err) {
    log.error("[renderComplianceCrosswalkAction]", "storage.put failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Storage write failed.",
    };
  }

  const downloadUrl = `/api/proposals/${proposalId}/pdf/${renderId}`;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60_000);

  try {
    await db.insert(proposalPdfRenders).values({
      id: renderId,
      proposalId,
      organizationId,
      templateId: null,
      renderedByUserId: user.id,
      storagePath: stored.storagePath,
      contentType: rendered.contentType === "application/pdf" ? "pdf" : "html",
      byteSize: stored.byteSize,
      pageCount: rendered.pageCount,
      provider: rendered.provider,
      downloadUrl,
      expiresAt,
    });
  } catch (err) {
    log.error("[renderComplianceCrosswalkAction]", "insert failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to record render.",
    };
  }

  await recordRead({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "proposal.compliance.crosswalk.render",
    resourceType: "proposal",
    resourceId: proposalId,
    metadata: {
      renderId,
      itemCount: itemRows.length,
      provider: rendered.provider,
      byteSize: stored.byteSize,
    },
  });

  return {
    ok: true,
    id: renderId,
    contentType: rendered.contentType,
    provider: rendered.provider,
    stubbed: rendered.stubbed,
    byteSize: stored.byteSize,
    downloadUrl,
    renderedAt: new Date().toISOString(),
  };
}

export async function getProposalExportCapability(
  organizationId: string,
  proposalId: string,
): Promise<{
  hasDocxTemplate: boolean;
  hasHtmlTemplate: boolean;
  templateName: string;
}> {
  const [row] = await db
    .select({
      kind: proposalTemplates.kind,
      docxStoragePath: proposalTemplates.docxStoragePath,
      name: proposalTemplates.name,
    })
    .from(proposals)
    .innerJoin(
      proposalTemplates,
      and(eq(proposalTemplates.id, proposals.templateId), eq(proposalTemplates.organizationId, proposals.organizationId)),
    )
    .where(
      and(
        eq(proposals.id, proposalId),
        eq(proposals.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!row) {
    return { hasDocxTemplate: false, hasHtmlTemplate: false, templateName: "" };
  }
  return {
    hasDocxTemplate: row.kind === "docx" && row.docxStoragePath !== "",
    hasHtmlTemplate: row.kind === "html",
    templateName: row.name,
  };
}

/**
 * BL-STAB-2f — a template's .docx for a render: this organization's file,
 * the one checked at upload (size and ETag), never one swapped since.
 */
async function readTemplateFile(organizationId: string, storagePath: string): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; error: string }> {
  let read: Awaited<ReturnType<typeof getVerifiedObject>>;
  try {
    read = await getVerifiedObject({ organizationId, storagePath });
  } catch (err) {
    log.warn("[readTemplateFile]", "storage read failed", { organizationId, error: err });
    return { ok: false, error: "File storage could not be reached just now. Try the export again in a minute." };
  }
  if (read.ok) return { ok: true, bytes: read.bytes };
  return {
    ok: false,
    error:
      read.reason === "changed"
        ? "The template file changed after it was uploaded; upload it again on the template settings page."
        : "Template file bytes are no longer in storage — re-upload the .docx on the template settings page.",
  };
}
