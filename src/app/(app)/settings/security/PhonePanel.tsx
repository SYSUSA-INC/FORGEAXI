"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import { PHONE_CODE_MINUTES } from "@/lib/phone-constants";
import { cancelPhoneCodeAction, confirmPhoneCodeAction, removePhoneAction, requestPhoneCodeAction } from "./actions";

/**
 * BL-STAB-8c part 1 — Settings → My sign-in → Mobile phone: add a
 * number, prove it with the six-digit code sent to it by text message,
 * change it (the new number is verified the same way; the old one stays
 * until then) or remove it. The page renders this only while text
 * messages are switched on. Numbers arrive masked.
 */
export function PhonePanel({ phone, verifiedOn, pendingPhone }: { phone: string | null; verifiedOn: string | null; pendingPhone: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [waiting, setWaiting] = useState<string | null>(pendingPhone);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const run = (fn: () => Promise<void>) => {
    setError(null);
    setNote(null);
    start(fn);
  };
  const send = () =>
    run(async () => {
      const res = await requestPhoneCodeAction({ phone: number });
      if (!res.ok) return setError(res.error);
      setWaiting(res.pendingPhone);
      setCode("");
      setNote(`We sent a code to ${res.pendingPhone}. It works for ${PHONE_CODE_MINUTES} minutes.`);
    });
  const confirm = () =>
    run(async () => {
      const res = await confirmPhoneCodeAction({ code });
      if (!res.ok) return setError(res.error);
      setWaiting(null);
      setEditing(false);
      setNumber("");
      setCode("");
      setNote("Your mobile number is verified.");
      router.refresh();
    });
  const cancel = () =>
    run(async () => {
      await cancelPhoneCodeAction();
      setWaiting(null);
      setEditing(false);
      setCode("");
      router.refresh();
    });
  const remove = () =>
    run(async () => {
      const res = await removePhoneAction();
      if (!res.ok) return setError(res.error);
      setNote("Your mobile number was removed.");
      router.refresh();
    });

  return (
    <Panel title="Mobile phone" eyebrow={phone ? "Verified" : "Not added"}>
      {phone ? (
        <p className="font-body text-[13px] leading-[1.5] text-text">
          {phone} <span className="font-mono text-[11px] text-muted">· verified {verifiedOn ?? ""}</span>
        </p>
      ) : (
        <p className="font-body text-[13px] leading-[1.5] text-muted">Add the mobile number ForgeAXI can text a code to. We verify it once with a six-digit code; standard message rates may apply.</p>
      )}

      {waiting ? (
        <div className="mt-3 flex flex-col gap-2">
          <label className="font-body text-[13px] text-text" htmlFor="phone-code">
            Code sent to {waiting}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input id="phone-code" className="aur-input w-40 font-mono" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" maxLength={8} />
            <button type="button" className="aur-btn aur-btn-primary" disabled={pending || code.trim() === ""} onClick={confirm}>
              Verify
            </button>
            <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      ) : editing || !phone ? (
        <div className="mt-3 flex flex-col gap-2">
          <label className="font-body text-[13px] text-text" htmlFor="phone-number">
            {phone ? "New mobile number" : "Mobile number"}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input id="phone-number" className="aur-input w-56 font-mono" type="tel" inputMode="tel" autoComplete="tel" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="(202) 555-0143 or +44…" maxLength={24} />
            <button type="button" className="aur-btn aur-btn-primary" disabled={pending || number.trim() === ""} onClick={send}>
              Send code
            </button>
            {phone ? (
              <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={() => { setEditing(false); setError(null); }}>
                Cancel
              </button>
            ) : null}
          </div>
          {phone ? <p className="font-body text-[12px] leading-[1.5] text-muted">Your current number stays until the new one is verified.</p> : null}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={() => { setEditing(true); setNote(null); }}>
            Change number
          </button>
          <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={remove}>
            Remove
          </button>
        </div>
      )}
      {error ? <p role="alert" className="mt-3 font-body text-[13px] text-red">{error}</p> : null}
      {note ? <p role="status" className="mt-3 font-body text-[13px] text-green">{note}</p> : null}
    </Panel>
  );
}
