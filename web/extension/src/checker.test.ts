import { afterEach, describe, expect, it, vi } from "vitest";
import { createCache, TTL } from "./cache";
import { createChecker, type Fetcher } from "./checker";
import { memoryStore } from "./testStore";

type Call = { url: string; init: Parameters<Fetcher>[1]; resolve(r: unknown): void; reject(e: unknown): void };

function fakeFetch() {
  const calls: Call[] = [];
  const fetch: Fetcher = (url, init) =>
    new Promise((resolve, reject) => {
      calls.push({ url, init, resolve: resolve as (r: unknown) => void, reject });
      init.signal.addEventListener("abort", () => reject(new Error("aborted")));
    });
  return { calls, fetch };
}

const ok = (data: unknown) => ({ ok: true, json: async () => ({ success: true, data }) });

function setup(timeout = 1000) {
  const f = fakeFetch();
  const store = memoryStore();
  let t = 0;
  const now = () => t;
  const checker = createChecker({ fetch: f.fetch, api: "https://api.test/v1", cache: createCache(store, now), now, timeout });
  return { ...f, store, checker, advance: (ms: number) => (t += ms) };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  vi.useRealTimers();
});

describe("checker", () => {
  it("sends only the host to the url endpoint", async () => {
    const s = setup();
    const p = s.checker.check("shop.example.vn");
    await tick();
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0].url).toBe("https://api.test/v1/verify/url");
    expect(s.calls[0].init.method).toBe("POST");
    expect(s.calls[0].init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(s.calls[0].init.body)).toEqual({ url: "https://shop.example.vn" });
    s.calls[0].resolve(ok({ is_malicious: true, threat_type: "PHISHING", url_penalty: 100 }));
    expect(await p).toMatchObject({ host: "shop.example.vn", level: "danger", threat: "PHISHING" });
  });

  it("answers repeat visits from the cache without calling the server", async () => {
    const s = setup();
    const p = s.checker.check("a.vn");
    await tick();
    s.calls[0].resolve(ok({ is_malicious: false, url_penalty: 0 }));
    await p;
    expect(await s.checker.check("a.vn")).toMatchObject({ level: "safe" });
    expect(s.calls).toHaveLength(1);
  });

  it("asks again once the cached answer expires", async () => {
    const s = setup();
    const p = s.checker.check("a.vn");
    await tick();
    s.calls[0].resolve(ok({ is_malicious: false, url_penalty: 0 }));
    await p;
    s.advance(TTL.safe);
    void s.checker.check("a.vn");
    await tick();
    expect(s.calls).toHaveLength(2);
  });

  it("shares one request between visits that arrive together", async () => {
    const s = setup();
    const a = s.checker.check("a.vn");
    const b = s.checker.check("a.vn");
    await tick();
    expect(s.calls).toHaveLength(1);
    s.calls[0].resolve(ok({ is_malicious: true }));
    expect((await a).level).toBe("danger");
    expect((await b).level).toBe("danger");
  });

  it("is unknown and not cached when the server errors", async () => {
    const s = setup();
    const p = s.checker.check("a.vn");
    await tick();
    s.calls[0].resolve({ ok: false, json: async () => ({}) });
    expect((await p).level).toBe("unknown");
    expect(s.store.data).toEqual({});
    void s.checker.check("a.vn");
    await tick();
    expect(s.calls).toHaveLength(2);
  });

  it("does not trust the body of an error response", async () => {
    const s = setup();
    const p = s.checker.check("a.vn");
    await tick();
    s.calls[0].resolve({ ok: false, json: async () => ({ data: { is_malicious: false, url_penalty: 0 } }) });
    expect((await p).level).toBe("unknown");
    expect(s.store.data).toEqual({});
  });

  it("is unknown when the network fails or the body is not json", async () => {
    const s = setup();
    const p = s.checker.check("a.vn");
    await tick();
    s.calls[0].reject(new TypeError("Failed to fetch"));
    expect((await p).level).toBe("unknown");

    const q = s.checker.check("b.vn");
    await tick();
    s.calls[1].resolve({ ok: true, json: async () => { throw new SyntaxError("bad"); } });
    expect((await q).level).toBe("unknown");
  });

  it("is unknown when the body has no data", async () => {
    const s = setup();
    const p = s.checker.check("a.vn");
    await tick();
    s.calls[0].resolve({ ok: true, json: async () => null });
    expect((await p).level).toBe("unknown");
  });

  it("gives up after the timeout so a sleeping server never hangs the tab", async () => {
    vi.useFakeTimers();
    const s = setup(5000);
    const p = s.checker.check("a.vn");
    await vi.advanceTimersByTimeAsync(4999);
    expect(s.calls[0].init.signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.calls[0].init.signal.aborted).toBe(true);
    expect((await p).level).toBe("unknown");
  });

  it("starts a fresh request after a failed one finishes", async () => {
    const s = setup();
    const p = s.checker.check("a.vn");
    await tick();
    s.calls[0].reject(new Error("x"));
    await p;
    const q = s.checker.check("a.vn");
    await tick();
    expect(s.calls).toHaveLength(2);
    s.calls[1].resolve(ok({ is_malicious: false, url_penalty: 0 }));
    expect((await q).level).toBe("safe");
  });
});
