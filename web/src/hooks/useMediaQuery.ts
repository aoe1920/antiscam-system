import { useEffect, useState } from "react";

/**
 * Theo dõi một media query. Trả về null ở lần render đầu (kể cả trên server)
 * để HTML hai phía khớp nhau; trình duyệt không có matchMedia thì coi như false.
 */
export function useMediaQuery(query: string): boolean | null {
  const [matches, setMatches] = useState<boolean | null>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      setMatches(false);
      return;
    }
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update();
    mql.addEventListener?.("change", update);
    return () => mql.removeEventListener?.("change", update);
  }, [query]);

  return matches;
}
