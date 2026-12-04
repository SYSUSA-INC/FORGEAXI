import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { safeRedirectTarget } from "@/lib/safe-redirect";
import { environmentsOf, lastEnvironmentOf } from "@/lib/session-environment";
import { ChooseEnvironmentForm } from "./ChooseEnvironmentForm";

export const dynamic = "force-dynamic";

/**
 * BL-ACCESS-REQUEST phase 1 — "Choose an environment": after the password
 * and the second step, for a person with more than one. Nothing of any
 * environment loads behind it. A session already in one goes on; to change
 * it, the person uses Switch environment, which signs in again.
 */
export default async function ChooseEnvironmentPage({ searchParams }: { searchParams: { callbackUrl?: string } }) {
  const target = safeRedirectTarget(searchParams.callbackUrl);
  const session = await auth();
  if (!session?.user) redirect("/sign-in");
  if (session.user.mfa !== "ok") redirect("/sign-in/verify");
  if (session.user.organizationId) redirect(target);

  const [all, last] = await Promise.all([environmentsOf(session.user.id), lastEnvironmentOf(session.user.id)]);
  if (all.length === 0) redirect("/onboarding");
  const choices = all.map((e) => ({ id: e.organizationId, name: e.name, role: e.role, lastUsed: e.organizationId === last }));

  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center px-4 py-12">
      <div className="aur-card w-full max-w-md overflow-hidden">
        <div className="px-8 py-10">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-text">Choose an environment</h1>
          <p className="mt-2 text-sm text-muted">
            Signed in as <span className="text-text">{session.user.email}</span>. You work in one environment at a time. To change it later, use Switch environment in the account menu; you will be asked to sign in again.
          </p>
          <ChooseEnvironmentForm choices={choices} callbackUrl={target} />
          <form
            className="mt-6"
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/sign-in" });
            }}
          >
            <button type="submit" className="aur-link font-mono text-[10px] uppercase tracking-widest">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
