import { redirect } from "next/navigation";

/**
 * BL-NAV-LIFECYCLE — Create lives under Pipeline → Identify; the proposal
 * launcher's hand-off survives. BL-REVIEW-PAGE (owner, 2026-12-04, "A link
 * to an empty review page") — New opportunity is the review page, empty,
 * for entering one by hand.
 */
export default function NewOpportunityPage({ searchParams }: { searchParams: { afterCreate?: string } }) {
  redirect(searchParams.afterCreate === "proposal" ? "/pipeline/review?afterCreate=proposal" : "/pipeline/review");
}
