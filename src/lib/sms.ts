import "server-only";

import { log } from "@/lib/log";

/**
 * BL-STAB-8c part 1 (owner, 2026-12-11: "Twilio, built off, turned on
 * at launch") — the one place a text message leaves the platform.
 * Everything else calls `smsConfigured()` and `sendSms()`; changing the
 * provider later means changing this file only.
 *
 * Off unless `SMS_ENABLED=1` AND the Twilio account is set:
 * `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and a sender, either
 * `TWILIO_MESSAGING_SERVICE_SID` (preferred) or `TWILIO_FROM_NUMBER`
 * (E.164). While it is off no screen offers a phone step and nothing
 * is sent.
 */
type TwilioConfig = { accountSid: string; authToken: string; messagingServiceSid: string; from: string };

function twilioConfig(): TwilioConfig | null {
  if (process.env.SMS_ENABLED !== "1") return null;
  const accountSid = (process.env.TWILIO_ACCOUNT_SID ?? "").trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN ?? "").trim();
  const messagingServiceSid = (process.env.TWILIO_MESSAGING_SERVICE_SID ?? "").trim();
  const from = (process.env.TWILIO_FROM_NUMBER ?? "").trim();
  if (!accountSid || !authToken || (!messagingServiceSid && !from)) return null;
  return { accountSid, authToken, messagingServiceSid, from };
}

/** Whether text messages are switched on and the provider is set up. */
export function smsConfigured(): boolean {
  return twilioConfig() !== null;
}

export type SmsResult = { ok: true; id: string } | { ok: false; error: string };

const TIMEOUT_MS = 10_000;

/**
 * Send one text message to an E.164 number. Never throws: a refusal,
 * a timeout or a missing set-up comes back as `{ ok: false }` with a
 * reason for the log, not for the person. The message body is not
 * logged (it carries a code).
 */
export async function sendSms(i: { to: string; body: string }): Promise<SmsResult> {
  const cfg = twilioConfig();
  if (!cfg) return { ok: false, error: "text messages are switched off" };
  const form = new URLSearchParams({ To: i.to, Body: i.body });
  if (cfg.messagingServiceSid) form.set("MessagingServiceSid", cfg.messagingServiceSid);
  else form.set("From", cfg.from);
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.accountSid)}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = (await res.json().catch(() => ({}))) as { sid?: string; code?: number; message?: string };
    if (!res.ok || !data.sid) {
      const error = `twilio ${res.status}${data.code ? ` (${data.code})` : ""}: ${data.message ?? "no reason given"}`;
      log.error("[sms]", "send refused", { status: res.status, code: data.code ?? null });
      return { ok: false, error };
    }
    return { ok: true, id: data.sid };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    log.error("[sms]", "send failed", { error });
    return { ok: false, error };
  }
}
