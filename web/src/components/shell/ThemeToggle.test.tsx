import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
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
