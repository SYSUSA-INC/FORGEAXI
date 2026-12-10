/**
 * BL-SCOUT-PORTAL-LOGIN part 2a — the pure rules of a portal's sign-in
 * (`docs/design/BL-SCOUT-PORTAL-LOGIN.md` §6, §8): which portals may be
 * signed in to, what each outcome does to the portal, and the checks on
 * what the browser reports. No database, no secrets kept here.
 */
import { z } from "zod";
import type { PortalStatus } from "@/lib/portals-logic";

/** A read (or a Test sign-in) gives up after 3 minutes (design §8). */
export const PORTAL_READ_TIMEOUT_MS = 3 * 60_000;

/** A person's sign-ins (Test sign-in, and Read now later) a portal a day (design §8: at most 4). */
export const PORTAL_SIGN_INS_PER_DAY = 4;

/**
 * Part 3b — one-time codes (design §7): the portal's page waits 10 minutes
 * for an admin to type the code; the browser lives long enough for the
 * sign-in, the wait, the code and a read (3 + 10 + 2 + 3 minutes); a code
 * may be typed 3 times in 15 minutes (a mistyped code, not a retried one).
 */
export const PORTAL_CODE_WAIT_MS = 10 * 60_000;
export const PORTAL_CODE_BROWSER_TTL_MS = 18 * 60_000;
export const PORTAL_CODE_TRIES = 3;

export type SignInOutcome = "signed_in" | "failed" | "code_asked" | "captcha" | "no_form" | "timeout" | "error";

export type PortalCookie = {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires?: number;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "Strict" | "Lax" | "None";
};

export type BrowserReport = { outcome: SignInOutcome; message: string; cookies: PortalCookie[]; usedCookies: boolean };

/** Kept cookies are capped so one portal cannot fill the row. */
export const MAX_COOKIES = 80;
export const MAX_COOKIE_BYTES = 24_000;

const cookieSchema = z.object({
  name: z.string().min(1).max(256),
  value: z.string().max(4096),
  domain: z.string().min(1).max(255),
  path: z.string().max(1024).catch("/"),
  expires: z.number().optional().catch(undefined),
  httpOnly: z.boolean().optional().catch(undefined),
  secure: z.boolean().optional().catch(undefined),
  sameSite: z.enum(["Strict", "Lax", "None"]).optional().catch(undefined),
});

const SIGN_IN_OUTCOMES = ["signed_in", "failed", "code_asked", "captcha", "no_form", "timeout", "error"] as const;
const CODE_OUTCOMES = ["signed_in", "code_refused", "code_gone", "failed", "captcha", "timeout", "error"] as const;

const reportSchema = z.object({
  outcome: z.string(),
  message: z.string().catch(""),
  cookies: z.array(z.unknown()).optional().catch(undefined),
  usedCookies: z.boolean().optional().catch(undefined),
});

/** Every occurrence of each secret replaced (a portal may echo the username back). */
export function scrubSecrets(text: string, secrets: string[]): string {
  let out = text;
  for (const s of secrets) {
    if (!s) continue;
    out = out.split(s).join("••••");
  }
  return out;
}

/**
 * Check the browser's answer. Anything not in the shape is an `error`.
 * The message has the username and password taken out (a portal may echo
 * the username); a session-expired page's cookies are dropped past the caps.
 */
export function parseBrowserReport(raw: unknown, secrets: string[]): BrowserReport {
  return parseReport(raw, secrets, SIGN_IN_OUTCOMES);
}

/** Part 3b — what typing a code did, checked like a sign-in's report; the code is a secret too. */
export type CodeOutcome = (typeof CODE_OUTCOMES)[number];
export type CodeReport = { outcome: CodeOutcome; message: string; cookies: PortalCookie[]; usedCookies: boolean };

export function parseCodeReport(raw: unknown, secrets: string[]): CodeReport {
  return parseReport(raw, secrets, CODE_OUTCOMES);
}

