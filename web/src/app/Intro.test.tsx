import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";

const nav = vi.hoisted(() => ({ path: "/", search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => {
  const router = { replace: (...args: unknown[]) => nav.replace(...args) };
  return {
    usePathname: () => nav.path,
    useSearchParams: () => new URLSearchParams(nav.search),
    useRouter: () => router,
  };
});

import Intro from "./Intro";
import { duration } from "./journeyMotion";

const VIEWED = "smartguard.intro.v1";
const HEIGHT = 1000;
const FILM = 1024 / 24;
const LAST = 1023 / 24;
const FILM_UNITS = duration - 0.32;

let reduced = false;
let reducedListeners: (() => void)[] = [];
let portrait = false;
let portraitListeners: (() => void)[] = [];
let downloads: { url: string; signal: AbortSignal; finish: (ok?: boolean) => Promise<void>; fail: () => Promise<void> }[] = [];
let frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
let now = 0;
let pixel = [120, 110, 100, 255];
let seeking = false;
let playback: { from: number; at: number } | null = null;
let playRefusal = "";
let hiddenTab = false;
const drawn = vi.fn();
const time = new WeakMap<HTMLMediaElement, number>();
const patched: [object, string, PropertyDescriptor | undefined][] = [];

function patch(target: object, key: string, descriptor: PropertyDescriptor) {
  patched.push([target, key, Object.getOwnPropertyDescriptor(target, key)]);
  Object.defineProperty(target, key, { configurable: true, ...descriptor });
}

beforeEach(() => {
  nav.path = "/";
  nav.search = "";
  nav.replace.mockReset();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  reduced = false;
  reducedListeners = [];
  portrait = false;
  portraitListeners = [];
  downloads = [];
  frames = new Map();
  frameId = 0;
  now = 0;
  pixel = [120, 110, 100, 255];
  seeking = false;
  playback = null;
  playRefusal = "";
  hiddenTab = false;

  vi.stubGlobal("matchMedia", (query: string) => {
    const upright = query.includes("aspect-ratio");
    return {
      get matches() { return upright ? portrait : reduced; },
      addEventListener: (_: string, fn: () => void) => (upright ? portraitListeners : reducedListeners).push(fn),
      removeEventListener: (_: string, fn: () => void) => {
        if (upright) portraitListeners = portraitListeners.filter((x) => x !== fn);
        else reducedListeners = reducedListeners.filter((x) => x !== fn);
      },
    };
  });
  vi.stubGlobal("fetch", (url: string, { signal }: { signal: AbortSignal }) => new Promise((resolve, reject) => {
    const settle = (fn: () => void) => act(async () => { fn(); await new Promise((done) => setImmediate(done)); });
    downloads.push({
      url, signal,
      finish: (ok = true) => settle(() => resolve({ ok, status: ok ? 200 : 404, blob: async () => new Blob(["film"]) })),
      fail: () => settle(() => reject(new Error("offline"))),
    });
  }));
  let films = 0;
  patch(URL, "createObjectURL", { writable: true, value: vi.fn(() => `blob:film-${++films}`) });
  patch(URL, "revokeObjectURL", { writable: true, value: vi.fn() });
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { frames.set(++frameId, fn); return frameId; });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("scrollTo", vi.fn());

  patch(HTMLDialogElement.prototype, "showModal", { writable: true, value(this: HTMLDialogElement) { this.open = true; } });
  patch(HTMLDialogElement.prototype, "close", { writable: true, value(this: HTMLDialogElement) { this.open = false; } });
  patch(HTMLElement.prototype, "clientHeight", { get: () => HEIGHT });
  patch(HTMLElement.prototype, "clientWidth", { get: () => 1600 });
  patch(HTMLElement.prototype, "scrollHeight", { get: () => HEIGHT * (duration + 1) });
  patch(HTMLElement.prototype, "scrollBy", { writable: true, value: vi.fn() });
  patch(HTMLMediaElement.prototype, "load", { writable: true, value: vi.fn() });
  patch(HTMLMediaElement.prototype, "duration", { get: () => FILM });
  patch(HTMLMediaElement.prototype, "readyState", { get: () => 4 });
  patch(HTMLMediaElement.prototype, "seeking", { get: () => seeking });
  patch(HTMLMediaElement.prototype, "currentTime", {
    get(this: HTMLMediaElement) {
      return playback ? Math.min(FILM, playback.at + (now - playback.from) / 1000) : time.get(this) ?? 0;
    },
    set(this: HTMLMediaElement, value: number) { time.set(this, value); },
  });
  patch(HTMLMediaElement.prototype, "paused", { get: () => !playback });
  patch(HTMLMediaElement.prototype, "ended", {
    get(this: HTMLMediaElement) { return Boolean(playback) && this.currentTime >= FILM; },
  });
  patch(HTMLMediaElement.prototype, "play", {
    writable: true,
    value: vi.fn(function (this: HTMLMediaElement) {
      if (playRefusal) return Promise.reject(new DOMException("", playRefusal));
      playback = { from: now, at: this.currentTime };
      return Promise.resolve();
    }),
  });
  patch(HTMLMediaElement.prototype, "pause", {
    writable: true,
    value: vi.fn(function (this: HTMLMediaElement) {
      const stoppedAt = this.currentTime;
      playback = null;
      time.set(this, stoppedAt);
    }),
  });
  patch(document, "hidden", { get: () => hiddenTab });
  patch(HTMLVideoElement.prototype, "videoWidth", { get: () => 1280 });
  patch(HTMLVideoElement.prototype, "videoHeight", { get: () => 720 });
  patch(HTMLCanvasElement.prototype, "getContext", {
    writable: true,
    value: () => ({ drawImage: drawn, getImageData: () => ({ data: pixel }) }),
  });
});

afterEach(() => {
  document.body.innerHTML = "";
  while (patched.length) {
    const [target, key, old] = patched.pop()!;
    if (old) Object.defineProperty(target, key, old);
    else delete (target as Record<string, unknown>)[key];
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Page() {
  return (
    <>
      <Intro />
      <header className="tbar">
        <a className="logo" href="/"><span className="logo-orb" /><span className="logo-name">SmartGuard</span></a>
        <nav>Tổng quan</nav>
      </header>
      <main id="main" tabIndex={-1}><div className="ov-capsule">8</div></main>
    </>
  );
}

const dialog = () => screen.queryByRole("dialog", { name: "Giới thiệu SmartGuard" });
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const video = () => find<HTMLVideoElement>(".journey video");
const track = () => find(".journey-scroll");

function run(count: number, step = 16) {
  act(() => {
    for (let i = 0; i < count && frames.size; i++) {
      now += step;
      const pending = Array.from(frames.values());
      frames.clear();
      pending.forEach((fn) => fn(now));
    }
  });
}

function scrollToUnit(unit: number) {
  Object.defineProperty(track(), "scrollTop", { configurable: true, writable: true, value: unit * HEIGHT });
  fireEvent.scroll(track());
}

const unitAt = (seconds: number) => (seconds / LAST) * FILM_UNITS;

function settleAt(seconds: number) {
  scrollToUnit(2);
  scrollToUnit(unitAt(seconds));
  run(3000);
}

function openFilm() {
  const view = render(<Page />);
  fireEvent.loadedData(video());
  return view;
}

const visibleTitles = () =>
  Array.from(document.querySelectorAll<HTMLElement>(".day-title")).filter((el) => Number(el.style.opacity) > 0.1);

describe("khi nào đoạn giới thiệu mở", () => {
  it("lần đầu vào trang chủ thì mở", () => {
    render(<Page />);
    expect(dialog()).toHaveAttribute("open");
  });

  it("đã xem rồi thì không mở lại", () => {
    localStorage.setItem(VIEWED, "1");
    render(<Page />);
    expect(dialog()).toBeNull();
  });

  it("link Giới thiệu mở lại được dù đã xem", () => {
    localStorage.setItem(VIEWED, "1");
    nav.search = "intro=1";
    render(<Page />);
    expect(dialog()).not.toBeNull();
  });

  it("chỉ intro=1 mới mở lại", () => {
    localStorage.setItem(VIEWED, "1");
    nav.search = "intro=0";
    render(<Page />);
    expect(dialog()).toBeNull();
  });

  it("trang khác trang chủ thì không mở", () => {
    nav.path = "/verify";
    nav.search = "intro=1";
    render(<Page />);
    expect(dialog()).toBeNull();
  });

  it.each(["/?q=0987654321", "/#ban-do"])("vào bằng link có đích riêng %s thì không chắn", (url) => {
    window.history.replaceState(null, "", url);
    render(<Page />);
    expect(dialog()).toBeNull();
  });

  it("trình duyệt chặn bộ nhớ thì chỉ mở khi người dùng chủ động xem lại", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("chặn"); });
    const first = render(<Page />);
    expect(dialog()).toBeNull();
    first.unmount();
    nav.search = "intro=1";
    render(<Page />);
    expect(dialog()).not.toBeNull();
  });

  it("chuyển sang trang khác thì tự đóng, không tính là đã xem và không giành focus", () => {
    const view = render(<Page />);
    nav.path = "/verify";
    view.rerender(<Page />);
    expect(dialog()).toBeNull();
    expect(localStorage.getItem(VIEWED)).toBeNull();
    expect(find("#main")).not.toHaveFocus();
  });
});

describe("đóng đoạn giới thiệu", () => {
  it("bấm Bỏ qua thì đóng, nhớ đã xem và đưa focus về nội dung chính", async () => {
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    expect(dialog()).toBeNull();
    expect(localStorage.getItem(VIEWED)).toBe("1");
    expect(find("#main")).toHaveFocus();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("phím Esc đóng giống hệt nút Bỏ qua", () => {
    render(<Page />);
    const cancel = new Event("cancel", { cancelable: true });
    act(() => { dialog()!.dispatchEvent(cancel); });
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog()).toBeNull();
    expect(localStorage.getItem(VIEWED)).toBe("1");
    expect(find("#main")).toHaveFocus();
  });

  it("chỉ giành focus lúc hộp thoại đã đóng, vì trước đó trang phía sau bị khóa", async () => {
    render(<Page />);
    const modal = dialog() as HTMLDialogElement;
    let openAtFocus: boolean | null = null;
    find("#main").addEventListener("focus", () => { openAtFocus = modal.open; });
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    expect(openAtFocus).toBe(false);
  });

  it("xem lại xong thì bỏ intro=1 khỏi địa chỉ", async () => {
    nav.search = "intro=1";
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    expect(nav.replace).toHaveBeenCalledWith("/", { scroll: false });
  });

  it("không lưu được trạng thái thì vẫn đóng", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("đầy"); });
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    expect(dialog()).toBeNull();
  });
});

