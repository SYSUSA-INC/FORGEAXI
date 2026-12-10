/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 — the pure half of Settings → Portals
 * (docs/design/BL-SCOUT-PORTAL-LOGIN.md §4, §5, §8): the kinds and states,
 * the confirmation sentence an admin ticks, the checks on what an admin
 * types, what a site's robots.txt says about automated reading, and the
 * allowance wording. No I/O; tested in tests/ai/portals-logic.test.ts.
 */

export const PORTAL_KINDS = ["state", "osdbu", "local", "university", "other"] as const;
export type PortalKind = (typeof PORTAL_KINDS)[number];

export const PORTAL_KIND_LABELS: Record<PortalKind, string> = {
  state: "State",
  osdbu: "OSDBU",
  local: "Local",
  university: "University",
  other: "Other",
};

export const PORTAL_STATUSES = ["ready", "waiting_code", "needs_attention", "manual", "paused", "refused"] as const;
export type PortalStatus = (typeof PORTAL_STATUSES)[number];

export const PORTAL_STATUS_LABELS: Record<PortalStatus, string> = {
  ready: "Ready",
  waiting_code: "Waiting for a code",
  needs_attention: "Needs attention",
  manual: "Manual",
  paused: "Paused",
  refused: "Refused",
};

export type RobotsFinding = "allowed" | "forbidden" | "unknown";

/** What a screen may show of a portal. `usernameHint` only for admins; never the username or password. */
export type PortalView = {
  id: string;
  name: string;
  kind: PortalKind;
  signInUrl: string;
  host: string;
  status: PortalStatus;
  statusDetail: string;
  robotsFinding: RobotsFinding;
  robotsDetail: string;
  usernameHint: string | null;
  credentialSetAt: string | null;
  lastReadAt: string | null;
  lastReadFinds: number | null;
  /** The last sign-in (part 2a): when, and how it went in words. */
  lastSignInAt: string | null;
  lastSignInOutcome: string | null;
  /** The page that lists its open opportunities (part 2b), and who set it. */
  listUrl: string | null;
  listUrlSource: "found" | "admin" | null;
  /** Part 3b: while the portal waits for a one-time code, until when its page waits. */
  codeExpiresAt: string | null;
  /** The written permission on file (part 1b), when there is one. */
  permissionFileName: string | null;
  permissionUploadedAt: string | null;
  createdAt: string;
};

export const PORTAL_LIMITS = {
  nameMax: 80,
  urlMax: 500,
  usernameMax: 200,
  passwordMax: 500,
} as const;

/** The sentence the admin ticks (decision 1). Saved word for word with the portal and in its audit entry. */
export function termsSentence(companyName: string): string {
  const company = companyName.trim() || "our company";
  return `I confirm that ${company} may use automated access to this portal under its terms of use, and that this account is ours to use this way.`;
}

/** "ab••••": the username's first two characters, never more. */
export function usernameHint(username: string): string {
  return `${Array.from(username.trim()).slice(0, 2).join("")}••••`;
}

export type PortalAddress = { url: string; host: string; path: string };

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * A portal's sign-in address: https only, a real host name (no IP address,
 * no "localhost", no internal name without a dot), no username or password
 * inside the address, the default port. Returns the address as stored.
 */
export function parsePortalAddress(raw: unknown): { ok: true; value: PortalAddress } | { ok: false; error: string } {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return { ok: false, error: "Enter the portal's sign-in address." };
  if (text.length > PORTAL_LIMITS.urlMax) return { ok: false, error: `The address is longer than ${PORTAL_LIMITS.urlMax} characters.` };
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return { ok: false, error: "That is not a web address." };
  }
  if (url.protocol !== "https:") return { ok: false, error: "The address must start with https://." };
  if (url.username || url.password) return { ok: false, error: "Leave the username and password out of the address; enter them below." };
  if (url.port && url.port !== "443") return { ok: false, error: "Use the portal's normal address, without a port number." };
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
    return { ok: false, error: "Enter the portal's public address." };
  }
  if (IPV4.test(host) || host.startsWith("[") || host.includes(":")) return { ok: false, error: "Enter the portal's address by name, not by number." };
  url.hash = "";
  url.hostname = host;
  return { ok: true, value: { url: url.toString(), host, path: url.pathname || "/" } };
}

export type PortalInput = {
  address: PortalAddress;
  kind: PortalKind;
  name: string;
  username: string;
  password: string;
};

/** What an admin types to add a portal; the confirmation must be ticked. */
export function validateNewPortal(raw: {
  signInUrl?: unknown;
  kind?: unknown;
  name?: unknown;
  username?: unknown;
  password?: unknown;
  confirmed?: unknown;
}): { ok: true; value: PortalInput } | { ok: false; error: string } {
  const address = parsePortalAddress(raw.signInUrl);
  if (!address.ok) return address;
  const kind = validateKind(raw.kind);
  if (!kind.ok) return kind;
  const name = validateName(raw.name, address.value.host);
  if (!name.ok) return name;
  const cred = validateCredential({ username: raw.username, password: raw.password });
  if (!cred.ok) return cred;
  if (raw.confirmed !== true) return { ok: false, error: "Tick the confirmation that your company may read this portal automatically." };
  return { ok: true, value: { address: address.value, kind: kind.value, name: name.value, ...cred.value } };
}

export function validateKind(raw: unknown): { ok: true; value: PortalKind } | { ok: false; error: string } {
  return (PORTAL_KINDS as readonly unknown[]).includes(raw) ? { ok: true, value: raw as PortalKind } : { ok: false, error: "Choose the kind of portal." };
}

