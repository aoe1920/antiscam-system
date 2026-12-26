import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { INTRO_EVENT, INTRO_KEY } from "@/lib/intro";

const nav = vi.hoisted(() => ({ path: "/", push: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path, useRouter: () => ({ push: nav.push }) }));

import IntroOverlay from "./IntroOverlay";
import IntroReplay from "./IntroReplay";

let reduce = false;
let frames: FrameRequestCallback[] = [];

function Page() {
  return (
    <>
      <main id="main" tabIndex={-1}>
        Tổng quan
      </main>
      <IntroOverlay />
    </>
  );
}

function scrollTo(el: HTMLElement, top: number, height = 7000, client = 1000) {
  Object.defineProperty(el, "scrollHeight", { value: height, configurable: true });
  Object.defineProperty(el, "clientHeight", { value: client, configurable: true });
  el.scrollTop = top;
  fireEvent.scroll(el);
}

function flush() {
  act(() => {
    const q = frames;
    frames = [];
    q.forEach((cb) => cb(0));
  });
}

beforeEach(() => {
  nav.path = "/";
  nav.push.mockReset();
  reduce = false;
  frames = [];
  localStorage.clear();
  window.matchMedia = vi.fn((q: string) => ({
    matches: q.includes("reduced-motion") && reduce,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => frames.push(cb));
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
  document.documentElement.style.overflow = "";
});

afterEach(() => {
  vi.restoreAllMocks();
  delete document.documentElement.dataset.intro;
  document.documentElement.style.overflow = "";
});

describe("Màn giới thiệu", () => {
  it("lần đầu vào trang chủ thì hiện, khoá cuộn trang và nhận bàn phím", () => {
    document.documentElement.dataset.intro = "pending";
    render(<Page />);
    const dlg = screen.getByRole("dialog", { name: "Giới thiệu SmartGuard" });
    expect(dlg).toHaveAttribute("aria-modal", "true");
    expect(document.activeElement).toBe(dlg);
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.documentElement.dataset.intro).toBe("open");
    expect(screen.getByLabelText("SmartGuard")).toBeInTheDocument();
    expect(screen.getByText("Cuộn để khám phá")).toBeInTheDocument();
  });

  it("đã xem rồi thì không hiện và gỡ lớp phủ chờ", () => {
    localStorage.setItem(INTRO_KEY, "1");
    document.documentElement.dataset.intro = "pending";
    render(<Page />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.documentElement.dataset.intro).toBeUndefined();
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("vào thẳng trang khác thì không hiện dù chưa xem", () => {
    nav.path = "/verify";
    document.documentElement.dataset.intro = "pending";
    render(<Page />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.documentElement.dataset.intro).toBeUndefined();
  });

  it("bộ nhớ trình duyệt bị chặn thì không hiện", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    render(<Page />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("bỏ qua thì đóng, nhớ đã xem, trả cuộn trang và đưa focus về nội dung chính", async () => {
    document.documentElement.style.overflow = "auto";
    render(<Page />);
    expect(document.documentElement.style.overflow).toBe("hidden");
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua giới thiệu" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(INTRO_KEY)).toBe("1");
    expect(document.documentElement.style.overflow).toBe("auto");
    expect(document.documentElement.dataset.intro).toBeUndefined();
    expect(document.activeElement).toBe(document.getElementById("main"));
  });

  it("phím Esc cũng bỏ qua", async () => {
    render(<Page />);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(INTRO_KEY)).toBe("1");
  });

  it("đã đóng thì phím Esc không còn tác dụng", async () => {
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua giới thiệu" }));
    localStorage.clear();
    await userEvent.keyboard("{Escape}");
    expect(localStorage.getItem(INTRO_KEY)).toBeNull();
  });

  it("đóng lúc còn khung hình chờ vẽ thì lần xem lại vẫn cuộn được", async () => {
    render(<Page />);
    scrollTo(screen.getByRole("dialog"), 2000);
    await userEvent.keyboard("{Escape}");
    act(() => {
      window.dispatchEvent(new Event(INTRO_EVENT));
    });
    frames = [];
    const dlg = screen.getByRole("dialog");
    scrollTo(dlg, 3000);
    expect(frames).toHaveLength(1);
    flush();
    expect(Number((dlg.querySelector(".intro-stage") as HTMLElement).style.getPropertyValue("--i-zoom"))).toBeCloseTo(1.65);
  });

  it("phím khác không đóng", async () => {
    render(<Page />);
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("cuộn tới đâu thì cảnh chạy tới đó và chỉ vẽ một lần mỗi khung hình", () => {
    render(<Page />);
    const dlg = screen.getByRole("dialog");
    const stage = dlg.querySelector(".intro-stage") as HTMLElement;
    expect(stage.style.getPropertyValue("--i-zoom")).toBe("1");
    scrollTo(dlg, 1500);
    scrollTo(dlg, 3000);
    expect(frames).toHaveLength(1);
    flush();
    expect(Number(stage.style.getPropertyValue("--i-zoom"))).toBeCloseTo(1.65);
    expect(stage.style.getPropertyValue("--i-hint")).toBe("0");
    expect(dlg.style.getPropertyValue("mask-image")).toBe("");
    expect(document.documentElement.dataset.intro).toBe("open");
    scrollTo(dlg, 3300);
    expect(frames).toHaveLength(1);
  });

  it("khi giọt nước loang ra thì mở mặt nạ để giao diện bên dưới hiện lên", () => {
    render(<Page />);
    const dlg = screen.getByRole("dialog");
    scrollTo(dlg, 0.9 * 6000);
    flush();
    expect(dlg.style.getPropertyValue("mask-image")).toMatch(/^radial-gradient\(circle at 50% 70%/);
    expect(document.documentElement.dataset.intro).toBe("reveal");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("cuộn hết thì tự đóng và nhớ đã xem", () => {
    render(<Page />);
    const dlg = screen.getByRole("dialog");
    scrollTo(dlg, 6000);
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(INTRO_KEY)).toBe("1");
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("dừng ngay trước điểm kết thúc thì chưa đóng", () => {
    render(<Page />);
    const dlg = screen.getByRole("dialog");
    scrollTo(dlg, 0.98 * 6000);
    flush();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("người dùng giảm chuyển động thì thấy một cảnh tĩnh với nút vào thẳng", async () => {
    reduce = true;
    render(<Page />);
    const dlg = screen.getByRole("dialog");
    expect(dlg).toHaveClass("intro-still");
    expect(screen.queryByText("Cuộn để khám phá")).not.toBeInTheDocument();
    scrollTo(dlg, 6000);
    expect(frames).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Vào SmartGuard" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(INTRO_KEY)).toBe("1");
  });

  it("xem lại được sau khi đã đóng", async () => {
    localStorage.setItem(INTRO_KEY, "1");
    render(<Page />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event(INTRO_EVENT));
    });
    const dlg = screen.getByRole("dialog");
    expect(dlg.scrollTop).toBe(0);
    expect(document.documentElement.style.overflow).toBe("hidden");
  });

  it("gỡ khỏi trang giữa chừng thì trả lại cuộn và huỷ khung hình đang chờ", () => {
    const { unmount } = render(<Page />);
    scrollTo(screen.getByRole("dialog"), 2000);
    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.documentElement.dataset.intro).toBeUndefined();
    window.dispatchEvent(new Event(INTRO_EVENT));
  });
});

describe("Nút xem lại giới thiệu", () => {
  it("ở trang khác thì về trang chủ rồi mở giới thiệu", async () => {
    nav.path = "/verify";
    const heard = vi.fn();
    const top = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    window.addEventListener(INTRO_EVENT, heard);
    render(<IntroReplay />);
    await userEvent.click(screen.getByRole("button", { name: "Xem lại giới thiệu" }));
    expect(nav.push).toHaveBeenCalledWith("/");
    expect(top).toHaveBeenCalledWith(0, 0);
    expect(heard).toHaveBeenCalledTimes(1);
    window.removeEventListener(INTRO_EVENT, heard);
  });

  it("đang ở trang chủ thì chỉ mở giới thiệu", async () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const heard = vi.fn();
    window.addEventListener(INTRO_EVENT, heard);
    render(<IntroReplay />);
    await userEvent.click(screen.getByRole("button", { name: "Xem lại giới thiệu" }));
    expect(nav.push).not.toHaveBeenCalled();
    expect(heard).toHaveBeenCalledTimes(1);
    window.removeEventListener(INTRO_EVENT, heard);
  });
});
