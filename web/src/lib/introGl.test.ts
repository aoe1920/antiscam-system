import { describe, expect, it, vi } from "vitest";
import { cover, createIntroRenderer, lru, size, type GlCut, type Layer, type Pic, type Shot } from "./introGl";

const pic = (w: number, h: number, extra: Record<string, unknown> = {}) => ({ width: w, height: h, ...extra }) as unknown as Pic;

function layer(key: string, extra: Partial<Layer> = {}, img = pic(1280, 720)): Layer {
  return { f0: { key: `${key}a`, img }, f1: { key: `${key}b`, img }, mix: 0, scale: 1, x: 0, y: 0, ...extra };
}

const CUT: GlCut = {
  kind: 1,
  cover: 0.5,
  fog: 0,
  showB: false,
  zoomA: 1.1,
  zoomB: 1,
  light: [1, 0.9, 0.8],
  shade: [0.5, 0.4, 0.4],
  from: [0, -1],
  dir: [0, 1],
  soft: 0.07,
};

function canvas(ctx: Record<string, unknown>) {
  return {
    clientWidth: 640,
    clientHeight: 360,
    width: 0,
    height: 0,
    getContext: vi.fn((kind: string) => ctx[kind] ?? null),
  } as unknown as HTMLCanvasElement & { getContext: ReturnType<typeof vi.fn> };
}

function ctx2d() {
  const log: [string, number, number, number, number, number][] = [];
  const c: { globalAlpha: number; drawImage: ReturnType<typeof vi.fn> } = { globalAlpha: 1, drawImage: vi.fn() };
  c.drawImage.mockImplementation((_: unknown, x: number, y: number, w: number, h: number) => log.push(["draw", c.globalAlpha, x, y, w, h]));
  return { c, log };
}

function fakeGl({ failCompile = false, badImg = null as unknown } = {}) {
  const calls: Record<string, unknown[][]> = {};
  const rec =
    (name: string) =>
    (...args: unknown[]) => {
      (calls[name] ||= []).push(args);
    };
  let id = 0;
  const lose = vi.fn();
  const special: Record<string, unknown> = {
    createShader: () => ({ id: ++id }),
    createProgram: () => ({}),
    createBuffer: () => ({}),
    createTexture: () => ({ tex: ++id }),
    getShaderParameter: () => !failCompile,
    getProgramParameter: () => true,
    getAttribLocation: () => 0,
    getUniformLocation: (_: unknown, name: string) => name,
    getExtension: () => ({ loseContext: lose }),
    texImage2D: (...a: unknown[]) => {
      rec("texImage2D")(...a);
      if (a[5] === badImg) throw new Error("tainted");
    },
  };
  const gl = new Proxy(
    {},
    {
      get(_, k: string) {
        if (k in special) return special[k];
        if (/^[A-Z0-9_]+$/.test(k)) return k;
        return rec(k);
      },
    },
  );
  const count = (name: string) => calls[name]?.length ?? 0;
  const uniform = (name: string) => calls.uniform1i?.filter((a) => a[0] === name).map((a) => a[1]) ?? [];
  return { gl, calls, count, uniform, lose };
}

describe("bộ nhớ đệm khung hình trên GPU", () => {
  it("giữ đúng số khung tối đa và bỏ khung lâu không dùng nhất", () => {
    const dropped: string[] = [];
    const c = lru<string>(2, (v) => dropped.push(v));
    c.set("a", "A");
    c.set("b", "B");
    expect(c.get("a")).toBe("A");
    c.set("c", "C");
    expect(dropped).toEqual(["B"]);
    expect(c.keys()).toEqual(["a", "c"]);
    expect(c.get("b")).toBeUndefined();
  });

  it("ghi đè một khoá thì giải phóng giá trị cũ, xoá hết thì giải phóng tất cả", () => {
    const dropped: string[] = [];
    const c = lru<string>(3, (v) => dropped.push(v));
    c.set("a", "A1");
    c.set("b", "B");
    c.set("a", "A2");
    expect(dropped).toEqual(["A1"]);
    expect(c.keys()).toEqual(["b", "a"]);
    c.clear();
    expect(dropped).toEqual(["A1", "B", "A2"]);
    expect(c.keys()).toEqual([]);
  });
});

