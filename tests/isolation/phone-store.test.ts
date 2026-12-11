/**
 * BL-STAB-8c part 1 — a person's verified mobile phone against Postgres,
 * with the text-message sender stubbed. Asserts: nothing is sent or
 * stored while text messages are switched off; a code verifies only
 * the number it was sent to, once, within ten minutes, for the person
 * who asked; wrong codes lock the step; a number verified on one
 * account cannot be taken by another; a failed send leaves nothing
 * waiting; sends are limited per person; Twilio is called with the
 * account's credentials and only when switched on.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";

const mocks = vi.hoisted(() => ({
  on: true,
  sendSms: vi.fn(async (..._args: unknown[]): Promise<{ ok: true; id: string } | { ok: false; error: string }> => ({ ok: true, id: "SM1" })),
}));
vi.mock("@/lib/sms", () => ({ smsConfigured: () => mocks.on, sendSms: mocks.sendSms }));

import { db } from "@/db";
import { users } from "@/db/schema";
import { cancelPhoneCode, confirmPhoneCode, getPhoneStatus, removePhone, requestPhoneCode } from "@/lib/phone-store";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const NUMBER = "+12025550143";
const sentCode = () => /code is (\d{6})/.exec((mocks.sendSms.mock.calls.at(-1)![0] as { body: string }).body)![1]!;
const wrongOf = (code: string) => (code === "000000" ? "000001" : "000000");

describe("BL-STAB-8c — a verified mobile phone", () => {
  let fx: TwoTenantFixture;
  let me: string;
  let other: string;

  beforeEach(async () => {
    fx = await createTwoTenants("phone");
    me = fx.orgA.userId;
    other = fx.orgB.userId;
    mocks.on = true;
    mocks.sendSms.mockClear();
    mocks.sendSms.mockResolvedValue({ ok: true, id: "SM1" });
    await db.execute(sql`delete from rate_limit_counter where key like 'phone-%'`);
  });
  afterEach(async () => {
    await db.execute(sql`delete from rate_limit_counter where key like 'phone-%'`);
    await fx.cleanup();
  });

  it("does nothing while text messages are switched off", async () => {
    mocks.on = false;
    expect(await requestPhoneCode({ userId: me, phone: NUMBER })).toEqual({ ok: false, error: "Text messages are not switched on yet." });
    expect(mocks.sendSms).not.toHaveBeenCalled();
    expect(await getPhoneStatus(me)).toEqual({ phone: null, verifiedAt: null, pendingPhone: null });
  });

  it("verifies a number with the code sent to it, once", async () => {
    expect(await requestPhoneCode({ userId: me, phone: "(202) 555-0143" })).toEqual({ ok: true, pendingPhone: NUMBER });
    expect(mocks.sendSms).toHaveBeenCalledWith(expect.objectContaining({ to: NUMBER }));
    const code = sentCode();
    const [row] = await db.select({ hash: users.phoneCodeHash }).from(users).where(eq(users.id, me));
    expect(row!.hash).not.toContain(code);
    expect(await getPhoneStatus(me)).toMatchObject({ phone: null, pendingPhone: NUMBER });

    // The other person cannot use my code, and a wrong one changes nothing.
    expect((await confirmPhoneCode({ userId: other, code })).ok).toBe(false);
    expect((await confirmPhoneCode({ userId: me, code: wrongOf(code) })).ok).toBe(false);
    expect((await getPhoneStatus(me)).phone).toBeNull();

    expect(await confirmPhoneCode({ userId: me, code })).toEqual({ ok: true, phone: NUMBER, replaced: null });
    const status = await getPhoneStatus(me);
    expect(status).toMatchObject({ phone: NUMBER, pendingPhone: null });
    expect(status.verifiedAt).toBeInstanceOf(Date);
    // Used once.
    expect((await confirmPhoneCode({ userId: me, code })).ok).toBe(false);
    // Already verified: no new code is sent to it.
    expect((await requestPhoneCode({ userId: me, phone: NUMBER })).ok).toBe(false);
  });

  it("refuses an expired code and keeps the old number until a new one is verified", async () => {
    await requestPhoneCode({ userId: me, phone: NUMBER });
    await confirmPhoneCode({ userId: me, code: sentCode() });

    const start = new Date();
    await requestPhoneCode({ userId: me, phone: "+442079460958", now: start });
    expect((await getPhoneStatus(me)).phone).toBe(NUMBER);
    expect(await confirmPhoneCode({ userId: me, code: sentCode(), now: new Date(start.getTime() + 11 * 60_000) })).toEqual({ ok: false, error: "That code has expired. Send a new one." });
    expect((await getPhoneStatus(me)).phone).toBe(NUMBER);

    await requestPhoneCode({ userId: me, phone: "+442079460958" });
    expect(await confirmPhoneCode({ userId: me, code: sentCode() })).toEqual({ ok: true, phone: "+442079460958", replaced: NUMBER });

    expect(await removePhone(me)).toBe("+442079460958");
    expect(await removePhone(me)).toBeNull();
    expect(await getPhoneStatus(me)).toEqual({ phone: null, verifiedAt: null, pendingPhone: null });
  });

  it("does not let a second account take a verified number", async () => {
    await requestPhoneCode({ userId: me, phone: NUMBER });
    await confirmPhoneCode({ userId: me, code: sentCode() });
    mocks.sendSms.mockClear();
    expect(await requestPhoneCode({ userId: other, phone: NUMBER })).toEqual({ ok: false, error: "That number can't be used." });
    expect(mocks.sendSms).not.toHaveBeenCalled();
  });

  it("leaves nothing waiting when the message could not be sent, or was cancelled", async () => {
    mocks.sendSms.mockResolvedValueOnce({ ok: false, error: "twilio 400 (21211): invalid number" });
    const res = await requestPhoneCode({ userId: me, phone: NUMBER });
    expect(res).toEqual({ ok: false, error: "The text message could not be sent. Check the number and try again." });
    expect((await getPhoneStatus(me)).pendingPhone).toBeNull();

    await requestPhoneCode({ userId: me, phone: NUMBER });
    const code = sentCode();
    await cancelPhoneCode(me);
    expect((await confirmPhoneCode({ userId: me, code })).ok).toBe(false);
  });

  it("limits codes per person and locks after five wrong codes", async () => {
    for (let n = 0; n < 3; n++) expect((await requestPhoneCode({ userId: me, phone: NUMBER })).ok).toBe(true);
    expect(await requestPhoneCode({ userId: me, phone: NUMBER })).toEqual({ ok: false, error: "You have asked for several codes. Wait an hour and try again." });
    expect(mocks.sendSms).toHaveBeenCalledTimes(3);

    const code = sentCode();
    for (let n = 0; n < 5; n++) expect((await confirmPhoneCode({ userId: me, code: wrongOf(code) })).ok).toBe(false);
    // Even the right code is refused while locked.
    expect(await confirmPhoneCode({ userId: me, code })).toEqual({ ok: false, error: "Too many wrong codes. Wait 15 minutes and try again." });
    expect((await getPhoneStatus(me)).phone).toBeNull();
  });
});

describe("BL-STAB-8c — the Twilio sender behind its switch", () => {
  const ENV = ["SMS_ENABLED", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_MESSAGING_SERVICE_SID", "TWILIO_FROM_NUMBER"] as const;
  const saved: Record<string, string | undefined> = {};
  beforeEach(() => {
    for (const k of ENV) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
  });
  afterEach(() => {
    for (const k of ENV) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    vi.unstubAllGlobals();
  });

  it("is off without the switch or the account, and sends with the account's credentials when on", async () => {
    const real = await vi.importActual<typeof import("@/lib/sms")>("@/lib/sms");
    const fetchMock = vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify({ sid: "SM123" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    process.env.TWILIO_ACCOUNT_SID = "ACtest";
    process.env.TWILIO_AUTH_TOKEN = "token";
    process.env.TWILIO_FROM_NUMBER = "+15005550006";
    expect(real.smsConfigured()).toBe(false);
    expect((await real.sendSms({ to: NUMBER, body: "x" })).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    process.env.SMS_ENABLED = "1";
    delete process.env.TWILIO_FROM_NUMBER;
    expect(real.smsConfigured()).toBe(false);
    process.env.TWILIO_FROM_NUMBER = "+15005550006";
    expect(real.smsConfigured()).toBe(true);

    expect(await real.sendSms({ to: NUMBER, body: "hello" })).toEqual({ ok: true, id: "SM123" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("ACtest:token").toString("base64")}`);
    const form = new URLSearchParams(String(init.body));
    expect(Object.fromEntries(form)).toEqual({ To: NUMBER, Body: "hello", From: "+15005550006" });

    // A refusal and a network failure come back as errors, never thrown.
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 21211, message: "Invalid 'To' Phone Number" }), { status: 400 }));
    expect(await real.sendSms({ to: NUMBER, body: "hello" })).toMatchObject({ ok: false });
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect(await real.sendSms({ to: NUMBER, body: "hello" })).toEqual({ ok: false, error: "timeout" });
  });
});
