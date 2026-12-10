import "server-only";
import { portalCodeSteps, portalGatherSteps, portalSignInSteps, type PortalStepsReport } from "@/lib/portal-browser-script";
import { PORTAL_CODE_BROWSER_TTL_MS, PORTAL_READ_TIMEOUT_MS, type PortalCookie } from "@/lib/portal-read-logic";

/**
 * BL-SCOUT-PORTAL-LOGIN part 2a, moved in part 3a — the browser a portal is
 * signed in with: Browserless (already used for the PDF exports,
 * `src/lib/pdf.ts`), a fresh browser each time. Since part 3a the browser
 * is a Browserless session (its Session API: `POST /session` with a time
 * to live, a DevTools address to connect to, and an address that stops
 * it), driven from here with Playwright over the DevTools protocol. A
 * session outlives one connection, which is what lets a later part keep
 * the browser open while a person types a one-time code (design §7).
 *
 * The password is sent to the browser over the encrypted DevTools
 * connection and nowhere else; no error from here carries what was
 * typed or Browserless's reply, since either could echo it. Tests mock
 * this module.
 */

export class PortalBrowserTimeout extends Error {
  constructor() {
    super("The portal did not answer in time.");
  }
}

export class PortalBrowserUnavailable extends Error {}

/** Browserless's v2 cloud, where the Session API is served (`BROWSERLESS_BASE_URL` overrides it). */
export const PORTAL_BROWSER_DEFAULT_BASE = "https://production-sfo.browserless.io";

function readEnv(name: string): string | null {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : null;
}

/** True when a portal can be signed in to from this server. */
export function portalBrowserConfigured(): boolean {
  return readEnv("BROWSERLESS_API_KEY") !== null;
}

/** An open browser on Browserless: where to connect, and how to stop it. */
export type PortalBrowserHandle = { connect: string; stop: string };

/** The address with the API key added when Browserless left it out. */
export function withToken(address: string, key: string, extra: Record<string, string> = {}): string {
  const u = new URL(address);
  if (!u.searchParams.has("token")) u.searchParams.set("token", key);
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  return u.toString();
}

function config(): { key: string; base: string } {
  const key = readEnv("BROWSERLESS_API_KEY");
  if (!key) throw new PortalBrowserUnavailable("Signing in to portals is not switched on on this server yet (its browser service is not set up).");
  // The PDF exports' older address has no Session API: portals use the v2 cloud unless told otherwise.
  const configured = readEnv("BROWSERLESS_PORTAL_BASE_URL") ?? readEnv("BROWSERLESS_BASE_URL");
  const base = (configured && !/\/\/chrome\.browserless\.io/i.test(configured) ? configured : PORTAL_BROWSER_DEFAULT_BASE).replace(/\/$/, "");
  return { key, base };
}

/**
 * Open a browser on Browserless that lives `ttlMs` at most. It is not
 * disguised (design decision 3): no stealth, Browserless's plain Chrome.
 */
