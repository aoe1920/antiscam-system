import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "./api";
import { clearSession, saveSession } from "./auth";
import { searchHistory } from "./historyApi";

describe("searchHistory", () => {
  beforeEach(() => saveSession({ token: "t", user: { user_id: "u-1", full_name: "A", phone: "0900000123", role: "user" }, expiresAt: Date.now() + 60_000 }));
  afterEach(() => {
    clearSession();
    vi.restoreAllMocks();
  });

  it("gửi từ khóa nguyên văn và con trỏ trang, chỉ hỏi lịch sử của chính mình", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { data: [{ id: "a" }], next_cursor: "x|y" } });
    expect(await searchHistory("100% a_b", null)).toEqual({ items: [{ id: "a" }], next: "x|y" });
    await searchHistory("", "x|y");
    expect(get.mock.calls.map(([path, options]) => [path, options?.params])).toEqual([
      ["/verify/history", { limit: 100, user_id: "0900000123", q: "100% a_b" }],
      ["/verify/history", { limit: 100, user_id: "0900000123", cursor: "x|y" }],
    ]);
  });

  it("máy chủ cũ chưa trả next_cursor thì coi như hết trang", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValue({ data: { data: null } });
    expect(await searchHistory("a", null)).toEqual({ items: [], next: null });
  });
});