/** The portal's name; empty means its host name. */
export function validateName(raw: unknown, host: string): { ok: true; value: string } | { ok: false; error: string } {
  const name = (typeof raw === "string" ? raw : "").replace(/\s+/g, " ").trim() || host;
  if (name.length > PORTAL_LIMITS.nameMax) return { ok: false, error: `The name is longer than ${PORTAL_LIMITS.nameMax} characters.` };
  return { ok: true, value: name };
}

/** A username and password: both required, kept as typed (a password's spaces are its own). */
export function validateCredential(raw: { username?: unknown; password?: unknown }): { ok: true; value: { username: string; password: string } } | { ok: false; error: string } {
  const username = typeof raw.username === "string" ? raw.username.trim() : "";
  const password = typeof raw.password === "string" ? raw.password : "";
  if (!username) return { ok: false, error: "Enter the portal's username." };
  if (username.length > PORTAL_LIMITS.usernameMax) return { ok: false, error: `The username is longer than ${PORTAL_LIMITS.usernameMax} characters.` };
  if (!password) return { ok: false, error: "Enter the portal's password." };
  if (password.length > PORTAL_LIMITS.passwordMax) return { ok: false, error: `The password is longer than ${PORTAL_LIMITS.passwordMax} characters.` };
  return { ok: true, value: { username, password } };
}

/** The name ForgeAXI's reader gives in robots.txt terms. */
export const PORTAL_AGENT = "ForgeAXI";

type RobotsGroup = { agents: string[]; rules: { allow: boolean; path: string }[] };

function parseGroups(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const at = line.indexOf(":");
    if (at <= 0) continue;
    const field = line.slice(0, at).trim().toLowerCase();
    const value = line.slice(at + 1).trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === "disallow" || field === "allow") {
      // An empty Disallow allows everything; it adds no rule.
      if (value) current.rules.push({ allow: field === "allow", path: value });
    }
  }
  return groups;
}

function ruleMatches(rulePath: string, path: string): number {
  // `*` matches any run of characters, a trailing `$` anchors the end (RFC 9309).
  const anchored = rulePath.endsWith("$");
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  const pattern = body.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${pattern}${anchored ? "$" : ""}`).test(path) ? body.length : -1;
}

/**
 * What a robots.txt says about reading `path` (the sign-in page) by
 * ForgeAXI's reader: the group naming ForgeAXI, else the `*` group; the
 * longest matching rule wins and Allow wins a tie (RFC 9309). A site that
 * forbids the whole site (Disallow: /) is reported as such.
 */
export function robotsFinding(text: string, path: string): { finding: RobotsFinding; detail: string } {
  const groups = parseGroups(text);
  const own = groups.filter((g) => g.agents.some((a) => a === PORTAL_AGENT.toLowerCase()));
  const chosen = own.length > 0 ? own : groups.filter((g) => g.agents.includes("*"));
  const rules = chosen.flatMap((g) => g.rules);
  const decide = (p: string) => {
    let best: { allow: boolean; len: number } | null = null;
    for (const r of rules) {
      const len = ruleMatches(r.path, p);
      if (len < 0) continue;
      if (!best || len > best.len || (len === best.len && r.allow)) best = { allow: r.allow, len };
    }
    return best ? best.allow : true;
  };
  const who = own.length > 0 ? PORTAL_AGENT : "*";
  if (!decide("/")) {
    return { finding: "forbidden", detail: `This site forbids automated reading (robots.txt, User-agent: ${who}: Disallow: /).` };
  }
  if (!decide(path)) {
    return { finding: "forbidden", detail: `This site forbids automated reading of the sign-in page (robots.txt, User-agent: ${who}).` };
  }
  return { finding: "allowed", detail: "This site's public pages allow automated reading (robots.txt)." };
}

export const ROBOTS_NONE_DETAIL = "This site's public pages allow automated reading (it has no robots.txt).";
export const ROBOTS_UNKNOWN_DETAIL = "Could not tell: the site's robots.txt could not be read.";

/** "2 of 5 portals used." / the refusal at the allowance. */
export function portalAllowanceMessage(used: number, limit: number): string {
  if (limit <= 0) return "Your plan does not include procurement portals. A company admin can ask ForgeAXI to add them to your plan.";
  if (used >= limit) {
    return `Your plan includes ${limit} portal${limit === 1 ? "" : "s"}, and all are in use. Remove one, or ask ForgeAXI for extra portals on your plan.`;
  }
  return `${used} of ${limit} portal${limit === 1 ? "" : "s"} used.`;
}

/** Whether another portal may be added. */
export function portalAllowanceOpen(used: number, limit: number): boolean {
  return limit > 0 && used < limit;
}

/**
 * Whether a resolved address is on the public internet. The robots.txt
 * check refuses anything else, so an admin's address cannot make
 * ForgeAXI's server read its own network (loopback, private ranges,
 * link-local and cloud metadata, carrier-grade NAT, multicast).
 */
export function isPublicAddress(ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  if (IPV4.test(v4)) {
    const [a, b] = v4.split(".").map(Number) as [number, number, number, number];
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || b === 0)) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    return true;
  }
  const v6 = ip.toLowerCase();
  if (v6 === "::" || v6 === "::1") return false;
  if (/^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("ff")) return false;
  if (v6.startsWith("::ffff:")) return false;
  return v6.includes(":");
}
