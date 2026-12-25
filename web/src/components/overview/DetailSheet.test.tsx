import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DetailSheet from "./DetailSheet";

function Harness({ onClose = () => {} }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Mở</button>
      <DetailSheet
        open={open}
        title="Chi tiết"
        onClose={() => {
          onClose();
          setOpen(false);
        }}
      >
        <a href="#a">Liên kết</a>
      </DetailSheet>
    </>
  );
}

describe("DetailSheet", () => {
  it("gắn thẳng vào body, không nằm trong tấm kính đang mở nó", () => {
    const { container } = render(
      <div className="ad-panel">
        <DetailSheet open title="X" onClose={() => {}}>
          nội dung
        </DetailSheet>
      </div>,
    );
    const root = screen.getByRole("dialog").closest(".ov-sheet-root");
    expect(root?.parentElement).toBe(document.body);
    expect(container.querySelector(".ov-sheet-root")).toBeNull();
  });

  it("đóng thì không hiện gì", () => {
    render(<DetailSheet open={false} title="X" onClose={() => {}}>nội dung</DetailSheet>);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("mở thì có tên, đưa tiêu điểm vào trong", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Mở" }));
    const dialog = screen.getByRole("dialog", { name: "Chi tiết" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("Esc đóng và trả tiêu điểm về nút mở", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const opener = screen.getByRole("button", { name: "Mở" });
    await user.click(opener);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("bấm nền mờ thì đóng", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Mở" }));
    await user.click(screen.getByTestId("sheet-scrim"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Tab quay vòng trong bảng", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Mở" }));
    const close = screen.getByRole("button", { name: "Đóng" });
    const link = screen.getByRole("link", { name: "Liên kết" });
    expect(close).toHaveFocus();
    await user.tab();
    expect(link).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(link).toHaveFocus();
  });

  it("className thêm vào sau lớp gốc để từng bảng chỉnh cỡ riêng", () => {
    const { rerender } = render(
      <DetailSheet open title="Bản đồ" onClose={() => {}} className="ov-sheet-map">
        <p>nội dung</p>
      </DetailSheet>,
    );
    expect(screen.getByRole("dialog", { name: "Bản đồ" })).toHaveAttribute("class", "ov-sheet glass ov-sheet-map");
    rerender(
      <DetailSheet open title="Bản đồ" onClose={() => {}}>
        <p>nội dung</p>
      </DetailSheet>,
    );
    expect(screen.getByRole("dialog", { name: "Bản đồ" })).toHaveAttribute("class", "ov-sheet glass");
  });
});
