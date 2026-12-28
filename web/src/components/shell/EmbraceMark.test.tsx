import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ replace: vi.fn() }) }));

import EmbraceMark from "./EmbraceMark";
import TopBar from "./TopBar";

describe("EmbraceMark", () => {
  it("là hình trang trí, trình đọc màn hình bỏ qua", () => {
    const { container } = render(<EmbraceMark />);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("hai logo trên cùng trang không dùng chung id màu", () => {
    render(<><EmbraceMark /><EmbraceMark /></>);
    const ids = Array.from(document.querySelectorAll("svg [id]")).map((el) => el.id);
    expect(ids).toHaveLength(8);
    expect(new Set(ids).size).toBe(8);
  });

  it("mọi tham chiếu màu và hình đều trỏ tới id có thật", () => {
    const { container } = render(<EmbraceMark />);
    const refs = Array.from(container.innerHTML.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g), (m) => m[1] ?? m[2]);
    expect(refs).toHaveLength(5);
    refs.forEach((id) => {
      expect(id).toMatch(/^[\w-]+$/);
      expect(document.getElementById(id)).not.toBeNull();
    });
  });

  it("thanh trên dùng logo mới, vẫn là link về Tổng quan có tên đọc được", () => {
    render(<TopBar />);
    const link = screen.getByRole("link", { name: "SmartGuard, về Tổng quan" });
    expect(link).toHaveAttribute("href", "/");
    expect(link.querySelector(".logo-orb .embrace-mark")).not.toBeNull();
    expect(link.querySelector(".logo-name")).toHaveTextContent("SmartGuard");
    expect(link.querySelector("img")).toBeNull();
  });
});
