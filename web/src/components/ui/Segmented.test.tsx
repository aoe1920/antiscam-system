import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Segmented from "./Segmented";

const OPTS = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, label: id.toUpperCase() }));

/** Giả lập nhóm rộng 200px chứa 6 lựa chọn mỗi cái 100px, đang cuộn tới `scrollLeft` */
function layout(group: HTMLElement, scrollLeft: number) {
  Object.defineProperty(group, "clientWidth", { value: 200, configurable: true });
  Object.defineProperty(group, "scrollWidth", { value: 600, configurable: true });
  group.scrollLeft = scrollLeft;
  group.getBoundingClientRect = () => ({ left: 0, right: 200, top: 0, bottom: 40, width: 200, height: 40, x: 0, y: 0, toJSON: () => ({}) });
  group.querySelectorAll<HTMLElement>("button").forEach((b, i) => {
    b.getBoundingClientRect = () => {
      const left = i * 100 - group.scrollLeft;
      return { left, right: left + 100, top: 0, bottom: 40, width: 100, height: 40, x: left, y: 0, toJSON: () => ({}) };
    };
  });
}

describe("Segmented", () => {
  it("lựa chọn đang bật nằm khuất bên phải thì cuộn nhóm sang để thấy nó", () => {
    const { rerender } = render(<Segmented options={OPTS} value="a" onChange={() => {}} label="Nhóm" />);
    const group = screen.getByRole("radiogroup");
    layout(group, 0);
    rerender(<Segmented options={OPTS} value="e" onChange={() => {}} label="Nhóm" />);
    // E nằm ở 400–500, khung 0–200: cuộn 300 + 8 lề
    expect(group.scrollLeft).toBe(308);
  });

  it("khuất bên trái thì cuộn ngược lại", () => {
    const { rerender } = render(<Segmented options={OPTS} value="e" onChange={() => {}} label="Nhóm" />);
    const group = screen.getByRole("radiogroup");
    layout(group, 400);
    rerender(<Segmented options={OPTS} value="b" onChange={() => {}} label="Nhóm" />);
    // B ở 100–200, đang thấy 400–600: lùi về 100 - 8
    expect(group.scrollLeft).toBe(92);
  });

  it("đã nằm trong khung hoặc nhóm không cuộn được thì không đụng tới", () => {
    const { rerender } = render(<Segmented options={OPTS} value="a" onChange={() => {}} label="Nhóm" />);
    const group = screen.getByRole("radiogroup");
    layout(group, 0);
    rerender(<Segmented options={OPTS} value="b" onChange={() => {}} label="Nhóm" />);
    expect(group.scrollLeft).toBe(0);
    Object.defineProperty(group, "scrollWidth", { value: 200, configurable: true });
    rerender(<Segmented options={OPTS} value="f" onChange={() => {}} label="Nhóm" />);
    expect(group.scrollLeft).toBe(0);
  });

  it("không cuộn cả trang", () => {
    const spy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const { rerender } = render(<Segmented options={OPTS} value="a" onChange={() => {}} label="Nhóm" />);
    layout(screen.getByRole("radiogroup"), 0);
    rerender(<Segmented options={OPTS} value="f" onChange={() => {}} label="Nhóm" />);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("nhãn đổi độ rộng (ví dụ thêm số đếm) thì căn lại", () => {
    const { rerender } = render(<Segmented options={OPTS} value="e" onChange={() => {}} label="Nhóm" />);
    const group = screen.getByRole("radiogroup");
    layout(group, 0);
    rerender(<Segmented options={OPTS.map((o) => (o.id === "a" ? { ...o, label: "A (3)" } : o))} value="e" onChange={() => {}} label="Nhóm" />);
    expect(group.scrollLeft).toBe(308);
  });
});
