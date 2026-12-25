import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import PasteButton, { PASTE_DENIED, PASTE_EMPTY } from "./PasteButton";

const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
const setClipboard = (value: unknown) => Object.defineProperty(navigator, "clipboard", { value, configurable: true });

describe("PasteButton", () => {
  afterEach(() => {
    if (original) Object.defineProperty(navigator, "clipboard", original);
    else delete (navigator as { clipboard?: unknown }).clipboard;
  });

  it("trình duyệt không có Clipboard API thì không hiện nút", () => {
    setClipboard(undefined);
    render(<PasteButton onPaste={() => {}} onFail={() => {}} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("đọc bộ nhớ tạm, bỏ khoảng trắng thừa rồi đưa vào ô", async () => {
    const readText = vi.fn().mockResolvedValue("  Chuyển cọc gấp vào STK 1903812940  \n");
    setClipboard({ readText });
    const onPaste = vi.fn();
    const onFail = vi.fn();
    render(<PasteButton onPaste={onPaste} onFail={onFail} />);
    (await screen.findByRole("button", { name: "Dán từ bộ nhớ tạm" })).click();
    await waitFor(() => expect(onPaste).toHaveBeenCalledWith("Chuyển cọc gấp vào STK 1903812940"));
    expect(onFail).not.toHaveBeenCalled();
  });

  it("bộ nhớ tạm trống thì báo trống, không xoá nội dung đang gõ", async () => {
    setClipboard({ readText: vi.fn().mockResolvedValue("   ") });
    const onPaste = vi.fn();
    const onFail = vi.fn();
    render(<PasteButton onPaste={onPaste} onFail={onFail} />);
    (await screen.findByRole("button")).click();
    await waitFor(() => expect(onFail).toHaveBeenCalledWith(PASTE_EMPTY));
    expect(onPaste).not.toHaveBeenCalled();
  });

  it("người dùng từ chối quyền thì hướng dẫn dán tay", async () => {
    setClipboard({ readText: vi.fn().mockRejectedValue(new DOMException("denied", "NotAllowedError")) });
    const onFail = vi.fn();
    render(<PasteButton onPaste={() => {}} onFail={onFail} />);
    (await screen.findByRole("button")).click();
    await waitFor(() => expect(onFail).toHaveBeenCalledWith(PASTE_DENIED));
  });

  it("đang đọc thì khoá nút để không đọc hai lần", async () => {
    let release!: (v: string) => void;
    const readText = vi.fn(() => new Promise<string>((r) => (release = r)));
    setClipboard({ readText });
    render(<PasteButton onPaste={() => {}} onFail={() => {}} />);
    const btn = await screen.findByRole("button");
    btn.click();
    await waitFor(() => expect(btn).toBeDisabled());
    btn.click();
    expect(readText).toHaveBeenCalledTimes(1);
    release("x");
    await waitFor(() => expect(btn).not.toBeDisabled());
  });
});
