/**
 * BL-REVIEW-PAGE — how many of the opportunity's fields a document gave,
 * for the review page's "n of 18 fields read from the document". Pure.
 */
import type { InitialOpportunity } from "@/app/(app)/opportunities/OpportunityForm";

/** The fields a document can fill (not the stage, owner or Pwin, which are the team's). */
export const DOCUMENT_FIELDS = [
  "title", "agency", "office", "solicitationNumber", "noticeId", "sourceUrl", "valueLow", "valueHigh", "naicsCode",
  "pscCode", "setAside", "contractType", "placeOfPerformance", "incumbent", "description", "responseDueDate", "releaseDate", "awardDate",
] as const;

export const READABLE_FIELDS = DOCUMENT_FIELDS.length;

export function fieldsRead(values: Partial<InitialOpportunity>): number {
  return DOCUMENT_FIELDS.filter((f) => String(values[f] ?? "").trim().length > 0).length;
}
