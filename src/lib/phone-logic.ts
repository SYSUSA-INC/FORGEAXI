import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { PHONE_CODE_MINUTES } from "@/lib/phone-constants";

/**
 * BL-STAB-8c part 1 — the rules of a verified mobile phone, with no
 * database and no provider: reading a number into E.164, the six-digit
 * code, its hash and the text that carries it. Server code only (it
 * uses Node's crypto); screens import `phone-constants`.
 */

export type PhoneRead = { ok: true; e164: string } | { ok: false; error: string };

/**
 * A typed number as E.164. Ten digits, or eleven starting with 1, are
 * read as a United States or Canada number; any other country needs
 * its "+" and country code. Spaces, dots, dashes and brackets are
 * ignored. E.164 is at most 15 digits and never starts with 0.
 */
export function normalizePhone(input: unknown): PhoneRead {
  const raw = String(input ?? "").trim();
  if (raw === "") return { ok: false, error: "Enter your mobile number." };
  if (/[^\d+().\-\s]/.test(raw) || raw.lastIndexOf("+") > 0) return { ok: false, error: "A phone number has digits only, with an optional + in front." };
  const digits = raw.replace(/\D/g, "");
  let e164: string;
  if (raw.startsWith("+")) e164 = `+${digits}`;
  else if (digits.length === 10) e164 = `+1${digits}`;
  else if (digits.length === 11 && digits.startsWith("1")) e164 = `+${digits}`;
  else return { ok: false, error: "Enter a 10-digit US number, or start with + and your country code." };
  if (!/^\+[1-9]\d{7,14}$/.test(e164)) return { ok: false, error: "That does not look like a complete phone number." };
  // North America: area code and exchange never start with 0 or 1.
  if (e164.startsWith("+1") && !/^\+1[2-9]\d{2}[2-9]\d{6}$/.test(e164)) return { ok: false, error: "That is not a valid US or Canada number." };
  return { ok: true, e164 };
}

/** "+12025550143" → "+1 ••• ••• 0143": enough to recognise, not enough to copy. */
export function maskPhone(e164: string): string {
  const last = e164.slice(-4);
  const country = e164.slice(0, Math.max(2, e164.length - 10));
  return `${country} ••• ••• ${last}`;
}

/** A six-digit code from the system's random source, leading zeros kept. */
export function newPhoneCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** The stored form of a code: bound to the person and the number, so a code sent to one number never verifies another. */
export function hashPhoneCode(userId: string, e164: string, code: string): string {
  return createHash("sha256").update(`${userId}\n${e164}\n${code}`).digest("hex");
}

/** Whether a typed code is the one stored. Spaces are ignored; the comparison takes the same time right or wrong. */
export function phoneCodeMatches(i: { userId: string; e164: string; typed: unknown; storedHash: string }): boolean {
  const typed = String(i.typed ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(typed)) return false;
  const a = Buffer.from(hashPhoneCode(i.userId, i.e164, typed), "hex");
  const b = Buffer.from(i.storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The text message. Short, says who it is from and never asks for anything else. */
export function phoneCodeMessage(code: string): string {
  return `ForgeAXI: your verification code is ${code}. It works for ${PHONE_CODE_MINUTES} minutes. We will never ask you for it.`;
}
