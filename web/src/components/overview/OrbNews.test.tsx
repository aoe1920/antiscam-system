import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import OrbNews from "./OrbNews";
import TickRing from "./TickRing";
import type { NewsItem } from "@/lib/news";

const news: NewsItem[] = [
  { id: "a", tag: "A", title: "Tin thứ nhất", publishedAt: "2026-12-12T09:30:00+07:00" },
  { id: "b", tag: "B", title: "Tin thứ hai", publishedAt: "2026-12-12T08:00:00+07:00" },
  { id: "c", tag: "C", title: "Tin thứ ba", publishedAt: "2026-12-11T08:00:00+07:00" },
];

const setup = (props: Partial<Parameters<typeof OrbNews>[0]> = {}) =>
  render(<OrbNews total={1284} dayLabel="Thứ Bảy 12" news={news} now={new Date()} onOpenDetail={() => {}} {...props} />);

describe("OrbNews", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("hiện số lượt kiểu Việt Nam và số chấm bằng số tin", () => {
    setup();
    expect(screen.getByText("1.284")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Bản tin \d trên 3/ })).toHaveLength(3);
  });

  it("chưa có số liệu thì hiện gạch, không hiện 0", () => {
    setup({ total: null });
    expect(screen.getByRole("button", { name: /^– lượt kiểm chứng/ })).toBeInTheDocument();
  });

  it("bấm chấm thì đổi tin và đánh dấu chấm đó", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Bản tin 3 trên 3" }));
    expect(screen.getByRole("heading", { name: "Tin thứ ba" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bản tin 3 trên 3" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Bản tin 1 trên 3" })).not.toHaveAttribute("aria-current");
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

  it("nút tim lưu riêng từng tin", () => {
    setup();
    const fav = () => screen.getByRole("button", { name: "Lưu bản tin" });
    fireEvent.click(fav());
    expect(fav()).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Bản tin 2 trên 3" }));
    expect(fav()).toHaveAttribute("aria-pressed", "false");
  });

  it("bấm mặt tròn mở chi tiết", () => {
    const onOpen = vi.fn();
    setup({ onOpenDetail: onOpen });
    fireEvent.click(screen.getByRole("button", { name: /lượt kiểm chứng .*mở chi tiết/ }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("danh sách rỗng không lỗi, một tin thì không có chấm", () => {
    const { unmount } = setup({ news: [] });
    expect(screen.getByText("Chưa có bản tin.")).toBeInTheDocument();
    unmount();
    setup({ news: [news[0]] });
    expect(screen.queryByRole("group", { name: "Chọn bản tin" })).not.toBeInTheDocument();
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
});
