"use client";

import { useEffect } from "react";

const KEY = "forge.environment";

/**
 * BL-ACCESS-REQUEST phase 1 — one environment per session. Every open tab
 * notes the environment it was drawn for. When another tab of this browser
 * loads a different one (after Switch environment and signing in again),
 * this tab reloads, so no page drawn for the old environment stays on
 * screen. The server refuses work for an environment the session is not in
 * whatever this does; this only keeps the screen honest. It holds an id,
 * no data, and does nothing when the browser keeps no storage.
 */
export function EnvironmentGuard({ environmentId }: { environmentId: string | null }) {
  useEffect(() => {
    if (!environmentId) return;
    try {
      window.localStorage.setItem(KEY, environmentId);
    } catch {
      // Storage blocked: the server-side checks still hold.
    }
    function onStorage(e: StorageEvent) {
      if (e.key === KEY && e.newValue && e.newValue !== environmentId) window.location.reload();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [environmentId]);
  return null;
}
