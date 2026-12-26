import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import QuickDock from "./QuickDock";

vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: React.ReactNode; href: string }) => <a {...p}>{children}</a> }));

describe("QuickDock", () => {
  it("năm lối tắt có tên đọc được và trỏ đúng trang", () => {
    render(<QuickDock />);
    const nav = screen.getByRole("navigation", { name: "Tra cứu nhanh" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((a) => [a.textContent?.trim(), a.getAttribute("href")])).toEqual([
      ["Tra SĐT", "/verify?type=phone"],
      ["Tra STK", "/verify?type=bank"],
      ["Quét QR", "/verify?type=qr"],
      ["Tố cáo", "/report"],
      ["Lịch sử", "/verify#history"],
    ]);
  });

  it("chữ nằm trong ov-dlabel để màn rộng ẩn được mà vẫn giữ tên cho trình đọc màn hình", () => {
    render(<QuickDock />);
    for (const name of ["Tra SĐT", "Tra STK", "Quét QR", "Tố cáo", "Lịch sử"]) {
      const link = screen.getByRole("link", { name });
      expect(link.querySelector(".ov-dlabel")?.textContent).toBe(name);
      expect(link.querySelector(".ov-dico")).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("ba nút chỉ còn icon trên màn rộng có tooltip trùng tên", () => {
    render(<QuickDock />);
    for (const name of ["Quét QR", "Tố cáo", "Lịch sử"]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("title", name);
    }
  });
});
