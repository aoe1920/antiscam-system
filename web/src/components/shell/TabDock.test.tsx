import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TabDock from "./TabDock";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

describe("TabDock", () => {
  beforeEach(() => {
    pathname = "/";
  });

  it("đánh dấu đúng một mục đang mở theo đường dẫn", () => {
    pathname = "/verify/123";
    render(<TabDock />);
    const current = screen.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent("Kiểm chứng");
    expect(screen.getByTestId("dock-bubble")).toBeInTheDocument();
  });

  it("đổi mục đang mở khi đường dẫn đổi", () => {
    const { rerender } = render(<TabDock />);
    expect(screen.getByRole("link", { name: "Tổng quan" })).toHaveAttribute("aria-current", "page");
    pathname = "/admin";
    rerender(<TabDock />);
    expect(screen.getByRole("link", { name: "Quản trị" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tổng quan" })).not.toHaveAttribute("aria-current");
  });

  it("không có bong bóng khi đường dẫn không thuộc mục nào", () => {
    pathname = "/khong-co";
    render(<TabDock />);
    expect(screen.queryByTestId("dock-bubble")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link").some((a) => a.hasAttribute("aria-current"))).toBe(false);
  });

  it("phím mũi tên, Home, End di chuyển tiêu điểm và quay vòng", async () => {
    const user = userEvent.setup();
    render(<TabDock />);
    const links = screen.getAllByRole("link");
    links[0].focus();
    await user.keyboard("{ArrowRight}");
    expect(links[1]).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(links[3]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(links[0]).toHaveFocus();
    await user.keyboard("{End}");
    expect(links[3]).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(links[0]).toHaveFocus();
  });

  it("liên kết trỏ đúng trang", () => {
    render(<TabDock />);
    expect(screen.getByRole("link", { name: "Tố cáo" })).toHaveAttribute("href", "/report");
  });
});
