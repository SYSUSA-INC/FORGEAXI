import { redirect } from "next/navigation";

/**
 * BL-NAV-DASHBOARD (owner, 2026-12-05) — the opportunities list is the
 * Dashboard at `/` now. This address stays for old links and the
 * pipeline's numbers (`?stage=`, `?days=`, `?view=`), which carry over.
 */
export default function OpportunitiesPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (typeof v === "string") q.set(k, v);
  }
  const qs = q.toString();
  redirect(qs ? `/?${qs}` : "/");
}
