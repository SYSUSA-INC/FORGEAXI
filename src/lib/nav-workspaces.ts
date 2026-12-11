/**
 * BL-NAV-WORKSPACES — three navigation workspaces, one per hat.
 *
 * The sidebar used to be a single tree with role-gated groups, so a
 * platform admin saw tenant work pages and platform pages side by side,
 * and a company admin saw admin pages mixed into everyday work. Now the
 * shell has three workspaces, each with only the menu items that role
 * needs, and a switcher for people who wear more than one hat:
 *
 *   work      — everyday proposal operations (every member)
 *   company   — the company admin console (org admins, superadmins)
 *   platform  — platform administration (superadmins only)
 *
 * The active workspace follows the URL: platform paths open the
 * platform workspace, company-admin paths the company console, and
 * everything else the work workspace — so links inside a workspace keep
 * you there, and a bookmark opens the right one. Pure; unit-tested.
 */
import type { NavVisibility } from "@/lib/nav-visibility";

export type Workspace = "work" | "company" | "platform";

export type WorkspaceNavItem = {
  href: string;
  label: string;
  /** Visible only to org admins (or superadmins). */
  admin?: boolean;
  /** BL-NAV-LIFECYCLE — sub-items (the stages under Pipeline, Scout and Create under Identify). */
  children?: WorkspaceNavItem[];
  /** BL-NAV-INTEL — other pages this item stands for (its tabs): the item stays lit on them. */
  also?: string[];
};

export type WorkspaceNavGroup = {
  id: string;
  label: string;
  icon: string;
  /** When set, the group has no expand affordance — it IS a link itself. */
  href?: string;
  admin?: boolean;
  superadmin?: boolean;
  needsWorkspace?: boolean;
  children?: WorkspaceNavItem[];
};

export type WorkspaceMeta = {
  key: Workspace;
  label: string;
  /** Brand subtitle in the sidebar. */
  subtitle: string;
  /** Where the switcher lands. */
  home: string;
  /** One-letter marker for the collapsed rail. */
  initial: string;
};

export const WORKSPACES: Record<Workspace, WorkspaceMeta> = {
  work: { key: "work", label: "Workspace", subtitle: "Proposal Ops", home: "/", initial: "W" },
  company: {
    key: "company",
    label: "Company admin",
    subtitle: "Company admin",
    home: "/users",
    initial: "C",
  },
  platform: {
    key: "platform",
    label: "Platform admin",
    subtitle: "Platform admin",
    home: "/admin",
    initial: "P",
  },
};

/**
 * Everyday proposal operations — what every member works in.
 *
 * BL-NAV-RESTORE — the everyday tree is the complete map of the product
 * again: every page a member can open is listed (imports and creates
 * included), and the pages an org admin administers sit in an
 * **Administration** group that only admins see (`admin: true`, filtered
 * by `visibleNavGroups`), so nothing needs a workspace switch. The
 * Company admin workspace remains as the admin-only console view.
 */
