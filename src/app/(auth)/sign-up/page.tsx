import { redirect } from "next/navigation";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { allowlist, organizations } from "@/db/schema";
import { SsoButtons } from "@/components/auth/SsoButtons";
import {
  anySignupAllowed,
  selfServiceRegistrationAllowed,
} from "@/lib/signup-mode";
import { inviteAwaitsApproval } from "@/lib/email-domain";
import { peekToken } from "@/lib/tokens";
import { SignUpForm } from "./SignUpForm";

export const dynamic = "force-dynamic";

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: { sent?: string; invite?: string; id?: string };
}) {
  const session = await auth();
  if (session?.user) redirect("/");

  const pending = searchParams.sent === "1";
  const inviteToken = searchParams.invite;
  const inviteId = searchParams.id;

  let invite: {
    id: string;
    email: string;
    role: string;
    organizationName: string;
    expired?: boolean;
    consumed?: boolean;
    /** BL-AUTH-DOMAIN — held for platform approval; no details shown. */
    awaitingApproval?: boolean;
  } | null = null;

  if (inviteToken && inviteId) {
    const [row] = await db
      .select({
        id: allowlist.id,
        email: allowlist.email,
        role: allowlist.role,
        consumedAt: allowlist.consumedAt,
        revoked: allowlist.revoked,
        crossDomain: allowlist.crossDomain,
        platformApprovedAt: allowlist.platformApprovedAt,
        orgName: organizations.name,
      })
      .from(allowlist)
      .innerJoin(organizations, eq(organizations.id, allowlist.organizationId))
      .where(eq(allowlist.id, inviteId))
      .limit(1);

    // BL-TENANT-AUDIT 2026-09: this page is public and the row is looked
    // up by invite id, so nothing about the invitee or the org is shown
    // until the token in the link actually matches a live invite token.
    // A consumed invite has no token left to match; it gets a generic
    // "already used" state with no details.
    if (row && !row.revoked) {
      if (row.consumedAt) {
        invite = { id: row.id, email: "", role: "", organizationName: "", consumed: true };
      } else if (inviteAwaitsApproval(row)) {
        // No token is ever issued for a held invite, but an old link from
        // before the tenant's domains changed could still carry one.
        invite = { id: row.id, email: "", role: "", organizationName: "", awaitingApproval: true };
      } else if (await peekToken("invite", row.id, inviteToken)) {
        invite = {
          id: row.id,
          email: row.email,
          role: row.role,
          organizationName: row.orgName,
          consumed: false,
        };
      }
    }
  }

  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center px-4 py-12">
      <div className="aur-card w-full max-w-md overflow-hidden">
        <div className="px-8 py-10">
          <div className="font-mono text-[10px] uppercase tracking-label text-muted">Framework for Optimized Response Generation &amp; Execution</div>

          {pending ? (
            <>
              <h1 className="mt-8 font-display text-2xl font-semibold tracking-tight text-text">
                Check your inbox
              </h1>
              <p className="mt-2 text-sm text-muted">
                We sent a verification link. Click it to confirm your email, then sign in.
                The link expires in 24 hours.
              </p>
              <Link
                href="/sign-in"
                className="aur-link mt-6"
              >
                Go to sign in
              </Link>
            </>
          ) : inviteToken && inviteId && !invite ? (
            <>
              <h1 className="mt-8 font-display text-2xl font-semibold tracking-tight text-text">
                Invitation not found
              </h1>
              <p className="mt-2 text-sm text-muted">
                This invite link is invalid or has been revoked. Ask your admin to resend it.
              </p>
              <Link
                href="/sign-in"
                className="aur-link mt-6"
              >
                Go to sign in
              </Link>
            </>
          ) : invite?.awaitingApproval ? (
            <>
              <h1 className="mt-8 font-display text-2xl font-semibold tracking-tight text-text">
                Invitation awaiting approval
              </h1>
              <p className="mt-2 text-sm text-muted">
                Your email domain is not part of the organization that invited
                you, so a platform administrator has to approve the invitation
                first. You will receive an email with a working link once that
                happens.
              </p>
              <Link
                href="/sign-in"
                className="aur-link mt-6"
              >
                Go to sign in
              </Link>
            </>
          ) : invite?.consumed ? (
            <>
              <h1 className="mt-8 font-display text-2xl font-semibold tracking-tight text-text">
                Invitation already used
              </h1>
              <p className="mt-2 text-sm text-muted">
                This invitation has already been accepted. Sign in to access your workspace.
              </p>
              <Link
                href="/sign-in"
                className="aur-btn aur-btn-primary mt-6 flex w-full items-center justify-center py-3 text-sm"
              >
                Sign in
              </Link>
            </>
          ) : invite ? (
            <>
              <div className="mt-8 rounded-md border border-teal-400/30 bg-teal-400/5 px-3 py-2 font-mono text-[11px] text-teal-400">
                You&apos;re invited to <strong>{invite.organizationName}</strong> as {invite.role}.
              </div>
              <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-text">
                Accept your invitation
              </h1>
              <p className="mt-2 text-sm text-muted">
                Finish creating your account to join the workspace.
              </p>
              <SignUpForm
                invite={{
                  id: invite.id,
                  token: inviteToken!,
                  email: invite.email,
                }}
              />
            </>
          ) : !anySignupAllowed() ? (
            <>
              <h1 className="mt-8 font-display text-2xl font-semibold tracking-tight text-text">
                Sign-up is disabled
              </h1>
              <p className="mt-2 text-sm text-muted">
                Account creation is currently turned off. If you have an
                existing account, sign in below. If you need access, contact{" "}
                <a
                  href="mailto:support@sysgov.com"
                  className="text-teal hover:underline"
                >
                  support@sysgov.com
                </a>
                .
              </p>
              <Link
                href="/sign-in"
                className="aur-btn aur-btn-primary mt-6 flex w-full items-center justify-center py-3 text-sm"
              >
                Sign in
              </Link>
            </>
          ) : !selfServiceRegistrationAllowed() ? (
            <>
              <h1 className="mt-8 font-display text-2xl font-semibold tracking-tight text-text">
                Invitation required
              </h1>
              <p className="mt-2 text-sm text-muted">
                ForgeAXI is currently invite-only. If your organization is on the
                platform, ask an admin to send you an invite — the link they
                send will land you on this page with everything filled in.
              </p>
              {/* BL-ACCESS-REQUEST phase 2b */}
              <p className="mt-2 text-sm text-muted">
                No account?{" "}
                <Link href="/request-access" className="aur-link">
                  Request access
                </Link>{" "}
                and your company&apos;s admin gets your request.
              </p>
              <p className="mt-4 text-sm text-muted">
                Evaluating ForgeAXI for your organization? Request a 14-day
                trial with your company email and we&apos;ll set up a
                workspace for you.
              </p>
              {/* BL-AUTH-ABUSE Slice 2b */}
              <Link
                href="/request-trial"
                className="aur-btn aur-btn-primary mt-6 flex w-full items-center justify-center py-3 text-sm"
              >
                Request a trial
              </Link>
              <Link
                href="/sign-in"
                className="aur-link mt-3"
              >
                Already have an account? Sign in
              </Link>
            </>
          ) : (
            <>
              <h1 className="mt-8 font-display text-2xl font-semibold tracking-tight text-text">
                Create your account
              </h1>
              <p className="mt-2 text-sm text-muted">
                Use your work email. We&apos;ll send a link to verify it.
              </p>

              <SignUpForm />

              <div className="relative my-6 flex items-center">
                <span className="h-px flex-1 bg-layer/10" />
                <span className="px-3 font-mono text-[10px] uppercase tracking-label text-muted">
                  or
                </span>
                <span className="h-px flex-1 bg-layer/10" />
              </div>

              <SsoButtons mode="sign-up" />

              <p className="mt-6 text-center text-[12px] text-muted">
                Already have an account?{" "}
                <Link href="/sign-in" className="text-teal hover:underline">
                  Sign in
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
