/**
 * BL-REVIEW-PAGE — how many of the opportunity's fields a document gave,
 * for the review page's "n of 18 fields read from the document". Pure.
 */
import type { InitialOpportunity } from "@/app/(app)/opportunities/OpportunityForm";
import { samNoticeUrl } from "@/lib/opportunity-source";
import { detailsFrom } from "@/lib/solicitation-details";

/** The fields a document can fill (not the stage, owner or Pwin, which are the team's). */
export const DOCUMENT_FIELDS = [
  "title", "agency", "office", "solicitationNumber", "noticeId", "sourceUrl", "valueLow", "valueHigh", "naicsCode",
  "pscCode", "setAside", "contractType", "placeOfPerformance", "incumbent", "description", "responseDueDate", "releaseDate", "awardDate",
] as const;

export const READABLE_FIELDS = DOCUMENT_FIELDS.length;

export function fieldsRead(values: Partial<InitialOpportunity>): number {
  return DOCUMENT_FIELDS.filter((f) => String(values[f] ?? "").trim().length > 0).length;
}

/** The document as the review page reads it. */
export type ReviewDocument = {
  title: string;
  fileName: string;
  agency: string;
  office: string;
  solicitationNumber: string;
  noticeId: string;
  naicsCode: string;
  setAside: string;
  responseDueDate: Date | null;
  postedDate: Date | null;
  extractedDetails: unknown;
};

function day(d: Date | null): string {
  return d ? d.toISOString().slice(0, 10) : "";
}

/**
 * The form's starting values from what was read (BL-EXTRACT-FIELDS).
 * BL-STAB-14b item 7: the only way a document becomes an opportunity, so
 * the SAM.gov link falls back to the notice id, as the retired "Convert
 * to opportunity" did.
 */
export function initialFromDocument(doc: ReviewDocument): InitialOpportunity {
  const read = detailsFrom(doc.extractedDetails);
  const noticeId = doc.noticeId || read.noticeId;
  return {
    title: doc.title || doc.fileName.replace(/\.[^.]+$/, ""),
    agency: doc.agency,
    office: doc.office,
    solicitationNumber: doc.solicitationNumber,
    noticeId,
    sourceUrl: read.sourceUrl || samNoticeUrl(noticeId),
    valueLow: read.valueLow,
    valueHigh: read.valueHigh,
    naicsCode: doc.naicsCode,
    pscCode: read.pscCode,
    setAside: doc.setAside,
    contractType: read.contractType,
    placeOfPerformance: read.placeOfPerformance,
    incumbent: read.incumbent,
    description: read.description,
    responseDueDate: day(doc.responseDueDate),
    releaseDate: day(doc.postedDate) || read.releaseDate,
    awardDate: read.awardDate,
    stage: "identified",
  };
}
