import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { RequestAccessForm } from "./RequestAccessForm";

export const dynamic = "force-dynamic";

/**
 * BL-ACCESS-REQUEST phase 2a — the public Request access page
 * (docs/design/BL-ACCESS-REQUEST.md §4.1). A company person asks to join
 * their company's ForgeAXI with their work email; the request reaches
 * the company's admins once the address is confirmed.
 */
export default async function RequestAccessPage() {
  const session = await auth();
  if (session?.user) redirect("/");

  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center px-4 py-12">
      <div className="aur-card w-full max-w-md overflow-hidden">
        <div className="px-8 py-10">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-text">Request access</h1>
          <p className="mt-2 text-sm text-muted">
            Ask to join your company&apos;s ForgeAXI. We confirm your work email first; then your request goes to your company&apos;s admin, who
            approves it or tells you why not.
          </p>
          <RequestAccessForm />
          <Link href="/sign-in" className="aur-link mt-6">
            Already have an account? Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
