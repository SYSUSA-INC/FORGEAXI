import "server-only";
import { portalSignInCode } from "@/lib/portal-browser-script";
import { PORTAL_READ_TIMEOUT_MS, type PortalCookie } from "@/lib/portal-read-logic";

/**
 * BL-SCOUT-PORTAL-LOGIN part 2a — the browser a portal is signed in with:
 * Browserless (already used for the PDF exports, `src/lib/pdf.ts`), a
 * fresh browser each time, through its `/function` API. The password is
 * sent to Browserless over HTTPS inside the request and nowhere else; no
 * error from here carries the request or Browserless's reply, since either
 * could echo it. Tests mock this module.
 */

export class PortalBrowserTimeout extends Error {
  constructor() {
    super("The portal did not answer in time.");
  }
}

export class PortalBrowserUnavailable extends Error {}

function readEnv(name: string): string | null {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : null;
}

/** True when a portal can be signed in to from this server. */
export function portalBrowserConfigured(): boolean {
  return readEnv("BROWSERLESS_API_KEY") !== null;
}

/**
 * Sign in once and report: the outcome, the page's own words when it
 * refused, and the cookies to keep. The answer is unchecked here;
 * `parseBrowserReport` checks and scrubs it.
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
}): Promise<unknown> {
  const key = readEnv("BROWSERLESS_API_KEY");
  if (!key) throw new PortalBrowserUnavailable("Signing in to portals is not switched on on this server yet (its browser service is not set up).");
  const base = (readEnv("BROWSERLESS_BASE_URL") ?? "https://chrome.browserless.io").replace(/\/$/, "");
  const url = `${base}/function?token=${encodeURIComponent(key)}&timeout=${PORTAL_READ_TIMEOUT_MS}`;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PORTAL_READ_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: portalSignInCode(),
        // The script stops itself 30 seconds before the request would be cut off.
        context: { ...input, budgetMs: PORTAL_READ_TIMEOUT_MS - 30_000 },
      }),
      signal: abort.signal,
    });
    if (res.status === 408 || res.status === 504) throw new PortalBrowserTimeout();
    if (!res.ok) throw new PortalBrowserUnavailable(`The browser service answered ${res.status}.`);
    return await res.json();
  } catch (err) {
    if (abort.signal.aborted) throw new PortalBrowserTimeout();
    if (err instanceof PortalBrowserTimeout || err instanceof PortalBrowserUnavailable) throw err;
    throw new PortalBrowserUnavailable("The browser service could not be reached.");
  } finally {
    clearTimeout(timer);
  }
}