describe("đặt khung hình phủ kín màn hình", () => {
  it("ảnh ngang trên màn dọc thì phủ kín chiều cao và canh giữa", () => {
    const r = cover(390, 844, 1280, 720, 1, 0, 0);
    expect(r.h).toBeCloseTo(844);
    expect(r.w).toBeCloseTo(1500.44, 1);
    expect(r.x).toBeCloseTo((390 - r.w) / 2);
    expect(r.y).toBeCloseTo(0);
  });

  it("phóng to quanh tâm và dịch theo phần trăm khung hình như máy quay", () => {
    const r = cover(1000, 500, 1000, 500, 1.2, 0, 0);
    expect(r.w).toBeCloseTo(1200);
    expect(r.h).toBeCloseTo(600);
    expect(r.x).toBeCloseTo(-100);
    expect(r.y).toBeCloseTo(-50);
    const p = cover(1000, 500, 1000, 500, 1.2, 4, -2);
    expect(p.x).toBeCloseTo(-60);
    expect(p.y).toBeCloseTo(-60);
  });

  it("đọc kích thước gốc của ảnh nếu có", () => {
    expect(size(pic(10, 20, { naturalWidth: 1280, naturalHeight: 720 }))).toEqual([1280, 720]);
    expect(size(pic(540, 960))).toEqual([540, 960]);
  });
});

describe("vẽ bằng canvas 2D khi máy không có WebGL", () => {
  it("không lấy được WebGL thì dùng 2D, không có cả hai thì bỏ qua", () => {
    const { c } = ctx2d();
    const cv = canvas({ "2d": c });
    expect(createIntroRenderer(cv)).not.toBeNull();
    expect(cv.getContext).toHaveBeenCalledWith("webgl", expect.anything());
    expect(createIntroRenderer(canvas({}))).toBeNull();
  });

  it("vẽ khung hiện tại rồi phủ khung kế tiếp theo tỉ lệ hoà, khớp kích thước canvas", () => {
    const { c, log } = ctx2d();
    const cv = canvas({ "2d": c });
    const r = createIntroRenderer(cv)!;
    expect(r.draw({ a: layer("p", { mix: 0.25 }), b: null, t: 0, cut: null })).toBe(true);
    expect([cv.width, cv.height]).toEqual([640, 360]);
    expect(log).toEqual([
      ["draw", 1, 0, 0, 640, 360],
      ["draw", 0.25, 0, 0, 640, 360],
    ]);
    expect(c.globalAlpha).toBe(1);
  });

  it("đúng một khung thì không vẽ chồng lần hai", () => {
    const { c, log } = ctx2d();
    const r = createIntroRenderer(canvas({ "2d": c }))!;
    const img = pic(1280, 720);
    r.draw({ a: { f0: { key: "k", img }, f1: { key: "k", img }, mix: 0.6, scale: 1, x: 0, y: 0 }, b: null, t: 0, cut: null });
    expect(log).toHaveLength(1);
  });

  it("trong đoạn chuyển thì cảnh sau hiện dần lên trên cảnh trước", () => {
    const { c, log } = ctx2d();
    const r = createIntroRenderer(canvas({ "2d": c }))!;
    r.draw({ a: layer("a"), b: layer("b"), t: 0.25, cut: CUT });
    expect(log.map((l) => l[1])).toEqual([1, 0.15625]);
    log.length = 0;
    r.draw({ a: layer("a"), b: layer("b"), t: 0.5, cut: null });
    expect(log).toHaveLength(1);
  });

  it("ảnh chưa có kích thước hoặc vẽ lỗi thì báo chưa vẽ được", () => {
    const { c } = ctx2d();
    const r = createIntroRenderer(canvas({ "2d": c }))!;
    expect(r.draw({ a: layer("a", {}, pic(0, 0)), b: null, t: 0, cut: null })).toBe(false);
    c.drawImage.mockImplementationOnce(() => {
      throw new Error("broken");
    });
    expect(r.draw({ a: layer("a"), b: null, t: 0, cut: null })).toBe(false);
  });
});

