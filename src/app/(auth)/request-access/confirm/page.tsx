import Link from "next/link";
import { ConfirmAccessButton } from "./ConfirmAccessButton";

export const dynamic = "force-dynamic";

/**
 * BL-ACCESS-REQUEST phase 2a — where the confirmation email's link lands
 * (docs/design/BL-ACCESS-REQUEST.md §4.1). Opening the page confirms
 * nothing: the person presses the button, so a mail scanner that opens
 * links cannot confirm for them.
 */
export default function ConfirmAccessRequestPage({ searchParams }: { searchParams: { id?: string; token?: string } }) {
  const id = typeof searchParams.id === "string" ? searchParams.id : "";
  const token = typeof searchParams.token === "string" ? searchParams.token : "";

  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center px-4 py-12">
      <div className="aur-card w-full max-w-md overflow-hidden">
        <div className="px-8 py-10">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-text">Confirm your request</h1>
          {id && token ? (
            <>
              <p className="mt-2 text-sm text-muted">Confirm this is your address and your request for access goes on.</p>
              <ConfirmAccessButton id={id} token={token} />
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">This link is incomplete. Open the link from the email again, or ask for access again.</p>
          )}
          <Link href="/request-access" className="aur-link mt-6">
            Ask for access again
          </Link>
        </div>
      </div>
    </div>
  );
}
