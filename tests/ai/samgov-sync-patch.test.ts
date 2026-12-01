/**
 * Owner, 2026-11-30: "When SYNC from SAM.gov - all data is not populated,
 * we have missing fields". Whatever SAM.gov leaves out, a sync must not
 * erase what the company already has, and must say what was not sent.
 */
import { describe, expect, it } from "vitest";
import { samSyncMessage, samSyncPatch, type SamSyncFields } from "@/lib/onboarding-logic";

const NONE = { sba8a: false, smallBusiness: false, sdb: false, wosb: false, sdvosb: false, hubzone: false };

// The shape of the owner's sync: identity, address and the contact's name arrive; the rest is blank.
const partial: SamSyncFields = {
  name: "SYSUSA, INC.",
  website: "http://www.sysusa.com",
  cageCode: "3YLT4",
  dunsNumber: "",
  address: { line1: "8565 SUDLEY RD", line2: "STE C", city: "MANASSAS", state: "VA", zip: "20110-3864", country: "USA" },
  contactName: "Sumara Baig",
  contactTitle: "Owner/President",
  phone: "",
  email: " ",
  primaryNaics: "",
  naicsList: [],
  socioEconomic: { ...NONE, sba8a: true },
};

describe("samSyncPatch", () => {
  it("writes what SAM.gov sent and leaves alone what it did not", () => {
    const { set, notSent } = samSyncPatch(partial, { ...NONE, wosb: true });
    expect(set.name).toBe("SYSUSA, INC.");
    expect(set.zip).toBe("20110-3864");
    // undefined is "do not touch this column" for the update.
    expect(set.phone).toBeUndefined();
    expect(set.email).toBeUndefined();
    expect(set.primaryNaics).toBeUndefined();
    expect(set.naicsList).toBeUndefined();
    expect(set.dunsNumber).toBeUndefined();
    expect(notSent).toEqual(["phone", "email", "primary NAICS", "NAICS list"]);
  });

  it("switches a designation on, and never off", () => {
    expect(samSyncPatch(partial, { ...NONE, wosb: true, hubzone: true }).set.socioEconomic).toEqual({ ...NONE, sba8a: true, wosb: true, hubzone: true });
    expect(samSyncPatch(partial, null).set.socioEconomic).toEqual({ ...NONE, sba8a: true });
  });

  it("takes everything from a full answer", () => {
    const full = { ...partial, phone: "7035550100", email: "owner@example.com", primaryNaics: "541519", naicsList: ["541519", " 541512 ", ""] };
    const { set, notSent } = samSyncPatch(full, NONE);
    expect([set.phone, set.email, set.primaryNaics]).toEqual(["7035550100", "owner@example.com", "541519"]);
    expect(set.naicsList).toEqual(["541519", "541512"]);
    expect(notSent).toEqual([]);
  });
});

describe("samSyncMessage", () => {
  it("says what was not sent, so the person fills it in", () => {
    expect(samSyncMessage([])).toBe("Imported entity data from SAM.gov.");
    expect(samSyncMessage(["phone", "email"])).toBe("Imported from SAM.gov. SAM.gov did not send: phone, email. What you had there is kept; fill in anything missing and Save changes.");
  });
});
