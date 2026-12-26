import { describe, expect, it } from "vitest";
import { createCache, createHostSet, TTL } from "./cache";
import { memoryStore } from "./testStore";
import { toVerdict, unknownVerdict } from "./verdict";

const safe = (at: number) => toVerdict("a.vn", { url_penalty: 0 }, at);
const danger = (at: number) => toVerdict("a.vn", { is_malicious: true }, at);

describe("verdict cache", () => {
  it("returns a stored verdict until its time runs out", async () => {
    let t = 1000;
    const c = createCache(memoryStore(), () => t);
    await c.put(safe(1000));
    t = 1000 + TTL.safe - 1;
    expect(await c.get("a.vn")).toMatchObject({ level: "safe" });
    t = 1000 + TTL.safe;
    expect(await c.get("a.vn")).toBeNull();
  });

  it("keeps danger longer than safe", async () => {
    let t = 0;
    const c = createCache(memoryStore(), () => t);
    await c.put(danger(0));
    t = TTL.safe + 1;
    expect(await c.get("a.vn")).toMatchObject({ level: "danger" });
    expect(TTL.danger).toBeGreaterThan(TTL.safe);
  });

  it("never stores unknown results so the next visit asks again", async () => {
    const s = memoryStore();
    const c = createCache(s, () => 0);
    await c.put(unknownVerdict("a.vn", 0));
    expect(s.data).toEqual({});
    expect(await c.get("a.vn")).toBeNull();
  });

  it("ignores broken, foreign or future entries", async () => {
    const s = memoryStore();
    const c = createCache(s, () => 50);
    s.data["v:a.vn"] = { nope: true };
    expect(await c.get("a.vn")).toBeNull();
    s.data["v:a.vn"] = toVerdict("b.vn", { url_penalty: 0 }, 50);
    expect(await c.get("a.vn")).toBeNull();
    s.data["v:a.vn"] = safe(100);
    expect(await c.get("a.vn")).toBeNull();
  });

  it("keeps hosts apart", async () => {
    const c = createCache(memoryStore(), () => 0);
    await c.put(danger(0));
    expect(await c.get("b.vn")).toBeNull();
  });
});

describe("allowed hosts", () => {
  it("remembers hosts the user chose to open anyway", async () => {
    const a = createHostSet(memoryStore());
    expect(await a.has("a.vn")).toBe(false);
    await a.add("a.vn");
    expect(await a.has("a.vn")).toBe(true);
    expect(await a.has("b.vn")).toBe(false);
  });

  it("does not mix with cached verdicts in the same store", async () => {
    const s = memoryStore();
    await createCache(s, () => 0).put(danger(0));
    expect(await createHostSet(s).has("a.vn")).toBe(false);
  });

  it("does not overwrite a cached verdict when allowing a host", async () => {
    const s = memoryStore();
    const c = createCache(s, () => 0);
    await c.put(danger(0));
    await createHostSet(s).add("a.vn");
    expect(await c.get("a.vn")).toMatchObject({ level: "danger" });
  });

  it("only counts an explicit allow", async () => {
    const s = memoryStore();
    s.data["a:a.vn"] = false;
    s.data["a:b.vn"] = "yes";
    const a = createHostSet(s);
    expect(await a.has("a.vn")).toBe(false);
    expect(await a.has("b.vn")).toBe(false);
  });
});
