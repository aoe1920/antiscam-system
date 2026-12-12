import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fetchHistory = vi.fn();
vi.mock("@/lib/api", () => ({ HISTORY_MAX: 100, smartGuardApi: { fetchHistory: (...a: unknown[]) => fetchHistory(...a) } }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: React.ReactNode; href: string }) => <a {...p}>{children}</a> }));

import OverviewPage from "./page";

const today = (h: number) => {
  const d = new Date();
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};

describe("Trang Tổng quan", () => {
  afterEach(() => {
    fetchHistory.mockReset();
  });

  it("hiện số liệu hôm nay từ lịch sử", async () => {
    fetchHistory.mockResolvedValue([
      { risk_level: "SAFE", created_at: today(1) },
      { risk_level: "CRITICAL", created_at: today(2) },
      { risk_level: "HIGH_RISK", created_at: today(3) },
      { risk_level: "SAFE", created_at: today(4) },
    ]);
    render(<OverviewPage />);
    expect(await screen.findByRole("button", { name: "Nguy hiểm hôm nay: 2, mở chi tiết" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "An toàn hôm nay: 50%, mở chi tiết" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^4 lượt kiểm chứng/ })).toBeInTheDocument();
    expect(fetchHistory).toHaveBeenCalledWith(100);
  });

  it("lỗi mạng thì báo lỗi, không giả số 0", async () => {
    fetchHistory.mockRejectedValue(new Error("Network Error"));
    render(<OverviewPage />);
    expect(await screen.findByRole("status")).toHaveTextContent("Chưa tải được số liệu");
    expect(screen.getByRole("button", { name: "Nguy hiểm hôm nay: –, mở chi tiết" })).toBeInTheDocument();
  });

  it("mở bảng chi tiết hiện số theo từng mức", async () => {
    const user = userEvent.setup();
    fetchHistory.mockResolvedValue([
      { risk_level: "SAFE", created_at: today(1) },
      { risk_level: "CAUTION", created_at: today(2) },
    ]);
    render(<OverviewPage />);
    await user.click(await screen.findByRole("button", { name: "An toàn hôm nay: 50%, mở chi tiết" }));
    const list = screen.getByRole("list", { name: "Số lượt theo mức rủi ro" });
    expect(list.querySelectorAll("li")).toHaveLength(4);
    expect(list).toHaveTextContent("An toàn1 · 50%");
  });

  it("công tắc cảnh báo khu vực bật tắt được", async () => {
    const user = userEvent.setup();
    fetchHistory.mockResolvedValue([]);
    render(<OverviewPage />);
    const sw = screen.getByRole("switch", { name: "Bật cảnh báo khu vực 3 km" });
    expect(sw).toHaveAttribute("aria-checked", "true");
    await user.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "false");
  });
});
