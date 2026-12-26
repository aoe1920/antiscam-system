import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BEATS, CLIPS, CUTS, FADE, INTRO_EVENT, INTRO_KEY } from "@/lib/intro";
import type { GlShot } from "@/lib/introGl";

const nav = vi.hoisted(() => ({ path: "/", push: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path, useRouter: () => ({ push: nav.push }) }));
const glMock = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/introGl", () => ({ createIntroGl: (c: HTMLCanvasElement) => glMock.create(c) }));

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

function scrollTo(el: HTMLElement, p: number) {
  Object.defineProperty(el, "scrollHeight", { value: 11000, configurable: true });
  Object.defineProperty(el, "clientHeight", { value: 1000, configurable: true });
  el.scrollTop = p * 10000;
  fireEvent.scroll(el);
}

function flushOne() {
  act(() => {
    const q = frames;
    frames = [];
    q.forEach((cb) => cb(0));
  });
}

function settle() {
  let n = 0;
  while (frames.length && n < 500) {
    flushOne();
    n++;
  }
  return n;
}

function clip(id: string) {
  return document.querySelector(`video[src="/intro/${id}.mp4"]`) as HTMLVideoElement;
}

function fakeGl(ok = true) {
  return { draw: vi.fn((_: GlShot) => ok), dispose: vi.fn() };
}

