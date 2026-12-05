import { signOut } from "@/auth";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/shell/ThemeToggle";

/**
 * BL-ACCESS-REQUEST phase 3a (design §7.1) — the Partner workspace sits
 * outside the app shell: a partner user gets no navigation to anything
 * else, because every other screen refuses them.
 */
export default function PartnerWorkLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-text">
      <header className="flex items-center justify-between gap-3 border-b border-layer/10 px-4 py-4 md:px-8">
        <div className="flex items-center gap-3">
          <Logo height={30} priority />
          <span className="font-mono text-[10px] uppercase tracking-label text-muted">Partner workspace</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/sign-in?switch=1" });
            }}
          >
            <button type="submit" className="aur-link font-mono text-[10px] uppercase tracking-label">
              Switch environment
            </button>
          </form>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/sign-in" });
            }}
          >
            <button type="submit" className="aur-link font-mono text-[10px] uppercase tracking-label">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-8 md:px-8">{children}</main>
    </div>
  );
}
