import { useCallback, useEffect, useRef, useState } from "react";
import type { HistoryPage, HistorySearch } from "@/lib/historyApi";

export const SEARCH_DELAY_MS = 300;

type Status = "idle" | "loading" | "error";

/** Looks in the whole history kept by the server. Only the answer to the latest keyword is ever shown. */
export function useHistorySearch(search: HistorySearch | undefined, query: string) {
  const [found, setFound] = useState<HistoryPage | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const turn = useRef(0);

  const load = useCallback(
    async (after: HistoryPage | null) => {
      if (!search) return;
      const id = ++turn.current;
      setStatus("loading");
      try {
        let page: HistoryPage = after ?? { items: [], next: null };
        // Without a keyword the newest page is on screen already, so go straight to the one after it.
        if (!after) page = await search(query, null);
        if (after || !query) page = page.next ? await search(query, page.next) : { items: [], next: null };
        if (id !== turn.current) return;
        setFound({ items: [...(after?.items ?? []), ...page.items], next: page.next });
        setStatus("idle");
      } catch {
        if (id === turn.current) setStatus("error");
      }
    },
    [search, query],
  );

  useEffect(() => {
    turn.current += 1;
    setFound(null);
    setStatus(search && query ? "loading" : "idle");
    if (!search || !query) return;
    const timer = window.setTimeout(() => load(null), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [load, search, query]);

  const more = useCallback(() => load(found), [load, found]);
  return { items: found?.items ?? [], status, hasNext: found ? found.next !== null : null, more };
}
