import { afterEach, describe, expect, it, vi } from "vitest";
import { bracket, createFrameStore, level, loadImage, rank } from "./introFrames";

type Img = { url: string };

function loader() {
  const calls: { url: string; ok: () => void; fail: () => void }[] = [];
  const load = vi.fn(
    (url: string) =>
      new Promise<Img>((resolve, reject) => {
        calls.push({ url, ok: () => resolve({ url }), fail: () => reject(new Error(url)) });
      }),
  );
  return { calls, load };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const url = (c: number, i: number) => `${c}/${i}`;
const parse = (u: string) => u.split("/").map(Number) as [number, number];

async function drain(l: ReturnType<typeof loader>, max = 1000) {
  const order: string[] = [];
  for (let k = 0; k < max; k++) {
    const job = l.calls.find((c) => !order.includes(c.url));
    if (!job) break;
    order.push(job.url);
    job.ok();
    await flush();
  }
  return order;
}

describe("mức ưu tiên của từng khung", () => {
  it("khung đầu, khung cuối và mỗi khung thứ tám là bộ khung thưa tải trước", () => {
    expect([0, 8, 16, 24].map((i) => level(i, 30))).toEqual([0, 1, 1, 1]);
    expect(level(29, 30)).toBe(0);
    expect([4, 12, 2, 6, 1, 7].map((i) => level(i, 30))).toEqual([2, 2, 3, 3, 4, 4]);
  });

  it("cảnh phía trước được ưu tiên hơn cảnh đã đi qua ở cùng khoảng cách", () => {
    expect(rank(3, 0, 10, 2)[2]).toBeLessThan(rank(1, 0, 10, 2)[2]);
    expect(rank(2, 0, 10, 2)[2]).toBe(0);
  });
});

describe("tìm khung gần nhất đã có", () => {
  const has = (set: number[]) => (i: number) => set.includes(i);

  it("đúng khung đã tải thì dùng luôn, không hoà", () => {
    expect(bracket(4, 10, has([4]))).toEqual({ lo: 4, hi: 4, mix: 0 });
  });

  it("nằm giữa hai khung đã tải thì hoà theo khoảng cách", () => {
    expect(bracket(5, 17, has([0, 8, 16]))).toEqual({ lo: 0, hi: 8, mix: 5 / 8 });
    expect(bracket(2.5, 10, has([2, 3]))).toEqual({ lo: 2, hi: 3, mix: 0.5 });
  });

  it("chỉ có một phía thì dùng khung phía đó", () => {
    expect(bracket(2, 10, has([6]))).toEqual({ lo: 6, hi: 6, mix: 0 });
    expect(bracket(8, 10, has([3]))).toEqual({ lo: 3, hi: 3, mix: 0 });
  });

  it("chưa có khung nào thì không có gì để vẽ", () => {
    expect(bracket(3, 10, has([]))).toBeNull();
  });

  it("vị trí lỗi hoặc ngoài khoảng được kẹp về hai đầu", () => {
    expect(bracket(Number.NaN, 10, has([0, 9]))).toEqual({ lo: 0, hi: 0, mix: 0 });
    expect(bracket(40, 10, has([0, 9]))).toEqual({ lo: 9, hi: 9, mix: 0 });
    expect(bracket(-3, 10, has([0, 9]))).toEqual({ lo: 0, hi: 0, mix: 0 });
  });
});

describe("kho khung hình", () => {
  it("chỉ tải song song đúng số luồng cho phép và tải tiếp khi một luồng xong", async () => {
    const l = loader();
    createFrameStore(url, [20, 20], l.load, () => {}, 3);
    expect(l.calls).toHaveLength(3);
    l.calls[0].ok();
    await flush();
    expect(l.calls).toHaveLength(4);
    l.calls[1].fail();
    await flush();
    expect(l.calls).toHaveLength(5);
  });

  it("tải khung đầu cảnh núi trước, rồi bộ khung thưa của mọi cảnh, rồi mới lấp dày cảnh đang xem", async () => {
    const l = loader();
    createFrameStore(url, [17, 17, 17, 17], l.load, () => {}, 1);
    const order = (await drain(l)).map(parse);
    expect(order).toHaveLength(68);
    expect(order[0]).toEqual([0, 0]);
    const coarse = order.findIndex(([c, i]) => level(i, 17) > 1);
    expect(coarse).toBe(4 * 3);
    expect(order.slice(0, coarse).every(([, i]) => level(i, 17) <= 1)).toBe(true);
    const firstFar = order.findIndex(([c, i]) => c >= 2 && level(i, 17) > 1);
    expect(order.slice(coarse, firstFar).every(([c]) => c <= 1)).toBe(true);
    expect(firstFar).toBe(coarse + 2 * 14);
  });

  it("người xem nhảy tới cảnh khác thì khung của cảnh đó được tải trước", async () => {
    const l = loader();
    const store = createFrameStore(url, [17, 17, 17, 17], l.load, () => {}, 1);
    for (let k = 0; k < 12; k++) {
      l.calls[k].ok();
      await flush();
    }
    store.focus(2);
    const rest = (await drain(l)).slice(12).map(parse);
    expect(rest[0]).toEqual([0, 4]);
    expect(rest.slice(1, 1 + 2 * 14).every(([c]) => c === 2 || c === 3)).toBe(true);
  });

  it("báo khung vừa tải và trả về cặp khung để hoà", async () => {
    const l = loader();
    const seen: [number, number][] = [];
    const store = createFrameStore(url, [17], l.load, (c, i) => seen.push([c, i]), 2);
    expect(store.pick(0, 3)).toBeNull();
    l.calls[0].ok();
    await flush();
    expect(seen).toEqual([[0, 0]]);
    expect(store.pick(0, 3)).toEqual({ a: { key: "0:0", img: { url: "0/0" } }, b: { key: "0:0", img: { url: "0/0" } }, mix: 0 });
    l.calls[1].ok();
    await flush();
    expect(store.pick(0, 12)).toEqual({ a: { key: "0:0", img: { url: "0/0" } }, b: { key: "0:16", img: { url: "0/16" } }, mix: 0.75 });
    expect(store.pick(5, 0)).toBeNull();
  });

  it("khung tải lỗi bị bỏ qua, không thử lại mãi và không chặn các khung khác", async () => {
    const l = loader();
    const store = createFrameStore(url, [3], l.load, () => {}, 1);
    l.calls[0].fail();
    await flush();
    l.calls[1].ok();
    await flush();
    l.calls[2].ok();
    await flush();
    expect(l.calls.map((c) => c.url)).toEqual(["0/0", "0/2", "0/1"]);
    expect(store.pick(0, 0)?.a.key).toBe("0:1");
  });

  it("đóng kho thì ngừng tải, bỏ qua khung về muộn và không trả khung nào nữa", async () => {
    const l = loader();
    const onLoad = vi.fn();
    const store = createFrameStore(url, [20], l.load, onLoad, 2);
    l.calls[0].ok();
    await flush();
    expect(store.pick(0, 0)).not.toBeNull();
    const before = l.calls.length;
    store.dispose();
    l.calls[1].ok();
    await flush();
    expect(onLoad).toHaveBeenCalledTimes(1);
    expect(l.calls).toHaveLength(before);
    expect(store.pick(0, 0)).toBeNull();
    store.focus(1);
    expect(l.calls).toHaveLength(before);
  });
});

describe("tải một ảnh", () => {
  const real = globalThis.Image;
  afterEach(() => {
    globalThis.Image = real;
  });

  function fakeImage(fail: boolean) {
    const made: Record<string, unknown>[] = [];
    globalThis.Image = class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decoding = "";
      constructor() {
        made.push(this as unknown as Record<string, unknown>);
      }
      set src(v: string) {
        (this as unknown as Record<string, unknown>).url = v;
        setTimeout(() => (fail ? this.onerror?.() : this.onload?.()), 0);
      }
    } as unknown as typeof Image;
    return made;
  }

  it("giải mã không chặn luồng chính và trả về ảnh khi tải xong", async () => {
    const made = fakeImage(false);
    const img = await loadImage("/intro/d/peak/000.webp");
    expect(img).toBe(made[0]);
    expect(made[0]).toMatchObject({ decoding: "async", url: "/intro/d/peak/000.webp" });
  });

  it("ảnh lỗi thì báo lỗi kèm đường dẫn", async () => {
    fakeImage(true);
    await expect(loadImage("/intro/d/peak/001.webp")).rejects.toThrow("/intro/d/peak/001.webp");
  });
});
