import { redirect } from "next/navigation";
import { OAUTH_ERROR_MESSAGES } from "@/lib/oauth-policy";
import Link from "next/link";
import { auth } from "@/auth";
import { ResendVerification } from "@/components/auth/ResendVerification";
import { SsoButtons } from "@/components/auth/SsoButtons";
import { safeRedirectTarget } from "@/lib/safe-redirect";
import { SignInForm } from "./SignInForm";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: { error?: string; callbackUrl?: string; verified?: string; email?: string; switch?: string };
}) {
  // Validate callbackUrl — only allow same-origin relative paths.
  // Anything off-origin / protocol-relative / pointing at an API
  // route falls back to "/". Prevents phishing redirects.
  const safeCallback = safeRedirectTarget(searchParams.callbackUrl);

  const session = await auth();
  if (session?.user) {
    redirect(safeCallback);
  }

  const verified = searchParams.verified === "1";
  const error = searchParams.error;

  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center px-4 py-12">
      <div className="aur-card w-full max-w-md overflow-hidden">
        <div className="px-8 py-10">
          <div className="font-mono text-[10px] uppercase tracking-label text-muted">Framework for Optimized Response Generation &amp; Execution</div>

          <h1 className="mt-8 font-display text-2xl font-semibold tracking-tight text-text">
            Sign in to ForgeAXI
          </h1>
          <p className="mt-2 text-sm text-muted">
            Use your email and password.
          </p>

          {verified ? (
            <div className="mt-6 rounded-md border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[11px] text-emerald">
              Email verified. You can now sign in.
            </div>
          ) : null}

          {searchParams.switch === "1" ? (
            <div className="mt-6 rounded-md border border-layer/15 bg-concrete px-3 py-2 font-mono text-[11px] text-text">
              Sign in again to choose another environment.
            </div>
          ) : null}

          {error ? (
            <div className="mt-6 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
              {errorMessage(error)}
            </div>
          ) : null}
          {error === "unverified_email" ? <ResendVerification email={searchParams.email ?? ""} /> : null}

          <SignInForm callbackUrl={safeCallback} />

          <div className="relative my-6 flex items-center">
            <span className="h-px flex-1 bg-layer/10" />
            <span className="px-3 font-mono text-[10px] uppercase tracking-label text-muted">
              or
            </span>
            <span className="h-px flex-1 bg-layer/10" />
          </div>

          <SsoButtons callbackUrl={safeCallback} mode="sign-in" />

          <div className="mt-4 flex justify-between font-mono text-[11px]">
            <Link href="/forgot-password" className="text-muted hover:text-text">
              Forgot password?
            </Link>
            <Link href="/sign-up" className="text-teal hover:underline">
              Create account
            </Link>
          </div>

          {/* BL-ACCESS-REQUEST phase 2b — a company person asks to join. */}
          <p className="mt-3 text-center font-mono text-[11px] text-muted">
            No account?{" "}
            <Link href="/request-access" className="text-teal hover:underline">
              Request access
            </Link>
          </p>

          <p className="mt-8 text-center text-[11px] text-subtle">
            By signing in you agree to the ForgeAXI terms of service.
          </p>
        </div>
      </div>
    </div>
  );
}

function errorMessage(error: string): string {
  // BL-STAB-8a-0 — the OAuth policy's refusals, by their query value.
  if (OAUTH_ERROR_MESSAGES[error]) return OAUTH_ERROR_MESSAGES[error]!;
  switch (error) {
    case "unverified_email":
      // BL-STAB-8b-1 — shown only after a right password on an unverified address.
      return "Verify your email address first: use the link we sent you, or ask for a new one below.";
    case "CredentialsSignin":
      return "Invalid email or password.";
    case "AccessDenied":
      return "Access denied. Your account is not authorized.";
    case "Verification":
      return "Sign-in link expired or already used.";
    case "Configuration":
      return "Authentication is not configured correctly. Contact an administrator.";
    default:
      return "Sign-in failed. Please try again.";
  }
}