describe("bàn phím và trợ năng", () => {
  it.each([
    ["ArrowDown", 0.3], ["ArrowRight", 0.3], ["ArrowUp", -0.3], ["ArrowLeft", -0.3],
    ["PageDown", 1], ["PageUp", -1],
  ])("phím %s cuộn %s màn hình", (key, amount) => {
    render(<Page />);
    expect(fireEvent.keyDown(dialog()!, { key })).toBe(false);
    expect(track().scrollBy).toHaveBeenCalledWith({ top: amount * HEIGHT, behavior: "smooth" });
  });

  it.each([["End", 1], ["Home", -1]])("phím %s đi hết đoạn giới thiệu", (key, direction) => {
    render(<Page />);
    fireEvent.keyDown(dialog()!, { key });
    const { top } = vi.mocked(track().scrollBy).mock.calls[0][0] as ScrollToOptions;
    expect(top! * direction).toBeGreaterThanOrEqual(duration * HEIGHT);
  });

  it("phím khác giữ nguyên hành vi mặc định", () => {
    render(<Page />);
    expect(fireEvent.keyDown(dialog()!, { key: "Tab" })).toBe(true);
    expect(track().scrollBy).not.toHaveBeenCalled();
  });

  it("máy bật giảm chuyển động thì nhảy thẳng, không cuộn mượt", async () => {
    reduced = true;
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Cuộn để khám phá" }));
    expect(track().scrollBy).toHaveBeenCalledWith({ top: HEIGHT, behavior: "instant" });
  });

  it("không có lỗi axe", async () => {
    render(<Page />);
    const result = await axe.run(dialog()!, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});

describe("video chạy theo vị trí cuộn", () => {
  it("chưa có khung hình đầu thì giữ ảnh tĩnh", () => {
    render(<Page />);
    expect(find(".journey-flight").hidden).toBe(true);
    expect(find(".j-peak.journey-scene").style.visibility).toBe("visible");
    expect(dialog()).not.toHaveClass("is-day-film");
  });

  it("có khung hình đầu thì chuyển sang video", () => {
    openFilm();
    expect(find(".journey-flight").hidden).toBe(false);
    expect(find(".journey canvas").hidden).toBe(false);
    expect(dialog()).toHaveClass("is-day-film");
  });

  it("khung đầu còn đen thì chờ, không nháy màn hình đen", () => {
    pixel = [0, 0, 0, 255];
    openFilm();
    expect(dialog()).not.toHaveClass("is-day-film");
    expect(video().currentTime).toBeCloseTo(1 / 48);
    pixel = [90, 80, 70, 255];
    fireEvent(video(), new Event("seeked"));
    expect(dialog()).toHaveClass("is-day-film");
  });

  it.each([5, 17.5, 30, 41])("dừng ở giây %s thì video đứng đúng khung đó", (seconds) => {
    openFilm();
    settleAt(seconds);
    expect(Math.abs(video().currentTime - seconds)).toBeLessThan(1.5 / 24);
    expect((video().currentTime * 24) % 1).toBeCloseTo(0.5);
  });

  it("video còn đang tua thì chưa vẽ khung dở dang", () => {
    seeking = true;
    openFilm();
    expect(dialog()).not.toHaveClass("is-day-film");
    seeking = false;
    fireEvent(video(), new Event("seeked"));
    expect(dialog()).toHaveClass("is-day-film");
  });

  it("tới cuối phim thì đứng ở khung cuối, không vượt quá độ dài", () => {
    openFilm();
    scrollToUnit(FILM_UNITS - 0.001);
    run(3000);
    expect(Math.floor(video().currentTime * 24)).toBe(1023);
  });

  it("cuộn ngược thì video lùi lại", () => {
    openFilm();
    settleAt(30);
    settleAt(10);
    expect(Math.abs(video().currentTime - 10)).toBeLessThan(1.5 / 24);
  });

  it("đang tua thì không dồn lệnh, tua xong mới nhảy tới vị trí mới nhất", () => {
    openFilm();
    const before = video().currentTime;
    seeking = true;
    settleAt(20);
    expect(video().currentTime).toBe(before);
    seeking = false;
    fireEvent(video(), new Event("seeked"));
    expect(Math.abs(video().currentTime - 20)).toBeLessThan(1.5 / 24);
  });

  it("vuốt một phát xuống cuối thì hình vẫn trôi, không nhảy cóc", () => {
    openFilm();
    scrollToUnit(duration);
    let last = 0;
    let widest = 0;
    for (let i = 0; i < 300; i++) {
      run(1);
      widest = Math.max(widest, video().currentTime - last);
      last = video().currentTime;
    }
    expect(last).toBeGreaterThan(5);
    expect(widest).toBeLessThan(0.25);
  });

  it("video lỗi thì quay về ảnh tĩnh và vẫn xem được tới hết", () => {
    openFilm();
    fireEvent.error(video());
    expect(dialog()).not.toHaveClass("is-day-film");
    expect(find(".journey-flight").hidden).toBe(true);
    scrollToUnit(duration);
    run(3000);
    expect(dialog()).toBeNull();
    expect(localStorage.getItem(VIEWED)).toBe("1");
  });

  it("máy bật giảm chuyển động thì không tải video", () => {
    reduced = true;
    render(<Page />);
    expect(video()).not.toHaveAttribute("src");
    scrollToUnit(4.3);
    run(1);
    expect(find(".j-river.journey-scene").style.transform).toBe("none");
  });

  it("bật giảm chuyển động giữa chừng thì bỏ video ngay", () => {
    openFilm();
    expect(video()).toHaveAttribute("src");
    reduced = true;
    act(() => reducedListeners.forEach((fn) => fn()));
    expect(video()).not.toHaveAttribute("src");
    expect(dialog()).not.toHaveClass("is-day-film");
  });
});

describe("tự chạy sau cú cuộn đầu tiên", () => {
  const range = duration * HEIGHT;
  const topOf = (seconds: number) => unitAt(seconds) * HEIGHT;
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  const button = (name: string) => screen.queryByRole("button", { name });
  const finger = (type: string, count: number) =>
    fireEvent(track(), Object.assign(new Event(type, { bubbles: true }), { touches: Array(count).fill({}) }));

  beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }); });
  afterEach(() => { vi.useRealTimers(); });

  function nudge(pixels = 60) {
    scrollToUnit(pixels / HEIGHT);
    run(1);
    run(1);
    wait(200);
  }

  function play(seconds: number) {
    run(Math.round(seconds * 1000 / 16));
    if (!playback) fireEvent(video() ?? track(), new Event("seeked"));
  }

  function drag(seconds: number) {
    track().scrollTop = topOf(seconds);
    fireEvent.scroll(track());
  }

  it("chưa cuộn thì đứng yên ở khung đầu, để bao lâu cũng vậy", () => {
    openFilm();
    wait(20000);
    play(20);
    expect(playback).toBeNull();
    expect(video().currentTime).toBeLessThan(1 / 24);
    expect(visibleTitles().map((el) => el.className)).toEqual(["day-title day-start"]);
    expect(button("Tạm dừng")).toBeNull();
  });

  it("cuộn một cái thì video chạy ngay, đúng tốc độ gốc", () => {
    openFilm();
    scrollToUnit(0.06);
    run(2);
    expect(playback).not.toBeNull();
    play(10);
    expect(video().currentTime).toBeGreaterThan(9.8);
    expect(video().currentTime).toBeLessThan(10.3);
    expect(button("Tạm dừng")).toBeInTheDocument();
  });

  it("bàn di còn trôi sau cú cuộn đầu thì video vẫn chạy, không bị khựng 2 giây", () => {
    openFilm();
    for (let i = 1; i <= 60; i++) {
      scrollToUnit(0.9 * (1 - Math.exp(-i / 20)));
      run(1);
      wait(16);
    }
    expect(playback).not.toBeNull();
    expect(video().currentTime).toBeGreaterThan(0.8);
    expect(video().currentTime).toBeLessThan(1.1);
  });

  it("cú cuộn đầu mà kéo thật xa thì đi theo tay", () => {
    openFilm();
    scrollToUnit(0.3);
    run(1);
    scrollToUnit(unitAt(20));
    expect(playback).toBeNull();
    play(10);
    expect(Math.abs(video().currentTime - 20)).toBeLessThan(1.5 / 24);
  });

  it("đang chạy thì vị trí cuộn đi theo video và không tự coi là người dùng cuộn", () => {
    openFilm();
    nudge();
    play(8);
    fireEvent.scroll(track());
    expect(playback).not.toBeNull();
    expect(Math.abs(track().scrollTop - topOf(video().currentTime))).toBeLessThan(HEIGHT * 0.02);
  });

  it.each([["tới", 14], ["lui", 4]])("đang chạy mà cuộn %s thì video đi theo tay, không tự chạy khi chưa đủ 2 giây", (_, place) => {
    openFilm();
    nudge();
    play(9);
    drag(place);
    expect(playback).toBeNull();
    play(6);
    expect(Math.abs(video().currentTime - place)).toBeLessThan(1.5 / 24);
    wait(1900);
    play(1);
    expect(playback).toBeNull();
  });

  it.each([
    ["lăn chuột", () => fireEvent.wheel(track(), { deltaY: 3 })],
    ["bấm phím mũi tên", () => fireEvent.keyDown(dialog()!, { key: "ArrowDown" })],
  ])("đang chạy mà %s thì nhường tay ngay, không đợi trang cuộn xong", (_, reach) => {
    openFilm();
    nudge();
    play(9);
    reach();
    expect(playback).toBeNull();
    play(1);
    wait(2000);
    play(1);
    expect(playback).not.toBeNull();
  });

  it("lăn ngang hoặc cú cuộn đầu còn dư đà thì không ngắt video", () => {
    openFilm();
    scrollToUnit(0.06);
    run(2);
    fireEvent.wheel(track(), { deltaY: 40 });
    expect(playback).not.toBeNull();
    wait(200);
    play(1);
    fireEvent.wheel(track(), { deltaX: 50, deltaY: 0 });
    expect(playback).not.toBeNull();
  });

  it("bỏ tay ra 2 giây thì chạy tiếp từ chỗ đang đứng", () => {
    openFilm();
    nudge();
    play(9);
    drag(20);
    play(6);
    wait(2000);
    play(5);
    expect(playback).not.toBeNull();
    expect(video().currentTime).toBeGreaterThan(24.7);
    expect(video().currentTime).toBeLessThan(25.3);
  });

  it("cuộn thêm trong lúc chờ thì tính lại 2 giây từ đầu", () => {
    openFilm();
    nudge();
    play(9);
    drag(20);
    play(6);
    wait(1500);
    drag(21);
    play(3);
    wait(1500);
    play(1);
    expect(playback).toBeNull();
    wait(600);
    play(1);
    expect(playback).not.toBeNull();
  });

  it("ngón tay còn đặt trên màn hình thì chưa chạy tiếp, nhấc lên 2 giây mới chạy", () => {
    openFilm();
    nudge();
    play(9);
    finger("touchstart", 1);
    expect(playback).toBeNull();
    drag(12);
    play(4);
    wait(10000);
    play(1);
    expect(playback).toBeNull();
    finger("touchend", 0);
    wait(1900);
    play(1);
    expect(playback).toBeNull();
    wait(200);
    play(1);
    expect(playback).not.toBeNull();
  });

  it("bấm Tạm dừng thì đứng hẳn, vẫn cuộn được; bấm Chạy tiếp mới chạy", () => {
    openFilm();
    nudge();
    play(9);
    fireEvent.click(button("Tạm dừng")!);
    expect(playback).toBeNull();
    drag(15);
    play(6);
    wait(30000);
    play(3);
    expect(playback).toBeNull();
    expect(Math.abs(video().currentTime - 15)).toBeLessThan(1.5 / 24);
    fireEvent.click(button("Chạy tiếp")!);
    play(4);
    expect(video().currentTime).toBeGreaterThan(18.7);
    expect(button("Tạm dừng")).toBeInTheDocument();
  });

  it("để tự chạy tới hết thì tự đóng và nhớ đã xem", () => {
    openFilm();
    nudge();
    play(FILM - 1);
    expect(dialog()).toBeInTheDocument();
    run(250);
    expect(dialog()).toBeNull();
    expect(localStorage.getItem(VIEWED)).toBe("1");
  });

  it("máy chặn tự phát thì tua từng khung, vẫn chạy hết", async () => {
    playRefusal = "NotAllowedError";
    openFilm();
    nudge();
    await act(async () => { await Promise.resolve(); });
    play(10);
    expect(video().currentTime).toBeGreaterThan(9.5);
    expect(video().currentTime).toBeLessThan(10.3);
    run(2300);
    expect(dialog()).toBeNull();
  });

  it("lượt phát bị trình duyệt ngắt giữa chừng thì thử phát lại", async () => {
    playRefusal = "AbortError";
    openFilm();
    nudge();
    await act(async () => { await Promise.resolve(); });
    playRefusal = "";
    play(3);
    expect(playback).not.toBeNull();
    expect(video().currentTime).toBeGreaterThan(2.5);
  });

  it("chuyển sang tab khác thì ngừng, quay lại thì chạy tiếp từ chỗ cũ", () => {
    openFilm();
    nudge();
    play(9);
    hiddenTab = true;
    fireEvent(document, new Event("visibilitychange"));
    expect(playback).toBeNull();
    const stopped = video().currentTime;
    now += 60000;
    hiddenTab = false;
    fireEvent(document, new Event("visibilitychange"));
    play(2);
    expect(playback).not.toBeNull();
    expect(video().currentTime).toBeLessThan(stopped + 2.2);
  });

  it("đang chạy mà phim tải xong thì không giật, tới khi người dùng cuộn mới đổi bản", async () => {
    openFilm();
    nudge();
    play(3);
    await downloads[0].finish();
    expect(video()).toHaveAttribute("src", "/videos/intro-wide.mp4?stream");
    expect(playback).not.toBeNull();
    drag(8);
    expect(video()).toHaveAttribute("src", "blob:film-1");
  });

  it("đang chạy mà mạng nghẽn thì chuyển sang bản đã tải và chạy tiếp", async () => {
    openFilm();
    nudge();
    play(3);
    await downloads[0].finish();
    fireEvent(video(), new Event("waiting"));
    expect(video()).toHaveAttribute("src", "blob:film-1");
    playback = null;
    time.set(video(), 0);
    fireEvent.loadedData(video());
    fireEvent(video(), new Event("seeked"));
    play(2);
    expect(playback).not.toBeNull();
    expect(video().currentTime).toBeGreaterThan(4.5);
  });

  it("đổi cỡ cửa sổ lúc đang chạy thì vẫn chạy", () => {
    openFilm();
    nudge();
    play(5);
    track().scrollTop = topOf(5) * 0.7;
    fireEvent(window, new Event("resize"));
    fireEvent.scroll(track());
    expect(playback).not.toBeNull();
  });

  it("giảm chuyển động thì không tự chạy và không có nút Tạm dừng", () => {
    reduced = true;
    render(<Page />);
    scrollToUnit(1);
    run(10);
    wait(10000);
    run(100);
    expect(video().play).not.toHaveBeenCalled();
    expect(button("Tạm dừng")).toBeNull();
    expect(dialog()).toBeInTheDocument();
  });

  it("video hỏng giữa chừng thì về ảnh tĩnh, bỏ nút và vẫn cuộn được", () => {
    openFilm();
    nudge();
    play(5);
    fireEvent.error(video());
    expect(dialog()).not.toHaveClass("is-day-film");
    expect(button("Tạm dừng")).toBeNull();
    scrollToUnit(range / HEIGHT);
    run(3000);
    expect(dialog()).toBeNull();
  });

  it("cuộn lúc phim chưa sẵn sàng thì phim tới là tự chạy tiếp", () => {
    render(<Page />);
    scrollToUnit(0.5);
    run(200);
    wait(2500);
    expect(playback).toBeNull();
    fireEvent.loadedData(video());
    run(200);
    wait(400);
    play(1);
    expect(playback).not.toBeNull();
  });

  it("đóng giữa lúc đang chạy thì không để lại hẹn giờ nào", () => {
    openFilm();
    nudge();
    play(3);
    drag(8);
    play(5);
    fireEvent.click(button("Bỏ qua")!);
    expect(dialog()).toBeNull();
    const before = now;
    wait(60000);
    run(10);
    expect(now).toBe(before);
    expect(vi.getTimerCount()).toBe(0);
    expect(playback).toBeNull();
  });
});

