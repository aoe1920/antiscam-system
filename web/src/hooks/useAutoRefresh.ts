import { useEffect, useRef } from "react";

export const REFRESH_MS = 30_000;
const MIN_GAP_MS = 1_000;

export function useAutoRefresh(refresh: () => void, enabled = true, every = REFRESH_MS) {
  const latest = useRef(refresh);

  useEffect(() => {
    latest.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return;
    let last = 0;
    const run = () => {
      const now = Date.now();
      if (document.visibilityState === "hidden" || now - last < MIN_GAP_MS) return;
      last = now;
      latest.current();
    };
    const timer = window.setInterval(run, every);
    window.addEventListener("focus", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, [enabled, every]);
}