function parseReport<O extends string>(raw: unknown, secrets: string[], outcomes: readonly O[]): { outcome: O; message: string; cookies: PortalCookie[]; usedCookies: boolean } {
  const parsed = reportSchema.safeParse(raw);
  if (!parsed.success || !(outcomes as readonly string[]).includes(parsed.data.outcome)) {
    return { outcome: "error" as O, message: "The browser's answer could not be read.", cookies: [], usedCookies: false };
  }
  const message = scrubSecrets(parsed.data.message.replace(/\s+/g, " ").trim(), secrets).slice(0, 300);
  const cookies: PortalCookie[] = [];
  let bytes = 0;
  for (const c of parsed.data.cookies ?? []) {
    const ok = cookieSchema.safeParse(c);
    if (!ok.success) continue;
    const size = ok.data.name.length + ok.data.value.length + ok.data.domain.length + ok.data.path.length;
    if (cookies.length >= MAX_COOKIES || bytes + size > MAX_COOKIE_BYTES) break;
    // A cookie holding the password itself is never kept.
    if (secrets.some((s) => s && (ok.data.value.includes(s) || ok.data.value.includes(encodeURIComponent(s))))) continue;
    cookies.push(ok.data);
    bytes += size;
  }
  return { outcome: parsed.data.outcome as O, message, cookies, usedCookies: parsed.data.usedCookies === true };
}

/** Kept cookies as stored (encrypted) and read back; anything unreadable is no cookies. */
export function decodeCookies(json: string): PortalCookie[] {
  try {
    const arr = JSON.parse(json);
    if (!Array.isArray(arr)) return [];
    return arr.map((c) => cookieSchema.safeParse(c)).filter((r) => r.success).map((r) => r.data!).slice(0, MAX_COOKIES);
  } catch {
    return [];
  }
}

/**
 * Who may start a sign-in on a portal in each state. A person's click
 * (Test sign-in, and Read now later) may try a portal stopped by a failed
 * sign-in or marked Manual: that is a person deciding to try again, not
 * a retry. The nightly read (part 2b) signs in to Ready portals only.
 */
export function signInRefusal(status: PortalStatus, by: "person" | "schedule"): string | null {
  switch (status) {
    case "ready":
      return null;
    case "needs_attention":
    case "manual":
      return by === "person" ? null : "It needs an admin's attention first.";
    case "paused":
      return "This portal is paused. Resume it first.";
    case "refused":
      return "This portal's site forbids automated reading. Upload its written permission first.";
    case "waiting_code":
      return "This portal is waiting for a sign-in code.";
    default:
      return "This portal can't be signed in to now.";
  }
}

/**
 * What an outcome does: the portal's new state and its words (null keeps
 * the state as it is), whether the kept cookies are replaced or dropped,
 * and the line on the ribbon. One failed sign-in stops the portal; nothing
 * here ever asks for a second try.
 */
export function signInEffect(
  outcome: SignInOutcome,
  message: string,
  portalName: string,
): { status: PortalStatus | null; statusDetail: string | null; cookies: "replace" | "drop" | "keep"; ribbon: string; failed: boolean } {
  const said = message ? ` The portal said: “${message}”` : "";
  switch (outcome) {
    case "signed_in":
      return { status: "ready", statusDetail: "", cookies: "replace", ribbon: `Signed in to ${portalName}. The username and password work.`, failed: false };
    case "failed":
      return {
        status: "needs_attention",
        statusDetail: `The sign-in was refused.${said} It will not be tried again until an admin saves the password again or tries it.`,
        cookies: "drop",
        ribbon: `${portalName} refused the sign-in. It is stopped until the password is saved again.`,
        failed: true,
      };
    case "code_asked":
      // A code with a box to type it in pauses the read instead (part 3b, `codeWaitEffect`); this is one without.
      return {
        status: "needs_attention",
        statusDetail: "The portal asks for a one-time sign-in code, but its page has no box ForgeAXI can type the code into. Check the sign-in address, or read this portal by hand.",
        cookies: "drop",
        ribbon: `${portalName} asks for a one-time sign-in code ForgeAXI can't type in.`,
        failed: true,
      };
    case "captcha":
      return {
        status: "manual",
        statusDetail: "The portal shows a “not a robot” check. ForgeAXI never gets past one, so this portal is read by a person.",
        cookies: "drop",
        ribbon: `${portalName} shows a “not a robot” check, so it is marked Manual.`,
        failed: true,
      };
    case "no_form":
      return {
        status: "needs_attention",
        statusDetail: `No sign-in form was found at the sign-in address.${said} Check the address: it should open the page with the username and password boxes.`,
        cookies: "drop",
        ribbon: `No sign-in form was found on ${portalName}.`,
        failed: true,
      };
    case "timeout":
      return {
        status: null,
        statusDetail: "The portal did not answer within 3 minutes. It is not tried again at once.",
        cookies: "keep",
        ribbon: `${portalName} did not answer within 3 minutes.`,
        failed: true,
      };
    case "error":
    default:
      return {
        status: null,
        statusDetail: null,
        cookies: "keep",
        ribbon: `The sign-in to ${portalName} could not be run just now. Nothing was sent to the portal more than once.`,
        failed: true,
      };
  }
}

