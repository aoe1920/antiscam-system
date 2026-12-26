import { describe, expect, it, vi } from "vitest";
import { createHostSet } from "./cache";
import type { Checker } from "./checker";
import { createController } from "./controller";
import { memoryStore } from "./testStore";
import { toVerdict, type Verdict } from "./verdict";

type Pending = { host: string; resolve(v: Verdict): void };

function setup(trusted: (h: string) => boolean = () => false) {
  const pending: Pending[] = [];
  const checker: Checker = {
    check: (host) => new Promise((resolve) => pending.push({ host, resolve })),
  };
  const allowed = createHostSet(memoryStore());
  const badge = vi.fn();
  const block = vi.fn();
  const ctl = createController({
    checker,
    allowed,
    badge,
    block,
    warningUrl: (from, v) => `warn?from=${from}&host=${v.host}`,
    trusted,
  });
  return { pending, allowed, badge, block, ctl };
}

const danger = (host: string) => toVerdict(host, { is_malicious: true, threat_type: "PHISHING" }, 0);
const warn = (host: string) => toVerdict(host, { is_malicious: false, url_penalty: 45 }, 0);
const safe = (host: string) => toVerdict(host, { is_malicious: false, url_penalty: 0 }, 0);

describe("controller", () => {
  it("blocks a dangerous page and marks the tab", async () => {
    const s = setup();
    const done = s.ctl.navigated(3, "https://evil.top/login?x=1");
    expect(s.pending[0].host).toBe("evil.top");
    s.pending[0].resolve(danger("evil.top"));
    await done;
    expect(s.badge).toHaveBeenCalledWith(3, "danger");
    expect(s.block).toHaveBeenCalledWith(3, "warn?from=https://evil.top/login?x=1&host=evil.top");
  });

  it("only marks the tab for warn and safe pages", async () => {
    const s = setup();
    const a = s.ctl.navigated(1, "https://a.xyz");
    s.pending[0].resolve(warn("a.xyz"));
    await a;
    const b = s.ctl.navigated(2, "https://b.vn");
    s.pending[1].resolve(safe("b.vn"));
    await b;
    expect(s.badge.mock.calls).toEqual([
      [1, "warn"],
      [2, "safe"],
    ]);
    expect(s.block).not.toHaveBeenCalled();
  });

  it("lets the user through once they chose to continue", async () => {
    const s = setup();
    await s.allowed.add("evil.top");
    const done = s.ctl.navigated(3, "https://evil.top/");
    s.pending[0].resolve(danger("evil.top"));
    await done;
    expect(s.badge).toHaveBeenCalledWith(3, "danger");
    expect(s.block).not.toHaveBeenCalled();
  });

  it("skips pages it should not check and clears the mark", async () => {
    const s = setup((h) => h === "google.com");
    await s.ctl.navigated(1, "chrome://newtab");
    await s.ctl.navigated(1, "https://www.google.com/search?q=bank");
    expect(s.pending).toHaveLength(0);
    expect(s.badge.mock.calls).toEqual([
      [1, null],
      [1, null],
    ]);
  });

  it("ignores a slow answer when the tab has already moved on", async () => {
    const s = setup();
    const first = s.ctl.navigated(5, "https://evil.top/");
    const second = s.ctl.navigated(5, "https://good.vn/");
    s.pending[1].resolve(safe("good.vn"));
    await second;
    s.pending[0].resolve(danger("evil.top"));
    await first;
    expect(s.badge.mock.calls).toEqual([[5, "safe"]]);
    expect(s.block).not.toHaveBeenCalled();
  });

  it("does not block if the tab moved on while reading the allow list", async () => {
    const s = setup();
    let release: (v: boolean) => void = () => undefined;
    s.allowed.has = () => new Promise((r) => (release = r));
    const first = s.ctl.navigated(5, "https://evil.top/");
    s.pending[0].resolve(danger("evil.top"));
    await new Promise((r) => setTimeout(r, 0));
    void s.ctl.navigated(5, "https://good.vn/");
    release(false);
    await first;
    expect(s.block).not.toHaveBeenCalled();
  });

  it("handles repeat events for the same page once", async () => {
    const s = setup();
    const a = s.ctl.navigated(4, "https://evil.top/");
    const b = s.ctl.navigated(4, "https://evil.top/");
    expect(s.pending).toHaveLength(1);
    s.pending[0].resolve(danger("evil.top"));
    await Promise.all([a, b]);
    expect(s.block).toHaveBeenCalledTimes(1);
    expect(s.badge).toHaveBeenCalledTimes(1);
  });

  it("checks the same page again on a later reload", async () => {
    const s = setup();
    const a = s.ctl.navigated(4, "https://good.vn/");
    s.pending[0].resolve(safe("good.vn"));
    await a;
    const b = s.ctl.navigated(4, "https://good.vn/");
    expect(s.pending).toHaveLength(2);
    s.pending[1].resolve(safe("good.vn"));
    await b;
    expect(s.badge).toHaveBeenCalledTimes(2);
  });

  it("returns to a page left while its check was running", async () => {
    const s = setup();
    const a = s.ctl.navigated(4, "https://evil.top/");
    void s.ctl.navigated(4, "https://good.vn/");
    const c = s.ctl.navigated(4, "https://evil.top/");
    expect(s.pending.map((p) => p.host)).toEqual(["evil.top", "good.vn"]);
    s.pending[0].resolve(danger("evil.top"));
    await Promise.all([a, c]);
    expect(s.block).toHaveBeenCalledTimes(1);
  });

  it("checks again after a closed tab id is reused", async () => {
    const s = setup();
    void s.ctl.navigated(4, "https://evil.top/");
    s.ctl.closed(4);
    void s.ctl.navigated(4, "https://evil.top/");
    expect(s.pending).toHaveLength(2);
  });

  it("closing one tab does not restart checks running in others", async () => {
    const s = setup();
    void s.ctl.navigated(41, "https://evil.top/");
    s.ctl.closed(4);
    void s.ctl.navigated(41, "https://evil.top/");
    expect(s.pending).toHaveLength(1);
  });

  it("keeps tabs independent", async () => {
    const s = setup();
    const a = s.ctl.navigated(1, "https://evil.top/");
    const b = s.ctl.navigated(2, "https://good.vn/");
    s.pending[0].resolve(danger("evil.top"));
    s.pending[1].resolve(safe("good.vn"));
    await Promise.all([a, b]);
    expect(s.block).toHaveBeenCalledTimes(1);
    expect(s.block.mock.calls[0][0]).toBe(1);
  });

  it("forgets a closed tab so a late answer does nothing", async () => {
    const s = setup();
    const a = s.ctl.navigated(1, "https://evil.top/");
    s.ctl.closed(1);
    s.pending[0].resolve(danger("evil.top"));
    await a;
    expect(s.badge).not.toHaveBeenCalled();
    expect(s.block).not.toHaveBeenCalled();
  });

  it("inspects a page for the popup without blocking it", async () => {
    const s = setup((h) => h === "google.com");
    expect(await s.ctl.inspect("chrome://newtab")).toEqual({ host: null, verdict: null });
    expect(await s.ctl.inspect("https://google.com")).toEqual({ host: "google.com", verdict: null });
    const p = s.ctl.inspect("https://evil.top/a");
    s.pending[0].resolve(danger("evil.top"));
    expect(await p).toMatchObject({ host: "evil.top", verdict: { level: "danger" } });
    expect(s.block).not.toHaveBeenCalled();
  });
});
