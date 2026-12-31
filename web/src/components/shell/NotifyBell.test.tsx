import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  fetchNearbyAlerts: vi.fn(),
  family: { alerts: vi.fn() },
  push: { publicKey: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn(), test: vi.fn() },
}));
vi.mock("@/lib/api", () => ({ smartGuardApi: { fetchNearbyAlerts: h.fetchNearbyAlerts, family: h.family, push: h.push } }));

import NotifyBell, { FAMILY_POLL_MS } from "./NotifyBell";
import { clearSession, saveSession } from "@/lib/auth";
import { SEEN_PREFIX } from "@/lib/notifySeen";
import { installPush, uninstallPush } from "@/test/pushStub";

const ME = "0912345678";
const signIn = (phone = ME) =>
  saveSession({ token: "t", user: { user_id: "u-1", full_name: "A", phone, role: "user" }, expiresAt: Date.now() + 3_600_000 });
const alert = (id: string, sent_time: string | null, over: Record<string, unknown> = {}) => ({
  alert_id: id,
  user_phone: "0987654321",
  full_name: "Trần Thị Lan",
  suspicious_entity: "0909111222",
  credit_score: 8,
  sent_time,
  ...over,
});

describe("NotifyBell", () => {
  afterEach(() => {
    h.fetchNearbyAlerts.mockReset();
    h.family.alerts.mockReset();
  });

  it("chỉ tải khi mở lần đầu, không ghi khoảng cách vì không biết vị trí, mở lại không tải lại", async () => {
    h.fetchNearbyAlerts.mockResolvedValue([
      { id: "a", title: "Lừa cọc Q.5", distance_meters: null, risk_level: "CRITICAL" },
      { id: "b", title: "CTV giả Linh Trung", distance_meters: null, risk_level: "HIGH_RISK" },
      { id: 3, title: "hỏng" },
    ]);
    const user = userEvent.setup();
    render(<NotifyBell />);
    expect(h.fetchNearbyAlerts).not.toHaveBeenCalled();
    const bell = screen.getByRole("button", { name: "Thông báo" });
    await user.click(bell);
    expect(bell).toHaveAttribute("aria-expanded", "true");
    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items.map((i) => i.textContent)).toEqual(["Lừa cọc Q.5", "CTV giả Linh Trung"]);
    expect(screen.queryByText(/Quanh bạn/)).toBeNull();
    await user.click(bell);
    await user.click(bell);
    expect(h.fetchNearbyAlerts).toHaveBeenCalledTimes(1);
  });

  it("Esc đóng và trả tiêu điểm về chuông; bấm ra ngoài cũng đóng", async () => {
    h.fetchNearbyAlerts.mockResolvedValue([]);
    const user = userEvent.setup();
    render(
      <>
        <NotifyBell />
        <button>ngoài</button>
      </>,
    );
    const bell = screen.getByRole("button", { name: "Thông báo" });
    await user.click(bell);
    expect(await screen.findByText(/Chưa có cảnh báo nào/)).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region")).toBeNull();
    expect(bell).toHaveFocus();
    await user.click(bell);
    await user.click(screen.getByRole("button", { name: "ngoài" }));
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("Esc khi tiêu điểm đang trong bảng thì trả tiêu điểm về chuông", async () => {
    h.fetchNearbyAlerts.mockRejectedValue(new Error("down"));
    const user = userEvent.setup();
    render(<NotifyBell />);
    const bell = screen.getByRole("button", { name: "Thông báo" });
    await user.click(bell);
    (await screen.findByRole("button", { name: "Thử lại" })).focus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region")).toBeNull();
    expect(bell).toHaveFocus();
  });

  it("lỗi thì cho thử lại", async () => {
    h.fetchNearbyAlerts.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([{ id: "a", title: "X", distance_meters: 10 }]);
    const user = userEvent.setup();
    render(<NotifyBell />);
    await user.click(screen.getByRole("button", { name: "Thông báo" }));
    await user.click(await screen.findByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("X")).toBeInTheDocument();
  });
});

describe("NotifyBell khi đã đăng nhập", () => {
  beforeEach(() => {
    h.fetchNearbyAlerts.mockResolvedValue([]);
    h.family.alerts.mockResolvedValue({ alerts: [] });
  });
  afterEach(() => {
    vi.useRealTimers();
    clearSession();
    uninstallPush();
    localStorage.clear();
    h.fetchNearbyAlerts.mockReset();
    h.family.alerts.mockReset();
  });

  it("khách: không tải cảnh báo người thân, không có công tắc, có lời mời đăng nhập", async () => {
    const user = userEvent.setup();
    render(<NotifyBell />);
    await user.click(screen.getByRole("button", { name: "Thông báo" }));
    const panel = screen.getByRole("region", { name: "Thông báo" });
    expect(within(panel).getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login?next=/family");
    expect(within(panel).queryByRole("group", { name: "Thông báo trên máy này" })).toBeNull();
    expect(within(panel).queryByRole("link", { name: "Mở tab Gia đình" })).toBeNull();
    expect(h.family.alerts).not.toHaveBeenCalled();
  });

  it("đếm cảnh báo mới của người thân, mở chuông thì xem và hết đếm, lần sau không đếm lại", async () => {
    signIn("+84 912 345 678");
    localStorage.setItem(SEEN_PREFIX + ME, String(Date.parse("2026-12-26T07:00:00Z")));
    h.family.alerts.mockResolvedValue({
      alerts: [
        alert("a1", "2026-12-26T08:30:00Z"),
        alert("a2", "2026-12-26T07:30:00Z", { full_name: null, user_phone: "0911000111", suspicious_entity: "1029384756", credit_score: null }),
        alert("a3", "2026-12-26T06:30:00Z"),
        alert("a4", null),
      ],
    });
    const user = userEvent.setup();
    const { unmount } = render(<NotifyBell />);
    const bell = await screen.findByRole("button", { name: "Thông báo, 2 cảnh báo mới từ người thân" });
    expect(h.family.alerts).toHaveBeenCalledWith(ME);
    expect(bell.querySelector(".bell-badge")).toHaveTextContent("2");
    await user.click(bell);
    expect(bell).toHaveAccessibleName("Thông báo");
    expect(bell.querySelector(".bell-badge")).toBeNull();
    const items = within(screen.getByRole("list", { name: "Cảnh báo từ người thân" })).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent("Trần Thị Lan gặp đối tượng nguy hiểm 0909 111 222 · điểm 8/100");
    expect(items[0].querySelector("time")).toHaveAttribute("dateTime", "2026-12-26T08:30:00.000Z");
    expect(items[1]).toHaveTextContent("0911 000 111 gặp đối tượng nguy hiểm 1029384756");
    expect(items[1]).not.toHaveTextContent("điểm");
    expect(items[3].querySelector("time")).toBeNull();
    expect(screen.getByRole("link", { name: "Mở tab Gia đình" })).toHaveAttribute("href", "/family");
    expect(localStorage.getItem(SEEN_PREFIX + ME)).toBe(String(Date.parse("2026-12-26T08:30:00Z")));
    unmount();
    render(<NotifyBell />);
    await waitFor(() => expect(h.family.alerts).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("button", { name: "Thông báo" })).toBeInTheDocument();
  });

  it("chỉ hiện 5 cảnh báo gần nhất; quá 9 thì ghi 9+", async () => {
    signIn();
    h.family.alerts.mockResolvedValue({ alerts: Array.from({ length: 12 }, (_, i) => alert(`a${i}`, `2026-12-26T0${(i % 9) + 1}:00:00Z`)) });
    const user = userEvent.setup();
    render(<NotifyBell />);
    const bell = await screen.findByRole("button", { name: "Thông báo, 12 cảnh báo mới từ người thân" });
    expect(bell.querySelector(".bell-badge")).toHaveTextContent("9+");
    await user.click(bell);
    expect(within(screen.getByRole("list", { name: "Cảnh báo từ người thân" })).getAllByRole("listitem")).toHaveLength(5);
  });

  it("tự tải lại mỗi phút và ngay khi trình duyệt nhận push", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    signIn();
    const push = installPush();
    render(<NotifyBell />);
    await waitFor(() => expect(h.family.alerts).toHaveBeenCalledTimes(1));
    h.family.alerts.mockResolvedValue({ alerts: [alert("a1", "2026-12-26T08:30:00Z")] });
    await act(async () => {
      vi.advanceTimersByTime(FAMILY_POLL_MS);
    });
    expect(await screen.findByRole("button", { name: "Thông báo, 1 cảnh báo mới từ người thân" })).toBeInTheDocument();
    expect(h.family.alerts).toHaveBeenCalledTimes(2);
    h.family.alerts.mockResolvedValue({ alerts: [alert("a2", "2026-12-26T09:30:00Z"), alert("a1", "2026-12-26T08:30:00Z")] });
    act(() => {
      push.message({ type: "other" });
    });
    expect(h.family.alerts).toHaveBeenCalledTimes(2);
    act(() => {
      push.message({ type: "sg-push", kind: "SOS" });
    });
    expect(await screen.findByRole("button", { name: "Thông báo, 2 cảnh báo mới từ người thân" })).toBeInTheDocument();
  });

  it("đang mở chuông mà có cảnh báo mới thì hiện luôn, không đếm", async () => {
    signIn();
    const push = installPush();
    const user = userEvent.setup();
    render(<NotifyBell />);
    await waitFor(() => expect(h.family.alerts).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Thông báo" }));
    h.family.alerts.mockResolvedValue({ alerts: [alert("a1", "2026-12-26T08:30:00Z")] });
    act(() => {
      push.message({ type: "sg-push" });
    });
    expect(await screen.findByText("Trần Thị Lan")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Thông báo" })).toBeInTheDocument();
    expect(localStorage.getItem(SEEN_PREFIX + ME)).toBe(String(Date.parse("2026-12-26T08:30:00Z")));
  });

  it("không tải được cảnh báo người thân thì báo, bấm thử lại; lỗi lần sau vẫn giữ danh sách cũ", async () => {
    signIn();
    const push = installPush();
    h.family.alerts.mockRejectedValueOnce(new Error("down")).mockRejectedValueOnce(new Error("down"));
    const user = userEvent.setup();
    render(<NotifyBell />);
    await waitFor(() => expect(h.family.alerts).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Thông báo" }));
    expect(await screen.findByText(/Chưa tải được cảnh báo của người thân/)).toBeInTheDocument();
    expect(h.family.alerts).toHaveBeenCalledTimes(2);
    h.family.alerts.mockResolvedValue({ alerts: [alert("a1", "2026-12-26T08:30:00Z")] });
    const panel = screen.getByRole("region", { name: "Thông báo" });
    await user.click(within(panel).getAllByRole("button", { name: "Thử lại" })[0]);
    expect(await screen.findByText("Trần Thị Lan")).toBeInTheDocument();
    h.family.alerts.mockRejectedValue(new Error("down again"));
    act(() => {
      push.message({ type: "sg-push" });
    });
    await waitFor(() => expect(h.family.alerts).toHaveBeenCalledTimes(4));
    expect(screen.getByText("Trần Thị Lan")).toBeInTheDocument();
    expect(screen.queryByText(/Chưa tải được cảnh báo của người thân/)).toBeNull();
  });

  it("mở lại chuông sau khi lỗi thì tự tải lại cảnh báo người thân", async () => {
    signIn();
    h.family.alerts.mockRejectedValueOnce(new Error("down"));
    const user = userEvent.setup();
    render(<NotifyBell />);
    await waitFor(() => expect(h.family.alerts).toHaveBeenCalledTimes(1));
    h.family.alerts.mockResolvedValue({ alerts: [alert("a1", "2026-12-26T08:30:00Z")] });
    await user.click(screen.getByRole("button", { name: "Thông báo" }));
    expect(await screen.findByText("Trần Thị Lan")).toBeInTheDocument();
    expect(h.family.alerts).toHaveBeenCalledTimes(2);
  });

  it("có công tắc thông báo ngay trong chuông", async () => {
    signIn();
    installPush();
    h.push.publicKey.mockResolvedValue({ enabled: true, public_key: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U" });
    const user = userEvent.setup();
    render(<NotifyBell />);
    await user.click(screen.getByRole("button", { name: "Thông báo" }));
    const sw = await screen.findByRole("switch", { name: "Nhận cảnh báo trên máy này" });
    expect(sw).toHaveAccessibleDescription("Hiện cả khi bạn không mở SmartGuard");
    expect(sw).toHaveAttribute("aria-checked", "false");
  });

  it("đăng xuất thì hết đếm và ngừng tải", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    signIn();
    h.family.alerts.mockResolvedValue({ alerts: [alert("a1", "2026-12-26T08:30:00Z")] });
    render(<NotifyBell />);
    expect(await screen.findByRole("button", { name: "Thông báo, 1 cảnh báo mới từ người thân" })).toBeInTheDocument();
    act(() => clearSession());
    expect(screen.getByRole("button", { name: "Thông báo" })).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(FAMILY_POLL_MS * 2);
    });
    expect(h.family.alerts).toHaveBeenCalledTimes(1);
  });
});
