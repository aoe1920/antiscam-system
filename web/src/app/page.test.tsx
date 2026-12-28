import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fetchHistory = vi.fn();
const fetchNearbyAlerts = vi.fn(async () => [{ id: "rep_1", title: "Lừa cọc phòng Q.5", lat: 10.76, lng: 106.68, distance_meters: 420, risk_level: "CRITICAL" }]);
vi.mock("@/lib/api", () => ({
  HISTORY_MAX: 100,
  smartGuardApi: { fetchHistory: (...a: unknown[]) => fetchHistory(...a), fetchNearbyAlerts: () => fetchNearbyAlerts() },
}));
vi.mock("next/dynamic", () => ({ default: () => () => <div data-testid="area-map" /> }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: React.ReactNode; href: string }) => <a {...p}>{children}</a> }));

import OverviewPage from "./page";
import { clearSession, saveSession } from "@/lib/auth";
import { LOCAL_HISTORY_KEY } from "@/lib/localHistory";

const today = (h: number) => {
  const d = new Date();
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};

describe("Trang Tổng quan", () => {
  beforeEach(() => {
    saveSession({ token: "t", user: { user_id: "u-1", full_name: "A", phone: "0912345678", role: "user" }, expiresAt: Date.now() + 60_000 });
  });
  afterEach(() => {
    clearSession();
    localStorage.removeItem(LOCAL_HISTORY_KEY);
    fetchHistory.mockReset();
  });

  it("khách chưa đăng nhập thì số liệu lấy từ lịch sử trên máy, không gọi máy chủ", async () => {
    clearSession();
    const entry = (level: string, h: number, i: number) => ({
      id: `local-${i}`,
      entity_type: "phone_number",
      entity_value: "0987654321",
      credit_score: level === "SAFE" ? 90 : 10,
      risk_level: level,
      is_whitelisted: false,
      created_at: today(h),
    });
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify([entry("CRITICAL", 1, 1), entry("SAFE", 2, 2), entry("SAFE", 3, 3)]));
    render(<OverviewPage />);
    expect(await screen.findByRole("button", { name: "Nguy hiểm 1 hôm nay, mở chi tiết" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^3 lượt kiểm chứng/ })).toBeInTheDocument();
    expect(fetchHistory).not.toHaveBeenCalled();
  });

  it("hiện số liệu hôm nay từ lịch sử", async () => {
    fetchHistory.mockResolvedValue([
      { risk_level: "SAFE", created_at: today(1) },
      { risk_level: "CRITICAL", created_at: today(2) },
      { risk_level: "HIGH_RISK", created_at: today(3) },
      { risk_level: "SAFE", created_at: today(4) },
    ]);
    render(<OverviewPage />);
    expect(await screen.findByRole("button", { name: "Nguy hiểm 2 hôm nay, mở chi tiết" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "An toàn 50% hôm nay, mở chi tiết" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^4 lượt kiểm chứng/ })).toBeInTheDocument();
    expect(fetchHistory).toHaveBeenCalledWith(100);
  });

  const comeBack = () => act(async () => void window.dispatchEvent(new Event("focus")));
  const records = (n: number) => Array.from({ length: n }, () => ({ risk_level: "CRITICAL", created_at: today(1) }));

  it("đang mở mà máy khác vừa kiểm tra thì quay lại là thấy số mới", async () => {
    fetchHistory.mockResolvedValue(records(1));
    render(<OverviewPage />);
    await screen.findByRole("button", { name: "Nguy hiểm 1 hôm nay, mở chi tiết" });
    fetchHistory.mockResolvedValue(records(3));
    await comeBack();
    expect(screen.getByRole("button", { name: "Nguy hiểm 3 hôm nay, mở chi tiết" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^3 lượt kiểm chứng/ })).toBeInTheDocument();
  });

  it("làm mới bị lỗi mạng thì giữ số đang có", async () => {
    fetchHistory.mockResolvedValue(records(2));
    render(<OverviewPage />);
    await screen.findByRole("button", { name: "Nguy hiểm 2 hôm nay, mở chi tiết" });
    fetchHistory.mockRejectedValue(new Error("Network Error"));
    await comeBack();
    expect(screen.getByRole("button", { name: "Nguy hiểm 2 hôm nay, mở chi tiết" })).toBeInTheDocument();
    expect(screen.queryByText(/Chưa tải được số liệu/)).not.toBeInTheDocument();
  });

  it("câu trả lời cũ về muộn không đè số mới", async () => {
    let late!: (v: unknown) => void;
    fetchHistory.mockReturnValueOnce(new Promise((r) => (late = r)));
    render(<OverviewPage />);
    fetchHistory.mockResolvedValue(records(3));
    await comeBack();
    await act(async () => late(records(1)));
    expect(screen.getByRole("button", { name: "Nguy hiểm 3 hôm nay, mở chi tiết" })).toBeInTheDocument();
  });

  it("đổi tài khoản thì lấy lại số của tài khoản mới", async () => {
    fetchHistory.mockResolvedValue(records(3));
    render(<OverviewPage />);
    await screen.findByRole("button", { name: "Nguy hiểm 3 hôm nay, mở chi tiết" });
    fetchHistory.mockResolvedValue(records(1));
    await act(async () => {
      saveSession({ token: "t2", user: { user_id: "u-2", full_name: "B", phone: "0987654321", role: "user" }, expiresAt: Date.now() + 60_000 });
    });
    expect(screen.getByRole("button", { name: "Nguy hiểm 1 hôm nay, mở chi tiết" })).toBeInTheDocument();
  });

  it("lỗi mạng thì báo lỗi, không giả số 0", async () => {
    fetchHistory.mockRejectedValue(new Error("Network Error"));
    render(<OverviewPage />);
    expect(await screen.findByRole("status")).toHaveTextContent("Chưa tải được số liệu");
    expect(screen.getByRole("button", { name: "Nguy hiểm – hôm nay, mở chi tiết" })).toBeInTheDocument();
  });

  it("mở bảng chi tiết hiện số theo từng mức", async () => {
    const user = userEvent.setup();
    fetchHistory.mockResolvedValue([
      { risk_level: "SAFE", created_at: today(1) },
      { risk_level: "CAUTION", created_at: today(2) },
    ]);
    render(<OverviewPage />);
    await user.click(await screen.findByRole("button", { name: "An toàn 50% hôm nay, mở chi tiết" }));
    const list = screen.getByRole("list", { name: "Số lượt theo mức rủi ro" });
    expect(list.querySelectorAll("li")).toHaveLength(4);
    expect(list).toHaveTextContent("An toàn1 · 50%");
  });

  it("công tắc cảnh báo khu vực bật tắt được", async () => {
    const user = userEvent.setup();
    fetchHistory.mockResolvedValue([]);
    render(<OverviewPage />);
    const sw = screen.getByRole("switch", { name: "Cảnh báo 3 km" });
    expect(sw).toHaveAttribute("aria-checked", "true");
    expect(await screen.findByRole("region", { name: "Bản đồ cảnh báo 3 km" })).toBeInTheDocument();
    expect(await screen.findByText("Lừa cọc phòng Q.5")).toBeInTheDocument();
    await user.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByRole("region", { name: "Bản đồ cảnh báo 3 km" })).toBeNull();
    expect(screen.queryByTestId("area-map")).toBeNull();
  });

  describe("trên điện thoại", () => {
    const original = window.matchMedia;
    const narrow = () => {
      window.matchMedia = vi.fn((q: string) => ({
        matches: q === "(max-width: 640px)",
        addEventListener: () => {},
        removeEventListener: () => {},
      })) as unknown as typeof window.matchMedia;
    };
    afterEach(() => {
      window.matchMedia = original;
    });

    it("bản đồ không nằm trên trang mà thành nút mở bảng", async () => {
      fetchNearbyAlerts.mockClear();
      narrow();
      fetchHistory.mockResolvedValue([]);
      render(<OverviewPage />);
      const btn = await screen.findByRole("button", { name: "Xem bản đồ cảnh báo 3 km" });
      expect(screen.queryByRole("region", { name: "Bản đồ cảnh báo 3 km" })).toBeNull();
      expect(screen.queryByTestId("area-map")).toBeNull();
      expect(fetchNearbyAlerts).not.toHaveBeenCalled();
      expect(btn).toHaveAttribute("aria-haspopup", "dialog");
    });

    it("bấm nút thì mở bảng có bản đồ và danh sách, đóng được", async () => {
      const user = userEvent.setup();
      narrow();
      fetchHistory.mockResolvedValue([]);
      render(<OverviewPage />);
      await user.click(await screen.findByRole("button", { name: "Xem bản đồ cảnh báo 3 km" }));
      const dialog = screen.getByRole("dialog", { name: "Bản đồ cảnh báo 3 km" });
      expect(dialog).toContainElement(screen.getByTestId("area-map"));
      expect(await screen.findByText("Lừa cọc phòng Q.5")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Đóng" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByTestId("area-map")).toBeNull();
    });

    it("tắt công tắc cảnh báo thì ẩn luôn nút xem bản đồ", async () => {
      const user = userEvent.setup();
      narrow();
      fetchHistory.mockResolvedValue([]);
      render(<OverviewPage />);
      await screen.findByRole("button", { name: "Xem bản đồ cảnh báo 3 km" });
      await user.click(screen.getByRole("switch", { name: "Cảnh báo 3 km" }));
      expect(screen.queryByRole("button", { name: "Xem bản đồ cảnh báo 3 km" })).toBeNull();
    });
  });

  it("màn rộng không có nút xem bản đồ vì bản đồ đã hiện sẵn", async () => {
    fetchHistory.mockResolvedValue([]);
    render(<OverviewPage />);
    expect(await screen.findByRole("region", { name: "Bản đồ cảnh báo 3 km" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xem bản đồ cảnh báo 3 km" })).toBeNull();
  });
});
