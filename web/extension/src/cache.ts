import { isVerdict, type Level, type Verdict } from "./verdict.js";

export type Store = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
};

const HOUR = 3600 * 1000;

export const TTL: Record<Level, number> = {
  safe: 12 * HOUR,
  warn: 6 * HOUR,
  danger: 24 * HOUR,
  unknown: 0,
};

export type VerdictCache = {
  get(host: string): Promise<Verdict | null>;
  put(v: Verdict): Promise<void>;
};

export function createCache(store: Store, now: () => number): VerdictCache {
  const key = (host: string) => "v:" + host;
  return {
    async get(host) {
      const v = await store.get(key(host));
      if (!isVerdict(v) || v.host !== host) return null;
      const age = now() - v.at;
      return age >= 0 && age < TTL[v.level] ? v : null;
    },
    async put(v) {
      if (TTL[v.level] > 0) await store.set(key(v.host), v);
    },
  };
}

export type HostSet = {
  has(host: string): Promise<boolean>;
  add(host: string): Promise<void>;
};

export function createHostSet(store: Store): HostSet {
  const key = (host: string) => "a:" + host;
  return {
    async has(host) {
      return (await store.get(key(host))) === true;
    },
    async add(host) {
      await store.set(key(host), true);
    },
  };
}
