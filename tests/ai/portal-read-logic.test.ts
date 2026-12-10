/**
 * BL-SCOUT-PORTAL-LOGIN part 2a — the pure rules of a portal's sign-in:
 * the browser's answer checked and scrubbed, what each outcome does, who
 * may sign in to a portal in each state, and the browser steps
 * (part 3a: what runs in the portal's page is plain JavaScript text).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { callInPage, INSPECT_PORTAL_PAGE, MARK_NEXT_PAGE, SNAPSHOT_PAGE } from "@/lib/portal-browser-script";
import {
  codeEffect,
  decodeBrowserHandle,
  decodeCookies,
  MAX_COOKIES,
  normalizeCode,
  parseBrowserReport,
  parseCodeReport,
  scrubSecrets,
  signInEffect,
  signInRefusal,
} from "@/lib/portal-read-logic";

const cookie = (name: string, value = "v") => ({ name, value, domain: "bids.example.gov", path: "/" });

describe("parseBrowserReport", () => {
  it("reads a good answer and keeps its cookies", () => {
    expect(parseBrowserReport({ outcome: "signed_in", message: "", cookies: [cookie("a")] }, ["pw"])).toEqual({
      outcome: "signed_in",
      message: "",
      cookies: [cookie("a")],
      usedCookies: false,
    });
  });

  it("turns anything out of shape into an error", () => {
    expect(parseBrowserReport(null, []).outcome).toBe("error");
    expect(parseBrowserReport({ outcome: "solved_captcha" }, []).outcome).toBe("error");
    expect(parseBrowserReport("signed_in", []).outcome).toBe("error");
  });

  it("takes the username and password out of the portal's words and drops a cookie holding the password", () => {
    const r = parseBrowserReport(
      { outcome: "failed", message: "Wrong   password hunter2!\nfor alice", cookies: [cookie("ok"), cookie("leak", "x=hunter2!"), cookie("enc", encodeURIComponent("hunter2!"))] },
      ["alice", "hunter2!"],
    );
    expect(r.message).toBe("Wrong password •••• for ••••");
    expect(r.cookies.map((c) => c.name)).toEqual(["ok"]);
  });

  it("caps the words and the cookies", () => {
    const many = Array.from({ length: MAX_COOKIES + 20 }, (_, i) => cookie(`c${i}`));
    const r = parseBrowserReport({ outcome: "signed_in", message: "x".repeat(1000), cookies: [...many, { name: 1 }] }, []);
    expect(r.message).toHaveLength(300);
    expect(r.cookies).toHaveLength(MAX_COOKIES);
    const big = parseBrowserReport({ outcome: "signed_in", message: "", cookies: Array.from({ length: 10 }, (_, i) => cookie(`b${i}`, "y".repeat(4000))) }, []);
    expect(big.cookies.length).toBeLessThan(10);
  });

  it("skips an empty secret rather than blanking the words", () => {
    expect(scrubSecrets("Signed in", ["", "pw"])).toBe("Signed in");
  });
});

describe("decodeCookies", () => {
  it("reads kept cookies back and gives none for anything unreadable", () => {
    expect(decodeCookies(JSON.stringify([cookie("a"), { bad: true }]))).toEqual([cookie("a")]);
    expect(decodeCookies("not json")).toEqual([]);
    expect(decodeCookies("{}")).toEqual([]);
  });
});

describe("signInRefusal", () => {
  it("lets a person try a stopped or Manual portal, but the schedule only a Ready one", () => {
    expect(signInRefusal("ready", "person")).toBeNull();
    expect(signInRefusal("ready", "schedule")).toBeNull();
    expect(signInRefusal("needs_attention", "person")).toBeNull();
    expect(signInRefusal("manual", "person")).toBeNull();
    expect(signInRefusal("needs_attention", "schedule")).toMatch(/admin/);
    expect(signInRefusal("manual", "schedule")).toMatch(/admin/);
  });

  it("never signs in to a paused, refused or waiting portal", () => {
    for (const by of ["person", "schedule"] as const) {
      expect(signInRefusal("paused", by)).toMatch(/paused/);
      expect(signInRefusal("refused", by)).toMatch(/written permission/);
      expect(signInRefusal("waiting_code", by)).toMatch(/code/);
    }
  });
});

describe("signInEffect", () => {
  it("makes a signed-in portal Ready and replaces its cookies", () => {
    expect(signInEffect("signed_in", "", "eVA")).toMatchObject({ status: "ready", statusDetail: "", cookies: "replace", failed: false });
  });

  it("stops the portal on a refused sign-in, with the portal's own words", () => {
    const e = signInEffect("failed", "Your account is locked", "eVA");
    expect(e).toMatchObject({ status: "needs_attention", cookies: "drop", failed: true });
    expect(e.statusDetail).toContain("“Your account is locked”");
    expect(e.statusDetail).toContain("will not be tried again");
  });

  it("marks a “not a robot” check Manual and a code or a missing form Needs attention", () => {
    expect(signInEffect("captcha", "", "eVA")).toMatchObject({ status: "manual", failed: true });
    expect(signInEffect("code_asked", "", "eVA")).toMatchObject({ status: "needs_attention", failed: true });
    expect(signInEffect("no_form", "", "eVA")).toMatchObject({ status: "needs_attention", failed: true });
  });

  it("keeps the state and the cookies on a timeout or an error of the browser service", () => {
    expect(signInEffect("timeout", "", "eVA")).toMatchObject({ status: null, cookies: "keep", failed: true });
    expect(signInEffect("error", "", "eVA")).toMatchObject({ status: null, statusDetail: null, cookies: "keep", failed: true });
  });
});

describe("the browser steps (run from the server since part 3a)", () => {
  it("sends only plain JavaScript text into the portal's page, each a function that parses", () => {
    for (const fn of [INSPECT_PORTAL_PAGE, SNAPSHOT_PAGE, MARK_NEXT_PAGE]) {
      expect(fn.trim().startsWith("function (")).toBe(true);
      expect(() => new Function(`return (${fn});`)).not.toThrow();
      // A compiled helper (esbuild's __name) would break in the page.
      expect(fn).not.toContain("__name");
    }
    expect(callInPage(INSPECT_PORTAL_PAGE, "mark")).toBe(`(${INSPECT_PORTAL_PAGE})("mark")`);
    expect(callInPage(MARK_NEXT_PAGE)).toBe(`(${MARK_NEXT_PAGE})()`);
  });

  it("never solves or hides from a “not a robot” check", () => {
    const source = readFileSync(join(process.cwd(), "src/lib/portal-browser-script.ts"), "utf8");
    expect(source).not.toMatch(/2captcha|anticaptcha|capsolver|webdriver/i);
    expect(source).toContain('done("captcha")');
    expect(readFileSync(join(process.cwd(), "src/lib/portal-browser.ts"), "utf8")).toContain("stealth: false");
  });
});

describe("one-time codes (part 3b)", () => {
  it("takes a code as typed, spaces out, and refuses what can't be one", () => {
    expect(normalizeCode(" 123 456 ")).toBe("123456");
    expect(normalizeCode("AB-12cd")).toBe("AB-12cd");
    for (const bad of ["12", "1234567890123", "12;drop", "", null, 123456]) expect(normalizeCode(bad)).toBeNull();
  });

  it("checks what typing a code did, and takes the code out of the portal's words", () => {
    expect(parseCodeReport({ outcome: "code_refused", message: "Code 654321 is wrong" }, ["654321"])).toMatchObject({ outcome: "code_refused", message: "Code •••• is wrong" });
    // A sign-in's outcomes are not a code's, and the other way round.
    expect(parseCodeReport({ outcome: "no_form", message: "" }, []).outcome).toBe("error");
    expect(parseBrowserReport({ outcome: "code_refused", message: "" }, []).outcome).toBe("error");
  });

  it("keeps the page waiting on a mistyped code, goes on after the right one, and closes it otherwise", () => {
    expect(codeEffect("signed_in", "", "eVA")).toMatchObject({ status: "ready", cookies: "replace", ok: true, continue: true, keepWaiting: false });
    expect(codeEffect("code_refused", "Wrong code", "eVA")).toMatchObject({ status: "waiting_code", cookies: "keep", ok: false, keepWaiting: true });
    expect(codeEffect("code_refused", "Wrong code", "eVA").answer).toContain("“Wrong code”");
    expect(codeEffect("failed", "", "eVA")).toMatchObject({ status: "needs_attention", cookies: "drop", keepWaiting: false, continue: false });
    expect(codeEffect("captcha", "", "eVA")).toMatchObject({ status: "manual", cookies: "drop" });
    for (const o of ["code_gone", "timeout", "error"] as const) expect(codeEffect(o, "", "eVA")).toMatchObject({ status: "ready", cookies: "keep", keepWaiting: false, continue: false });
  });

  it("reads back a kept browser's handle only in its shape", () => {
    const h = { connect: "wss://x/c?token=k", stop: "https://x/session/s1?token=k" };
    expect(decodeBrowserHandle(JSON.stringify(h))).toEqual(h);
    expect(decodeBrowserHandle(JSON.stringify({ connect: "javascript:1", stop: h.stop }))).toBeNull();
    expect(decodeBrowserHandle("not json")).toBeNull();
  });

  it("a code with no box to type it in still needs an admin", () => {
    expect(signInEffect("code_asked", "", "eVA")).toMatchObject({ status: "needs_attention", failed: true });
  });
});