describe("tải video nhẹ và không đứng hình", () => {
  const connection = (value: object) => patch(navigator, "connection", { value });
  const seeked = () => fireEvent(video(), new Event("seeked"));

  afterEach(() => { vi.useRealTimers(); });

  function stallAt(seconds: number) {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    openFilm();
    scrollToUnit(unitAt(seconds));
    run(1);
    run(1);
    seeking = true;
    run(3000);
    act(() => { vi.advanceTimersByTime(1000); });
    run(3000);
  }

  it("màn ngang dùng bản đầy đủ, màn dọc dùng bản cắt giữa nhẹ hơn", () => {
    render(<Page />).unmount();
    portrait = true;
    render(<Page />);
    expect(downloads.map((d) => d.url)).toEqual(["/videos/intro-wide.mp4", "/videos/intro-tall.mp4"]);
    expect(video()).toHaveAttribute("src", "/videos/intro-tall.mp4?stream");
  });

  it.each([{ saveData: true }, { effectiveType: "2g" }, { effectiveType: "slow-2g" }])("%o thì chỉ dùng ảnh tĩnh", (value) => {
    connection(value);
    render(<Page />);
    expect(video()).not.toHaveAttribute("src");
    expect(downloads).toHaveLength(0);
    expect(find(".journey-flight").hidden).toBe(true);
  });

  it("mạng bình thường thì vẫn tải video", () => {
    connection({ saveData: false, effectiveType: "4g" });
    render(<Page />);
    expect(downloads).toHaveLength(1);
  });

  it("tải xong cả phim thì chuyển sang bản trong máy, đứng đúng khung và không nháy về đầu", async () => {
    openFilm();
    settleAt(20);
    await downloads[0].finish();
    expect(video()).toHaveAttribute("src", "blob:film-1");
    expect(dialog()).toHaveClass("is-day-film");
    video().currentTime = 0;
    drawn.mockClear();
    fireEvent.loadedData(video());
    expect(Math.abs(video().currentTime - 20)).toBeLessThan(1.5 / 24);
    expect(drawn).not.toHaveBeenCalled();
    seeked();
    expect(drawn).toHaveBeenCalledTimes(1);
    expect(dialog()).toHaveClass("is-day-film");
  });

  it("cuộn vượt phần đã tải thì hiện ảnh tĩnh, tải xong thì về lại phim", async () => {
    stallAt(20);
    expect(dialog()).not.toHaveClass("is-day-film");
    expect(find(".journey-flight").hidden).toBe(true);
    seeking = false;
    seeked();
    expect(dialog()).not.toHaveClass("is-day-film");
    await downloads[0].finish();
    video().currentTime = 0;
    fireEvent.loadedData(video());
    seeked();
    expect(dialog()).toHaveClass("is-day-film");
    expect(Math.abs(video().currentTime - 20)).toBeLessThan(1.5 / 24);
  });

  it("tua xong kịp thì không đổi sang ảnh tĩnh", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    openFilm();
    settleAt(20);
    seeked();
    seeking = true;
    act(() => { vi.advanceTimersByTime(5000); });
    expect(dialog()).toHaveClass("is-day-film");
  });

  it.each(["đứt mạng", "máy chủ báo lỗi"])("%s giữa lúc chờ thì dùng tiếp video đang phát", async (kind) => {
    stallAt(20);
    await (kind === "đứt mạng" ? downloads[0].fail() : downloads[0].finish(false));
    expect(video()).toHaveAttribute("src", "/videos/intro-wide.mp4?stream");
    expect(dialog()).not.toHaveClass("is-day-film");
    seeking = false;
    seeked();
    expect(dialog()).toHaveClass("is-day-film");
  });

  it("xoay máy thì đổi bản video, hủy lượt tải cũ, không rơi về ảnh tĩnh", async () => {
    openFilm();
    portrait = true;
    act(() => portraitListeners.forEach((fn) => fn()));
    expect(downloads[0].signal.aborted).toBe(true);
    expect(video()).toHaveAttribute("src", "/videos/intro-tall.mp4?stream");
    expect(dialog()).toHaveClass("is-day-film");
    await downloads[0].finish();
    expect(video()).toHaveAttribute("src", "/videos/intro-tall.mp4?stream");
  });

  it("xoay máy lúc mạng chậm thì hiện ảnh tĩnh trong lúc chờ", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    openFilm();
    portrait = true;
    act(() => portraitListeners.forEach((fn) => fn()));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(dialog()).not.toHaveClass("is-day-film");
  });

  it("tua đã xong mà lượt tải nền hỏng thì về lại phim ngay", async () => {
    stallAt(20);
    seeking = false;
    seeked();
    expect(dialog()).not.toHaveClass("is-day-film");
    await downloads[0].fail();
    expect(dialog()).toHaveClass("is-day-film");
  });

  it("video phát và lượt tải nền dùng hai địa chỉ khác nhau để không chờ nhau", () => {
    render(<Page />);
    expect(video().getAttribute("src")).not.toBe(downloads[0].url);
  });

  it("đóng giữa chừng thì ngừng tải; đóng sau khi tải xong thì trả bộ nhớ", async () => {
    const first = render(<Page />);
    first.unmount();
    expect(downloads[0].signal.aborted).toBe(true);
    await downloads[0].finish();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    const second = render(<Page />);
    await downloads[1].finish();
    second.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:film-1");
  });
});

