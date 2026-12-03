"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import type { AiCaps } from "@/lib/ai-control";
import { setAiCapsAction } from "./actions";

export type LimitPersonRow = { userId: string; name: string; email: string; used: number };
export type LimitFeatureRow = { feature: string; label: string; used: number };

function toText(v: number | undefined): string {
  return v ? String(v) : "";
}

/** Blank = no cap; otherwise a whole number above 0, or "invalid". */
function parseCap(text: string): number | null | "invalid" {
  const t = text.trim().replace(/,/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) && n > 0 ? n : "invalid";
}

function n(v: number): string {
  return v.toLocaleString("en-US");
}

function CapInput(p: { value: string; onChange: (v: string) => void; disabled: boolean; label: string; placeholder?: string }) {
  return (
    <input
      aria-label={p.label}
      className="aur-input w-28 text-right font-mono text-sm"
      inputMode="numeric"
      value={p.value}
      onChange={(e) => p.onChange(e.target.value)}
      disabled={p.disabled}
      placeholder={p.placeholder ?? "no cap"}
    />
  );
}

/**
 * BL-AI-COST part 2 — a company admin's monthly request caps below the
 * company limit (owner, 2026-12-02: "Per person too"): one for everyone,
 * one per person (overrides everyone), one per AI feature. The AI
 * gateway refuses a request past a cap and tells the person why.
 */
export function AiLimitsPanel(p: {
  monthLabel: string;
  hasSubscription: boolean;
  caps: AiCaps;
  people: LimitPersonRow[];
  features: LimitFeatureRow[];
}) {
  const router = useRouter();
  const [everyone, setEveryone] = useState(toText(p.caps.everyone));
  const [people, setPeople] = useState<Record<string, string>>(
    Object.fromEntries(p.people.map((m) => [m.userId, toText(p.caps.people?.[m.userId])])),
  );
  const [features, setFeatures] = useState<Record<string, string>>(
    Object.fromEntries(p.features.map((f) => [f.feature, toText(p.caps.features?.[f.feature])])),
  );
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Only the features used this month or already limited, unless asked for all.
  const [allFeatures, setAllFeatures] = useState(false);
  const shownFeatures = allFeatures
    ? p.features
    : p.features.filter((f) => f.used > 0 || (features[f.feature] ?? "").trim() !== "" || p.caps.features?.[f.feature]);
  const disabled = !p.hasSubscription || pending;
  const everyoneCap = parseCap(everyone);

  function save() {
    setNote(null);
    const all = [everyone, ...Object.values(people), ...Object.values(features)];
    if (all.some((v) => parseCap(v) === "invalid")) {
      setNote({ ok: false, text: "Each limit is a whole number above 0, or blank for no limit." });
      return;
    }
    const map = (rec: Record<string, string>) =>
      Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, parseCap(v) as number | null]));
    startTransition(async () => {
      const res = await setAiCapsAction({
        everyone: parseCap(everyone) as number | null,
        people: map(people),
        features: map(features),
      });
      setNote(res.ok ? { ok: true, text: "Saved. New limits apply to the next AI request." } : { ok: false, text: res.error });
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="mt-4">
      <Panel
        title="Monthly limits"
        eyebrow={`${p.monthLabel} · requests per person and per feature · resets on the 1st (UTC)`}
        actions={
          p.hasSubscription ? (
            <button type="button" className="aur-btn aur-btn-primary" disabled={disabled} onClick={save}>
              {pending ? "Saving…" : "Save limits"}
            </button>
          ) : undefined
        }
      >
        <label className="flex flex-wrap items-center gap-3">
          <span className="aur-label">Limit for everyone, requests a month each</span>
          <CapInput value={everyone} onChange={setEveryone} disabled={disabled} label="Limit for everyone" />
        </label>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="overflow-x-auto">
            <table className="aur-table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th className="text-right">Requests so far</th>
                  <th className="text-right">Own limit</th>
                </tr>
              </thead>
              <tbody>
                {p.people.map((m) => {
                  const own = parseCap(people[m.userId] ?? "");
                  const cap = typeof own === "number" ? own : typeof everyoneCap === "number" ? everyoneCap : null;
                  return (
                    <tr key={m.userId}>
                      <td>
                        <span className="font-body text-[13px] text-text">{m.name || m.email}</span>
                        {m.name && m.email ? <span className="ml-2 font-mono text-[11px] text-muted">{m.email}</span> : null}
                      </td>
                      <td className={`text-right font-mono text-[12px] ${cap !== null && m.used >= cap ? "text-red" : ""}`}>
                        {n(m.used)}
                        {cap !== null ? <span className="text-muted"> / {n(cap)}</span> : null}
                      </td>
                      <td className="text-right">
                        <CapInput
                          value={people[m.userId] ?? ""}
                          onChange={(v) => setPeople((s) => ({ ...s, [m.userId]: v }))}
                          disabled={disabled}
                          label={`Limit for ${m.name || m.email}`}
                          placeholder={typeof everyoneCap === "number" ? n(everyoneCap) : "no cap"}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <table className="aur-table">
              <thead>
                <tr>
                  <th>AI feature</th>
                  <th className="text-right">Requests so far</th>
                  <th className="text-right">Limit</th>
                </tr>
              </thead>
              <tbody>
                {shownFeatures.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="font-body text-[13px] text-muted">
                      No AI feature used yet this month.
                    </td>
                  </tr>
                ) : null}
                {shownFeatures.map((f) => {
                  const cap = parseCap(features[f.feature] ?? "");
                  return (
                    <tr key={f.feature}>
                      <td className="font-body text-[13px] text-text">{f.label}</td>
                      <td className={`text-right font-mono text-[12px] ${typeof cap === "number" && f.used >= cap ? "text-red" : ""}`}>
                        {n(f.used)}
                        {typeof cap === "number" ? <span className="text-muted"> / {n(cap)}</span> : null}
                      </td>
                      <td className="text-right">
                        <CapInput
                          value={features[f.feature] ?? ""}
                          onChange={(v) => setFeatures((s) => ({ ...s, [f.feature]: v }))}
                          disabled={disabled}
                          label={`Limit for ${f.label}`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {shownFeatures.length < p.features.length || allFeatures ? (
              <button type="button" className="aur-link mt-2 font-body text-[12px]" onClick={() => setAllFeatures((v) => !v)}>
                {allFeatures ? "Show only features in use or limited" : `Show all ${p.features.length} AI features`}
              </button>
            ) : null}
          </div>
        </div>

        <p className="mt-3 font-body text-[12px] leading-[1.5] text-muted">
          Blank means no limit. A person&apos;s own limit replaces the limit for everyone, higher or lower. A feature&apos;s
          limit covers all its requests, including AI that runs on its own (the nightly Scout, background reading of
          documents); a person&apos;s limit never stops that. The company&apos;s monthly budget above still applies. When a
          limit is reached, the person is told which limit it was and that it resets on the 1st.
        </p>
        {note ? <p className={`mt-2 font-mono text-[11px] ${note.ok ? "text-text" : "text-red"}`}>{note.text}</p> : null}
      </Panel>
    </div>
  );
}
