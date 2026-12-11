/**
 * BL-NAV-INTEL — the Platform Intelligence menu, 14 items to 5: which
 * items it holds, the pages that left it are still in ⌘K, and the
 * sidebar lights the item a tab belongs to, never the dashboard's.
 */
import { describe, expect, it } from "vitest";
import { activeChildHref, itemMatches } from "@/lib/nav-active";
import { INTEL_TABS, NAV_BY_WORKSPACE, WORK_SHORTCUTS } from "@/lib/nav-workspaces";

const intel = NAV_BY_WORKSPACE.work.find((g) => g.id === "intel")!;
const items = intel.children ?? [];

describe("BL-NAV-INTEL — the Platform Intelligence menu", () => {
  it("has five items, in the owner's order and names", () => {
    expect(items.map((c) => c.label)).toEqual(["Companies", "Market research", "Insights", "Win/loss lessons", "Knowledge"]);
  });

  it("every page that left the menu is a tab of an item or a ⌘K shortcut", () => {
    const tabs = Object.values(INTEL_TABS).flatMap((t) => t.map((x) => x.href));
    const shortcuts = WORK_SHORTCUTS.map((s) => s.href);
    for (const href of [
      "/companies/new",
      "/intelligence/lessons",
      "/intelligence/firms",
      "/intelligence/watchlist",
      "/intelligence/saved-searches",
      "/reports",
      "/knowledge-base/import",
      "/knowledge-base/usaspending",
      "/knowledge-base/new",
    ]) {
      expect(shortcuts).toContain(href);
    }
    for (const href of ["/intelligence/firms", "/intelligence/watchlist", "/intelligence/saved-searches", "/reports", "/intelligence/lessons"]) {
      expect(tabs).toContain(href);
    }
  });

  it("each tab lights the item it belongs to, not the dashboard under the same path", () => {
    const lit = (path: string) => items.find((c) => c.href === activeChildHref(items, path, ""))?.label;
    expect(lit("/intelligence")).toBe("Insights");
    expect(lit("/reports")).toBe("Insights");
    expect(lit("/intelligence/firms")).toBe("Market research");
    expect(lit("/intelligence/saved-searches")).toBe("Market research");
    expect(lit("/intelligence/awards")).toBe("Market research");
    expect(lit("/intelligence/lessons")).toBe("Win/loss lessons");
    expect(lit("/intelligence/losses")).toBe("Win/loss lessons");
    expect(lit("/companies/new")).toBe("Companies");
    expect(lit("/knowledge-base/usaspending")).toBe("Knowledge");
    expect(lit("/pipeline")).toBeUndefined();
  });
});

describe("nav-active", () => {
  it("a query-tab link matches only with its parameters, and the most specific link wins", () => {
    const kids = [{ href: "/pipeline/identify" }, { href: "/pipeline/identify?tab=scout" }];
    expect(activeChildHref(kids, "/pipeline/identify", "tab=scout&source=ebuy")).toBe("/pipeline/identify?tab=scout");
    expect(activeChildHref(kids, "/pipeline/identify", "tab=create")).toBe("/pipeline/identify");
    expect(itemMatches("/reportsx", "", { href: "/reports" })).toBe(false);
    expect(itemMatches("/", "", { href: "/" })).toBe(true);
    expect(itemMatches("/x", "", { href: "/" })).toBe(false);
  });

  it("a tab of a group lights its own tab", () => {
    expect(activeChildHref(INTEL_TABS.insights, "/intelligence", "")).toBe("/intelligence");
    expect(activeChildHref(INTEL_TABS.insights, "/reports", "")).toBe("/reports");
    expect(activeChildHref(INTEL_TABS.market, "/intelligence/firms", "")).toBe("/intelligence/firms");
  });
});
