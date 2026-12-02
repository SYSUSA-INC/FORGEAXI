import { Panel } from "@/components/ui/Panel";
import type { AiPersonUsage } from "@/lib/ai-engine-control";

/**
 * BL-AI-COST part 1 — the company's AI use this month, per person
 * (owner, 2026-12-02: "Per person too"). Requests and tokens, never
 * dollars: companies see their use in the unit their plan sells.
 * Calls with no person are scheduled work (the nightly Scout, background
 * jobs) or were made before ForgeAXI recorded who made each call.
 */
export function PeopleUsagePanel({ monthLabel, people }: { monthLabel: string; people: AiPersonUsage[] }) {
  const total = people.reduce((s, p) => s + p.calls, 0);
  return (
    <div className="mt-4">
      <Panel title="Use per person" eyebrow={`${monthLabel} · ${people.filter((p) => p.userId).length} people · ${total.toLocaleString("en-US")} requests`}>
        {people.length === 0 ? (
          <p className="font-body text-[13px] text-muted">No AI requests yet this month.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="aur-table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th className="text-right">Requests</th>
                  <th className="text-right">Share</th>
                  <th className="text-right">Tokens</th>
                  <th className="text-right">Refused at the limit</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.userId ?? "none"}>
                    <td>
                      {p.userId ? (
                        <>
                          <span className="font-body text-[13px] text-text">{p.name || p.email || "A former member"}</span>
                          {p.name && p.email ? <span className="ml-2 font-mono text-[11px] text-muted">{p.email}</span> : null}
                        </>
                      ) : (
                        <span className="font-body text-[13px] text-muted">Scheduled work, or not recorded</span>
                      )}
                    </td>
                    <td className="text-right font-mono text-[12px]">{p.calls.toLocaleString("en-US")}</td>
                    <td className="text-right font-mono text-[12px]">{total > 0 ? `${Math.round((p.calls / total) * 100)}%` : "—"}</td>
                    <td className="text-right font-mono text-[12px]">{p.tokens.toLocaleString("en-US")}</td>
                    <td className="text-right font-mono text-[12px]">{p.refused > 0 ? p.refused.toLocaleString("en-US") : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 font-body text-[12px] leading-[1.5] text-muted">
          Every AI request counts against your plan&apos;s monthly allowance. &ldquo;Scheduled work, or not recorded&rdquo; is
          AI that ran on its own (the nightly Scout, background reading of documents) and requests made before
          ForgeAXI recorded who made each one (2 December 2026).
        </p>
      </Panel>
    </div>
  );
}
