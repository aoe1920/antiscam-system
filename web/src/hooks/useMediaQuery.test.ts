import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import { useMediaQuery } from "./useMediaQuery";

type Listener = () => void;

function fakeMatchMedia(initial: boolean) {
  const listeners = new Set<Listener>();
  const mql = {
    matches: initial,
    addEventListener: (_: string, fn: Listener) => listeners.add(fn),
    removeEventListener: (_: string, fn: Listener) => listeners.delete(fn),
  };
  const matchMedia = vi.fn(() => mql);
  window.matchMedia = matchMedia as unknown as typeof window.matchMedia;
  return {
    matchMedia,
    listeners,
    set(v: boolean) {
      mql.matches = v;
      listeners.forEach((fn) => fn());
    },
  };
}

const original = window.matchMedia;

describe("useMediaQuery", () => {
  afterEach(() => {
    window.matchMedia = original;
  });

  it("render trên server trả null để không lệch hydration", () => {
    fakeMatchMedia(true);
    function Probe() {
      return createElement("span", null, String(useMediaQuery("(max-width: 640px)")));
    }
    expect(renderToString(createElement(Probe))).toContain("null");
  });

  it("đọc đúng giá trị hiện tại và hỏi đúng query", () => {
    const mm = fakeMatchMedia(true);
    const { result } = renderHook(() => useMediaQuery("(max-width: 640px)"));
    expect(result.current).toBe(true);
    expect(mm.matchMedia).toHaveBeenCalledWith("(max-width: 640px)");
  });

  it("cập nhật khi xoay màn hình hoặc đổi cỡ cửa sổ", () => {
    const mm = fakeMatchMedia(false);
    const { result } = renderHook(() => useMediaQuery("(max-width: 640px)"));
    expect(result.current).toBe(false);
    act(() => mm.set(true));
    expect(result.current).toBe(true);
  });

  it("gỡ listener khi unmount", () => {
    const mm = fakeMatchMedia(false);
    const { unmount } = renderHook(() => useMediaQuery("(max-width: 640px)"));
    expect(mm.listeners.size).toBe(1);
    unmount();
    expect(mm.listeners.size).toBe(0);
  });

  it("trình duyệt không có matchMedia thì coi như không khớp", () => {
    (window as unknown as { matchMedia?: typeof window.matchMedia }).matchMedia = undefined;
    const { result } = renderHook(() => useMediaQuery("(max-width: 640px)"));
    expect(result.current).toBe(false);
  });
});
