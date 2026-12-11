/**
 * BL-STAB-8c part 1 — the pure rules of a verified mobile phone: reading
 * a typed number into E.164, the six-digit code and its hash, and the
 * text message.
 */
import { describe, expect, it } from "vitest";
import { hashPhoneCode, maskPhone, newPhoneCode, normalizePhone, phoneCodeMatches, phoneCodeMessage } from "@/lib/phone-logic";

describe("BL-STAB-8c — reading a phone number", () => {
  it("reads US numbers however they are typed, and other countries with their +", () => {
    for (const typed of ["2025550143", "(202) 555-0143", "202.555.0143", "1 202 555 0143", "+1 202-555-0143"]) expect(normalizePhone(typed)).toEqual({ ok: true, e164: "+12025550143" });
    expect(normalizePhone("+44 20 7946 0958")).toEqual({ ok: true, e164: "+442079460958" });
  });

  it("refuses what is not a complete number", () => {
    for (const typed of ["", "   ", "555-0143", "12345", "+0 123 456 7890", "202555014x", "+1 202 555 0143 0000 0000", "1025550143", "2021550143", "20 +1 2025550143", "442079460958"]) expect(normalizePhone(typed).ok, typed).toBe(false);
  });

  it("masks a number to its country and last four digits", () => {
    expect(maskPhone("+12025550143")).toBe("+1 ••• ••• 0143");
    expect(maskPhone("+442079460958")).toBe("+44 ••• ••• 0958");
  });
});

describe("BL-STAB-8c — the code", () => {
  it("is six digits, and matches only for its own person and number", () => {
    const code = newPhoneCode();
    expect(code).toMatch(/^\d{6}$/);
    const storedHash = hashPhoneCode("u1", "+12025550143", code);
    expect(storedHash).not.toContain(code);
    expect(phoneCodeMatches({ userId: "u1", e164: "+12025550143", typed: ` ${code.slice(0, 3)} ${code.slice(3)} `, storedHash })).toBe(true);
    expect(phoneCodeMatches({ userId: "u2", e164: "+12025550143", typed: code, storedHash })).toBe(false);
    expect(phoneCodeMatches({ userId: "u1", e164: "+12025550144", typed: code, storedHash })).toBe(false);
    const wrong = code === "000000" ? "000001" : "000000";
    expect(phoneCodeMatches({ userId: "u1", e164: "+12025550143", typed: wrong, storedHash })).toBe(false);
    for (const typed of ["", "12345", "1234567", "abcdef", null]) expect(phoneCodeMatches({ userId: "u1", e164: "+12025550143", typed, storedHash })).toBe(false);
  });

  it("is carried in a short message that names ForgeAXI", () => {
    const text = phoneCodeMessage("123456");
    expect(text).toContain("ForgeAXI");
    expect(text).toContain("123456");
    expect(text.length).toBeLessThanOrEqual(160);
  });
});
