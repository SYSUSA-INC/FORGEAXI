"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AI_JOB_POLL_MS, AI_JOB_STARTED_EVENT, type AiJobKind, type AiJobView, type StartAiJobResult } from "@/lib/ai-jobs-policy";

/**
 * BL-STAB-15 — a button's AI job: starts it through its server action
 * (which returns at once), then asks the status endpoint every few
 * seconds while it runs and refreshes the page when it settles. The
 * status check is a plain request, so the page is never held.
 */
export function useAiJob({ kind, resourceId, initial }: { kind: AiJobKind; resourceId: string; initial: AiJobView | null }) {
  const router = useRouter();
  const [job, setJob] = useState<AiJobView | null>(initial);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = job?.open ?? false;

  useEffect(() => {
    if (!open) return;
    let stopped = false;
    const t = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/ai-jobs?kind=${kind}&resourceId=${resourceId}`, { cache: "no-store" });
        if (!res.ok || stopped) return;
        const data = (await res.json()) as { job: AiJobView | null };
        if (stopped || !data.job) return;
        setJob(data.job);
        if (!data.job.open) router.refresh();
      } catch {
        // A missed look is retried on the next tick.
      }
    }, AI_JOB_POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(t);
    };
  }, [open, kind, resourceId, router]);

  async function start(action: () => Promise<StartAiJobResult>): Promise<void> {
    setError(null);
    setStarting(true);
    try {
      const res = await action();
      if (!res.ok) return setError(res.error);
      setJob(res.job);
      window.dispatchEvent(new Event(AI_JOB_STARTED_EVENT));
    } catch {
      setError("It could not be started just now. Try again.");
    } finally {
      setStarting(false);
    }
  }

  return { job, open, starting, error, start };
}
