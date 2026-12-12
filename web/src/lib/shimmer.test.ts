import { describe, expect, it, vi } from "vitest";
import { SHIMMER, advance, drawShimmer, horizonOf, seedShimmers, shimmerAlpha, shimmerColor, shimmerY, type Shimmer } from "./shimmer";

/** Dãy số giả ngẫu nhiên lặp lại được. */
function seq(values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

const base: Shimmer = { x: 100, depth: 0.5, y: 0, baseW: 80, baseH: 2, baseSpeed: 0.3, phase: 0, warmRoll: 10 };

describe("thông số mặc định", () => {
  it("giữ đúng bản mẫu", () => {
    expect(SHIMMER).toEqual({ count: 42, speed: 1, softness: 3, opacity: 0.26, width: 1, pulse: 1.45, warmPct: 58, horizonPct: 50.5 });
  });
});

describe("seedShimmers", () => {
  it("sinh đủ 42 vệt, mọi vệt nằm dưới đường chân trời và trên đáy", () => {
    const list = seedShimmers(1000, 800);
    expect(list).toHaveLength(42);
    const horizon = horizonOf(800);
    expect(horizon).toBeCloseTo(404);
    for (const p of list) {
      expect(p.y).toBeGreaterThanOrEqual(horizon + 6);
      expect(p.y).toBeLessThanOrEqual(800 - 6);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThan(1000);
    }
  });

  it("vệt càng sâu càng dài, dày và nhanh", () => {
    const [near] = seedShimmers(1000, 800, SHIMMER, seq([0, 0.5, 0, 0.9, 0, 0]));
    const [far] = seedShimmers(1000, 800, SHIMMER, seq([1, 0.5, 0, 0.9, 0, 0]));
    expect(near.baseW).toBe(24);
    expect(far.baseW).toBe(119);
    expect(near.baseH).toBeCloseTo(1.2);
    expect(far.baseH).toBeCloseTo(3.4);
    expect(near.baseSpeed).toBeCloseTo(0.14);
    expect(far.baseSpeed).toBeCloseTo(0.49);
  });

  it("chiều trôi lấy theo số ngẫu nhiên thứ tư", () => {
    const [left] = seedShimmers(1000, 800, SHIMMER, seq([0, 0, 0, 0.2, 0, 0]));
    expect(left.baseSpeed).toBeLessThan(0);
  });
});

describe("shimmerY", () => {
  it("depth 0 sát chân trời, depth 1 cách đáy 6px", () => {
    expect(shimmerY(0, 800)).toBeCloseTo(410);
    expect(shimmerY(1, 800)).toBeCloseTo(794);
  });
});

describe("advance", () => {
  it("dịch theo tốc độ", () => {
    const p = { ...base };
    advance(p, 1000);
    expect(p.x).toBeCloseTo(100.3);
  });

  it("ra mép phải thì quay về mép trái", () => {
    const p = { ...base, x: 1080 };
    advance(p, 1000);
    expect(p.x).toBe(-80);
  });

  it("ra mép trái thì quay về mép phải", () => {
    const p = { ...base, x: -80, baseSpeed: -0.3 };
    advance(p, 1000);
    expect(p.x).toBe(1080);
  });

  it("chưa ra hẳn khỏi mép thì chưa quay", () => {
    const p = { ...base, x: 1079 };
    advance(p, 1000);
    expect(p.x).toBeCloseTo(1079.3);
  });
});

describe("shimmerAlpha", () => {
  it("dao động trong khoảng 0.22 tới 1 lần độ sáng", () => {
    const peak = shimmerAlpha({ ...base, phase: Math.PI / 2 }, 0);
    const low = shimmerAlpha({ ...base, phase: -Math.PI / 2 }, 0);
    expect(peak).toBeCloseTo(0.26);
    expect(low).toBeCloseTo(0.26 * 0.22);
  });

  it("nhịp theo thời gian nhân 1.45", () => {
    const t = Math.PI / 2 / 1.45;
    expect(shimmerAlpha(base, t)).toBeCloseTo(0.26);
  });
});

describe("shimmerColor", () => {
  it("dưới 58 là ánh ấm, từ 58 trở lên là ánh lạnh", () => {
    expect(shimmerColor({ ...base, warmRoll: 57.9 }, 0.2)).toBe("rgba(255, 224, 194, 0.200)");
    expect(shimmerColor({ ...base, warmRoll: 58 }, 0.2)).toBe("rgba(218, 234, 255, 0.200)");
  });
});

describe("drawShimmer", () => {
  function fakeCtx() {
    const grad = { addColorStop: vi.fn() };
    return {
      grad,
      ctx: {
        clearRect: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        ellipse: vi.fn(),
        fill: vi.fn(),
        createLinearGradient: vi.fn(() => grad),
        filter: "none",
        fillStyle: "",
      },
    };
  }

  it("xoá khung, làm mềm 3px và vẽ mỗi vệt một elip", () => {
    const { ctx, grad } = fakeCtx();
    const list = [{ ...base }, { ...base, depth: 1 }];
    drawShimmer(ctx as unknown as CanvasRenderingContext2D, list, 1000, 800, 0, true);
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 1000, 800);
    expect(ctx.filter).toBe("blur(3px)");
    expect(ctx.ellipse).toHaveBeenCalledTimes(2);
    // Elip đầu: x đã dịch, bán trục ngang 40, cao 2 × (0.85 + 0.24)
    const [x, y, rx, ry] = ctx.ellipse.mock.calls[0];
    expect(x).toBeCloseTo(100.3);
    expect(y).toBeCloseTo(shimmerY(0.5, 800));
    expect(rx).toBe(40);
    expect(ry).toBeCloseTo(2.18);
    expect(grad.addColorStop).toHaveBeenCalledWith(0, "rgba(255,255,255,0)");
    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.restore).toHaveBeenCalled();
  });

  it("khung tĩnh thì không dịch vệt", () => {
    const { ctx } = fakeCtx();
    const list = [{ ...base }];
    drawShimmer(ctx as unknown as CanvasRenderingContext2D, list, 1000, 800, 0, false);
    expect(list[0].x).toBe(100);
  });
});
