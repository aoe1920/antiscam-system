import type { HostSet } from "./cache.js";
import type { Checker } from "./checker.js";
import { isTrusted, pageHost } from "./host.js";
import type { Level, Verdict } from "./verdict.js";

export type Inspection = { host: string | null; verdict: Verdict | null };

export type ControllerDeps = {
  checker: Checker;
  allowed: HostSet;
  badge(tabId: number, level: Level | null): void;
  block(tabId: number, url: string): void;
  warningUrl(from: string, v: Verdict): string;
  trusted?: (host: string) => boolean;
};

export function createController(d: ControllerDeps) {
  const latest: Record<number, string> = {};
  const busy: Record<string, true> = {};
  const trusted = d.trusted || ((h: string) => isTrusted(h));

  async function inspect(url: string): Promise<Inspection> {
    const host = pageHost(url);
    if (!host || trusted(host)) return { host, verdict: null };
    return { host, verdict: await d.checker.check(host) };
  }

  return {
    inspect,
    async navigated(tabId: number, url: string) {
      latest[tabId] = url;
      const key = tabId + " " + url;
      if (busy[key]) return;
      busy[key] = true;
      try {
        const { host, verdict } = await inspect(url);
        if (latest[tabId] !== url) return;
        d.badge(tabId, verdict ? verdict.level : null);
        if (!host || !verdict || verdict.level !== "danger") return;
        if (await d.allowed.has(host)) return;
        if (latest[tabId] !== url) return;
        d.block(tabId, d.warningUrl(url, verdict));
      } finally {
        delete busy[key];
      }
    },
    closed(tabId: number) {
      delete latest[tabId];
      Object.keys(busy).forEach((k) => {
        if (k.indexOf(tabId + " ") === 0) delete busy[k];
      });
    },
  };
}
