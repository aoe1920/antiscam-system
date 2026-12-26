import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BEATS, CLIPS, CUTS, FADE, INTRO_EVENT, INTRO_KEY, clipState, cutState } from "@/lib/intro";
import type { Shot } from "@/lib/introGl";

const nav = vi.hoisted(() => ({ path: "/", push: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path, useRouter: () => ({ push: nav.push }) }));
const gl = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/introGl", () => ({ createIntroRenderer: (c: HTMLCanvasElement) => gl.create(c) }));
const io = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/lib/introFrames", async (orig) => ({
  ...(await orig<typeof import("@/lib/introFrames")>()),
  loadImage: (u: string) => io.load(u),
}));

import IntroOverlay from "./IntroOverlay";
import IntroReplay from "./IntroReplay";

let reduce = false;
let frames: FrameRequestCallback[] = [];
let pending: { url: string; ok: () => void }[] = [];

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

const img = (src: string) => ({ src, width: 1280, height: 720 });
const src = (t: { img: unknown }) => (t.img as { src: string }).src;
const pad = (i: number) => String(i).padStart(3, "0");

function renderer(ok = true) {
  const r = { draw: vi.fn((_: Shot) => ok), dispose: vi.fn() };
  gl.create.mockReturnValue(r);
  return r;
}

function instant() {
  io.load.mockImplementation((u: string) => Promise.resolve(img(u)));
}

function deferred() {
  io.load.mockImplementation((u: string) => new Promise((res) => pending.push({ url: u, ok: () => res(img(u)) })));
}

async function flushLoads() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function arrive(path: string) {
  const job = pending.find((p) => p.url === path);
  if (!job) throw new Error(`chưa yêu cầu ${path}`);
  pending = pending.filter((p) => p !== job);
  job.ok();
  await flushLoads();
}

function lastShot(r: ReturnType<typeof renderer>) {
  return r.draw.mock.calls.at(-1)![0];
}