describe("chữ trên phim", () => {
  it.each([
    [3, "Bình yên bắt đầu từ sự tỉnh táo."], [9, "Nhìn rõ điều ẩn sau."],
    [13, "Kết nối để bảo vệ nhau."], [17.5, "Khi nguy hiểm đến gần."],
    [21.5, "Dừng lại một nhịp."], [27, "Kiểm tra trước khi chuyển tiền."],
    [33.5, "Một lời cảnh báo,"],
  ])("giây %s hiện câu '%s'", (seconds, text) => {
    openFilm();
    settleAt(seconds);
    const shown = visibleTitles();
    expect(shown).toHaveLength(1);
    expect(shown[0]).toHaveTextContent(text);
    expect(Number(shown[0].style.opacity)).toBeCloseTo(1);
  });

  it("không bao giờ có hai câu chồng lên nhau", () => {
    openFilm();
    scrollToUnit(unitAt(39));
    const seen = new Set<string>();
    for (let i = 0; i < 3000 && frames.size; i++) {
      run(1);
      const shown = visibleTitles();
      expect(shown.length).toBeLessThanOrEqual(1);
      if (shown[0]) seen.add(shown[0].className);
    }
    expect(seen.size).toBe(7);
  });

  it("đoạn giọt nước rơi để trống chữ, rồi hiện tên và khẩu hiệu", () => {
    openFilm();
    settleAt(37.5);
    expect(visibleTitles()).toHaveLength(0);
    expect(Number(find(".day-brand").style.opacity)).toBe(0);
    settleAt(41.2);
    expect(Number(find(".day-brand").style.opacity)).toBe(1);
    expect(Number(find(".day-tagline").style.opacity)).toBe(1);
  });
});