/** Normalises a typed code (spaces taken out); null when it can't be a code. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.replace(/\s+/g, "");
  return /^[A-Za-z0-9-]{4,12}$/.test(code) ? code : null;
}

/** Part 3b — a sign-in paused for a code: the portal's words and the ribbon's line. */
export function codeWaitEffect(portalName: string): { statusDetail: string; ribbon: string; subject: string; body: string } {
  return {
    statusDetail: "The portal asks for a one-time sign-in code. An admin can type it here within 10 minutes; the portal's page waits for it.",
    ribbon: `${portalName} asks for a sign-in code. Enter it to continue.`,
    subject: `${portalName} asks for a sign-in code`,
    body: `${portalName} asks for a sign-in code. Enter it to continue: Settings → Portals. The portal's page waits 10 minutes; the code is never kept.`,
  };
}

/**
 * Part 3b — what typing a code did to the portal. `keepWaiting`: the page
 * still waits (a mistyped code). `continue`: signed in; a read goes on.
 * Anything else closes the browser, and the portal waits for its next
 * read (`ready`), stops for an admin (`needs_attention`), or is read by a
 * person (`manual`). Nothing here types a code twice.
 */
export function codeEffect(
  outcome: CodeOutcome,
  message: string,
  portalName: string,
): { status: PortalStatus; statusDetail: string; cookies: "replace" | "drop" | "keep"; answer: string; ok: boolean; keepWaiting: boolean; continue: boolean } {
  const said = message ? ` The portal said: “${message}”` : "";
  switch (outcome) {
    case "signed_in":
      return { status: "ready", statusDetail: "", cookies: "replace", answer: `Signed in to ${portalName} with the code.`, ok: true, keepWaiting: false, continue: true };
    case "code_refused":
      return {
        status: "waiting_code",
        statusDetail: codeWaitEffect(portalName).statusDetail,
        cookies: "keep",
        answer: `${portalName} did not take that code.${said} Check it and type it again.`,
        ok: false,
        keepWaiting: true,
        continue: false,
      };
    case "failed":
      return {
        status: "needs_attention",
        statusDetail: `After the code the portal asked for the password again.${said} It will not be tried again until an admin saves the password again or tries it.`,
        cookies: "drop",
        answer: `${portalName} asked for the password again after the code. It is stopped until an admin acts.`,
        ok: false,
        keepWaiting: false,
        continue: false,
      };
    case "captcha":
      return {
        status: "manual",
        statusDetail: "After the code the portal showed a “not a robot” check. ForgeAXI never gets past one, so this portal is read by a person.",
        cookies: "drop",
        answer: `${portalName} showed a “not a robot” check, so it is marked Manual.`,
        ok: false,
        keepWaiting: false,
        continue: false,
      };
    case "code_gone":
    case "timeout":
    case "error":
    default:
      return {
        status: "ready",
        statusDetail: "The code could not be typed: the portal's page had moved on or did not answer. The portal waits for its next read.",
        cookies: "keep",
        answer: `The code could not be typed into ${portalName}: its page had moved on or did not answer. It waits for its next read.`,
        ok: false,
        keepWaiting: false,
        continue: false,
      };
  }
}

/** Part 3b — the portal's words when no code came in 10 minutes. */
export const CODE_EXPIRED_DETAIL = "No code was typed within 10 minutes, so the portal's page was closed. The portal waits for its next read.";

/** Part 3b — a kept browser's handle as stored (encrypted) and read back; null when unreadable. */
export function decodeBrowserHandle(json: string): { connect: string; stop: string } | null {
  try {
    const v = JSON.parse(json) as { connect?: unknown; stop?: unknown };
    if (typeof v.connect !== "string" || typeof v.stop !== "string") return null;
    if (!/^wss?:\/\//i.test(v.connect) || !/^https?:\/\//i.test(v.stop)) return null;
    return { connect: v.connect, stop: v.stop };
  } catch {
    return null;
  }
}
