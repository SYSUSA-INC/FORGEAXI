"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeChildHref } from "@/lib/nav-active";
import { INTEL_TABS, type IntelTabGroup } from "@/lib/nav-workspaces";

/**
 * BL-NAV-INTEL — the tabs under a Platform Intelligence page's header:
 * the pages one menu item stands for (Market research, Insights, Win/loss
 * lessons). Each tab is a link to its own page, so addresses, bookmarks
 * and the back button work as before. Ice marks the tab you are on.
 */
export function IntelTabs({ group }: { group: IntelTabGroup }) {
  const pathname = usePathname() ?? "";
  const tabs = INTEL_TABS[group];
  const active = activeChildHref(tabs, pathname, "");
  return (
    <nav aria-label="Sections" className="mb-6 flex flex-wrap items-center gap-1 border-b border-layer/10">
      {tabs.map((t) => {
        const on = t.href === active;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`relative inline-flex items-center px-3 py-2.5 font-mono text-[11px] uppercase tracking-label transition-colors ${on ? "text-text" : "text-muted hover:text-text"}`}
          >
            {t.label}
            {on ? <span className="absolute -bottom-px left-0 right-0 h-[2px] bg-cobalt-400" /> : null}
          </Link>
        );
      })}
    </nav>
  );
}