const WORK_NAV: WorkspaceNavGroup[] = [
  // BL-NAV-DASHBOARD (owner, 2026-12-05) — the Dashboard replaces the
  // Command Center at the top: the opportunities list with the panels no
  // other page shows. Opportunity Management opens with the Pipeline.
  { id: "dashboard", label: "Dashboard", icon: "▦", href: "/", needsWorkspace: true },
  {
    // BL-NAV-LIFECYCLE (FORGE II) — Opportunity Management replaces
    // Opportunities: Dashboard, then Pipeline with the seven stages of the
    // proposal lifecycle under it, Identify carrying Scout and Create.
    // Each stage is a page under /pipeline with the chevron on top.
    id: "opps",
    label: "Opportunity Management",
    icon: "✸",
    needsWorkspace: true,
    children: [
      {
        href: "/pipeline",
        label: "Pipeline",
        children: [
          {
            href: "/pipeline/identify",
            label: "Identify",
            children: [
              { href: "/pipeline/identify?tab=scout", label: "Scout" },
              { href: "/pipeline/identify?tab=create", label: "Create" },
            ],
          },
          { href: "/pipeline/evaluate", label: "Evaluate" },
          { href: "/pipeline/decide", label: "Decide" },
          { href: "/pipeline/capture", label: "Capture" },
          { href: "/pipeline/plan", label: "Plan" },
          { href: "/pipeline/develop", label: "Develop" },
          { href: "/pipeline/deliver", label: "Deliver" },
          { href: "/pipeline/measure", label: "Measure" },
        ],
      },
    ],
  },
  // The groups below stay as they were until the owner places them.
  {
    id: "customers",
    label: "Customer Relations",
    icon: "◎",
    needsWorkspace: true,
    children: [
      { href: "/contacts", label: "Customer contacts" },
      { href: "/contacts?owed=1", label: "Follow-ups owed" },
      { href: "/contacts?add=1", label: "New contact" },
      { href: "/contacts?import=1", label: "Import contacts" },
    ],
  },
  {
    id: "intel",
    label: "Platform Intelligence",
    icon: "◈",
    needsWorkspace: true,
    // BL-NAV-INTEL (owner, 2026-12-11) — 14 items became 5. Pages that
    // belong together are tabs of one item (`INTEL_TABS`); the add and
    // import pages are buttons on their page and stay in ⌘K.
    children: [
      { href: "/companies", label: "Companies" },
      { href: "/intelligence/awards", label: "Market research", also: ["/intelligence/firms", "/intelligence/watchlist", "/intelligence/saved-searches"] },
      { href: "/intelligence", label: "Insights", also: ["/reports"] },
      { href: "/intelligence/losses", label: "Win/loss lessons", also: ["/intelligence/lessons"] },
      { href: "/knowledge-base", label: "Knowledge" },
    ],
  },
  {
    id: "ops",
    label: "Operations Management",
    icon: "⚙",
    needsWorkspace: true,
    children: [
      { href: "/settings", label: "Settings" },
      { href: "/settings/integrations", label: "Integrations" },
      { href: "/settings/portals", label: "Portals" },
      { href: "/settings/ai-engine", label: "AI Engine" },
      { href: "/settings/company-model", label: "Company model" },
      { href: "/settings/security", label: "My sign-in" },
      { href: "/notifications", label: "Notifications" },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    icon: "◆",
    admin: true,
    needsWorkspace: true,
    children: [
      { href: "/users", label: "Users & Roles" },
      { href: "/users/security", label: "Members' sign-in" },
      { href: "/settings/billing", label: "Billing" },
      { href: "/settings/templates", label: "Templates" },
      { href: "/settings/api", label: "API access" },
      { href: "/notifications/rules", label: "Notification rules" },
      { href: "/audit-log", label: "Audit Log" },
    ],
  },
  {
    id: "help",
    label: "Help",
    icon: "?",
    children: [
      { href: "/help/user", label: "User guide" },
      { href: "/help/admin", label: "Admin guide", admin: true },
      { href: "/help/faq", label: "FAQ" },
    ],
  },
];

/**
 * BL-NAV-LIFECYCLE — the old Opportunities items that are no longer
 * menu items (and, BL-NAV-INTEL, the Platform Intelligence ones): the imports (reached from Scout), New Solicitation (the
 * Solicitations list folded into Evaluate in phase 2a), the proposals list (reached from Develop) and the
 * creates. ⌘K still offers them; nothing here is admin-only.
 */
export const WORK_SHORTCUTS: WorkspaceNavItem[] = [
  // BL-NAV-INTEL — the Platform Intelligence pages that are no longer menu items.
  { href: "/companies/new", label: "Add company" },
  { href: "/intelligence/firms", label: "8(a) firms" },
  { href: "/intelligence/watchlist", label: "Watchlist" },
  { href: "/intelligence/saved-searches", label: "Saved searches" },
  { href: "/reports", label: "Reports" },
  { href: "/intelligence/lessons", label: "Lessons" },
  { href: "/knowledge-base/new", label: "New knowledge entry" },
  { href: "/knowledge-base/import", label: "Import knowledge files" },
  { href: "/knowledge-base/usaspending", label: "Import from USAspending" },
  { href: "/pipeline/identify?tab=scout&source=sam", label: "Import from SAM.gov" },
  { href: "/pipeline/identify?tab=scout&source=ebuy", label: "Paste from eBuy" },
  { href: "/pipeline/identify?tab=scout&source=gsa", label: "Paste GSA email" },
  { href: "/pipeline/identify?tab=create", label: "New Solicitation" },
  { href: "/proposals", label: "In-flight Proposals" },
  { href: "/proposals/new", label: "New Proposal" },
];

/** The company admin console — only what an org admin administers. */
const COMPANY_NAV: WorkspaceNavGroup[] = [
  {
    id: "people",
    label: "People",
    icon: "◉",
    admin: true,
    needsWorkspace: true,
    children: [
      { href: "/users", label: "Users & Roles" },
      // BL-MFA-ADMIN — members' two-step sign-in.
      { href: "/users/security", label: "Members' sign-in" },
    ],
  },
  {
    id: "organization",
    label: "Organization",
    icon: "⚙",
    admin: true,
    needsWorkspace: true,
    children: [
      { href: "/settings", label: "Settings" },
      { href: "/settings/billing", label: "Billing" },
      { href: "/settings/templates", label: "Templates" },
      { href: "/settings/integrations", label: "Integrations" },
      { href: "/settings/portals", label: "Portals" },
      { href: "/settings/ai-engine", label: "AI Engine" },
      { href: "/settings/company-model", label: "Company model" },
      { href: "/settings/security", label: "My sign-in" },
      { href: "/settings/api", label: "API access" },
    ],
  },
  {
    id: "governance",
    label: "Governance",
    icon: "▤",
    admin: true,
    needsWorkspace: true,
    children: [
      { href: "/notifications/rules", label: "Notification rules" },
      { href: "/audit-log", label: "Audit Log" },
    ],
  },
  {
    id: "help",
    label: "Help",
    icon: "?",
    children: [{ href: "/help/admin", label: "Admin guide" }],
  },
];

/** Platform administration — superadmins only, no tenant work pages. */
const PLATFORM_NAV: WorkspaceNavGroup[] = [
  {
    // The three portal tabs, in the portal's order and with its labels, so
    // the menu and the tabs read as one thing; each link opens its tab and
    // a tab click writes the same URL back, so the menu follows.
    id: "tenants",
    label: "Organizations & users",
    icon: "✱",
    superadmin: true,
    children: [
      { href: "/admin?tab=overview", label: "Overview" },
      { href: "/admin?tab=organizations", label: "Organizations" },
      { href: "/admin?tab=users", label: "Platform users" },
      { href: "/admin/trial-requests", label: "Trial requests" },
      { href: "/admin/source-requests", label: "Source requests" },
    ],
  },
  {
    id: "commercial",
    label: "Commercial",
    icon: "◈",
    superadmin: true,
    children: [
      { href: "/admin/tiers", label: "Subscription tiers" },
      { href: "/admin/usage", label: "AI usage & costs" },
      { href: "/admin/promo-codes", label: "Promo codes" },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    icon: "▤",
    superadmin: true,
    children: [
      { href: "/admin/jobs", label: "Background jobs" },
      { href: "/admin/errors", label: "Production errors" },
      { href: "/admin/migrations", label: "Database migrations" },
      { href: "/admin/sba-8a", label: "SBA 8(a) registry" },
      { href: "/admin/sam-notices", label: "SAM.gov notice copy" },
      { href: "/admin/samgov-keys", label: "Company SAM.gov keys" },
      { href: "/admin/gold-set", label: "Extraction gold set" },
      { href: "/platform/audit-log", label: "Audit Log" },
    ],
  },
  {
    id: "help",
    label: "Help",
    icon: "?",
    children: [{ href: "/help/admin", label: "Admin guide" }],
  },
];

export const NAV_BY_WORKSPACE: Record<Workspace, WorkspaceNavGroup[]> = {
  work: WORK_NAV,
  company: COMPANY_NAV,
  platform: PLATFORM_NAV,
};

/** Paths that belong to the company admin console. */
const COMPANY_PATHS = [
  "/users",
  "/audit-log",
  "/notifications/rules",
  "/settings/billing",
  "/settings/templates",
  "/settings/api",
  "/help/admin",
];

function under(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

/** Which workspace a URL belongs to, before role checks. */
export function workspaceForPath(pathname: string | null): Workspace {
  const p = (pathname ?? "/").split("?")[0] ?? "/";
  if (under(p, "/admin") || under(p, "/platform")) return "platform";
  if (COMPANY_PATHS.some((c) => under(p, c))) return "company";
  return "work";
}

/** The workspaces this person may switch to, in switcher order. */
export function availableWorkspaces(v: NavVisibility): Workspace[] {
  const out: Workspace[] = [];
  if (v.hasWorkspace) out.push("work");
  if (v.hasWorkspace && (v.isOrgAdmin || v.isSuperadmin)) out.push("company");
  if (v.isSuperadmin) out.push("platform");
  return out;
}

/** Where a person lands when the URL's workspace is not theirs. */
export function defaultWorkspace(v: NavVisibility): Workspace {
  const available = availableWorkspaces(v);
  return available[0] ?? (v.isSuperadmin ? "platform" : "work");
}

/**
 * BL-NAV-RESTORE — the workspace a person chose with the switcher is
 * remembered in this cookie (set by the switcher, read by the shell), so
 * an admin who opens Users & Roles from the everyday tree stays in the
 * everyday tree instead of being moved to the console.
 */
export const WORKSPACE_COOKIE = "forge.workspace";

export function isWorkspace(v: unknown): v is Workspace {
  return v === "work" || v === "company" || v === "platform";
}

/**
 * BL-NAV-DASHBOARD — pages a workspace owns without a menu line: an
 * opportunity's own pages (`/opportunities/…`) are opened from the
 * Dashboard's list, which sits at `/`.
 */
const ALSO_UNDER: Partial<Record<Workspace, string[]>> = { work: ["/opportunities"] };

function hrefsOf(ws: Workspace): string[] {
  return NAV_BY_WORKSPACE[ws]
    .flatMap((g) => [g.href, ...(g.children ?? []).map((c) => c.href)])
    .filter((h): h is string => !!h)
    .map((h) => h.split("?")[0]!)
    .concat(ALSO_UNDER[ws] ?? []);
}

/** Whether a URL is one of this workspace's listed pages, or under one. */
export function pathInWorkspace(pathname: string | null, ws: Workspace): boolean {
  const p = (pathname ?? "/").split("?")[0] ?? "/";
  return hrefsOf(ws).some((h) => (h === "/" ? p === "/" : under(p, h)));
}

/**
 * The workspace to render for this URL and person. The one they chose
 * wins while the URL is a page it lists; otherwise the URL's own
 * workspace when they may use it; otherwise the chosen one again (an
 * unlisted page such as /onboarding never bounces them); otherwise
 * their default — a member on an admin URL is shown the work workspace
 * (the page itself refuses), a superadmin without a tenant lands in
 * platform admin.
 */
export function resolveWorkspace(
  pathname: string | null,
  v: NavVisibility,
  preferred?: Workspace | null,
): Workspace {
  const available = availableWorkspaces(v);
  const chosen = preferred && available.includes(preferred) ? preferred : null;
  if (chosen && pathInWorkspace(pathname, chosen)) return chosen;
  // The URL's own workspace — when the person may use it and, once they
  // have chosen one, only when it actually lists the page.
  const wanted = workspaceForPath(pathname);
  if (available.includes(wanted) && (chosen === null || pathInWorkspace(pathname, wanted))) {
    return wanted;
  }
  return chosen ?? defaultWorkspace(v);
}

/**
 * BL-NAV-INTEL — the tabs of the Platform Intelligence items that stand
 * for several pages. Each page keeps its own address; the strip under its
 * header (`IntelTabs`) makes them one place. Reports is always a tab;
 * without advanced reporting its page says so, as it did before.
 */
export const INTEL_TABS = {
  market: [
    { href: "/intelligence/awards", label: "Awards & recompetes" },
    { href: "/intelligence/firms", label: "8(a) firms" },
    { href: "/intelligence/watchlist", label: "Watchlist" },
    { href: "/intelligence/saved-searches", label: "Saved searches" },
  ],
  insights: [
    { href: "/intelligence", label: "Overview" },
    { href: "/reports", label: "Reports" },
  ],
  lessons: [
    { href: "/intelligence/losses", label: "Loss patterns" },
    { href: "/intelligence/lessons", label: "Lessons" },
  ],
} as const satisfies Record<string, readonly { href: string; label: string }[]>;
export type IntelTabGroup = keyof typeof INTEL_TABS;