export async function openPortalBrowser(ttlMs: number): Promise<PortalBrowserHandle> {
  const { key, base } = config();
  let res: Response;
  try {
    res = await fetch(`${base}/session?token=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ttl: ttlMs, stealth: false }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new PortalBrowserUnavailable("The browser service could not be reached.");
  }
  if (!res.ok) throw new PortalBrowserUnavailable(`The browser service answered ${res.status}.`);
  const body = (await res.json().catch(() => null)) as { connect?: unknown; stop?: unknown } | null;
  if (!body || typeof body.connect !== "string" || typeof body.stop !== "string") {
    throw new PortalBrowserUnavailable("The browser service's answer could not be read.");
  }
  return { connect: withToken(body.connect, key), stop: withToken(body.stop, key) };
}

/** Stop the browser on Browserless. Never throws: Browserless ends it at its time to live anyway. */
export async function closePortalBrowser(handle: PortalBrowserHandle): Promise<void> {
  try {
    await fetch(withToken(handle.stop, config().key, { force: "true" }), { method: "DELETE", signal: AbortSignal.timeout(15_000) });
  } catch {
    // Left to expire.
  }
}

/**
 * Connect to an open browser, run `work` on its page, and disconnect. The
 * browser itself stays open: closing a connection made over the DevTools
 * protocol ends the connection, not the browser or its page.
 */
export async function withPortalPage<T>(
  handle: PortalBrowserHandle,
  timeoutMs: number,
  work: (page: import("playwright-core").Page, context: import("playwright-core").BrowserContext) => Promise<T>,
): Promise<T> {
  const { chromium } = await import("playwright-core");
  let browser: import("playwright-core").Browser | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PortalBrowserTimeout()), timeoutMs);
  });
  timedOut.catch(() => null); // Seen by the races below; never left unhandled between them.
  try {
    browser = await Promise.race([chromium.connectOverCDP(handle.connect, { timeout: 30_000 }), timedOut]).catch((err) => {
      if (err instanceof PortalBrowserTimeout) throw err;
      throw new PortalBrowserUnavailable("The browser service could not be reached.");
    });
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = context.pages()[0] ?? (await context.newPage());
    return await Promise.race([work(page, context), timedOut]);
  } finally {
    clearTimeout(timer);
    await browser?.close().catch(() => null);
  }
}

/** How long typing a code may take, and the steps' own budget inside it. */
const CODE_TIMEOUT_MS = 90_000;

/**
 * Sign in once and report: the outcome, the page's own words when it
 * refused, and the cookies to keep (and on a read, what it gathered). The
 * answer is unchecked here; `parseBrowserReport` checks and scrubs it.
 *
 * The browser is opened for this sign-in and stopped after it, except when
 * the portal asks for a one-time code and its page has a box for it (part
 * 3b): then the browser is left open, at the code page, and its handle is
 * returned as `keptBrowser`. Whoever receives it must stop it
 * (`closePortalBrowser`); Browserless ends it at its time to live anyway.
 */
export async function runPortalSignIn(input: {
  signInUrl: string;
  username: string;
  password: string;
  cookies: PortalCookie[];
  mode: "test" | "read";
  /** A read (part 2b): the kept list's address, or null to look for it. */
  listUrl?: string | null;
  maxPages?: number;
}): Promise<PortalStepsReport & { keptBrowser?: PortalBrowserHandle }> {
  // The browser lives long enough to wait for a code and read after it.
  const handle = await openPortalBrowser(PORTAL_CODE_BROWSER_TTL_MS);
  let keep = false;
  try {
    const report = await withPortalPage(handle, PORTAL_READ_TIMEOUT_MS, (page, context) =>
      // The steps stop themselves 30 seconds before the sign-in's limit.
      portalSignInSteps(page, context, { ...input, budgetMs: PORTAL_READ_TIMEOUT_MS - 30_000 }),
    );
    if (report.outcome === "code_asked" && report.codeBox === true) {
      keep = true;
      return { ...report, keptBrowser: handle };
    }
    return report;
  } finally {
    if (!keep) await closePortalBrowser(handle);
  }
}

/**
 * Part 3b — type a person's code into the page a sign-in left waiting.
 * The browser is not stopped here: the caller stops it, or hands it to the
 * read that follows.
 */
export async function runPortalCode(handle: PortalBrowserHandle, code: string): Promise<PortalStepsReport> {
  return withPortalPage(handle, CODE_TIMEOUT_MS, (page, context) => portalCodeSteps(page, context, { code, budgetMs: CODE_TIMEOUT_MS - 15_000 }));
}

/** Part 3b — a read's gathering in a browser signed in with a code. The caller stops the browser. */
export async function runPortalGather(handle: PortalBrowserHandle, input: { listUrl: string | null; maxPages: number }): Promise<Record<string, unknown>> {
  return withPortalPage(handle, PORTAL_READ_TIMEOUT_MS, (page, context) =>
    portalGatherSteps(page, context, { ...input, budgetMs: PORTAL_READ_TIMEOUT_MS - 30_000 }),
  );
}
