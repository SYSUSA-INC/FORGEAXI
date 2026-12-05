import Link from "next/link";
import { PARTNER_LINK_REFUSAL_TEXT } from "@/lib/access-request-logic";
import { loadPartnerLink } from "@/lib/partner-request-links";
import { RequestAccessForm } from "../../RequestAccessForm";

export const dynamic = "force-dynamic";

/**
 * BL-ACCESS-REQUEST phase 4 (docs/design/BL-ACCESS-REQUEST.md §7.4) — a
 * partner user's colleague opens the link they were sent. It names the
 * customer, the opportunity and the partner company, because whoever holds
 * it was sent it on purpose; nothing here lets anyone browse customers or
 * opportunities. The form uses the link once; the request then goes to
 * the customer's admins after the address is confirmed.
 */
export default async function PartnerRequestPage({ params }: { params: { token: string } }) {
  const link = await loadPartnerLink(params.token);

  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center px-4 py-12">
      <div className="aur-card w-full max-w-md overflow-hidden">
        <div className="px-8 py-10">
          {link.ok ? (
            <>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-text">Join {link.customerName}&apos;s pursuit</h1>
              <p className="mt-2 text-sm text-muted">
                {link.makerName || "A colleague"} invited you to work with {link.customerName} on <strong className="text-text">{link.opportunityTitle}</strong>,
                as {link.companyName}. Tell them who you are; once you confirm your email, {link.customerName}&apos;s admins approve it or tell you why
                not.
              </p>
              <RequestAccessForm partnerLink={{ token: params.token, customerName: link.customerName }} />
            </>
          ) : (
            <>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-text">This link no longer works</h1>
              <p className="mt-2 text-sm text-muted">
                {link.refusal === "unknown" ? "This link is not valid. Check you copied all of it, or ask the colleague who sent it for a new one." : PARTNER_LINK_REFUSAL_TEXT[link.refusal]}
              </p>
            </>
          )}
          <Link href="/sign-in" className="aur-link mt-6">
            Already have an account? Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
