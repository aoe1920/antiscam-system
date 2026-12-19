import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/lib/api", () => ({ smartGuardApi: { fetchNearbyAlerts: async () => [] } }));

import TopBar from "@/components/shell/TopBar";
import StatCircles from "@/components/overview/StatCircles";
import { clearSession, saveSession } from "@/lib/auth";

/** Những khối kính nổi trên nền phải có vệt nước khi rê chuột. */
describe("phạm vi hiệu ứng rê chuột", () => {
  it("logo, thanh tab, chuông và nút tài khoản đều có vệt nước, cả khi đã và chưa đăng nhập", () => {
    render(<TopBar />);
    expect(screen.getByRole("link", { name: /SmartGuard/ })).toHaveAttribute("data-trail");
    expect(screen.getByRole("button", { name: "Thông báo" })).toHaveAttribute("data-trail");
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("data-trail");
    act(() => saveSession({ token: "t", user: { user_id: "u", full_name: "A B", phone: "0912345678", role: "user" }, expiresAt: Date.now() + 60_000 }));
    expect(screen.getByRole("button", { name: "Tài khoản" })).toHaveAttribute("data-trail");
    act(() => clearSession());
    const dock = screen.getByRole("navigation").querySelector(".dock")!;
    // Thanh tab cuộn ngang được nên dùng lớp phủ, không ép overflow: hidden lên chính nó
    expect(dock).toHaveAttribute("data-trail", "layer");
    expect(dock.querySelector(":scope > .trail-layer")).not.toBeNull();
  });

  it("cả ba nút tròn lớn đều có vệt nước", () => {
    const { container } = render(
      <StatCircles dangerous={1} safePercent={50} areaAlert onToggleArea={() => {}} onOpenDetail={() => {}} />,
    );
    const circles = container.querySelectorAll(".ov-circle");
    expect(circles).toHaveLength(3);
    circles.forEach((c) => expect(c).toHaveAttribute("data-trail"));
  });
});
