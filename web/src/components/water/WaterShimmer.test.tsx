import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WaterShimmer from "./WaterShimmer";

function setReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: reduce && q.includes("reduce"),
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function mockCanvas() {
  const ctx = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    filter: "none",
    fillStyle: "",
    globalAlpha: 1,
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  return ctx;
}

describe("WaterShimmer", () => {
  let raf: ReturnType<typeof vi.fn<[FrameRequestCallback], number>>;
  let cancel: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    raf = vi.fn<[FrameRequestCallback], number>(() => 7);
    cancel = vi.fn();
    vi.stubGlobal("requestAnimationFrame", raf);
    vi.stubGlobal("cancelAnimationFrame", cancel);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1000 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 3 });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("canvas phủ cả màn hình, mật độ điểm ảnh tối đa 2 và chạy vòng hoạt họa", () => {
    setReducedMotion(false);
    const ctx = mockCanvas();
    const { getByTestId } = render(<WaterShimmer />);
    const canvas = getByTestId("sea-shimmer") as HTMLCanvasElement;
    expect(canvas).toHaveAttribute("aria-hidden", "true");
    expect(canvas.width).toBe(2000);
    expect(canvas.height).toBe(1600);
    expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    expect(raf).toHaveBeenCalledTimes(1);

    expect(ctx.ellipse).toHaveBeenCalledTimes(42);
    expect(ctx.drawImage).not.toHaveBeenCalled();

    const frame = raf.mock.calls[0][0] as FrameRequestCallback;
    frame(1000);
    frame(1016);
    expect(ctx.drawImage).toHaveBeenCalledTimes(84);
    expect(ctx.ellipse).toHaveBeenCalledTimes(42);
    expect(raf).toHaveBeenCalledTimes(3);
  });

  it("theme tối ẩn ánh nước nên vòng vẫn chạy nhưng không vẽ, đổi lại theme sáng thì vẽ tiếp", () => {
    setReducedMotion(false);
    const ctx = mockCanvas();
    render(<WaterShimmer />);
    const frame = raf.mock.calls[0][0] as FrameRequestCallback;
    document.documentElement.dataset.theme = "dark";
    frame(1000);
    expect(ctx.drawImage).not.toHaveBeenCalled();
    expect(raf).toHaveBeenCalledTimes(2);
    document.documentElement.dataset.theme = "light";
    frame(1016);
    expect(ctx.drawImage).toHaveBeenCalledTimes(42);
    delete document.documentElement.dataset.theme;
  });

  it("ảnh nhòe dựng sẵn cũng theo mật độ điểm ảnh để vệt không vỡ trên màn Retina", () => {
    setReducedMotion(false);
    mockCanvas();
    const sizes: number[][] = [];
    const getCtx = HTMLCanvasElement.prototype.getContext as unknown as ReturnType<typeof vi.fn>;
    const impl = getCtx.getMockImplementation();
    getCtx.mockImplementation(function (this: HTMLCanvasElement, ...args: unknown[]) {
      sizes.push([this.width, this.height]);
      return impl?.apply(this, args);
    });

    vi.spyOn(Math, "random").mockReturnValue(0.5);
    render(<WaterShimmer />);
    const spriteSizes = sizes.slice(1);
    expect(spriteSizes).toHaveLength(42);
    for (const size of spriteSizes) expect(size).toEqual([228, 52]);
  });

  it("giảm chuyển động thì chỉ vẽ một khung tĩnh, không chạy vòng", () => {
    setReducedMotion(true);
    const ctx = mockCanvas();
    render(<WaterShimmer />);
    expect(raf).not.toHaveBeenCalled();
    expect(ctx.drawImage).toHaveBeenCalledTimes(42);
  });

  it("đổi kích thước cửa sổ thì vẽ lại theo kích thước mới", () => {
    setReducedMotion(false);
    mockCanvas();
    const { getByTestId } = render(<WaterShimmer />);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 500 });
    window.dispatchEvent(new Event("resize"));
    expect((getByTestId("sea-shimmer") as HTMLCanvasElement).width).toBe(1000);
  });

  it("gỡ component thì huỷ vòng hoạt họa và bỏ nghe resize", () => {
    setReducedMotion(false);
    mockCanvas();
    const off = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(<WaterShimmer />);
    unmount();
    expect(cancel).toHaveBeenCalledWith(7);
    expect(off).toHaveBeenCalledWith("resize", expect.any(Function));
  });
});
