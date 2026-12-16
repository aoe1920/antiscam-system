import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useCarousel } from "./useCarousel";

describe("useCarousel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("tự chuyển theo chu kỳ và quay vòng", () => {
    const { result } = renderHook(() => useCarousel(3, { interval: 1000 }));
    expect(result.current.index).toBe(0);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.index).toBe(1);
    act(() => vi.advanceTimersByTime(2000));
    expect(result.current.index).toBe(0);
  });

  it("tạm dừng thì không chuyển, bỏ dừng thì chạy tiếp", () => {
    const { result, rerender } = renderHook(({ paused }) => useCarousel(3, { interval: 1000, paused }), {
      initialProps: { paused: true },
    });
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current.index).toBe(0);
    rerender({ paused: false });
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.index).toBe(1);
  });

  it("chọn mục thì đếm lại từ đầu", () => {
    const { result } = renderHook(() => useCarousel(4, { interval: 1000 }));
    act(() => vi.advanceTimersByTime(900));
    act(() => result.current.goTo(2));
    act(() => vi.advanceTimersByTime(900));
    expect(result.current.index).toBe(2);
    act(() => vi.advanceTimersByTime(100));
    expect(result.current.index).toBe(3);
  });

  it("goTo chuẩn hoá chỉ số âm và vượt, bỏ qua giá trị lỗi", () => {
    const { result } = renderHook(() => useCarousel(3, { interval: 1000 }));
    act(() => result.current.goTo(-1));
    expect(result.current.index).toBe(2);
    act(() => result.current.goTo(7));
    expect(result.current.index).toBe(1);
    act(() => result.current.goTo(NaN));
    expect(result.current.index).toBe(1);
  });

  it("không chuyển khi trang đang ẩn", () => {
    const spy = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const { result } = renderHook(() => useCarousel(3, { interval: 1000 }));
    act(() => vi.advanceTimersByTime(2000));
    expect(result.current.index).toBe(0);
    spy.mockRestore();
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.index).toBe(1);
  });

  it("một mục hoặc rỗng thì đứng yên, danh sách ngắn lại thì chỉ số kẹp lại", () => {
    const { result, rerender } = renderHook(({ n }) => useCarousel(n, { interval: 1000 }), { initialProps: { n: 1 } });
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current.index).toBe(0);
    rerender({ n: 5 });
    act(() => result.current.goTo(4));
    rerender({ n: 2 });
    expect(result.current.index).toBe(1);
    rerender({ n: 0 });
    expect(result.current.index).toBe(0);
  });
});
