import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { REFRESH_MS, useAutoRefresh } from "./useAutoRefresh";

const show = (state: "visible" | "hidden") => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
};

describe("useAutoRefresh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("làm mới theo nhịp khi trang đang mở", () => {
    const refresh = vi.fn();
    renderHook(() => useAutoRefresh(refresh));
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REFRESH_MS * 2);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("trang bị ẩn thì thôi, quay lại là làm mới ngay một lần", () => {
    const refresh = vi.fn();
    renderHook(() => useAutoRefresh(refresh));
    show("hidden");
    vi.advanceTimersByTime(REFRESH_MS * 3);
    window.dispatchEvent(new Event("focus"));
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5_000);
    show("visible");
    expect(refresh).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event("focus"));
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    window.dispatchEvent(new Event("focus"));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("tắt hoặc rời trang thì không gọi nữa", () => {
    const refresh = vi.fn();
    const hook = renderHook(({ on }) => useAutoRefresh(refresh, on), { initialProps: { on: false } });
    vi.advanceTimersByTime(REFRESH_MS);
    window.dispatchEvent(new Event("focus"));
    expect(refresh).not.toHaveBeenCalled();
    hook.rerender({ on: true });
    hook.unmount();
    vi.advanceTimersByTime(REFRESH_MS);
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).not.toHaveBeenCalled();
  });

  it("luôn gọi hàm mới nhất và giữ nguyên nhịp", () => {
    const first = vi.fn();
    const second = vi.fn();
    const hook = renderHook(({ fn }) => useAutoRefresh(fn, true, 10_000), { initialProps: { fn: first } });
    vi.advanceTimersByTime(9_000);
    hook.rerender({ fn: second });
    vi.advanceTimersByTime(1_000);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
