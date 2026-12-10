/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 — the pure half of Settings → Portals:
 * the address check, robots.txt, the public-address guard of the robots
 * check, what an admin types, and the allowance.
 */
import { describe, expect, it } from "vitest";
import { applyAddonEffects, describeAddon, sanitizeAddonInput } from "@/lib/addons-logic";
import {
  isPublicAddress,
  parsePortalAddress,
  portalAllowanceMessage,
  portalAllowanceOpen,
  robotsFinding,
  termsSentence,
  usernameHint,
  validateNewPortal,
} from "@/lib/portals-logic";

describe("parsePortalAddress", () => {
  it("keeps an https address, adding https:// when it is left out", () => {
    expect(parsePortalAddress("https://eva.virginia.gov/login#top")).toEqual({ ok: true, value: { url: "https://eva.virginia.gov/login", host: "eva.virginia.gov", path: "/login" } });
    expect(parsePortalAddress("bids.Example.gov")).toMatchObject({ ok: true, value: { url: "https://bids.example.gov/", host: "bids.example.gov" } });
  });

  it("refuses http, credentials in the address, ports, IP addresses and internal names", () => {
    for (const bad of ["", "http://bids.example.gov", "https://me:pw@bids.example.gov", "https://bids.example.gov:8443", "https://10.0.0.5/login", "https://169.254.169.254/", "https://[::1]/", "https://localhost/", "https://intranet/", "https://db.internal/", "ftp://bids.example.gov"]) {
      expect(parsePortalAddress(bad).ok, bad).toBe(false);
    }
  });
});

describe("robotsFinding", () => {
  it("reports a site that forbids everything to every reader", () => {
    expect(robotsFinding("User-agent: *\nDisallow: /\n", "/login")).toMatchObject({ finding: "forbidden", detail: expect.stringContaining("Disallow: /") });
  });

  it("allows a site with no rule against the sign-in page", () => {
    expect(robotsFinding("User-agent: *\nDisallow: /admin\nDisallow:\n", "/login").finding).toBe("allowed");
    expect(robotsFinding("", "/").finding).toBe("allowed");
    expect(robotsFinding("# nothing here", "/login").finding).toBe("allowed");
  });

  it("forbids the sign-in page when a rule covers it, with wildcards and the longest rule winning", () => {
    expect(robotsFinding("User-agent: *\nDisallow: /log\n", "/login").finding).toBe("forbidden");
    expect(robotsFinding("User-agent: *\nDisallow: /*.aspx$\n", "/Login.aspx").finding).toBe("forbidden");
    expect(robotsFinding("User-agent: *\nDisallow: /\nAllow: /login\n", "/login").finding).toBe("forbidden");
    expect(robotsFinding("User-agent: *\nDisallow: /bids\nAllow: /bids/public\n", "/bids/public/login").finding).toBe("allowed");
  });

  it("uses a group naming ForgeAXI over the * group", () => {
    expect(robotsFinding("User-agent: *\nDisallow: /\n\nUser-agent: ForgeAXI\nAllow: /\n", "/login").finding).toBe("allowed");
    expect(robotsFinding("User-agent: Googlebot\nUser-agent: ForgeAXI\nDisallow: /\n\nUser-agent: *\nAllow: /\n", "/").finding).toBe("forbidden");
    expect(robotsFinding("User-agent: Googlebot\nDisallow: /\n", "/").finding).toBe("allowed");
  });
});

describe("isPublicAddress", () => {
  it("refuses loopback, private, link-local, metadata, CGNAT and multicast addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "198.18.0.1", "::1", "::", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "::ffff:127.0.0.1"]) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
  });

  it("accepts public addresses", () => {
    for (const ip of ["8.8.8.8", "172.32.0.1", "152.130.1.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
      expect(isPublicAddress(ip), ip).toBe(true);
    }
  });
});

