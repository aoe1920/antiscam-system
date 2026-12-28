import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/lib/api", () => ({ smartGuardApi: { fetchNearbyAlerts: async () => [] } }));

import TopBar from "./TopBar";

let opened: string[] = [];
function follow(event: MouseEvent) {
  const link = (event.target as HTMLElement).closest("a");
  if (link && !event.defaultPrevented) opened.push(link.getAttribute("href")!);
  event.preventDefault();
}

const logo = () => screen.getByRole("link", { name: "SmartGuard, về Tổng quan" });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const down = (init = {}) => fireEvent.pointerDown(logo(), { clientX: 50, clientY: 40, button: 0, ...init });
const move = (x: number, y = 40) => fireEvent.pointerMove(logo(), { clientX: x, clientY: y });
const release = () => {
  fireEvent.pointerUp(logo());
  fireEvent.click(logo(), { detail: 1 });
};

beforeEach(() => {
  opened = [];
  localStorage.clear();
  vi.useFakeTimers();
  document.addEventListener("click", follow);
  render(<TopBar />);
});

afterEach(() => {
  document.removeEventListener("click", follow);
  vi.useRealTimers();
});

describe("logo: bấm về Tổng quan, nhấn giữ để xem lại giới thiệu", () => {
  it("bấm nhanh thì về Tổng quan như cũ", () => {
    down();
    wait(200);
    release();
    wait(2000);
    expect(opened).toEqual(["/"]);
  });

  it("giữ đủ một giây thì mở giới thiệu, thả tay không kéo về Tổng quan", () => {
    down();
    expect(logo()).toHaveAttribute("data-holding");
    wait(990);
    expect(opened).toEqual([]);
    wait(20);
    expect(opened).toEqual(["/?intro=1"]);
    expect(logo()).not.toHaveAttribute("data-holding");
    release();
    expect(opened).toEqual(["/?intro=1"]);
  });

  it("thả sớm thì vẫn là một lần bấm bình thường", () => {
    down();
    wait(900);
    release();
    expect(logo()).not.toHaveAttribute("data-holding");
    wait(2000);
    expect(opened).toEqual(["/"]);
  });

  it("giữ mà tay rung nhẹ vẫn được, trượt đi xa thì hủy cả hai", () => {
    down();
    move(58, 46);
    wait(1000);
    expect(opened).toEqual(["/?intro=1"]);
    release();
    opened = [];
    down();
    move(70);
    wait(2000);
    release();
    expect(opened).toEqual([]);
  });

  it("trượt ra ngoài rồi bấm lại thì lần bấm sau vẫn ăn", () => {
    down();
    move(90);
    fireEvent.pointerUp(document.body);
    down();
    release();
    expect(opened).toEqual(["/"]);
  });

  it.each([
    ["rời khỏi logo", () => fireEvent.pointerLeave(logo())],
    ["bị trình duyệt ngắt", () => fireEvent.pointerCancel(logo())],
    ["chuyển sang cửa sổ khác", () => fireEvent.blur(window)],
    ["ẩn tab", () => fireEvent(document, new Event("visibilitychange"))],
  ])("%s thì không mở giới thiệu", (_, interrupt) => {
    down();
    wait(500);
    interrupt();
    expect(logo()).not.toHaveAttribute("data-holding");
    wait(2000);
    expect(opened).toEqual([]);
  });

  it.each([{ button: 2 }, { isPrimary: false }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }])(
    "%o thì không tính là nhấn giữ", (init) => {
      down(init);
      expect(logo()).not.toHaveAttribute("data-holding");
      wait(2000);
      expect(opened).toEqual([]);
    });

  it("bàn phím vẫn về Tổng quan được ngay sau khi nhấn giữ", () => {
    down();
    wait(1000);
    opened = [];
    fireEvent.click(logo(), { detail: 0 });
    expect(opened).toEqual(["/"]);
  });

  it("đang giữ thì chặn bảng chuột phải của điện thoại, bình thường thì không", () => {
    const menu = () => {
      const event = createEvent.contextMenu(logo());
      fireEvent(logo(), event);
      return event.defaultPrevented;
    };
    expect(menu()).toBe(false);
    down();
    expect(menu()).toBe(true);
    wait(1000);
    expect(menu()).toBe(true);
  });

  it("người dùng bàn phím có link xem lại giới thiệu ngay sau logo", () => {
    const link = screen.getByRole("link", { name: "Xem lại giới thiệu" });
    expect(link).toHaveAttribute("href", "/?intro=1");
    expect(link).not.toHaveAttribute("tabindex");
    expect(logo().compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

it("gỡ thanh đầu trang khi đang giữ thì không mở giới thiệu nữa", () => {
  document.body.innerHTML = "";
  const view = render(<TopBar />);
  down();
  view.unmount();
  wait(2000);
  expect(opened).toEqual([]);
});
