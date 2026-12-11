/**
 * Which sidebar link is the page (moved out of `NavContent.tsx` so it is
 * tested; BL-NAV-INTEL added `also`).
 *
 * A link matches its own path and every path under it. A query-tab link
 * (`/pipeline/identify?tab=scout`) matches only when the page carries
 * every parameter it names (BL-NAV-LIFECYCLE 1b). A link may also name
 * other pages it stands for (`also`): BL-NAV-INTEL folds several pages
 * into one menu item as tabs, so "Market research" stays lit on each of
 * its tabs. Among the links that match, the most specific wins
 * (BL-NAV-RESTORE). Pure; client-safe.
 */

export type NavLinkLike = { href: string; also?: readonly string[] };

export function hrefMatches(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  const cleanHref = href.split("?")[0]!;
  if (cleanHref === "/") return pathname === "/";
  return pathname === cleanHref || pathname.startsWith(cleanHref + "/");
}

function pathMatches(pathname: string | null, search: string, href: string): boolean {
  const [path, query] = href.split("?");
  if (!hrefMatches(pathname, path!)) return false;
  if (!query) return true;
  const have = new URLSearchParams(search);
  for (const [k, v] of new URLSearchParams(query)) if (have.get(k) !== v) return false;
  return true;
}

/** How specifically `item` matches the page (its longest matching address), or -1. */
function matchLength(pathname: string | null, search: string, item: NavLinkLike): number {
  let best = -1;
  for (const href of [item.href, ...(item.also ?? [])]) {
    if (pathMatches(pathname, search, href) && href.length > best) best = href.length;
  }
  return best;
}

/** The link, or one of the pages it stands for, is the page. */
export function itemMatches(pathname: string | null, search: string, item: NavLinkLike): boolean {
  return matchLength(pathname, search, item) >= 0;
}

/** The href of the most specific link that matches the page, or null. */
export function activeChildHref(children: readonly NavLinkLike[], pathname: string | null, search: string): string | null {
  let best: string | null = null;
  let bestLength = -1;
  for (const c of children) {
    const n = matchLength(pathname, search, c);
    if (n > bestLength) {
      best = c.href;
      bestLength = n;
    }
  }
  return best;
}
