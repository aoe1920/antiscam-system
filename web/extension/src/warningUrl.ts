import { pageHost } from "./host.js";
import type { Verdict } from "./verdict.js";

export type WarningInfo = { from: string; host: string; threat: string | null; brand: string | null };

export function buildWarningUrl(base: string, from: string, v: Verdict): string {
  const q = new URLSearchParams({ from, host: v.host });
  if (v.threat) q.set("threat", v.threat);
  if (v.brand) q.set("brand", v.brand);
  return base + "?" + q.toString();
}

export function readWarning(search: string): WarningInfo | null {
  const q = new URLSearchParams(search);
  const from = q.get("from");
  const host = q.get("host");
  if (!from || !host) return null;
  if (pageHost(from) !== host) return null;
  return { from, host, threat: q.get("threat"), brand: q.get("brand") };
}
