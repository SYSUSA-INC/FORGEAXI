"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AI_JOB_POLL_MS, AI_JOB_STARTED_EVENT, type AiJobView } from "@/lib/ai-jobs-policy";

/**
 * BL-STAB-15 (owner, 2026-12-01: "a banner should pop up like a ribbon on
 * top of the page when they are completed") — on every page, a ribbon for
 * each AI job this person started that has finished or failed and that
 * they have not seen. It looks once when the app loads and again when a
 * job is started here; it polls only while one of theirs is running.
 * On the page a job links to, that page shows the result itself, so the
 * ribbon marks it seen without showing it.
 */
export function AiJobRibbon() {
  const pathname = usePathname();
  const [jobs, setJobs] = useState<AiJobView[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/ai-jobs", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { jobs?: AiJobView[] };
      setJobs(data.jobs ?? []);
    } catch {
      // Offline or signed out: nothing to show.
    }
  }, []);

  const markSeen = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setJobs((prev) => prev.map((j) => (ids.includes(j.id) ? { ...j, seen: true } : j)));
    void fetch("/api/ai-jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seen: ids }) }).catch(() => undefined);
  }, []);

  useEffect(() => {
    void load();
    const onStart = () => void load();
    window.addEventListener(AI_JOB_STARTED_EVENT, onStart);
    return () => window.removeEventListener(AI_JOB_STARTED_EVENT, onStart);
  }, [load]);

  const anyOpen = jobs.some((j) => j.open);
  useEffect(() => {
    if (!anyOpen) return;
    const t = window.setInterval(() => void load(), AI_JOB_POLL_MS);
    return () => window.clearInterval(t);
  }, [anyOpen, load]);

  const settled = jobs.filter((j) => !j.open && !j.seen);
  const here = settled.filter((j) => j.href === pathname).map((j) => j.id);
  const hereKey = here.join(",");
  useEffect(() => {
    if (hereKey) markSeen(hereKey.split(","));
  }, [hereKey, markSeen]);

  const show = settled.filter((j) => j.href !== pathname);
  if (show.length === 0) return null;
  return (
    <div>
      {show.map((j) => {
        const done = j.status === "done";
        return (
          <div
            key={j.id}
            role="status"
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 font-body text-[13px] md:px-6 ${done ? "border-green/40 bg-green/10 text-green" : "border-red/40 bg-red/10 text-red"}`}
          >
            <span className="min-w-0 flex-1">{j.message}</span>
            <span className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-label">
              <Link href={j.href} onClick={() => markSeen([j.id])} className="underline-offset-2 hover:underline">
                {done ? "View →" : "Open and try again →"}
              </Link>
              <button type="button" onClick={() => markSeen([j.id])} className="text-muted hover:text-text" aria-label="Dismiss">
                Dismiss
              </button>
            </span>
          </div>
        );
      })}
    </div>
  );
}
