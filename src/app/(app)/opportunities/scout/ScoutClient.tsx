"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { Panel } from "@/components/ui/Panel";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { ResultHead, ResultRow, type ResultCall, issuedLabel } from "@/components/scout/ResultRow";
import {
  defaultFindsFilter,
  filterFinds,
  isWeakFit,
  SCOUT_LIST_FILTERS,
  scoutFoundShown,
  AGENCY_SUGGESTIONS,
  MAX_FOCUS_AGENCIES,
  SCOUT_RECOMMENDATION_LABELS,
  scoutKeywordQuery,
  type ScoutAgencyMode,
  type ScoutCandidateView,
  type ScoutDecision,
  type ScoutListFilter,
  type ScoutProfileView,
  type ScoutLearningView,
  type ScoutRunView,
  type ScoutTrack,
} from "@/lib/scout-logic";
import { SCOUT_DISMISS_REASONS, SCOUT_NOTE_MAX, SCOUT_REASON_GROUPS, scoutReasonVerdict } from "@/lib/scout-reasons";
import type { ScoutSuggestionView } from "@/lib/scout-suggest";
import { answerScoutSuggestionAction, decideScoutCandidateAction, resetScoutLearningAction, restoreScoutCandidateAction, saveScoutProfileAction, startScoutRunAction, setScoutLearningAction } from "./actions";

/**
 * BL-SCOUT-ONEPAGE — the All tab of the Scout: the search bar (what the
 * nightly scout looks for; Search runs it once with the bar's words,
 * Save keeps them for the nightly run), the finds in one list with the
 * same rows as every other source, and the decided ones.
 */
