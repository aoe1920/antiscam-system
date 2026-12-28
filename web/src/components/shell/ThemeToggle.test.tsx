import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ThemeToggle from "./ThemeToggle";
import { THEME_KEY } from "@/lib/theme";

afterEach(() => {
  delete document.documentElement.dataset.theme;
  localStorage.clear();
});

describe("ThemeToggle", () => {
  it("là một nút bấm được bằng bàn phím, có nhãn cho cả hai chiều", () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole("button");
    expect(btn).toHaveAttribute("type", "button");
    expect(btn).toHaveAttribute("data-trail");
    expect(btn).toHaveTextContent("Chuyển sang chế độ tối");
    expect(btn).toHaveTextContent("Chuyển sang chế độ sáng");
  });

  it("bấm thì chuyển theme cho cả trang và lưu lại", async () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole("button");
    await userEvent.click(btn);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    await userEvent.click(btn);
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("đổi bằng phím Enter như nút thường", async () => {
    render(<ThemeToggle />);
    screen.getByRole("button").focus();
    await userEvent.keyboard("{Enter}");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});

describe("ThemeToggle: nút Quỹ Đạo trên điện thoại", () => {
  const original = window.matchMedia;
  const queries: string[] = [];
  beforeEach(() => {
    queries.length = 0;
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(44);
    window.matchMedia = vi.fn((q: string) => {
      queries.push(q);
      return { matches: q === "(max-width: 640px)" };
    }) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = original;
    vi.restoreAllMocks();
  });

  it("có vòng quỹ đạo, mặt trời và mặt trăng riêng, ẩn với trình đọc màn hình", () => {
    const { container } = render(<ThemeToggle />);
    const orbit = container.querySelector(".orbit");
    expect(orbit).toHaveAttribute("aria-hidden", "true");
    for (const part of [".orbit-ring", "svg.orbit-sun", "svg.orbit-moon"]) {
      expect(orbit?.querySelector(part)).not.toBeNull();
    }
  });

  it("vuốt ngang trên nút không kéo núm, thả tay chỉ đổi theme một lần", () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole("button");
    fireEvent.pointerDown(btn, { clientX: 5, button: 0 });
    fireEvent.pointerMove(btn, { clientX: 40 });
    expect(btn.style.getPropertyValue("--slide")).toBe("");
    expect(btn).not.toHaveAttribute("data-dragging");
    fireEvent.pointerUp(btn, { clientX: 40 });
    fireEvent.click(btn, { detail: 1 });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(queries).toContain("(max-width: 640px)");
  });
});

describe("ThemeToggle: kéo núm trượt", () => {
  beforeEach(() => { vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(100); });
  afterEach(() => { vi.restoreAllMocks(); });

  const theme = () => document.documentElement.dataset.theme ?? "light";
  const button = () => screen.getByRole("button");
  const slide = () => button().style.getPropertyValue("--slide");
  const down = (x: number, init = {}) => fireEvent.pointerDown(button(), { clientX: x, button: 0, ...init });
  const move = (x: number, init = {}) => fireEvent.pointerMove(button(), { clientX: x, ...init });
  const drop = (x: number) => {
    fireEvent.pointerUp(button(), { clientX: x });
    fireEvent.click(button(), { detail: 1 });
  };

  it("núm đi theo tay và dừng ở hai đầu", () => {
    render(<ThemeToggle />);
    down(20);
    move(40);
    expect(Number(slide())).toBeCloseTo(0.4);
    expect(button()).toHaveAttribute("data-dragging");
    move(300);
    expect(slide()).toBe("1");
    move(-300);
    expect(slide()).toBe("0");
    expect(theme()).toBe("light");
  });

  it("kéo quá nửa rồi thả thì đổi đúng một lần, kéo ngược thì về lại", () => {
    render(<ThemeToggle />);
    down(20);
    move(50);
    drop(50);
    expect(theme()).toBe("dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(slide()).toBe("");
    expect(button()).not.toHaveAttribute("data-dragging");
    down(70);
    move(40);
    drop(40);
    expect(theme()).toBe("light");
  });

  it("kéo chưa tới nửa thì giữ nguyên theme", () => {
    render(<ThemeToggle />);
    down(20);
    move(42);
    drop(42);
    expect(theme()).toBe("light");
    expect(slide()).toBe("");
  });

  it("tay rung vài pixel vẫn tính là bấm", () => {
    render(<ThemeToggle />);
    down(20);
    move(23);
    expect(slide()).toBe("");
    drop(23);
    expect(theme()).toBe("dark");
  });

  it("đang kéo thì bị ngắt thì trả núm về chỗ cũ", () => {
    render(<ThemeToggle />);
    for (const stop of [fireEvent.pointerCancel, fireEvent.lostPointerCapture]) {
      down(20);
      move(60);
      stop(button());
      expect(slide()).toBe("");
      expect(button()).not.toHaveAttribute("data-dragging");
      move(90);
      expect(slide()).toBe("");
    }
    expect(theme()).toBe("light");
  });

  it("chuột phải và ngón tay thứ hai không kéo được núm", () => {
    render(<ThemeToggle />);
    down(20, { button: 2 });
    move(80);
    expect(slide()).toBe("");
    down(20, { isPrimary: false });
    move(80);
    expect(slide()).toBe("");
    down(20);
    move(80, { isPrimary: false });
    expect(slide()).toBe("");
  });

  it("vừa kéo xong bấm bằng bàn phím vẫn đổi theme", () => {
    render(<ThemeToggle />);
    down(20);
    move(42);
    fireEvent.pointerUp(button(), { clientX: 42 });
    fireEvent.click(button(), { detail: 0 });
    expect(theme()).toBe("dark");
  });
});