describe("lóe sáng mở ra giao diện", () => {
  function reachFlare() {
    openFilm();
    scrollToUnit(FILM_UNITS);
    for (let i = 0; i < 3000 && !find(".ov-capsule").style.getPropertyValue("--arrival"); i++) run(1);
    run(30);
  }

  it("dừng tay ở khung cuối thì đoạn mở vẫn tự chạy hết rồi đóng", () => {
    openFilm();
    scrollToUnit(FILM_UNITS);
    run(3000);
    expect(dialog()).toBeNull();
    expect(localStorage.getItem(VIEWED)).toBe("1");
    expect(find("#main")).toHaveFocus();
  });

  it("nút bấm hiện dần, logo thật ẩn trong lúc chữ bay lên", () => {
    reachFlare();
    const arrival = Number(find(".ov-capsule").style.getPropertyValue("--arrival"));
    expect(arrival).toBeGreaterThan(0);
    expect(arrival).toBeLessThan(1);
    expect(find(".logo-name").style.visibility).toBe("hidden");
  });

  it("đóng rồi thì trả giao diện về nguyên trạng", () => {
    reachFlare();
    run(3000);
    expect(dialog()).toBeNull();
    expect(find(".logo-name").style.visibility).toBe("");
    document.querySelectorAll<HTMLElement>(".tbar *, #main *").forEach((el) => {
      expect(el.style.getPropertyValue("--arrival")).toBe("");
    });
  });

  it("cuộn ngược lên giữa lúc lóe sáng thì quay lại phim", () => {
    reachFlare();
    settleAt(38);
    expect(dialog()).toHaveClass("is-day-film");
    expect(find(".logo-name").style.visibility).toBe("");
    expect(find(".ov-capsule").style.getPropertyValue("--arrival")).toBe("");
    expect(Math.abs(video().currentTime - 38)).toBeLessThan(1.5 / 24);
  });

  it("đóng thì nhả video và ngừng nghe sự kiện", async () => {
    openFilm();
    const node = video();
    scrollToUnit(3);
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    expect(node).not.toHaveAttribute("src");
    expect(frames.size).toBe(0);
    expect(reducedListeners).toHaveLength(0);
    expect(portraitListeners).toHaveLength(0);
  });
});

describe("tài nguyên", () => {
  const read = (file: string) => readFileSync(join(process.cwd(), "src/app", file), "utf8");
  const used = Array.from((read("intro.css") + read("journeyMotion.ts")).matchAll(/\/(?:images|videos)\/[\w.-]+/g), (m) => m[0]);

  it("mọi ảnh và video được nhắc tới đều có trong public", () => {
    expect(used.length).toBeGreaterThan(7);
    expect(used.filter((file) => !existsSync(join(process.cwd(), "public", file)))).toEqual([]);
  });

  it("hai video cộng lại không quá 22 MB", () => {
    const sizes = used.filter((file) => file.endsWith(".mp4")).map((file) => statSync(join(process.cwd(), "public", file)).size);
    expect(sizes).toHaveLength(2);
    expect(sizes[0] + sizes[1]).toBeLessThan(22e6);
  });

  it("không để lại file giới thiệu thừa trong public", () => {
    const files = ["images", "videos"].flatMap((dir) =>
      readdirSync(join(process.cwd(), "public", dir)).filter((f) => f.startsWith("intro-")).map((f) => `/${dir}/${f}`));
    expect(files.filter((file) => !used.includes(file))).toEqual([]);
  });
});