export function ScoutClient({
  profile,
  orgCodes,
  candidates,
  decided,
  track,
  lastRun,
  learning,
  isAdmin,
  unreviewedTotal,
  weakTotal,
  skippedTotal,
  waitingTotal,
  suggestions,
  rejected = [],
  rejectedTotal = 0,
  organizationId,
  scoutJob = null,
}: {
  /** BL-STAB-15 part 4a — the search runs in the background, as a job on the organization. */
  organizationId: string;
  scoutJob?: AiJobView | null;
  profile: ScoutProfileView;
  /** The organization's own NAICS codes, searched after the bar's. */
  orgCodes: string[];
  candidates: ScoutCandidateView[];
  decided: ScoutCandidateView[];
  /** BL-SCOUT-REJECTED — the finds a person rejected, newest first, and how many in all. */
  rejected?: ScoutCandidateView[];
  rejectedTotal?: number;
  track: ScoutTrack;
  lastRun: ScoutRunView | null;
  /** BL-SCOUT-LEARN — what Scout learns from; null when it could not be read. */
  learning?: ScoutLearningView | null;
  isAdmin: boolean;
  /** Every unreviewed find, and every waiting find, when the page loads only the first ones. */
  unreviewedTotal?: number;
  weakTotal?: number;
  skippedTotal?: number;
  waitingTotal?: number;
  /** BL-SCOUT-WHY part 2 — settings changes Scout suggests; loaded for org admins only. */
  suggestions?: ScoutSuggestionView[];
}) {
  return (
    <>
      {/* Rebuilt when the saved settings change (an accepted suggestion), so Save never writes back stale values. */}
      <SearchBar key={JSON.stringify([profile.extraNaics, profile.focusAgencies, profile.agencyMode, profile.excludedNaics, profile.excludedAgencies, profile.skipIneligibleSetAsides])} profile={profile} orgCodes={orgCodes} lastRun={lastRun} track={track} learning={learning ?? null} isAdmin={isAdmin} organizationId={organizationId} scoutJob={scoutJob} />
      {isAdmin && suggestions && suggestions.length > 0 ? <Suggestions suggestions={suggestions} /> : null}
      {/* BL-STAB-18 — above the finds, not under them: at the foot of a long list nobody found it. */}
      {decided.length > 0 ? (
        <details className="mb-3 rounded-md border border-layer/10 px-4 py-3">
          <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-label text-muted">
            Recently rejected ({decided.length}) · {trackLine(track)}
          </summary>
          <ul className="mt-2 flex flex-col divide-y divide-layer/10">
            {decided.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 px-1 py-2">
                <GradeMark grade={c.grade} />
                <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest ${c.status === "imported" ? "border-emerald/40 bg-emerald/10 text-emerald-300" : "border-layer/15 bg-layer/[0.04] text-muted"}`}>
                  {c.status === "imported" ? "added" : "rejected"}
                </span>
                {c.opportunityId ? (
                  <Link href={`/opportunities/${c.opportunityId}`} className="min-w-0 truncate font-display text-[13px] text-text hover:underline">
                    {c.title}
                  </Link>
                ) : (
                  <span className="min-w-0 truncate font-display text-[13px] text-text">{c.title}</span>
                )}
                {c.status === "dismissed" && scoutReasonVerdict(c.dismissReason) ? (
                  <span className="min-w-0 truncate font-body text-[12px] text-muted" title={[...scoutReasonVerdict(c.dismissReason)!.labels, c.dismissNote].filter(Boolean).join(" · ")}>
                    {scoutReasonVerdict(c.dismissReason)!.labels.join("; ")}
                    {c.dismissNote ? `: ${c.dismissNote}` : ""}
                  </span>
                ) : null}
                <span className="ml-auto shrink-0 font-mono text-[10px] uppercase tracking-widest text-muted">
                  {c.recommendation ? `scout said ${SCOUT_RECOMMENDATION_LABELS[c.recommendation]}` : "not reviewed"} · fit {c.fitScore}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <FindsList candidates={candidates} rejected={rejected} rejectedTotal={rejectedTotal} lastRun={lastRun} unreviewedTotal={unreviewedTotal ?? 0} weakTotal={weakTotal ?? 0} skippedTotal={skippedTotal ?? 0} waitingTotal={waitingTotal ?? candidates.length} />
    </>
  );
}

const DAYS = [1, 2, 3, 5, 7, 14];

/**
 * BL-SCOUT-WHY part 2 — what Scout suggests after the same reason for
 * "Not for us" repeats. Nothing changes until an admin clicks; the change
 * can be taken back in the leave-out fields of the bar above.
 */
function Suggestions({ suggestions }: { suggestions: ScoutSuggestionView[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function answer(key: string, accept: boolean) {
    setError(null);
    start(async () => {
      const res = await answerScoutSuggestionAction({ key, accept });
      if (!res.ok) return setError(res.error);
      router.refresh();
    });
  }
  return (
    <section aria-label="Scout suggests" className="mb-3 rounded-md border border-cobalt/40 px-4 py-3">
      <h2 className="font-mono text-[11px] uppercase tracking-label text-cobalt">Scout suggests</h2>
      <ul className="mt-1 flex flex-col divide-y divide-layer/10">
        {suggestions.map((s) => (
          <li key={s.key} className="flex flex-col gap-2 py-2 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0">
              <p className="font-body text-[13px] leading-[1.5] text-text">{s.line}</p>
              <details className="mt-1">
                <summary className="cursor-pointer font-mono text-[11px] text-muted">The {s.count} finds</summary>
                <ul className="mt-1 list-disc pl-5 font-body text-[12px] text-muted">
                  {s.finds.map((f) => (
                    <li key={f.id}>{f.title}</li>
                  ))}
                  {s.count > s.finds.length ? <li>and {s.count - s.finds.length} more</li> : null}
                </ul>
              </details>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {s.button ? (
                <button type="button" className="aur-btn aur-btn-primary" disabled={busy} onClick={() => answer(s.key, true)}>
                  {s.button}
                </button>
              ) : s.href ? (
                <Link href={s.href} className="aur-btn">
                  Open Settings
                </Link>
              ) : null}
              <button type="button" className="aur-btn" disabled={busy} onClick={() => answer(s.key, false)} title="Scout asks again only after five more finds like these are set aside">
                No thanks
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error ? <p className="mt-2 font-body text-[12px] text-red">{error}</p> : null}
    </section>
  );
}

/**
 * One bar for what the scout looks for. Search runs the scout once with
 * what is in the bar (finds join the list; nothing saved changes); Save
 * makes it the nightly search. Org admins change it; members read it.
 */
function SearchBar({ profile, orgCodes, lastRun, track, learning, isAdmin, organizationId, scoutJob }: { profile: ScoutProfileView; orgCodes: string[]; lastRun: ScoutRunView | null; track: ScoutTrack; learning: ScoutLearningView | null; isAdmin: boolean; organizationId: string; scoutJob: AiJobView | null }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(profile.enabled);
  const [keywords, setKeywords] = useState(profile.keywords.join(", "));
  const [extraNaics, setExtraNaics] = useState(profile.extraNaics.join(", "));
  const [days, setDays] = useState(profile.postedDaysBack);
  // BL-SCOUT-AGENCY — one agency per line or split by semicolons (agency names hold commas).
  const [agencies, setAgencies] = useState(profile.focusAgencies.join("; "));
  const [agencyMode, setAgencyMode] = useState<ScoutAgencyMode>(profile.agencyMode);
  // BL-SCOUT-WHY part 2 — what Scout leaves out; a suggestion an admin accepted lands here.
  const [leaveNaics, setLeaveNaics] = useState(profile.excludedNaics.join(", "));
  const [leaveAgencies, setLeaveAgencies] = useState(profile.excludedAgencies.join("; "));
  const [skipIneligible, setSkipIneligible] = useState(profile.skipIneligibleSetAsides);
  const [busy, start] = useTransition();
  const [doing, setDoing] = useState<"save" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // BL-STAB-15 part 4a — Search and "Search every open notice" run in the background.
  const job = useAiJob({ kind: "scout_run", resourceId: organizationId, initial: scoutJob });
  const [running, setRunning] = useState<"search" | "backfill" | null>(null);
  const searching = job.starting || job.open;
  // BL-STAB-10d — what the scout makes of the keywords ("“IT” is in almost every notice").
  const keywordNotes = useMemo(() => scoutKeywordQuery(keywords.split(/[,;\n]+/).map((k) => k.trim()).filter(Boolean))?.notes ?? [], [keywords]);
  const changed =
    enabled !== profile.enabled || keywords !== profile.keywords.join(", ") || extraNaics !== profile.extraNaics.join(", ") || days !== profile.postedDaysBack || agencies !== profile.focusAgencies.join("; ") || agencyMode !== profile.agencyMode;
  const leaveChanged = leaveNaics !== profile.excludedNaics.join(", ") || leaveAgencies !== profile.excludedAgencies.join("; ") || skipIneligible !== profile.skipIneligibleSetAsides;

  function search() {
    setNote(null);
    setRunning("search");
    void job.start(() => startScoutRunAction(changed ? { keywords, extraNaics, postedDaysBack: days } : undefined));
  }
  function backfill() {
    setNote(null);
    setRunning("backfill");
    void job.start(() => startScoutRunAction(undefined, { backfill: true }));
  }
  function save() {
    setNote(null);
    setDoing("save");
    start(async () => {
      const res = await saveScoutProfileAction({ enabled, keywords, extraNaics, postedDaysBack: days, focusAgencies: agencies, agencyMode, excludedNaics: leaveNaics, excludedAgencies: leaveAgencies, skipIneligibleSetAsides: skipIneligible });
      setDoing(null);
      setNote(res.ok ? "Saved: the nightly scout searches with these from tonight." : res.error);
      if (res.ok) router.refresh();
    });
  }

  return (
    <section aria-label="What the scout looks for" className="mb-4 rounded-md border border-layer/10 px-4 py-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_7rem_auto] md:items-end">
        <label className="block">
          <span className="aur-label">Keywords</span>
          <input className="aur-input mt-1 font-body text-sm" value={keywords} onChange={(e) => setKeywords(e.target.value)} disabled={!isAdmin} placeholder="zero trust, help desk, cloud migration" />
        </label>
        <label className="block">
          <span className="aur-label">NAICS codes</span>
          <input className="aur-input mt-1 font-mono text-sm" value={extraNaics} onChange={(e) => setExtraNaics(e.target.value)} disabled={!isAdmin} placeholder={orgCodes.join(", ") || "541512, 541519"} />
        </label>
        <label className="block">
          <span className="aur-label">Posted in</span>
          <select className="aur-input mt-1 font-mono text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))} disabled={!isAdmin}>
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {d} day{d === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </label>
        {isAdmin ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="aur-btn aur-btn-primary" disabled={busy || searching} onClick={search} title="Search SAM.gov and your watchlist now with what is in the bar; the nightly search stays as saved">
              {searching && running !== "backfill" ? "Searching…" : "Search"}
            </button>
            <button type="button" className="aur-btn" disabled={busy || !(changed || leaveChanged)} onClick={save} title="Make this the nightly search">
              {doing === "save" ? "Saving…" : "Save as nightly scout"}
            </button>
            <button type="button" className="aur-btn" disabled={busy || searching} onClick={backfill} title="Read every notice SAM.gov still holds as open in your codes (up to a year back), not just the last few days. A new company's first scout does this on its own.">
              {searching && running === "backfill" ? "Reading…" : "Search every open notice"}
            </button>
          </div>
        ) : null}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-end">
        <label className="block">
          <span className="aur-label">Focus agencies</span>
          <input
            className="aur-input mt-1 font-body text-sm"
            value={agencies}
            onChange={(e) => setAgencies(e.target.value)}
            disabled={!isAdmin}
            placeholder="Department of Veterans Affairs; Department of the Army"
            title={`Up to ${MAX_FOCUS_AGENCIES}, separated by semicolons. A department's name covers its components; a component's name ("Defense Information Systems Agency") narrows it.`}
          />
        </label>
        {isAdmin ? (
          <label className="block">
            <span className="aur-label">Add an agency</span>
            <select
              className="aur-input mt-1 font-body text-sm"
              value=""
              onChange={(e) => {
                const name = e.target.value;
                if (!name) return;
                setAgencies((cur) => (cur.split(";").some((a) => a.trim().toLowerCase() === name.toLowerCase()) ? cur : [cur.trim().replace(/;$/, ""), name].filter(Boolean).join("; ")));
              }}
            >
              <option value="">Choose…</option>
              {AGENCY_SUGGESTIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="block">
          <span className="aur-label">Other agencies</span>
          <select className="aur-input mt-1 font-body text-sm" value={agencyMode} onChange={(e) => setAgencyMode(e.target.value === "only" ? "only" : "prefer")} disabled={!isAdmin || agencies.trim() === ""}>
            <option value="prefer">Show them, ranked lower</option>
            <option value="only">Leave them out</option>
          </select>
        </label>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] md:items-end">
        <label className="block">
          <span className="aur-label">Leave out NAICS codes</span>
          <input className="aur-input mt-1 font-mono text-sm" value={leaveNaics} onChange={(e) => setLeaveNaics(e.target.value)} disabled={!isAdmin} placeholder="none" title="Notices in these codes are not kept as finds, and these codes are not searched. Your company's codes in Settings stay as they are." />
        </label>
        <label className="block">
          <span className="aur-label">Leave out agencies</span>
          <input className="aur-input mt-1 font-body text-sm" value={leaveAgencies} onChange={(e) => setLeaveAgencies(e.target.value)} disabled={!isAdmin} placeholder="none" title={`Up to ${MAX_FOCUS_AGENCIES}, separated by semicolons, matched like focus agencies.`} />
        </label>
        <label className="flex items-center gap-2 pb-2 font-body text-[13px] text-text">
          <input type="checkbox" checked={skipIneligible} onChange={(e) => setSkipIneligible(e.target.checked)} disabled={!isAdmin} />
          Leave out set-asides we do not qualify for
        </label>
      </div>
      <p className="mt-2 font-body text-[12px] leading-[1.5] text-muted">
        {leaveNaics.trim() !== "" || leaveAgencies.trim() !== "" || skipIneligible ? "SAM.gov notices matching a leave-out setting are not kept as finds (save first); finds already waiting stay until you decide them. " : null}
        {agencies.trim() !== "" ? (agencyMode === "only" ? "The scout keeps SAM.gov notices from your focus agencies only (save first: Search uses the saved agencies). Your watchlist and portal emails are not filtered. " : "Notices from your focus agencies score higher (save first: Search uses the saved agencies). ") : null}
        Every open notice in your NAICS codes{orgCodes.length > 0 ? ` (these, then your organization's: ${orgCodes.join(", ")})` : ""} is a find; your keywords raise its score. With no codes, a find must mention a keyword.{" "}
        {keywordNotes.length > 0 ? <span className="text-gold">{keywordNotes.join(" ")} </span> : null}
        {isAdmin ? null : "An org admin changes what the scout looks for; the SAM.gov tab searches for anything."}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-muted">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={!isAdmin} />
          Run nightly at 09:00 UTC
        </label>
        <span>{trackLine(track)}</span>
        {learning ? <LearningStatus learning={learning} isAdmin={isAdmin} /> : null}
        {lastRun ? (
          <details className="min-w-0">
            <summary className="cursor-pointer">
              Last run {new Date(lastRun.startedAt).toLocaleString()}: found {lastRun.found}, {lastRun.created} new, {lastRun.triaged} reviewed
            </summary>
            {lastRun.note ? <p className="mt-1 max-w-4xl font-body text-[12px] leading-[1.5]">{lastRun.note}</p> : null}
          </details>
        ) : (
          <span>The scout has not run yet.</span>
        )}
      </div>
      {note ? <p className="mt-2 font-body text-[12px] leading-[1.5] text-text">{note}</p> : null}
      <div className="mt-2">
        <AiJobStatus job={job.job} error={job.error} align="left" />
      </div>
    </section>
  );
}

/** BL-SCOUT-LEARN — how many outcomes Scout learns from, and for an org admin the switch and the reset. */
function LearningStatus({ learning, isAdmin }: { learning: ScoutLearningView; isAdmin: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  function run(fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) {
    setMsg(null);
    start(async () => {
      const res = await fn();
      setMsg(res.ok ? done : res.error);
      if (res.ok) router.refresh();
    });
  }
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>{learning.line}</span>
      {isAdmin ? (
        <>
          <button type="button" className="aur-btn" disabled={busy} onClick={() => run(() => setScoutLearningAction({ enabled: !learning.enabled }), learning.enabled ? "Learning is off." : "Learning is on.")} title="Learning only changes how finds are ranked; it never hides a find that fits what you do">
            {learning.enabled ? "Switch learning off" : "Switch learning on"}
          </button>
          <button type="button" className="aur-btn" disabled={busy || learning.labelled === 0} onClick={() => run(() => resetScoutLearningAction(), "Reset: Scout no longer reads the outcomes so far. No history was deleted.")} title="Scout stops reading the outcomes so far and starts again from the next ones. Nothing is deleted.">
            Reset what it reads
          </button>
        </>
      ) : null}
      {msg ? <span className="font-body text-text">{msg}</span> : null}
    </span>
  );
}

/** BL-SCOUT-REACH — the not-yet-reviewed view opens on its best 20. */
const UNREVIEWED_SHOWN = 20;

function FindsList({
  candidates,
  rejected,
  rejectedTotal,
  lastRun,
  unreviewedTotal,
  weakTotal,
  skippedTotal,
  waitingTotal,
}: {
  candidates: ScoutCandidateView[];
  rejected: ScoutCandidateView[];
  rejectedTotal: number;
  lastRun: ScoutRunView | null;
  unreviewedTotal: number;
  weakTotal: number;
  skippedTotal: number;
  waitingTotal: number;
}) {
  const [filter, setFilter] = useState<ScoutListFilter>(() => defaultFindsFilter(candidates));
  const [showAll, setShowAll] = useState(false);
  // BL-STAB-18 — a find added or set aside in this visit stays in its row,
  // saying what happened: the list reloads with waiting finds only, so the
  // row used to vanish, and the strip that said so sat at the top of the
  // list, out of sight of anyone who had scrolled (owner, 2026-12-02).
  const [kept, setKept] = useState<{ candidate: ScoutCandidateView; status: ScoutDecision; opportunityId: string | null; reason: string | null }[]>([]);
  const waitingIds = new Set(candidates.map((c) => c.id));
  const listed = [...candidates, ...kept.filter((k) => !waitingIds.has(k.candidate.id)).map((k) => k.candidate)];
  const keptById = new Map(kept.map((k) => [k.candidate.id, k]));
  const skippedCount = Math.max(skippedTotal, candidates.filter((c) => c.recommendation === "skip").length);
  const weakCount = Math.max(weakTotal, candidates.filter(isWeakFit).length);
  const tally = scoutFoundShown(Math.max(waitingTotal, candidates.length), weakCount, skippedCount);
  const counts: Record<ScoutListFilter, number> = {
    best: tally.shown,
    recommended: candidates.filter((c) => c.recommendation === "pursue" || c.recommendation === "watch").length,
    unreviewed: Math.max(unreviewedTotal, candidates.filter((c) => !c.recommendation && !isWeakFit(c)).length),
    all: tally.shown,
    skipped: skippedCount,
    weak: weakCount,
    rejected: rejectedTotal,
  };
  // BL-SCOUT-REJECTED — the Rejected tab lists rejected finds, not waiting ones;
  // one added or put back in this visit keeps its row, saying what happened.
  const [touched, setTouched] = useState<ScoutCandidateView[]>([]);
  const rejectedIds = new Set(rejected.map((c) => c.id));
  const rejectedListed = [...rejected, ...touched.filter((c) => !rejectedIds.has(c.id))];
  const shown = filter === "rejected" ? rejectedListed : filterFinds(listed, filter);
  const capped = (filter === "unreviewed" || filter === "all" || filter === "best") && !showAll ? shown.slice(0, filter === "unreviewed" ? UNREVIEWED_SHOWN : 50) : shown;
  const why = unreviewedReason(candidates.filter((c) => !c.recommendation && !isWeakFit(c)), lastRun);

  return (
    <Panel
      title="Finds"
      eyebrow={`Found ${tally.found} · shown ${tally.shown} · ${counts.recommended} recommended${tally.weak > 0 ? ` · ${tally.weak} weak fit, not shown` : ""}${tally.skipped > 0 ? ` · ${tally.skipped} AI skips, not shown` : ""}`}
      actions={
        <nav aria-label="Filter the finds" className="flex flex-wrap gap-1">
          {SCOUT_LIST_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => {
                setFilter(f.key);
                setShowAll(false);
              }}
              className={`rounded px-2 py-1 font-mono text-[10px] uppercase tracking-widest ${filter === f.key ? "bg-cobalt/15 text-text" : "text-muted hover:text-text"}`}
            >
              {f.label} ({counts[f.key]})
            </button>
          ))}
        </nav>
      }
    >
      {filter === "best" ? <p className="mb-2 font-body text-[12px] leading-[1.5] text-muted">Everything that fits your codes, the AI's Pursue and Watch with the rest, ordered by fit score. The score already counts what your company does and what you have taken forward or set aside.</p> : null}
      {(filter === "unreviewed" || filter === "all" || filter === "best") && why ? <p className="mb-2 font-body text-[12px] leading-[1.5] text-muted">{why}</p> : null}
      {filter === "weak" ? <p className="mb-2 font-body text-[12px] leading-[1.5] text-muted">These match nothing your company does, so they are kept out of the default views and the AI&apos;s queue. Nothing is deleted: add any that Scout got wrong.</p> : null}
      {filter === "skipped" && shown.length > 0 ? <p className="mb-2 font-body text-[12px] leading-[1.5] text-muted">The AI&apos;s skips, shown so you can overrule it.</p> : null}
      {filter === "rejected" && shown.length > 0 ? (
        <p className="mb-2 font-body text-[12px] leading-[1.5] text-muted">
          Finds your team rejected, newest first, with the reasons ticked and who rejected them. <strong>Add to pipeline</strong> if one was a mistake; <strong>Put back</strong> returns it to Not yet reviewed and withdraws its reasons, so Scout stops learning from that rejection.
          {rejectedTotal > shown.length ? ` The newest ${shown.length} of ${rejectedTotal} are listed.` : ""}
        </p>
      ) : null}
      {shown.length === 0 ? (
        <p className="font-body text-[13px] leading-relaxed text-muted">
          {filter === "recommended"
            ? "Nothing the AI recommends right now. See Best first for every find, or search with other keywords and codes above."
            : filter === "rejected"
              ? "Nothing rejected yet. Not for us on a find asks why, then Reject moves it here."
              : "Nothing here. The scout runs every night; Search above runs it now."}
        </p>
      ) : (
        <>
          <ResultHead actionsLabel={filter === "rejected" ? "Add or put back" : "Add or reject"} />
          <ul>
            {capped.map((c) => (
              <FindRow
                key={c.id}
                candidate={c}
                decided={keptById.get(c.id) ?? null}
                onDecided={(d) =>
                  c.status === "dismissed"
                    ? setTouched((prev) => [...prev.filter((x) => x.id !== c.id), c])
                    : setKept((prev) => [...prev.filter((x) => x.candidate.id !== c.id), { candidate: c, ...d }])
                }
              />
            ))}
          </ul>
          {capped.length < shown.length || (filter === "unreviewed" && counts.unreviewed > shown.length) ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-[11px] text-muted">
              {capped.length < shown.length ? (
                <button type="button" className="aur-link font-mono text-[10px] uppercase tracking-widest" onClick={() => setShowAll(true)}>
                  Show all {shown.length}
                </button>
              ) : null}
              {filter === "unreviewed" && counts.unreviewed > shown.length ? <span>The best {shown.length} of {counts.unreviewed} are listed.</span> : null}
            </div>
          ) : null}
        </>
      )}
    </Panel>
  );
}

function callOf(c: ScoutCandidateView): ResultCall {
  if (!c.recommendation) return { label: c.stubbed ? "AI stub" : c.triageQueued ? "Queued" : "Not reviewed", tone: "none", title: c.triageQueued ? "The AI reviews it in tonight's batch" : "The AI has not reviewed this find yet" };
  return {
    label: SCOUT_RECOMMENDATION_LABELS[c.recommendation],
    tone: c.recommendation,
    title: `The AI's call${c.confidence !== null ? `, ${Math.round(c.confidence * 100)}% sure` : ""}; not a chance of winning.`,
  };
}

type FindDecided = { status: ScoutDecision; opportunityId: string | null; reason: string | null };

function FindRow({ candidate: c, decided, onDecided }: { candidate: ScoutCandidateView; decided?: FindDecided | null; onDecided?: (d: FindDecided) => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [justDone, setDone] = useState<FindDecided | null>(null);
  const done = justDone ?? decided ?? null;
  // BL-SCOUT-WHY — "Not for us" opens the reasons; the find is rejected only once one is chosen.
  const [asking, setAsking] = useState(false);
  // BL-SCOUT-REJECTED — a row on the Rejected tab: added, or put back.
  const isRejected = c.status === "dismissed";
  const [putBack, setPutBack] = useState(false);
  const rejectedWhy = isRejected ? scoutReasonVerdict(c.dismissReason) : null;

  function restore() {
    setError(null);
    startTransition(async () => {
      const res = await restoreScoutCandidateAction(c.id);
      if (!res.ok) return setError(res.error);
      setPutBack(true);
      onDecided?.({ status: "dismissed", opportunityId: null, reason: null });
      router.refresh();
    });
  }

  function decide(decision: ScoutDecision, why?: { reasons: string[]; note: string }) {
    setError(null);
    startTransition(async () => {
      const res = await decideScoutCandidateAction(c.id, decision, why);
      if (!res.ok) return setError(res.error);
      setAsking(false);
      // BL-PIPELINE-FLOW (owner, 2026-12-03) — an added find leaves Scout:
      // the person lands on the Pipeline page, where it now lives.
      if (decision === "imported" && res.opportunityId) {
        router.push(`/pipeline?added=${res.opportunityId}`);
        return;
      }
      const d = { status: res.status, opportunityId: res.opportunityId, reason: why?.reasons.join(",") ?? null };
      setDone(d);
      onDecided?.(d);
      router.refresh();
    });
  }

  const due =
    c.daysToDue === null ? (c.source === "watchlist_award" ? null : "no date") : c.daysToDue < 0 ? `${-c.daysToDue}d ago` : `${c.source === "watchlist_award" ? "ends " : ""}${c.daysToDue}d`;

  return (
    <ResultRow
      call={callOf(c)}
      title={c.title}
      href={c.uiLink || null}
      meta={[c.agency, c.noticeType, c.setAside, c.naicsCode ? `NAICS ${c.naicsCode}` : ""].filter(Boolean).join(" · ")}
      source={c.source === "watchlist_award" ? "Watchlist" : c.source === "portal_email" ? "Portal email" : c.source === "portal_login" ? "Portal" : "SAM.gov"}
      issued={issuedLabel(c.postedAt)}
      due={due}
      dueSoon={c.daysToDue !== null && c.daysToDue < 5}
      fit={c.fitScore}
      badges={c.source === "watchlist_award" ? <span className="rounded border border-violet/40 bg-violet/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-text">Expiring award</span> : null}
      details={
        <div className="flex flex-col gap-2">
          {isRejected ? (
            <p className="font-body text-[12px] leading-relaxed text-muted">
              <span className="text-text">Rejected</span>
              {c.decidedByName ? ` by ${c.decidedByName}` : ""}
              {c.decidedAt ? ` on ${new Date(c.decidedAt).toLocaleDateString()}` : ""}
              {rejectedWhy ? ` · ${rejectedWhy.labels.join("; ")}` : " · no reason recorded"}
              {c.dismissNote ? `: ${c.dismissNote}` : ""}
            </p>
          ) : null}
          {c.signals.length > 0 ? (
            <ul className="flex flex-wrap gap-1">
              {c.signals.map((s) => (
                <li key={s} className="rounded border border-layer/10 bg-layer/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-muted">
                  {s}
                </li>
              ))}
            </ul>
          ) : null}
          {c.rationale ? <p className="font-body text-[13px] leading-relaxed text-text">{c.rationale}</p> : null}
          {c.nextActions.length > 0 ? (
            <ul className="list-disc pl-5 font-body text-[12px] leading-relaxed text-muted">
              {c.nextActions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          ) : null}
          {c.description ? <p className="line-clamp-6 font-body text-[12px] leading-relaxed text-muted">{c.description}</p> : null}
        </div>
      }
      actions={
        putBack ? (
          <span role="status" className="rounded border border-layer/15 bg-layer/[0.04] px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-muted">
            Put back · Not yet reviewed
          </span>
        ) : done && !(isRejected && done.status === "dismissed") ? (
          done.opportunityId ? (
            <span role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border border-green/30 bg-green/5 px-2 py-1">
              <span className="font-mono text-[10px] uppercase tracking-widest text-green">✓ Added to Evaluate</span>
              <Link href={`/opportunities/${done.opportunityId}`} className="aur-link font-mono text-[11px]">
                Open
              </Link>
              <Link href="/pipeline/evaluate" className="aur-link font-mono text-[11px]">
                Go to Evaluate
              </Link>
            </span>
          ) : (
            <span role="status" className="rounded border border-layer/15 bg-layer/[0.04] px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-muted" title={scoutReasonVerdict(done.reason)?.labels.join(" · ")}>
              Rejected{scoutReasonVerdict(done.reason) ? ` · ${SCOUT_REASON_GROUPS.find((g) => g.key === scoutReasonVerdict(done.reason)!.group)?.title ?? ""}` : ""}
            </span>
          )
        ) : isRejected ? (
          <>
            <button type="button" className="aur-btn aur-btn-primary" disabled={pending} onClick={() => decide("imported")}>
              {pending ? "…" : "Add to pipeline"}
            </button>
            <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={restore} title="Back to Not yet reviewed; its reasons are withdrawn, so Scout stops learning from this rejection.">
              Put back
            </button>
            {error ? <span className="font-mono text-[11px] text-red">{error}</span> : null}
          </>
        ) : (
          <>
            <button type="button" className="aur-btn aur-btn-primary" disabled={pending} onClick={() => decide("imported")}>
              {pending ? "…" : "Add to pipeline"}
            </button>
            <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} aria-expanded={asking} onClick={() => setAsking((v) => !v)}>
              Not for us
            </button>
            {error && !asking ? <span className="font-mono text-[11px] text-red">{error}</span> : null}
          </>
        )
      }
      below={asking && !done ? <NotForUsReason title={c.title} pending={pending} error={error} onCancel={() => setAsking(false)} onConfirm={(why) => decide("dismissed", why)} /> : null}
    />
  );
}

/**
 * BL-SCOUT-WHY — the reasons asked when a find is set aside: every reason
 * that applies (owner, 2026-12-02: "there can be multiple factors"), an
 * optional one-line note (needed for "Other"), then Reject (BL-SCOUT-REJECTED:
 * "Set aside" until the owner renamed it, 2026-12-03).
 */
function NotForUsReason({ title, pending, error, onCancel, onConfirm }: { title: string; pending: boolean; error: string | null; onCancel: () => void; onConfirm: (why: { reasons: string[]; note: string }) => void }) {
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const needsNote = reasons.includes("other") && !note.trim();
  const verdict = scoutReasonVerdict(reasons.join(","));
  const toggle = (key: string) => setReasons((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  return (
    <form
      aria-label={`Why ${title} is not for us`}
      className="rounded-md border border-layer/15 bg-paper px-3 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (reasons.length > 0 && !needsNote) onConfirm({ reasons, note: note.trim() });
      }}
    >
      <p className="font-display text-[13px] text-text">Why is this one not for us?</p>
      <p className="mt-0.5 font-body text-[12px] leading-relaxed text-muted">Tick every reason that applies. Scout uses them to choose what it shows you next; it never changes your settings by itself.</p>
      <div className="mt-2 grid gap-3 md:grid-cols-3">
        {SCOUT_REASON_GROUPS.map((g) => (
          <fieldset key={g.key} className="min-w-0">
            <legend className="font-mono text-[10px] uppercase tracking-label text-text">{g.title}</legend>
            <p className="mb-1 font-body text-[11px] text-muted">{g.hint}</p>
            <div className="flex flex-col gap-1">
              {SCOUT_DISMISS_REASONS.filter((r) => r.group === g.key).map((r) => (
                <label key={r.key} className={`flex cursor-pointer items-start gap-2 rounded border px-2 py-1 font-body text-[12px] leading-snug text-text ${reasons.includes(r.key) ? "border-cobalt bg-cobalt/10" : "border-layer/10 hover:border-layer/30"}`}>
                  <input type="checkbox" className="mt-0.5" value={r.key} checked={reasons.includes(r.key)} onChange={() => toggle(r.key)} />
                  <span>{r.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="text"
          className="aur-input min-w-0 flex-1"
          aria-label="A note on why (optional)"
          placeholder={reasons.includes("other") ? "Say why in a few words" : "A note, if it helps (optional)"}
          maxLength={SCOUT_NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button type="submit" className="aur-btn aur-btn-primary" disabled={pending || reasons.length === 0 || needsNote}>
          {pending ? "…" : "Reject"}
        </button>
        <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={onCancel}>
          Cancel
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 font-mono text-[11px] text-red">{error}</p>
      ) : reasons.length === 0 ? (
        <p className="mt-2 font-mono text-[11px] text-muted">At least one reason is needed to set a find aside.</p>
      ) : needsNote ? (
        <p className="mt-2 font-mono text-[11px] text-muted">“Other” needs a few words.</p>
      ) : (
        <p className="mt-2 font-mono text-[11px] text-muted">
          {reasons.length} {reasons.length === 1 ? "reason" : "reasons"} ticked.{" "}
          {verdict?.group === "teaches" ? "Scout will show fewer finds like this one." : verdict?.group === "fit_not_now" ? "Scout will keep showing finds like this one, and counts this one in their favour." : "Scout learns nothing from this one."}
        </p>
      )}
    </form>
  );
}

/** Why finds are waiting for the AI's review, from the finds and the last run's notes. */
function unreviewedReason(unreviewed: ScoutCandidateView[], lastRun: ScoutRunView | null): string {
  if (unreviewed.length === 0) return "";
  if (unreviewed.some((c) => c.stubbed) || lastRun?.stubbed) return "AI is in stub mode on this deployment, so the scout scored the finds but could not review them.";
  const sentences = (lastRun?.note ?? "").split(/\n|(?<=\.)\s+/);
  const stopped = sentences.find((n) => n.startsWith("Triage stopped"));
  if (stopped) return `${stopped} The scout reviews the rest on its next run once that is resolved.`;
  const held = sentences.find((n) => n.startsWith("AI review held to"));
  if (held) return `${held.replace(/;.*$/, ".")} The rest are listed by fit, best first.`;
  if (unreviewed.every((c) => c.triageQueued)) return "Queued for tonight's review, which runs as a batch at half price.";
  return "The scout has the AI review the 25 best finds each run; the rest wait their turn, best first.";
}

function trackLine(t: ScoutTrack): string {
  if (t.n === 0) return "No decisions yet";
  const acc = t.accuracy === null ? "no decisive call yet" : `${Math.round(t.accuracy * 100)}% of decisive calls matched you`;
  return `${t.imported} added · ${t.dismissed} rejected · ${acc}`;
}

function GradeMark({ grade }: { grade: ScoutCandidateView["grade"] }) {
  const cls = grade === "correct" ? "text-emerald-300" : grade === "wrong" ? "text-rose-300" : "text-subtle";
  const glyph = grade === "correct" ? "✓" : grade === "wrong" ? "✗" : "–";
  const title = grade === "correct" ? "The scout's call matched your decision" : grade === "wrong" ? "The scout's call did not match your decision" : "No decisive call to grade";
  return (
    <span title={title} className={`w-4 text-center font-mono text-[12px] ${cls}`}>
      {glyph}
    </span>
  );
}