describe("what an admin types", () => {
  const good = { signInUrl: "https://bids.example.gov/login", kind: "osdbu", name: "  DHS   OSDBU ", username: " user@example.test ", password: " spaced pw ", confirmed: true };

  it("accepts a complete portal, trimming the name and username but not the password", () => {
    expect(validateNewPortal(good)).toMatchObject({ ok: true, value: { kind: "osdbu", name: "DHS OSDBU", username: "user@example.test", password: " spaced pw " } });
    expect(validateNewPortal({ ...good, name: "" })).toMatchObject({ ok: true, value: { name: "bids.example.gov" } });
  });

  it("needs the kind, the username, the password and the ticked confirmation", () => {
    expect(validateNewPortal({ ...good, kind: "federal" }).ok).toBe(false);
    expect(validateNewPortal({ ...good, username: " " }).ok).toBe(false);
    expect(validateNewPortal({ ...good, password: "" }).ok).toBe(false);
    expect(validateNewPortal({ ...good, confirmed: "true" }).ok).toBe(false);
    expect(validateNewPortal({ ...good, confirmed: undefined }).ok).toBe(false);
  });

  it("words the confirmation with the company's name and shows two characters of a username", () => {
    expect(termsSentence("Acme Federal")).toBe(
      "I confirm that Acme Federal may use automated access to this portal under its terms of use, and that this account is ours to use this way.",
    );
    expect(usernameHint("  jsmith@acme ")).toBe("js••••");
    expect(usernameHint("x")).toBe("x••••");
  });
});

describe("the allowance", () => {
  it("counts 0 as none and stops at the limit", () => {
    expect(portalAllowanceOpen(0, 0)).toBe(false);
    expect(portalAllowanceMessage(0, 0)).toMatch(/does not include/);
    expect(portalAllowanceOpen(1, 2)).toBe(true);
    expect(portalAllowanceMessage(1, 2)).toBe("1 of 2 portals used.");
    expect(portalAllowanceOpen(2, 2)).toBe(false);
    expect(portalAllowanceMessage(2, 2)).toMatch(/all are in use/);
  });
});

describe("the portals add-on", () => {
  it("adds the add-on's portals even when the plan includes none", () => {
    const quotas = { aiRequestsPerMonth: 0, aiTokensPerMonth: 0, seatsIncluded: 0, storageGb: 0, proposalsPerMonth: 0 };
    const flags = { aiAutoDraft: false, winnerAnalysis: false, complianceMatrix: false, bulkExport: false, apiAccess: false, customTemplates: false, advancedReporting: false };
    const out = applyAddonEffects({ quotas, flags, effects: [{ kind: "portals", aiTokensPerMonth: 0, featureFlag: null, amountPerUnit: 3, quantity: 2 }] });
    expect(out.quotas.portalsIncluded).toBe(6);
    expect(out.extraPortals).toBe(6);
    const withPlan = applyAddonEffects({ quotas: { ...quotas, portalsIncluded: 5 }, flags, effects: [{ kind: "portals", aiTokensPerMonth: 0, featureFlag: null, amountPerUnit: 1, quantity: 1 }] });
    expect(withPlan.quotas.portalsIncluded).toBe(6);
    expect(applyAddonEffects({ quotas, flags, effects: [] }).quotas.portalsIncluded).toBeUndefined();
  });

  it("validates and describes a portals add-on", () => {
    const base = { slug: "extra-portals", name: "Extra portals", description: "", kind: "portals", aiTokensPerMonth: 0, featureFlag: null, priceMonthlyCents: 0, stripePriceId: "", sortOrder: 0, active: true };
    expect(sanitizeAddonInput({ ...base, amountPerUnit: 0 })).toMatchObject({ ok: false, error: expect.stringMatching(/^Portals per unit/) });
    expect(sanitizeAddonInput({ ...base, amountPerUnit: 3 })).toMatchObject({ ok: true, value: { kind: "portals", amountPerUnit: 3 } });
    expect(describeAddon({ kind: "portals", aiTokensPerMonth: 0, featureFlag: null, amountPerUnit: 3 }, 2)).toBe("+6 portals (2 × 3)");
    expect(describeAddon({ kind: "portals", aiTokensPerMonth: 0, featureFlag: null, amountPerUnit: 1 })).toBe("+1 portal");
  });
});