beforeEach(() => {
  gl.create.mockReset();
  gl.create.mockReturnValue(null);
  io.load.mockReset();
  pending = [];
  nav.path = "/";
  nav.push.mockReset();
  reduce = false;
  frames = [];
  localStorage.clear();
  Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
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

  it("phim được vẽ trên một canvas duy nhất, không còn thẻ video", () => {
    render(<Page />);
    expect(document.querySelectorAll("video")).toHaveLength(0);
    const cv = document.querySelectorAll("canvas.intro-film");
    expect(cv).toHaveLength(1);
    expect(cv[0]).toHaveAttribute("aria-hidden", "true");
    expect(gl.create).toHaveBeenCalledWith(cv[0]);
  });

  it("lời dẫn bám đúng câu chữ của kịch bản", () => {
    render(<Page />);
    for (const line of [
      "Bình yên bắt đầu từ sự tỉnh táo.",
      "Có những cuộc gọi, tin nhắn, đường link được gửi đi chỉ để lấy đi niềm tin.",
      "SmartGuard kiểm chứng trước khi bạn tin.",
      "Và mọi dòng chảy đều về nhà.",
    ])
      expect(screen.getByText(line)).toBeInTheDocument();
    expect(screen.queryByText(/hàng nghìn/)).not.toBeInTheDocument();
  });

  it("ba tính năng hiện theo thứ tự kiểm chứng, gia đình, cộng đồng", () => {
    render(<Page />);
    const titles = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(["Tra trước khi tin.", "Không ai phải xoay xở một mình.", "Cả khu phố cùng cảnh giác."]);
    const verify = screen.getByRole("region", { name: "Tra trước khi tin." });
    expect(verify).toHaveTextContent("01 · Kiểm chứng");
    expect(verify).toHaveTextContent("Điểm tín nhiệm");
    expect(verify).toHaveTextContent("18/100");
    expect(screen.getByRole("region", { name: "Không ai phải xoay xở một mình." })).toHaveTextContent("02 · Gia đình");
    expect(screen.getByRole("region", { name: "Cả khu phố cùng cảnh giác." })).toHaveTextContent("03 · Cộng đồng");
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

  it("người dùng giảm chuyển động thì thấy một cảnh tĩnh với nút vào thẳng, không tải khung hình", async () => {
    reduce = true;
    renderer();
    instant();
    render(<Page />);
    const dlg = screen.getByRole("dialog");
    expect(dlg).toHaveClass("intro-still");
    expect(document.querySelector("canvas")).toBeNull();
    expect(gl.create).not.toHaveBeenCalled();
    expect(io.load).not.toHaveBeenCalled();
    expect(screen.queryByText("Cuộn để khám phá")).not.toBeInTheDocument();
    scrollTo(dlg, 1);
    expect(frames).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Vào SmartGuard" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(INTRO_KEY)).toBe("1");
  });

  it("đóng lúc còn khung hình chờ vẽ thì lần xem lại vẫn cuộn được", async () => {
    render(<Page />);
    scrollTo(screen.getByRole("dialog"), 0.3);
    await userEvent.keyboard("{Escape}");
    act(() => {
      window.dispatchEvent(new Event(INTRO_EVENT));
    });
    frames = [];
    const dlg = screen.getByRole("dialog");
    scrollTo(dlg, 0.42);
    expect(frames).toHaveLength(1);
    settle();
    expect((dlg.querySelector(".intro-stage") as HTMLElement).style.getPropertyValue("--b-f1")).toBe("1");
  });

  it("gỡ khỏi trang giữa chừng thì trả lại cuộn, huỷ khung hình đang chờ và ngừng tải", async () => {
    const r = renderer();
    deferred();
    const { unmount } = render(<Page />);
    scrollTo(screen.getByRole("dialog"), 0.2);
    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
    expect(r.dispose).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.documentElement.dataset.intro).toBeUndefined();
    frames = [];
    const asked = io.load.mock.calls.length;
    await arrive("/intro/d/peak/000.webp");
    expect(frames).toHaveLength(0);
    expect(io.load).toHaveBeenCalledTimes(asked);
  });
});

describe("Phim dựng từ chuỗi ảnh", () => {
  it("màn ngang tải bộ ảnh ngang, màn dọc tải bộ ảnh dọc, bắt đầu từ khung đầu cảnh núi", () => {
    renderer();
    deferred();
    const first = render(<Page />);
    expect(io.load.mock.calls[0][0]).toBe("/intro/d/peak/000.webp");
    first.unmount();
    io.load.mockClear();
    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 844, configurable: true });
    render(<Page />);
    expect(io.load.mock.calls[0][0]).toBe("/intro/m/peak/000.webp");
    expect(io.load.mock.calls.every(([u]) => String(u).startsWith("/intro/m/"))).toBe(true);
  });

  it("ảnh chờ phủ sẵn cho tới khi khung đầu tải xong, rồi phim hiện lên", async () => {
    const r = renderer();
    deferred();
    render(<Page />);
    const stage = document.querySelector(".intro-stage")!;
    expect(r.draw).not.toHaveBeenCalled();
    expect(stage).not.toHaveClass("intro-film-on");
    await arrive("/intro/d/peak/000.webp");
    expect(frames).toHaveLength(1);
    flushOne();
    const s = lastShot(r);
    expect(src(s.a.f0)).toBe("/intro/d/peak/000.webp");
    expect(src(s.a.f1)).toBe("/intro/d/peak/000.webp");
    expect(s.a.mix).toBe(0);
    expect(s.b).toBeNull();
    expect(stage).toHaveClass("intro-film-on");
  });

  it("khung của cảnh chưa chiếu tải xong thì không vẽ lại thừa", async () => {
    renderer();
    deferred();
    render(<Page />);
    await arrive("/intro/d/mist/000.webp");
    expect(frames).toHaveLength(0);
    await arrive("/intro/d/peak/047.webp");
    expect(frames).toHaveLength(1);
  });

  it("người xem cuộn tới cảnh nào thì khung của cảnh đó được tải trước", async () => {
    renderer();
    deferred();
    render(<Page />);
    await arrive("/intro/d/peak/000.webp");
    settle();
    scrollTo(screen.getByRole("dialog"), 0.56);
    settle();
    const asked = io.load.mock.calls.length;
    await arrive("/intro/d/peak/047.webp");
    expect(io.load.mock.calls[asked][0]).toBe("/intro/d/river/000.webp");
  });

  it("trong lúc chờ khung đúng thì hoà giữa hai khung gần nhất đã có", async () => {
    const r = renderer();
    deferred();
    render(<Page />);
    await arrive("/intro/d/peak/000.webp");
    await arrive("/intro/d/peak/047.webp");
    settle();
    const p = 0.0875;
    scrollTo(screen.getByRole("dialog"), p);
    settle();
    const s = lastShot(r);
    expect(src(s.a.f0)).toBe("/intro/d/peak/000.webp");
    expect(src(s.a.f1)).toBe("/intro/d/peak/047.webp");
    expect(s.a.mix).toBeCloseTo(clipState(p, CLIPS[0]).frame / 47, 5);
  });

  it("cuộn thì máy quay trôi tới cảnh tương ứng một cách mượt, hoà hai khung liền nhau", async () => {
    const r = renderer();
    instant();
    render(<Page />);
    await flushLoads();
    settle();
    const dlg = screen.getByRole("dialog");
    scrollTo(dlg, 0.42);
    scrollTo(dlg, 0.42);
    expect(frames).toHaveLength(1);
    flushOne();
    expect(src(lastShot(r).a.f0)).toMatch(/\/peak\//);
    expect(settle()).toBeGreaterThan(10);
    const s = lastShot(r);
    const want = clipState(0.42, CLIPS[3]);
    expect(src(s.a.f0)).toBe(`/intro/d/forest/${pad(Math.floor(want.frame))}.webp`);
    expect(src(s.a.f1)).toBe(`/intro/d/forest/${pad(Math.floor(want.frame) + 1)}.webp`);
    expect(s.a.mix).toBeCloseTo(want.frame - Math.floor(want.frame), 5);
    expect(s.a.scale).toBeCloseTo(want.scale, 5);
    expect(s.b).toBeNull();
    expect(s.cut).toBeNull();
  });

  it("giữa hai cảnh thì đưa cả hai cảnh cùng lớp mây của chỗ nối đó vào khung hình", async () => {
    const r = renderer();
    instant();
    render(<Page />);
    await flushLoads();
    scrollTo(screen.getByRole("dialog"), CLIPS[3].start + FADE / 4);
    settle();
    const s = lastShot(r);
    expect(src(s.a.f0)).toMatch(/\/mist\//);
    expect(src(s.b!.f0)).toMatch(/\/forest\//);
    expect(s.t).toBeCloseTo(0.25, 1);
    expect(s.b!.scale).toBeGreaterThan(1);
    expect(s.cut).toMatchObject({ kind: 1, showB: false, from: CUTS[2].from, dir: CUTS[2].dir, soft: CUTS[2].soft });
    expect(s.cut!.shade).toEqual(cutState(CUTS[2], s.t).shade);
    expect(s.cut!.light).toEqual(cutState(CUTS[2], s.t).light);
    expect(s.cut!.cover).toBeGreaterThan(0.3);
    expect(s.cut!.cover).toBeLessThan(1);
    expect(s.cut!.zoomA).toBeGreaterThan(1);
  });

  it("qua giữa chỗ nối thì cảnh sau đã nằm dưới lớp mây", async () => {
    const r = renderer();
    instant();
    render(<Page />);
    await flushLoads();
    scrollTo(screen.getByRole("dialog"), CLIPS[1].start + FADE * 0.75);
    settle();
    const s = lastShot(r);
    expect(src(s.a.f0)).toMatch(/\/peak\//);
    expect(src(s.b!.f0)).toMatch(/\/above\//);
    expect(s.cut).toMatchObject({ kind: 1, showB: true, from: CUTS[0].from });
  });

  it("vẽ không thành công thì giữ nguyên ảnh chờ", async () => {
    renderer(false);
    instant();
    render(<Page />);
    await flushLoads();
    settle();
    expect(document.querySelector(".intro-stage")).not.toHaveClass("intro-film-on");
  });

  it("đóng thì giải phóng bộ vẽ, khung về muộn không gây vẽ lại", async () => {
    const r = renderer();
    deferred();
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua giới thiệu" }));
    expect(r.dispose).toHaveBeenCalledTimes(1);
    frames = [];
    await arrive("/intro/d/peak/000.webp");
    expect(frames).toHaveLength(0);
    expect(r.draw).not.toHaveBeenCalled();
  });

  it("xem lại thì tải lại và bắt đầu từ khung đầu cảnh núi", async () => {
    const r = renderer();
    instant();
    render(<Page />);
    await flushLoads();
    scrollTo(screen.getByRole("dialog"), 0.5);
    settle();
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua giới thiệu" }));
    const before = io.load.mock.calls.length;
    act(() => {
      window.dispatchEvent(new Event(INTRO_EVENT));
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(io.load.mock.calls[before][0]).toBe("/intro/d/peak/000.webp");
    await flushLoads();
    settle();
    expect(src(lastShot(r).a.f0)).toBe("/intro/d/peak/000.webp");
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
