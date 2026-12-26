import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import OrbNews from "./OrbNews";
import TickRing from "./TickRing";
import type { ScamTip } from "@/lib/tips";

const tips: ScamTip[] = [
  { id: "a", tag: "Loại A", title: "Tin thứ nhất", tip: "Mẹo thứ nhất" },
  { id: "b", tag: "Loại B", title: "Tin thứ hai", tip: "Mẹo thứ hai" },
  { id: "c", tag: "Loại C", title: "Tin thứ ba", tip: "Mẹo thứ ba" },
];

const setup = (props: Partial<Parameters<typeof OrbNews>[0]> = {}) =>
  render(<OrbNews total={1284} dayLabel="Thứ Bảy 12" tips={tips} onOpenDetail={() => {}} {...props} />);

describe("OrbNews", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("hiện số lượt kiểu Việt Nam và số chấm bằng số mẹo", () => {
    setup();
    expect(screen.getByText("1.284")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Mẹo \d trên 3/ })).toHaveLength(3);
  });

  it("chưa có số liệu thì hiện gạch, không hiện 0", () => {
    setup({ total: null });
    expect(screen.getByRole("button", { name: /^– lượt kiểm chứng/ })).toBeInTheDocument();
  });

  it("bấm chấm thì đổi tin và đánh dấu chấm đó", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Mẹo 3 trên 3" }));
    expect(screen.getByRole("heading", { name: "Tin thứ ba" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mẹo 3 trên 3" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Mẹo 1 trên 3" })).not.toHaveAttribute("aria-current");
  });

  it("tự chuyển sau 6 giây, rê chuột vào thì dừng", () => {
    vi.useFakeTimers();
    setup();
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByRole("heading", { name: "Tin thứ hai" })).toBeInTheDocument();
    fireEvent.pointerEnter(screen.getByRole("article"));
    act(() => vi.advanceTimersByTime(12000));
    expect(screen.getByRole("heading", { name: "Tin thứ hai" })).toBeInTheDocument();
    fireEvent.pointerLeave(screen.getByRole("article"));
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByRole("heading", { name: "Tin thứ ba" })).toBeInTheDocument();
  });

  it("mỗi thẻ hiện loại lừa đảo, mô tả và mẹo, đổi cùng nhau", () => {
    setup();
    const card = screen.getByRole("article", { name: "Mẹo phòng tránh lừa đảo" });
    expect(card).toHaveTextContent("Mẹo phòng tránh · Loại A");
    expect(card).toHaveTextContent("Mẹo thứ nhất");
    fireEvent.click(screen.getByRole("button", { name: "Mẹo 2 trên 3" }));
    expect(screen.getByRole("heading", { name: "Tin thứ hai" })).toBeInTheDocument();
    expect(card).toHaveTextContent("Mẹo phòng tránh · Loại B");
    expect(card).toHaveTextContent("Mẹo thứ hai");
    expect(card).not.toHaveTextContent("Mẹo thứ nhất");
  });

  it("không còn nút lưu và không ghi ngày đăng", () => {
    setup();
    const card = screen.getByRole("article", { name: "Mẹo phòng tránh lừa đảo" });
    expect(screen.queryByRole("button", { name: /Lưu/ })).not.toBeInTheDocument();
    expect(card).not.toHaveTextContent(/Đăng/);
    expect(card.querySelectorAll("button")).toHaveLength(3);
  });

  it("bấm mặt tròn mở chi tiết", () => {
    const onOpen = vi.fn();
    setup({ onOpenDetail: onOpen });
    fireEvent.click(screen.getByRole("button", { name: /lượt kiểm chứng .*mở chi tiết/ }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("danh sách rỗng không lỗi, một tin thì không có chấm", () => {
    const { unmount } = setup({ tips: [] });
    expect(screen.getByText("Chưa có mẹo nào.")).toBeInTheDocument();
    unmount();
    setup({ tips: [tips[0]] });
    expect(screen.queryByRole("group", { name: "Chọn mẹo" })).not.toBeInTheDocument();
  });
});

describe("TickRing", () => {
  const lit = (c: HTMLElement) => Number(c.querySelector("svg")!.getAttribute("data-lit"));
  it("sáng đúng số vạch và kẹp giá trị ngoài khoảng", () => {
    expect(lit(render(<TickRing percent={62} />).container)).toBe(35);
    expect(lit(render(<TickRing percent={150} />).container)).toBe(56);
    expect(lit(render(<TickRing percent={-5} />).container)).toBe(0);
    expect(lit(render(<TickRing percent={NaN} />).container)).toBe(0);
  });

  it("vạch sáng lấy màu theo theme, vạch tắt giữ màu mờ", () => {
    const lines = render(<TickRing percent={50} />).container.querySelectorAll("line");
    expect(lines[0].style.stroke).toBe("var(--tick-lit, rgba(222,234,252,.92))");
    expect(lines[lines.length - 1].style.stroke).toBe("rgba(255,255,255,.08)");
  });
});
