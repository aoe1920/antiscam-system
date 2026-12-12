import { describe, expect, it } from "vitest";
import { MAX_RING, TRAIL, pointerPercent, prefersCalm, shouldSpawnWake, splashRingSizes } from "./water";

describe("splashRingSizes", () => {
  it("tạo 3 vòng nhỏ dần theo cạnh dài nhất", () => {
    const [a, b, c] = splashRingSizes({ width: 120, height: 48 });
    expect(a).toBe(180);
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(c);
  });

  it("không vượt kích thước tối đa với thẻ lớn", () => {
    expect(splashRingSizes({ width: 1200, height: 400 })[0]).toBe(MAX_RING);
  });

  it("không trả số âm hoặc NaN khi phần tử chưa có kích thước", () => {
    for (const s of splashRingSizes({ width: 0, height: 0 })) {
      expect(Number.isFinite(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("shouldSpawnWake", () => {
  const p = (x: number, y: number, t: number) => ({ x, y, t });

  it("sinh vòng đầu tiên ngay khi con trỏ vào", () => {
    expect(shouldSpawnWake(undefined, p(5, 5, 0), 0)).toBe(true);
  });

  it("bỏ qua khi con trỏ đi chưa đủ xa", () => {
    expect(shouldSpawnWake(p(0, 0, 0), p(8, 8, 200), 0)).toBe(false);
  });

  it("bỏ qua khi chưa đủ thời gian giữa hai vòng", () => {
    expect(shouldSpawnWake(p(0, 0, 0), p(40, 0, 30), 0)).toBe(false);
  });

  it("sinh vòng khi đủ cả khoảng cách và thời gian", () => {
    expect(shouldSpawnWake(p(0, 0, 0), p(40, 0, 60), 0)).toBe(true);
  });

  it("dừng sinh khi đã đủ số vòng tối đa đang hiện", () => {
    expect(shouldSpawnWake(p(0, 0, 0), p(80, 0, 500), TRAIL.maxLive)).toBe(false);
  });
});

describe("pointerPercent", () => {
  it("tính phần trăm và giới hạn trong 0–100", () => {
    expect(pointerPercent(50, 25, { width: 200, height: 100 })).toEqual({ mx: "25.0%", my: "25.0%" });
    expect(pointerPercent(-10, 500, { width: 200, height: 100 })).toEqual({ mx: "0.0%", my: "100.0%" });
  });

  it("không chia cho 0 khi phần tử bị ẩn", () => {
    expect(pointerPercent(10, 10, { width: 0, height: 0 })).toEqual({ mx: "50.0%", my: "50.0%" });
  });
});

describe("prefersCalm", () => {
  it("không lỗi khi trình duyệt không có matchMedia", () => {
    const fake = { document: window.document } as unknown as Window;
    expect(prefersCalm(fake)).toBe(false);
  });

  it("tôn trọng lớp still trên html", () => {
    document.documentElement.classList.add("still");
    expect(prefersCalm(window)).toBe(true);
    document.documentElement.classList.remove("still");
  });
});