beforeEach(() => {
  glMock.create.mockReset();
  glMock.create.mockReturnValue(null);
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

  it("mỗi cảnh là một video tắt tiếng, phát tại chỗ, có ảnh chờ và chỉ cảnh đầu hiện lúc mở", () => {
    render(<Page />);
    expect(document.querySelectorAll("video")).toHaveLength(CLIPS.length);
    for (const c of CLIPS) {
      const v = clip(c.id);
      expect(v.muted).toBe(true);
      expect(v).toHaveAttribute("playsinline");
      expect(v).toHaveAttribute("poster", `/intro/${c.id}.jpg`);
      expect(v).toHaveAttribute("preload", "auto");
      expect(v).toHaveAttribute("aria-hidden", "true");
      expect(v.style.visibility).toBe(c.id === "peak" ? "visible" : "hidden");
    }
  });

  it("giới thiệu ba tính năng chính bằng tiêu đề đọc được", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { name: "Tra trước khi tin." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Cả khu phố cùng cảnh giác." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Không ai phải xoay xở một mình." })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Tra trước khi tin." })).toHaveTextContent("Kiểm chứng");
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
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua giới thiệu" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(INTRO_KEY)).toBe("1");
    expect(document.documentElement.style.overflow).toBe("auto");
    expect(document.documentElement.dataset.intro).toBeUndefined();
    expect(document.activeElement).toBe(document.getElementById("main"));
  });

  it("phím Esc cũng bỏ qua, phím khác thì không", async () => {
    render(<Page />);
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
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

  it("cuộn thì máy quay trôi tới cảnh tương ứng một cách mượt chứ không nhảy cóc", () => {
    render(<Page />);
    const dlg = screen.getByRole("dialog");
    scrollTo(dlg, 0.42);
    scrollTo(dlg, 0.42);
    expect(frames).toHaveLength(1);
    flushOne();
    expect(clip("forest").style.visibility).toBe("hidden");
    expect(clip("peak").style.visibility).toBe("visible");
    expect(settle()).toBeGreaterThan(10);
    expect(clip("forest").style.visibility).toBe("visible");
    expect(clip("peak").style.visibility).toBe("hidden");
    const f = CLIPS[3];
    expect(clip("forest").currentTime).toBeCloseTo(((0.42 - f.start) / (f.end - f.start)) * f.dur, 1);
    expect(clip("forest").style.transform).toMatch(/scale\(1\.\d+\)/);
    expect(clip("forest").style.opacity).toBe("1");
  });

  it("thẻ tính năng hiện khi tới cảnh của nó kèm lớp tối phía sau chữ", () => {
    render(<Page />);
    const dlg = screen.getByRole("dialog");
    const stage = dlg.querySelector(".intro-stage") as HTMLElement;
    expect(stage.style.getPropertyValue("--b-f1")).toBe("0");
    const f1 = BEATS.find((b) => b.id === "f1")!;
    scrollTo(dlg, (f1.start + f1.end) / 2);
    settle();
    expect(stage.style.getPropertyValue("--b-f1")).toBe("1");
    expect(stage.style.getPropertyValue("--i-scrim")).toBe("1");
    expect(Number(stage.style.getPropertyValue("--d-f1"))).toBeCloseTo(0.5, 1);
    expect(stage.style.getPropertyValue("--b-t1")).toBe("0");
    expect(stage.style.getPropertyValue("--i-hint")).toBe("0");
  });

  it("khi giọt nước loang ra thì mở mặt nạ để giao diện bên dưới hiện lên", () => {
    render(<Page />);
    const dlg = screen.getByRole("dialog");
    expect(dlg.style.getPropertyValue("mask-image")).toBe("");
    scrollTo(dlg, 0.95);
    settle();
    expect(dlg.style.getPropertyValue("mask-image")).toMatch(/^radial-gradient\(circle at 50% 62%/);
    expect(document.documentElement.dataset.intro).toBe("reveal");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("cuộn hết thì tự đóng và nhớ đã xem", () => {
    render(<Page />);
    scrollTo(screen.getByRole("dialog"), 1);
    settle();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(INTRO_KEY)).toBe("1");
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("dừng ngay trước điểm kết thúc thì chưa đóng", () => {
    render(<Page />);
    scrollTo(screen.getByRole("dialog"), 0.98);
    settle();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("người dùng giảm chuyển động thì thấy một cảnh tĩnh với nút vào thẳng", async () => {
    reduce = true;
    render(<Page />);
    const dlg = screen.getByRole("dialog");
    expect(dlg).toHaveClass("intro-still");
    expect(document.querySelectorAll("video")).toHaveLength(0);
    expect(screen.queryByText("Cuộn để khám phá")).not.toBeInTheDocument();
    scrollTo(dlg, 1);
    expect(frames).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Vào SmartGuard" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(INTRO_KEY)).toBe("1");
  });

  it("xem lại thì bắt đầu lại từ cảnh núi", async () => {
    render(<Page />);
    scrollTo(screen.getByRole("dialog"), 0.5);
    settle();
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua giới thiệu" }));
    act(() => {
      window.dispatchEvent(new Event(INTRO_EVENT));
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(clip("peak").style.visibility).toBe("visible");
    scrollTo(screen.getByRole("dialog"), 0.02);
    flushOne();
    expect(clip("peak").style.visibility).toBe("visible");
    expect(clip("river").style.visibility).toBe("hidden");
  });

  it("đóng lúc còn khung hình chờ vẽ thì lần xem lại vẫn cuộn được", async () => {
    render(<Page />);
    scrollTo(screen.getByRole("dialog"), 0.3);
    await userEvent.keyboard("{Escape}");
    act(() => {
      window.dispatchEvent(new Event(INTRO_EVENT));
    });
    frames = [];
    scrollTo(screen.getByRole("dialog"), 0.42);
    expect(frames).toHaveLength(1);
    settle();
    expect(clip("forest").style.visibility).toBe("visible");
  });

  it("gỡ khỏi trang giữa chừng thì trả lại cuộn và huỷ khung hình đang chờ", () => {
    const { unmount } = render(<Page />);
    scrollTo(screen.getByRole("dialog"), 0.2);
    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.documentElement.dataset.intro).toBeUndefined();
  });
});

describe("Chuyển cảnh bằng WebGL", () => {
  it("vẽ cảnh đầu lên canvas rồi ẩn các video bên dưới", () => {
    const gl = fakeGl();
    glMock.create.mockReturnValue(gl);
    render(<Page />);
    expect(glMock.create).toHaveBeenCalledWith(document.querySelector("canvas.intro-gl"));
    const first = gl.draw.mock.calls[0][0];
    expect(first.a.el).toBe(clip("peak"));
    expect(first.b).toBeNull();
    expect(first.cut).toBeNull();
    expect(first.a.scale).toBe(1);
    expect(document.querySelector(".intro-stage")).toHaveClass("intro-gl-on");
  });

  it("giữa hai cảnh thì đưa cả hai video cùng lớp mây của chỗ nối đó vào khung hình", () => {
    const gl = fakeGl();
    glMock.create.mockReturnValue(gl);
    render(<Page />);
    scrollTo(screen.getByRole("dialog"), CLIPS[3].start + FADE / 4);
    settle();
    const s = gl.draw.mock.calls.at(-1)![0];
    expect(s.a.el).toBe(clip("mist"));
    expect(s.b?.el).toBe(clip("forest"));
    expect(s.t).toBeCloseTo(0.25, 1);
    expect(s.b?.scale).toBeGreaterThan(1);
    expect(s.cut).toMatchObject({ kind: 1, showB: false, from: CUTS[2].from, dir: CUTS[2].dir, shade: CUTS[2].shade, soft: CUTS[2].soft });
    expect(s.cut!.cover).toBeGreaterThan(0.3);
    expect(s.cut!.cover).toBeLessThan(1);
    expect(s.cut!.zoomA).toBeGreaterThan(1);
  });

  it("qua giữa chỗ nối thì cảnh sau đã nằm dưới lớp mây", () => {
    const gl = fakeGl();
    glMock.create.mockReturnValue(gl);
    render(<Page />);
    scrollTo(screen.getByRole("dialog"), CLIPS[1].start + FADE * 0.75);
    settle();
    const s = gl.draw.mock.calls.at(-1)![0];
    expect(s.a.el).toBe(clip("peak"));
    expect(s.b?.el).toBe(clip("above"));
    expect(s.cut).toMatchObject({ kind: 1, showB: true, from: CUTS[0].from });
  });

  it("video chưa tải xong thì giữ cách hiển thị thường", () => {
    glMock.create.mockReturnValue(fakeGl(false));
    render(<Page />);
    expect(document.querySelector(".intro-stage")).not.toHaveClass("intro-gl-on");
  });

  it("video tua xong hoặc vừa tải thì vẽ lại khung hình đúng", () => {
    const gl = fakeGl();
    glMock.create.mockReturnValue(gl);
    render(<Page />);
    const n = gl.draw.mock.calls.length;
    fireEvent.seeked(clip("peak"));
    fireEvent.loadedData(clip("above"));
    expect(gl.draw).toHaveBeenCalledTimes(n + 2);
  });

  it("đóng thì giải phóng WebGL, giảm chuyển động thì không tạo", async () => {
    const gl = fakeGl();
    glMock.create.mockReturnValue(gl);
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua giới thiệu" }));
    expect(gl.dispose).toHaveBeenCalledTimes(1);
    fireEvent.seeked(document.body);
  });

  it("người dùng giảm chuyển động thì không có canvas", () => {
    reduce = true;
    render(<Page />);
    expect(document.querySelector("canvas")).toBeNull();
    expect(glMock.create).not.toHaveBeenCalled();
  });
});

describe("Nút xem lại giới thiệu", () => {
  it("ở trang khác thì về trang chủ, cuộn lên đầu rồi mở giới thiệu", async () => {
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
