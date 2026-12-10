/**
 * BL-SCOUT-PORTAL-LOGIN part 2a, moved in part 3a — what ForgeAXI does in
 * the browser when it signs in to a company's procurement portal
 * (`docs/design/BL-SCOUT-PORTAL-LOGIN.md` §6). The browser runs on
 * Browserless; since part 3a ForgeAXI drives it from the server over the
 * DevTools protocol (Playwright), so the same browser can later be kept
 * open while a person types a one-time code (§7). No database here:
 * `src/lib/portal-browser.ts` opens the browser and calls `portalSignInSteps`.
 * What runs inside the portal's page (`INSPECT_PORTAL_PAGE`, `SNAPSHOT_PAGE`,
 * `MARK_NEXT_PAGE`) is plain JavaScript text on purpose: a compiled
 * function's source can carry the compiler's helpers, which the page does
 * not have.
 *
 * The rules it keeps (decision 3, the owner's rule on passwords):
 * - a "not a robot" check or a CAPTCHA stops it (outcome `captcha`);
 *   nothing tries to get past one, and the browser is not disguised;
 * - the password is typed once; a page that still asks for it after the
 *   submit is a failed sign-in (outcome `failed`) and nothing is retried;
 * - a page asking for a one-time code stops it (outcome `code_asked`);
 * - the report carries the outcome, the page's own words when it refused,
 *   and the cookies to keep; on a read (part 2b) also the pages' text and
 *   links: the kept list followed page by page (at most 20, a pause
 *   between pages), or, while the list is not known, the page after the
 *   sign-in and up to 3 of its links that look like the list. Never the
 *   username or password: the server scrubs the report again before
 *   anything is stored or shown.
 */
import type { BrowserContext, Page } from "playwright-core";

/** What the page shows, as `INSPECT_PORTAL_PAGE` reads it. */
export type PortalPageSeen = {
  password: boolean;
  username: boolean;
  captcha: boolean;
  code: boolean;
  /** Part 3b: the page asks for a code and has a box to type it in (tagged `data-forge-code`). */
  codeBox: boolean;
  signOut: boolean;
  /** The page's own message near a refused sign-in, at most 300 characters. */
  error: string;
};

/**
 * Runs in the portal's page, sent as plain JavaScript text (a compiled
 * function's source can carry the compiler's helpers, which the page does
 * not have). Called with "mark", it tags the username box, the password
 * box, the submit button and a sign-out link with `data-forge-*`
 * attributes so the script can type into and click them. Returns a
 * `PortalPageSeen`.
 */
