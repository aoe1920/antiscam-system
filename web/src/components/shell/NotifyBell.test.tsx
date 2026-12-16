import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ fetchNearbyAlerts: vi.fn() }));
vi.mock("@/lib/api", () => ({ smartGuardApi: { fetchNearbyAlerts: h.fetchNearbyAlerts } }));

import NotifyBell from "./NotifyBell";

describe("NotifyBell", () => {
  afterEach(() => {
    h.fetchNearbyAlerts.mockReset();
  });

  it("chỉ tải khi mở lần đầu, hiện khoảng cách, mở lại không tải lại", async () => {
    h.fetchNearbyAlerts.mockResolvedValue([
      { id: "a", title: "Lừa cọc Q.5", distance_meters: 420.4, risk_level: "CRITICAL" },
      { id: "b", title: "CTV giả Linh Trung", distance_meters: 2350, risk_level: "HIGH_RISK" },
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
    expect(items[0]).toHaveTextContent("420 m");
    expect(items[1]).toHaveTextContent("2,4 km");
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
