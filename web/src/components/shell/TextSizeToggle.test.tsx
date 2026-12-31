import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TextSizeToggle from "./TextSizeToggle";
import { TEXT_SIZE_KEY } from "@/lib/textSize";

afterEach(() => {
  delete document.documentElement.dataset.textSize;
  localStorage.clear();
});

describe("TextSizeToggle", () => {
  it("có nhãn Chữ lớn, aria-pressed=false mặc định, bấm thì bật chữ lớn và lưu lại", async () => {
    const user = userEvent.setup();
    render(<TextSizeToggle />);
    const btn = screen.getByRole("button", { name: "Chữ lớn" });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Chữ lớn");

    await user.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.textSize).toBe("large");
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe("large");

    await user.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(document.documentElement.dataset.textSize).toBeUndefined();
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe("normal");
  });

  it("đọc đúng trạng thái đã bật sẵn khi gắn lại component và đổi được bằng phím Enter", async () => {
    document.documentElement.dataset.textSize = "large";
    const user = userEvent.setup();
    render(<TextSizeToggle />);
    const btn = screen.getByRole("button", { name: "Chữ lớn" });
    expect(btn).toHaveAttribute("aria-pressed", "true");

    btn.focus();
    await user.keyboard("{Enter}");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe("normal");
  });
});