export const INSPECT_PORTAL_PAGE = `function (mode) {
  var visible = function (el) {
    if (el.hidden || el.getAttribute("type") === "hidden") return false;
    var style = window.getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") return false;
    return el.getClientRects().length > 0;
  };
  var all = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var text = ((document.body && document.body.innerText) || "").slice(0, 20000);

  var captcha =
    all("iframe").some(function (f) { return /recaptcha|hcaptcha|challenges\\.cloudflare|turnstile|arkoselabs|funcaptcha/i.test(f.getAttribute("src") || ""); }) ||
    all(".g-recaptcha, .h-captcha, .cf-turnstile, [data-sitekey]").length > 0 ||
    /i'?m not a robot|verify (that )?you are (a )?human|are you a robot|complete the security check/i.test(text);

  var passwordBox = all("input[type=password]").filter(visible)[0];
  var inputs = all("input").filter(visible);
  var textLike = function (i) { return /^(text|email|tel|)$/i.test(i.getAttribute("type") || ""); };
  var userish = function (i) { return /user|e-?mail|login|account|logon|\\bid\\b|name/i.test(i.name + " " + i.id + " " + (i.getAttribute("autocomplete") || "") + " " + (i.placeholder || "")); };
  var usernameBox;
  if (passwordBox) {
    var before = inputs.filter(function (i) { return textLike(i) && (i.compareDocumentPosition(passwordBox) & Node.DOCUMENT_POSITION_FOLLOWING); });
    usernameBox = before.filter(userish).pop() || before.pop();
  } else {
    usernameBox = inputs.filter(function (i) { return textLike(i) && userish(i); })[0];
  }

  var codeEl = inputs.filter(function (i) {
    return i.getAttribute("autocomplete") === "one-time-code" || /otp|one.?time|passcode|verification.?code|security.?code|mfa|2fa|totp|auth.?code/i.test(i.name + " " + i.id + " " + (i.placeholder || ""));
  })[0];
  var codeWords = /enter (the |your )?(verification|security|one-time|6-digit|sign-in) code|we (sent|have sent|emailed|texted) (you )?a code|authenticator app/i.test(text);
  var code = !passwordBox && (!!codeEl || codeWords);
  // Part 3b: a page that asks for a code in words, with one box to type in, has that box for the code.
  if (code && !codeEl) {
    var boxes = inputs.filter(function (i) { return /^(text|tel|number|)$/i.test(i.getAttribute("type") || ""); });
    if (boxes.length === 1) codeEl = boxes[0];
  }
  // A code box is not a username box.
  if (code && usernameBox && (usernameBox === codeEl || /otp|one.?time|passcode|code|mfa|2fa|totp/i.test(usernameBox.name + " " + usernameBox.id + " " + (usernameBox.getAttribute("autocomplete") || "")))) usernameBox = undefined;

  var error = "";
  var alerts = all("[role=alert], [aria-live=assertive], .error, .errors, .alert-danger, .validation-summary-errors, .field-validation-error, [class*='error']").filter(visible);
  for (var k = 0; k < alerts.length; k++) {
    var t = (alerts[k].innerText || "").trim().replace(/\\s+/g, " ");
    if (t) { error = t.slice(0, 300); break; }
  }
  var stuck = text.match(/[^.\\n]*(password (has )?expired|change your password|account (is |has been )?(locked|disabled|suspended)|locked out)[^.\\n]*/i);
  if (stuck) error = stuck[0].trim().slice(0, 300);

  var signOutLink = all("a, button").filter(visible).filter(function (el) {
    return /^\\s*(sign|log) ?(out|off)\\s*$|logout|signout/i.test(el.innerText || el.getAttribute("href") || "");
  })[0];

  if (mode === "mark") {
    all("[data-forge-user], [data-forge-pass], [data-forge-submit], [data-forge-signout], [data-forge-code]").forEach(function (el) {
      el.removeAttribute("data-forge-code");
      el.removeAttribute("data-forge-user");
      el.removeAttribute("data-forge-pass");
      el.removeAttribute("data-forge-submit");
      el.removeAttribute("data-forge-signout");
    });
    if (usernameBox) usernameBox.setAttribute("data-forge-user", "1");
    if (passwordBox) passwordBox.setAttribute("data-forge-pass", "1");
    if (code && codeEl) codeEl.setAttribute("data-forge-code", "1");
    var scope = (code && codeEl && codeEl.form) || (passwordBox && passwordBox.form) || (usernameBox && usernameBox.form) || document;
    var buttons = all("button, input[type=submit], input[type=button]", scope).filter(visible);
    var isSubmit = function (b) { return b.tagName === "INPUT" ? b.getAttribute("type") === "submit" : (b.getAttribute("type") || "submit").toLowerCase() === "submit"; };
    var submit = buttons.filter(isSubmit)[0] || buttons.filter(function (b) { return /sign ?in|log ?in|log ?on|submit|continue|next/i.test(b.innerText || b.value || ""); })[0];
    if (submit) submit.setAttribute("data-forge-submit", "1");
    if (signOutLink) signOutLink.setAttribute("data-forge-signout", "1");
  }

  return { password: !!passwordBox, username: !!usernameBox, captcha: captcha, code: code, codeBox: code && !!codeEl, signOut: !!signOutLink, error: error };
}`;


/** A read's snapshot of one page: its address, title, text and links. */
export const SNAPSHOT_PAGE = `function (cap) {
  var links = Array.prototype.slice.call(document.querySelectorAll("a[href]")).slice(0, 300).map(function (a) {
    return { text: (a.innerText || a.getAttribute("aria-label") || "").trim().replace(/\\s+/g, " ").slice(0, 200), href: a.href };
  });
  return { url: location.href, title: document.title.slice(0, 200), text: ((document.body && document.body.innerText) || "").slice(0, cap), links: links };
}`;

/** Tags the list's "next page" link or button with `data-forge-next`; false when there is none. */
export const MARK_NEXT_PAGE = `function () {
  var els = Array.prototype.slice.call(document.querySelectorAll("a, button"));
  var el = els.filter(function (e) {
    if (e.disabled || e.getAttribute("aria-disabled") === "true" || /disabled/.test(e.className || "")) return false;
    var t = (e.innerText || e.getAttribute("aria-label") || e.getAttribute("title") || "").trim();
    return e.getAttribute("rel") === "next" || /^(next( page)?|\u203a|\u00bb|>)$/i.test(t);
  })[0];
  if (!el) return false;
  el.setAttribute("data-forge-next", "1");
  return true;
}`;

/** Calls one of the in-page functions above in the page with a JSON argument. */
export function callInPage(fn: string, arg?: unknown): string {
  return `(${fn})(${arg === undefined ? "" : JSON.stringify(arg)})`;
}

