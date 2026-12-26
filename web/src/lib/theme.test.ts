import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentTheme, THEME_KEY, THEME_SCRIPT, toggleTheme } from "./theme";

const root = document.documentElement;
const runScript = () => new Function(THEME_SCRIPT)();

beforeEach(() => {
  delete root.dataset.theme;
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  delete root.dataset.theme;
});

describe("theme script", () => {
  it("bật theme tối trước khi vẽ nếu lần trước đã chọn", () => {
    localStorage.setItem(THEME_KEY, "dark");
    runScript();
    expect(root.dataset.theme).toBe("dark");
  });

  it("để nguyên theme sáng khi chưa chọn hoặc giá trị lạ", () => {
    runScript();
    expect(root.dataset.theme).toBeUndefined();
    localStorage.setItem(THEME_KEY, "DARK");
    runScript();
    expect(root.dataset.theme).toBeUndefined();
  });

  it("không làm vỡ trang khi trình duyệt chặn bộ nhớ", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(runScript).not.toThrow();
    expect(root.dataset.theme).toBeUndefined();
  });
});

describe("toggleTheme", () => {
  it("đổi qua lại và nhớ lựa chọn", () => {
    expect(currentTheme()).toBe("light");
    expect(toggleTheme()).toBe("dark");
    expect(root.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(toggleTheme()).toBe("light");
    expect(root.dataset.theme).toBe("light");
    expect(localStorage.getItem(THEME_KEY)).toBe("light");
  });

  it("lựa chọn đã lưu được script đọc lại ở lần mở sau", () => {
    toggleTheme();
    delete root.dataset.theme;
    runScript();
    expect(root.dataset.theme).toBe("dark");
  });

  it("vẫn đổi theme ở tab hiện tại khi không lưu được", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(toggleTheme()).toBe("dark");
    expect(root.dataset.theme).toBe("dark");
  });

  it("coi giá trị lạ trên trang là theme sáng", () => {
    root.dataset.theme = "sepia";
    expect(currentTheme()).toBe("light");
    expect(toggleTheme()).toBe("dark");
  });
});
