/**
 * BL-SCOUT-PORTAL-LOGIN part 2a — what runs inside the browser on
 * Browserless when ForgeAXI signs in to a company's procurement portal
 * (`docs/design/BL-SCOUT-PORTAL-LOGIN.md` §6). No imports and no
 * database: `INSPECT_PORTAL_PAGE` runs in the page itself (sent as
 * text), and `PORTAL_SIGN_IN_SCRIPT` is the function Browserless runs
 * with Puppeteer. `src/lib/portal-browser.ts` sends both.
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
 *   sign-in and up to 3 of its links that look like the list. Never the username or password: the server
 *   scrubs the report again before anything is stored or shown.
 */

/** What the page shows, as `INSPECT_PORTAL_PAGE` reads it. */
export type PortalPageSeen = {
  password: boolean;
  username: boolean;
  captcha: boolean;
  code: boolean;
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

  var codeBox = inputs.some(function (i) {
    return i.getAttribute("autocomplete") === "one-time-code" || /otp|one.?time|passcode|verification.?code|security.?code|mfa|2fa|totp|auth.?code/i.test(i.name + " " + i.id + " " + (i.placeholder || ""));
  });
  var codeWords = /enter (the |your )?(verification|security|one-time|6-digit|sign-in) code|we (sent|have sent|emailed|texted) (you )?a code|authenticator app/i.test(text);
  var code = !passwordBox && (codeBox || codeWords);
  // A code box is not a username box.
  if (code && usernameBox && /otp|one.?time|passcode|code|mfa|2fa|totp/i.test(usernameBox.name + " " + usernameBox.id + " " + (usernameBox.getAttribute("autocomplete") || ""))) usernameBox = undefined;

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
    all("[data-forge-user], [data-forge-pass], [data-forge-submit], [data-forge-signout]").forEach(function (el) {
      el.removeAttribute("data-forge-user");
      el.removeAttribute("data-forge-pass");
      el.removeAttribute("data-forge-submit");
      el.removeAttribute("data-forge-signout");
    });
    if (usernameBox) usernameBox.setAttribute("data-forge-user", "1");
    if (passwordBox) passwordBox.setAttribute("data-forge-pass", "1");
    var scope = (passwordBox && passwordBox.form) || (usernameBox && usernameBox.form) || document;
    var buttons = all("button, input[type=submit], input[type=button]", scope).filter(visible);
    var isSubmit = function (b) { return b.tagName === "INPUT" ? b.getAttribute("type") === "submit" : (b.getAttribute("type") || "submit").toLowerCase() === "submit"; };
    var submit = buttons.filter(isSubmit)[0] || buttons.filter(function (b) { return /sign ?in|log ?in|log ?on|submit|continue|next/i.test(b.innerText || b.value || ""); })[0];
    if (submit) submit.setAttribute("data-forge-submit", "1");
    if (signOutLink) signOutLink.setAttribute("data-forge-signout", "1");
  }

  return { password: !!passwordBox, username: !!usernameBox, captcha: captcha, code: code, signOut: !!signOutLink, error: error };
}`;

/**
 * The function Browserless runs (its `/function` API, CommonJS form).
 * `context` carries the sign-in address, the username and password, the
 * kept cookies, the mode and the time left; `__INSPECT__` is replaced by
 * `INSPECT_PORTAL_PAGE` when it is sent.
 */
export const PORTAL_SIGN_IN_SCRIPT = `
module.exports = async ({ page, context }) => {
  const inspect = __INSPECT__;
  const deadline = Date.now() + Math.max(10000, Number(context.budgetMs) || 150000);
  const left = (cap) => Math.max(1000, Math.min(cap, deadline - Date.now()));
  const done = (outcome, message, extra) => ({
    data: Object.assign({ outcome: outcome, message: String(message || "").slice(0, 300) }, extra || {}),
    type: "application/json",
  });
  const settle = async () => {
    await page.waitForNavigation({ waitUntil: "networkidle2", timeout: left(30000) }).catch(() => null);
    await new Promise((r) => setTimeout(r, 1500));
  };
  const cookies = async () => {
    try {
      const client = await page.target().createCDPSession();
      const all = await client.send("Network.getAllCookies");
      return all.cookies || [];
    } catch (e) {
      return await page.cookies().catch(() => []);
    }
  };
  const kept = Array.isArray(context.cookies) ? context.cookies : [];
  // Part 2b — what a read gathers once signed in: the page's text and links, nothing typed.
  const snapshot = async (cap) =>
    page.evaluate((cap) => {
      const links = Array.prototype.slice.call(document.querySelectorAll("a[href]")).slice(0, 300).map((a) => ({
        text: (a.innerText || a.getAttribute("aria-label") || "").trim().replace(/\\s+/g, " ").slice(0, 200),
        href: a.href,
      }));
      return { url: location.href, title: document.title.slice(0, 200), text: ((document.body && document.body.innerText) || "").slice(0, cap), links: links };
    }, cap);
  const pause = () => new Promise((r) => setTimeout(r, 1500));
  const gather = async () => {
    const max = Math.max(1, Math.min(20, Number(context.maxPages) || 20));
    if (context.listUrl) {
      await page.goto(context.listUrl, { waitUntil: "networkidle2", timeout: left(45000) });
      const pages = [];
      for (let i = 0; i < max && deadline - Date.now() > 15000; i++) {
        const seen = await page.evaluate(inspect, "check");
        if (seen.password) return { pages: pages, listSignIn: true };
        pages.push(await snapshot(30000));
        const next = await page.evaluate(() => {
          const els = Array.prototype.slice.call(document.querySelectorAll("a, button"));
          const el = els.find((e) => {
            if (e.disabled || e.getAttribute("aria-disabled") === "true" || /disabled/.test(e.className || "")) return false;
            const t = (e.innerText || e.getAttribute("aria-label") || e.getAttribute("title") || "").trim();
            return e.getAttribute("rel") === "next" || /^(next( page)?|›|»|>)$/i.test(t);
          });
          if (!el) return false;
          el.setAttribute("data-forge-next", "1");
          return true;
        });
        if (!next) break;
        await pause();
        await page.click("[data-forge-next]");
        await settle();
      }
      return { pages: pages };
    }
    const landing = await snapshot(10000);
    const words = /opportunit|solicitation|\\bbids?\\b|rfp|rfq|procurement|sourcing|events?\\b|contracts?\\b|tenders?/i;
    const seenHref = {};
    const picks = landing.links.filter((l) => {
      if (!/^https?:/i.test(l.href) || seenHref[l.href] || /log ?out|sign ?out|help|faq|contact|privacy/i.test(l.text + " " + l.href)) return false;
      seenHref[l.href] = true;
      return words.test(l.text) || words.test(l.href);
    }).slice(0, 3);
    const candidates = [];
    for (const l of picks) {
      if (deadline - Date.now() < 20000) break;
      await pause();
      await page.goto(l.href, { waitUntil: "networkidle2", timeout: left(30000) }).catch(() => null);
      candidates.push(await snapshot(20000));
    }
    return { landing: landing, candidates: candidates };
  };
  try {
    if (kept.length) await page.setCookie.apply(page, kept).catch(() => null);
    await page.goto(context.signInUrl, { waitUntil: "networkidle2", timeout: left(45000) });
    let seen = await page.evaluate(inspect, "mark");
    if (seen.captcha) return done("captcha", "");
    if (!seen.password && !seen.username) {
      if (kept.length) {
        const read = context.mode === "read" ? await gather() : {};
        return done("signed_in", "", Object.assign({ cookies: await cookies(), usedCookies: true }, read));
      }
      return done(seen.code ? "code_asked" : "no_form", "");
    }
    if (!seen.password && seen.username) {
      await page.type("[data-forge-user]", context.username);
      if (await page.$("[data-forge-submit]")) await page.click("[data-forge-submit]");
      else await page.keyboard.press("Enter");
      await settle();
      seen = await page.evaluate(inspect, "mark");
      if (seen.captcha) return done("captcha", "");
      if (seen.code) return done("code_asked", "");
      if (!seen.password) return done("no_form", seen.error);
    } else if (seen.username) {
      await page.$eval("[data-forge-user]", (el) => { el.value = ""; });
      await page.type("[data-forge-user]", context.username);
    }
    await page.type("[data-forge-pass]", context.password);
    if (await page.$("[data-forge-submit]")) await page.click("[data-forge-submit]");
    else await page.keyboard.press("Enter");
    await settle();
    seen = await page.evaluate(inspect, "mark");
    if (seen.captcha) return done("captcha", "");
    if (seen.code) return done("code_asked", "");
    if (seen.password) return done("failed", seen.error);
    const jar = await cookies();
    if (context.mode === "test" && seen.signOut) {
      await page.click("[data-forge-signout]").catch(() => null);
      await new Promise((r) => setTimeout(r, 1000));
    }
    const read = context.mode === "read" ? await gather() : {};
    return done("signed_in", "", Object.assign({ cookies: jar }, read));
  } catch (e) {
    const msg = String((e && e.message) || e || "");
    return done(/timeout|timed out/i.test(msg) ? "timeout" : "error", msg);
  }
};
`;

/** The script with the page inspector in place, as sent to Browserless. */
export function portalSignInCode(): string {
  return PORTAL_SIGN_IN_SCRIPT.replace("__INSPECT__", INSPECT_PORTAL_PAGE);
}