/** What a read gathers once signed in (part 2b): where to look, and the time left. */
export type PortalGatherInput = {
  /** The kept list's address, or null to look for it. */
  listUrl?: string | null;
  maxPages?: number;
  budgetMs: number;
};

export type PortalStepsInput = {
  signInUrl: string;
  username: string;
  password: string;
  cookies: Array<Record<string, unknown>>;
  mode: "test" | "read";
  /** A read: the kept list's address, or null to look for it. */
  listUrl?: string | null;
  maxPages?: number;
  /** How long the steps may take, after which they stop themselves. */
  budgetMs: number;
};

/** The unchecked report; `parseBrowserReport` and `parseGathered` check and scrub it. */
export type PortalStepsReport = { outcome: string; message: string } & Record<string, unknown>;

type PageSnapshot = { url: string; title: string; text: string; links: Array<{ text: string; href: string }> };

/** Playwright wants a session cookie without `expires`, and a known `sameSite`. */
function toPlaywrightCookie(c: Record<string, unknown>) {
  const out: Record<string, unknown> = { name: c.name, value: c.value, domain: c.domain, path: c.path || "/" };
  if (typeof c.expires === "number" && c.expires > 0) out.expires = c.expires;
  if (typeof c.httpOnly === "boolean") out.httpOnly = c.httpOnly;
  if (typeof c.secure === "boolean") out.secure = c.secure;
  if (c.sameSite === "Strict" || c.sameSite === "Lax" || c.sameSite === "None") out.sameSite = c.sameSite;
  return out as unknown as Parameters<BrowserContext["addCookies"]>[0][number];
}

/** The helpers every step uses on one page, within one time budget. */
function stepTools(page: Page, context: BrowserContext, budgetMs: number) {
  const deadline = Date.now() + Math.max(10_000, budgetMs);
  const left = (cap: number) => Math.max(1000, Math.min(cap, deadline - Date.now()));
  const settleAfter = async (act: () => Promise<unknown>) => {
    // A click that may navigate: wait for the next page (or for the page to go quiet) and a moment more.
    const navigated = page.waitForEvent("framenavigated", { timeout: left(8000) }).catch(() => null);
    await act();
    await navigated;
    await page.waitForLoadState("networkidle", { timeout: left(30_000) }).catch(() => null);
    await page.waitForTimeout(1500);
  };
  return {
    deadline,
    left,
    settleAfter,
    inspect: (mode: "mark" | "check") => page.evaluate(callInPage(INSPECT_PORTAL_PAGE, mode)) as Promise<PortalPageSeen>,
    snapshot: (cap: number) => page.evaluate(callInPage(SNAPSHOT_PAGE, cap)) as Promise<PageSnapshot>,
    pause: () => page.waitForTimeout(1500),
    submit: async () => {
      if (await page.locator("[data-forge-submit]").count()) await page.locator("[data-forge-submit]").first().click({ timeout: left(15_000) });
      else await page.keyboard.press("Enter");
    },
    typeInto: async (selector: string, value: string) => {
      const box = page.locator(selector).first();
      await box.fill("", { timeout: left(15_000) });
      await box.pressSequentially(value, { timeout: left(30_000) });
    },
    cookies: async () => (await context.cookies().catch(() => [])) as unknown[],
  };
}

function done(outcome: string, message?: string, extra?: Record<string, unknown>): PortalStepsReport {
  return { outcome, message: String(message || "").slice(0, 300), ...(extra ?? {}) };
}

function failure(e: unknown): PortalStepsReport {
  const msg = String((e as Error)?.message || e || "");
  return done(/timeout|timed out/i.test(msg) ? "timeout" : "error");
}

/**
 * Part 2b — what a read gathers once signed in: the pages' text and links,
 * nothing typed. The kept list is followed page by page; while the list
 * is not known, the page after the sign-in and up to 3 of its links that
 * look like the list.
 */
