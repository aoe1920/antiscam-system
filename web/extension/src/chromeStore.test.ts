import { describe, expect, it } from "vitest";
import { chromeStore } from "./chromeStore";

describe("chromeStore", () => {
  it("reads and writes single keys through a storage area", async () => {
    const data: Record<string, unknown> = {};
    const area: chrome.storage.Area = {
      async get(key) {
        return key in data ? { [key]: data[key] } : {};
      },
      async set(items) {
        Object.assign(data, items);
      },
    };
    const s = chromeStore(area);
    expect(await s.get("v:a.vn")).toBeUndefined();
    await s.set("v:a.vn", { level: "safe" });
    expect(data).toEqual({ "v:a.vn": { level: "safe" } });
    expect(await s.get("v:a.vn")).toEqual({ level: "safe" });
  });
});
