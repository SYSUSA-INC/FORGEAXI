import "server-only";

import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { PHONE_CODE_MINUTES, PHONE_SENDS_PER_HOUR, PHONE_SENDS_PER_NUMBER_PER_DAY, PHONE_WRONG_CODES } from "@/lib/phone-constants";
import { hashPhoneCode, newPhoneCode, normalizePhone, phoneCodeMatches, phoneCodeMessage } from "@/lib/phone-logic";
import { enforceRateLimit, peekRateLimit } from "@/lib/rate-limit";
import { sendSms, smsConfigured } from "@/lib/sms";

/**
 * BL-STAB-8c part 1 — a person's own verified mobile phone. User-scoped,
 * not tenant-scoped: every statement names the person's own row. A
 * number is verified by a six-digit code sent to it by text message;
 * only the code's hash is stored, it works for ten minutes and for one
 * number, and a new request replaces the open one. Callers own the
 * sign-in gate and the audit row.
 */
export type PhoneStatus = { phone: string | null; verifiedAt: Date | null; pendingPhone: string | null };

export async function getPhoneStatus(userId: string): Promise<PhoneStatus> {
  const [row] = await db
    .select({ phone: users.phone, verifiedAt: users.phoneVerifiedAt, pendingPhone: users.pendingPhone, expiresAt: users.phoneCodeExpiresAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!row) return { phone: null, verifiedAt: null, pendingPhone: null };
  const open = row.pendingPhone && row.expiresAt && row.expiresAt.getTime() > Date.now();
  return { phone: row.phone, verifiedAt: row.verifiedAt, pendingPhone: open ? row.pendingPhone : null };
}

const wrongLimit = (userId: string) => ({ key: `phone-code:${userId}`, limit: PHONE_WRONG_CODES, windowSeconds: 900, failClosed: true });

export type PhoneRequest = { ok: true; pendingPhone: string } | { ok: false; error: string };

/** Send a code to a number the person typed. Nothing about the account changes until the code comes back. */
export async function requestPhoneCode(i: { userId: string; phone: unknown; now?: Date }): Promise<PhoneRequest> {
  if (!smsConfigured()) return { ok: false, error: "Text messages are not switched on yet." };
  const read = normalizePhone(i.phone);
  if (!read.ok) return read;
  const [me] = await db.select({ phone: users.phone, verifiedAt: users.phoneVerifiedAt }).from(users).where(eq(users.id, i.userId)).limit(1);
  if (!me) return { ok: false, error: "Sign in again." };
  if (me.phone === read.e164 && me.verifiedAt) return { ok: false, error: "That number is already verified on your account." };
  // One verified number belongs to one account; the wording does not say whose it is.
  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.phone, read.e164), ne(users.id, i.userId)))
    .limit(1);
  if (taken) return { ok: false, error: "That number can't be used." };
  const perPerson = await enforceRateLimit({ key: `phone-send:user:${i.userId}`, limit: PHONE_SENDS_PER_HOUR, windowSeconds: 3600, failClosed: true });
  if (!perPerson.ok) return { ok: false, error: "You have asked for several codes. Wait an hour and try again." };
  const perNumber = await enforceRateLimit({ key: `phone-send:number:${read.e164}`, limit: PHONE_SENDS_PER_NUMBER_PER_DAY, windowSeconds: 86400, failClosed: true });
  if (!perNumber.ok) return { ok: false, error: "Too many codes were sent to that number today. Try again tomorrow." };

  const now = i.now ?? new Date();
  const code = newPhoneCode();
  await db
    .update(users)
    .set({ pendingPhone: read.e164, phoneCodeHash: hashPhoneCode(i.userId, read.e164, code), phoneCodeExpiresAt: new Date(now.getTime() + PHONE_CODE_MINUTES * 60_000) })
    .where(eq(users.id, i.userId));
  const sent = await sendSms({ to: read.e164, body: phoneCodeMessage(code) });
  if (!sent.ok) {
    await clearPending(i.userId);
    return { ok: false, error: "The text message could not be sent. Check the number and try again." };
  }
  return { ok: true, pendingPhone: read.e164 };
}

export type PhoneConfirm = { ok: true; phone: string; replaced: string | null } | { ok: false; error: string };

/** Check the code that came by text; the right one makes the waiting number the person's verified phone. */
export async function confirmPhoneCode(i: { userId: string; code: unknown; now?: Date }): Promise<PhoneConfirm> {
  if (!(await peekRateLimit(wrongLimit(i.userId))).ok) return { ok: false, error: "Too many wrong codes. Wait 15 minutes and try again." };
  const [row] = await db
    .select({ phone: users.phone, pendingPhone: users.pendingPhone, hash: users.phoneCodeHash, expiresAt: users.phoneCodeExpiresAt })
    .from(users)
    .where(eq(users.id, i.userId))
    .limit(1);
  const now = i.now ?? new Date();
  if (!row?.pendingPhone || !row.hash || !row.expiresAt) return { ok: false, error: "There is no code waiting. Send a new one." };
  if (row.expiresAt.getTime() <= now.getTime()) {
    await clearPending(i.userId);
    return { ok: false, error: "That code has expired. Send a new one." };
  }
  if (!phoneCodeMatches({ userId: i.userId, e164: row.pendingPhone, typed: i.code, storedHash: row.hash })) {
    await enforceRateLimit(wrongLimit(i.userId));
    return { ok: false, error: "That code is not right. Check the text message and try again." };
  }
  // Someone else verified this number while the code was in flight.
  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.phone, row.pendingPhone), ne(users.id, i.userId)))
    .limit(1);
  if (taken) {
    await clearPending(i.userId);
    return { ok: false, error: "That number can't be used." };
  }
  // The write names the hash it checked: a code is used once, and a newer request is not overwritten.
  const done = await db
    .update(users)
    .set({ phone: row.pendingPhone, phoneVerifiedAt: now, pendingPhone: null, phoneCodeHash: null, phoneCodeExpiresAt: null })
    .where(and(eq(users.id, i.userId), eq(users.phoneCodeHash, row.hash)))
    .returning({ id: users.id });
  if (done.length === 0) return { ok: false, error: "That code was already used. Send a new one." };
  return { ok: true, phone: row.pendingPhone, replaced: row.phone && row.phone !== row.pendingPhone ? row.phone : null };
}

async function clearPending(userId: string): Promise<void> {
  await db.update(users).set({ pendingPhone: null, phoneCodeHash: null, phoneCodeExpiresAt: null }).where(eq(users.id, userId));
}

/** Drop the open verification (the person changed their mind). */
export async function cancelPhoneCode(userId: string): Promise<void> {
  await clearPending(userId);
}

/** Remove the verified number; returns the number removed, or null when there was none. */
export async function removePhone(userId: string): Promise<string | null> {
  const [row] = await db.select({ phone: users.phone }).from(users).where(eq(users.id, userId)).limit(1);
  if (!row?.phone) return null;
  await db.update(users).set({ phone: null, phoneVerifiedAt: null, pendingPhone: null, phoneCodeHash: null, phoneCodeExpiresAt: null }).where(eq(users.id, userId));
  return row.phone;
}