export async function portalGatherSteps(page: Page, context: BrowserContext, input: PortalGatherInput): Promise<Record<string, unknown>> {
  const t = stepTools(page, context, input.budgetMs);
  const max = Math.max(1, Math.min(20, Number(input.maxPages) || 20));
  if (input.listUrl) {
    await page.goto(input.listUrl, { waitUntil: "networkidle", timeout: t.left(45_000) });
    const pages: PageSnapshot[] = [];
    for (let i = 0; i < max && t.deadline - Date.now() > 15_000; i++) {
      const seen = await t.inspect("check");
      if (seen.password) return { pages, listSignIn: true };
      pages.push(await t.snapshot(30_000));
      const next = (await page.evaluate(callInPage(MARK_NEXT_PAGE))) as boolean;
      if (!next) break;
      await t.pause();
      await t.settleAfter(() => page.locator("[data-forge-next]").first().click({ timeout: t.left(15_000) }));
    }
    return { pages };
  }
  const landing = await t.snapshot(10_000);
  const words = /opportunit|solicitation|\bbids?\b|rfp|rfq|procurement|sourcing|events?\b|contracts?\b|tenders?/i;
  const seenHref = new Set<string>();
  const picks = landing.links
    .filter((l) => {
      if (!/^https?:/i.test(l.href) || seenHref.has(l.href) || /log ?out|sign ?out|help|faq|contact|privacy/i.test(`${l.text} ${l.href}`)) return false;
      seenHref.add(l.href);
      return words.test(l.text) || words.test(l.href);
    })
    .slice(0, 3);
  const candidates: PageSnapshot[] = [];
  for (const l of picks) {
    if (t.deadline - Date.now() < 20_000) break;
    await t.pause();
    await page.goto(l.href, { waitUntil: "networkidle", timeout: t.left(30_000) }).catch(() => null);
    candidates.push(await t.snapshot(20_000));
  }
  return { landing, candidates };
}

/**
 * Sign in once on `page` and report. Called by `src/lib/portal-browser.ts`
 * with a page of a browser on Browserless; tests of the server mock that
 * module, and this one is checked against real pages in a local browser.
 * A portal that asks for a code stops here (`code_asked`, with `codeBox`
 * when there is a box to type it in) and the page is left as it is.
 */
export async function portalSignInSteps(page: Page, context: BrowserContext, input: PortalStepsInput): Promise<PortalStepsReport> {
  const t = stepTools(page, context, input.budgetMs);
  const kept = Array.isArray(input.cookies) ? input.cookies : [];
  const gather = () =>
    input.mode === "read" ? portalGatherSteps(page, context, { listUrl: input.listUrl, maxPages: input.maxPages, budgetMs: t.deadline - Date.now() }) : Promise.resolve({});
  const codeAsked = (seen: PortalPageSeen) => done("code_asked", "", { codeBox: seen.codeBox });
  try {
    if (kept.length) await context.addCookies(kept.map(toPlaywrightCookie)).catch(() => null);
    await page.goto(input.signInUrl, { waitUntil: "networkidle", timeout: t.left(45_000) });
    let seen = await t.inspect("mark");
    if (seen.captcha) return done("captcha");
    if (!seen.password && !seen.username) {
      if (seen.code) return codeAsked(seen);
      if (kept.length) return done("signed_in", "", { cookies: await t.cookies(), usedCookies: true, ...(await gather()) });
      return done("no_form");
    }
    if (!seen.password && seen.username) {
      await t.typeInto("[data-forge-user]", input.username);
      await t.settleAfter(t.submit);
      seen = await t.inspect("mark");
      if (seen.captcha) return done("captcha");
      if (seen.code) return codeAsked(seen);
      if (!seen.password) return done("no_form", seen.error);
    } else if (seen.username) {
      await t.typeInto("[data-forge-user]", input.username);
    }
    await t.typeInto("[data-forge-pass]", input.password);
    await t.settleAfter(t.submit);
    seen = await t.inspect("mark");
    if (seen.captcha) return done("captcha");
    if (seen.code) return codeAsked(seen);
    if (seen.password) return done("failed", seen.error);
    const jar = await t.cookies();
    if (input.mode === "test" && seen.signOut) {
      await page.locator("[data-forge-signout]").first().click({ timeout: t.left(10_000) }).catch(() => null);
      await page.waitForTimeout(1000);
    }
    return done("signed_in", "", { cookies: jar, ...(await gather()) });
  } catch (e) {
    return failure(e);
  }
}

/**
 * Part 3b — type a person's one-time code into the page a sign-in left
 * waiting, once, and report: `signed_in` with the cookies to keep;
 * `code_refused` with the portal's words when it still asks for a code;
 * `failed` when it is back at the password; `captcha`; or `code_gone`
 * when the page no longer has the code box. Nothing is retried here, and
 * the code is in no report.
 */
export async function portalCodeSteps(page: Page, context: BrowserContext, input: { code: string; budgetMs: number }): Promise<PortalStepsReport> {
  const t = stepTools(page, context, input.budgetMs);
  try {
    let seen = await t.inspect("mark");
    if (seen.captcha) return done("captcha");
    if (!seen.codeBox) return done("code_gone");
    await t.typeInto("[data-forge-code]", input.code);
    await t.settleAfter(t.submit);
    seen = await t.inspect("mark");
    if (seen.captcha) return done("captcha");
    if (seen.code) return done("code_refused", seen.error, { codeBox: seen.codeBox });
    if (seen.password) return done("failed", seen.error);
    return done("signed_in", "", { cookies: await t.cookies() });
  } catch (e) {
    return failure(e);
  }
}
