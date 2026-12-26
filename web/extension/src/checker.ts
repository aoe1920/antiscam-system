import type { VerdictCache } from "./cache.js";
import { toVerdict, unknownVerdict, type Verdict } from "./verdict.js";

export type Fetcher = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export type Checker = { check(host: string): Promise<Verdict> };

export function createChecker(opts: {
  fetch: Fetcher;
  api: string;
  cache: VerdictCache;
  now: () => number;
  timeout: number;
}): Checker {
  const live: Record<string, Promise<Verdict>> = {};

  async function ask(host: string): Promise<Verdict> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), opts.timeout);
    try {
      const res = await opts.fetch(opts.api + "/verify/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: "https://" + host }),
        signal: ctl.signal,
      });
      if (!res.ok) return unknownVerdict(host, opts.now());
      const body = (await res.json()) as { data?: unknown } | null;
      const v = toVerdict(host, body ? body.data : null, opts.now());
      await opts.cache.put(v);
      return v;
    } catch {
      return unknownVerdict(host, opts.now());
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async check(host) {
      const hit = await opts.cache.get(host);
      if (hit) return hit;
      if (!live[host]) {
        live[host] = ask(host).then(
          (v) => {
            delete live[host];
            return v;
          },
        );
      }
      return live[host];
    },
  };
}
