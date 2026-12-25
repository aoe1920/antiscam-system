import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";

vi.mock("@/lib/api", () => ({
  HISTORY_MAX: 100,
  smartGuardApi: { fetchHistory: () => new Promise(() => {}), fetchNearbyAlerts: () => new Promise(() => {}) },
}));
vi.mock("next/dynamic", () => ({ default: () => () => <div data-testid="area-map" /> }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: React.ReactNode; href: string }) => <a {...p}>{children}</a> }));

import OverviewPage from "./page";

describe("Trang Tổng quan khi hydrate", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("HTML dựng sẵn lúc build không lệch với trình duyệt ở ngày khác", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 20, 9, 0));
    const html = renderToString(<OverviewPage />);
    expect(html).not.toMatch(/Chủ Nhật 20|Đăng/);

    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);

    vi.setSystemTime(new Date(2026, 11, 24, 21, 15));
    const errors: unknown[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...a) => errors.push(a));
    await act(async () => {
      hydrateRoot(host, <OverviewPage />, { onRecoverableError: (e) => errors.push(e) });
    });
    spy.mockRestore();

    expect(errors).toEqual([]);
    expect(host.querySelector(".ov-date")?.textContent).toContain("Thứ Năm 24");
    expect(host.querySelector(".ov-when")?.textContent).toMatch(/^Đăng /);
  });
});
