"use client";

import { useEffect } from "react";

export function useRefreshAt(deadline: string | null | undefined, refresh: () => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onReturn = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onReturn);
    const timestamp = deadline ? Date.parse(deadline) : NaN;
    const wait = timestamp - Date.now();
    const timer = Number.isFinite(wait) && wait < 2_147_483_647
      ? window.setTimeout(onReturn, Math.max(0, wait) + 75) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.clearTimeout(timer);
    };
  }, [deadline, enabled, refresh]);
}
