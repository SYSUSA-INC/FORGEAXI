/**
 * BL-SCOUT-PORTAL-LOGIN part 2a — the pure rules of a portal's sign-in:
 * the browser's answer checked and scrubbed, what each outcome does, who
 * may sign in to a portal in each state, and the script sent to
 * Browserless.
 */
import { describe, expect, it } from "vitest";
import { INSPECT_PORTAL_PAGE, portalSignInCode } from "@/lib/portal-browser-script";
import { decodeCookies, MAX_COOKIES, parseBrowserReport, scrubSecrets, signInEffect, signInRefusal } from "@/lib/portal-read-logic";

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

describe("the script sent to Browserless", () => {
  it("is valid JavaScript with the page inspector in place", () => {
    const code = portalSignInCode();
    expect(code).not.toContain("__INSPECT__");
    expect(code).toContain("module.exports = async ({ page, context })");
    // Both parse: the script as a module body, the inspector as a function expression.
    expect(() => new Function("module", code)).not.toThrow();
    expect(() => new Function(`return (${INSPECT_PORTAL_PAGE});`)).not.toThrow();
  });

  it("never solves or hides from a “not a robot” check", () => {
    const code = portalSignInCode();
    expect(code).not.toMatch(/2captcha|anticaptcha|capsolver|stealth|webdriver/i);
    expect(code).toContain('done("captcha"');
  });
});