describe("vẽ bằng WebGL", () => {
  it("mỗi khung chỉ tải lên GPU một lần dù vẽ lại nhiều lần", () => {
    const g = fakeGl();
    const r = createIntroRenderer(canvas({ webgl: g.gl }))!;
    const s: Shot = { a: layer("p"), b: null, t: 0, cut: null };
    expect(r.draw(s)).toBe(true);
    expect(r.draw(s)).toBe(true);
    expect(g.count("texImage2D")).toBe(2);
    expect(g.count("drawArrays")).toBe(2);
  });

  it("vẽ đúng kích thước khung hiển thị của canvas", () => {
    const g = fakeGl();
    const cv = canvas({ webgl: g.gl });
    const r = createIntroRenderer(cv)!;
    r.draw({ a: layer("p"), b: null, t: 0, cut: null });
    expect([cv.width, cv.height]).toEqual([640, 360]);
    expect(g.calls.viewport.at(-1)).toEqual([0, 0, 640, 360]);
    expect(g.calls.uniform2f.find((a) => a[0] === "uRes")).toEqual(["uRes", 640, 360]);
  });

  it("giữ tối đa 16 khung trên GPU, khung cũ được giải phóng", () => {
    const g = fakeGl();
    const r = createIntroRenderer(canvas({ webgl: g.gl }))!;
    for (let i = 0; i < 12; i++) r.draw({ a: layer(`f${i}`), b: null, t: 0, cut: null });
    expect(g.count("texImage2D")).toBe(24);
    expect(g.count("deleteTexture")).toBe(24 - 16);
  });

  it("ngoài đoạn chuyển thì không tải khung cảnh sau và tắt hiệu ứng mây", () => {
    const g = fakeGl();
    const r = createIntroRenderer(canvas({ webgl: g.gl }))!;
    r.draw({ a: layer("a"), b: layer("b"), t: 0.4, cut: null });
    expect(g.count("texImage2D")).toBe(2);
    expect(g.uniform("uKind").at(-1)).toBe(0);
    r.draw({ a: layer("a"), b: layer("b"), t: 0.4, cut: CUT });
    expect(g.count("texImage2D")).toBe(4);
    expect(g.uniform("uKind").at(-1)).toBe(1);
  });

  it("khung cảnh trước không tải được thì báo chưa vẽ, khung cảnh sau lỗi thì vẽ cảnh trước như thường", () => {
    const bad = pic(1280, 720);
    const g = fakeGl({ badImg: bad });
    const r = createIntroRenderer(canvas({ webgl: g.gl }))!;
    expect(r.draw({ a: layer("a", {}, bad), b: null, t: 0, cut: null })).toBe(false);
    expect(g.count("drawArrays")).toBe(0);
    expect(g.count("deleteTexture")).toBe(1);
    expect(r.draw({ a: layer("a"), b: layer("b", {}, bad), t: 0.3, cut: CUT })).toBe(true);
    expect(g.uniform("uKind").at(-1)).toBe(0);
  });

  it("đóng thì giải phóng mọi khung và trả lại ngữ cảnh WebGL", () => {
    const g = fakeGl();
    const r = createIntroRenderer(canvas({ webgl: g.gl }))!;
    r.draw({ a: layer("a"), b: null, t: 0, cut: null });
    r.dispose();
    expect(g.count("deleteTexture")).toBe(2);
    expect(g.lose).toHaveBeenCalledTimes(1);
  });

  it("biên dịch shader thất bại thì không dùng WebGL", () => {
    const g = fakeGl({ failCompile: true });
    expect(createIntroRenderer(canvas({ webgl: g.gl }))).toBeNull();
  });
});
