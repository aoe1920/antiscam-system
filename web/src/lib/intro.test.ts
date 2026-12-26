import { afterEach, describe, expect, it } from "vitest";
import { IMPACT_Y, INTRO_BOOT, INTRO_END, INTRO_KEY, hasSeenIntro, introFrame, markIntroSeen, revealMask } from "./intro";

const steps = Array.from({ length: 2001 }, (_, i) => i / 2000);

function memStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe("ghi nhớ đã xem giới thiệu", () => {
  it("chưa có khoá thì coi là chưa xem, có khoá thì đã xem", () => {
    expect(hasSeenIntro(memStore())).toBe(false);
    expect(hasSeenIntro(memStore({ [INTRO_KEY]: "1" }))).toBe(true);
    expect(hasSeenIntro(memStore({ [INTRO_KEY]: "" }))).toBe(true);
  });

  it("không đọc được bộ nhớ thì không hiện để khỏi lặp lại mỗi lần vào", () => {
    expect(hasSeenIntro(null)).toBe(true);
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => {} };
    expect(hasSeenIntro(broken)).toBe(true);
  });

  it("đánh dấu đã xem và không vỡ khi bộ nhớ từ chối ghi", () => {
    const s = memStore();
    markIntroSeen(s);
    expect(s.m.get(INTRO_KEY)).toBe("1");
    expect(() => markIntroSeen({ getItem: () => null, setItem: () => { throw new Error("quota"); } })).not.toThrow();
    expect(() => markIntroSeen(null)).not.toThrow();
  });
});

describe("dòng thời gian của phần giới thiệu", () => {
  it("khung đầu tiên là cảnh núi nguyên vẹn với chữ SMARTGUARD và gợi ý cuộn", () => {
    const f = introFrame(0);
    expect(f).toMatchObject({ zoom: 1, lift: -0, spread: 5, mark: 1, hint: 1, line1: 0, fog: 0, lake: 0, line2: 0, drop: 0, reveal: 0 });
    expect([f.r0, f.r1, f.r2]).toEqual([0, 0, 0]);
  });

  it("giá trị ngoài khoảng hoặc NaN được kẹp về đầu và cuối", () => {
    expect(introFrame(-0.4)).toEqual(introFrame(0));
    expect(introFrame(Number.NaN)).toEqual(introFrame(0));
    expect(introFrame(3)).toEqual(introFrame(1));
  });

  it("máy quay chỉ tiến vào núi, chữ chỉ tách ra, vùng loang chỉ lớn dần", () => {
    for (let i = 1; i < steps.length; i++) {
      const a = introFrame(steps[i - 1]);
      const b = introFrame(steps[i]);
      expect(b.zoom).toBeGreaterThanOrEqual(a.zoom);
      expect(b.spread).toBeGreaterThanOrEqual(a.spread);
      expect(b.reveal).toBeGreaterThanOrEqual(a.reveal);
      expect(b.fogScale).toBeGreaterThanOrEqual(a.fogScale);
    }
    expect(introFrame(0.5).zoom).toBeCloseTo(1.65);
    expect(introFrame(0.5).spread).toBeCloseTo(45);
  });

  it("mọi giá trị độ mờ nằm trong 0..1", () => {
    for (const p of steps) {
      const f = introFrame(p);
      for (const k of ["mark", "line1", "hint", "fog", "lake", "line2", "drop", "r0", "r1", "r2", "reveal"] as const) {
        expect(f[k]).toBeGreaterThanOrEqual(0);
        expect(f[k]).toBeLessThanOrEqual(1);
      }
    }
  });

  it("chữ của hai cảnh không bao giờ chồng lên nhau", () => {
    for (const p of steps) {
      const f = introFrame(p);
      expect(f.line1 > 0 && f.line2 > 0).toBe(false);
      expect(f.mark > 0 && f.line2 > 0).toBe(false);
    }
  });

  it("đổi từ núi sang hồ diễn ra sau lớp mây dày", () => {
    let crossed = 0;
    for (const p of steps) {
      const f = introFrame(p);
      if (f.lake > 0 && f.lake < 1) {
        crossed++;
        expect(f.fog).toBeGreaterThan(0.95);
      }
    }
    expect(crossed).toBeGreaterThan(10);
  });

  it("giọt nước rơi sau khi câu chữ trên hồ đã tắt và không xuyên qua chữ", () => {
    let seen = 0;
    for (const p of steps) {
      const f = introFrame(p);
      if (f.drop > 0) {
        seen++;
        expect(f.line2).toBe(0);
        expect(f.lake).toBe(1);
      }
    }
    expect(seen).toBeGreaterThan(10);
  });

  it("giọt chạm mặt nước ở đúng điểm loang rồi mới có gợn sóng", () => {
    expect(introFrame(0.7999).dropY).toBeCloseTo(IMPACT_Y, 0);
    expect(introFrame(0.7999).drop).toBe(1);
    for (const p of steps) {
      const f = introFrame(p);
      if (f.r0 > 0 || f.reveal > 0) expect(f.drop).toBe(0);
    }
  });

  it("giọt rơi nhanh dần như có trọng lực", () => {
    const top = introFrame(0.74).dropY;
    const mid = introFrame(0.77).dropY;
    const end = introFrame(0.7999).dropY;
    expect(mid - top).toBeLessThan((end - top) / 2);
  });

  it("ba vòng sóng nối tiếp nhau, vòng ngoài luôn đi trước", () => {
    for (const p of steps) {
      const f = introFrame(p);
      expect(f.r0).toBeGreaterThanOrEqual(f.r1);
      expect(f.r1).toBeGreaterThanOrEqual(f.r2);
    }
  });

  it("giao diện đã lộ hết trước khi phần giới thiệu tự đóng", () => {
    expect(introFrame(INTRO_END).reveal).toBe(1);
    expect(introFrame(INTRO_END - 0.05).reveal).toBeLessThan(1);
  });
});

describe("mặt nạ vùng loang", () => {
  it("chưa loang thì không đặt mặt nạ", () => {
    expect(revealMask(0)).toBe("");
    expect(revealMask(-1)).toBe("");
  });

  it("tâm loang trùng điểm giọt rơi và bán kính lớn dần có viền mềm", () => {
    expect(revealMask(0.5)).toBe(`radial-gradient(circle at 50% ${IMPACT_Y}%, transparent 72.00vmax, #000 80.00vmax)`);
    expect(revealMask(1)).toContain("transparent 152.00vmax, #000 160.00vmax");
    expect(revealMask(4)).toBe(revealMask(1));
  });
});

describe("đoạn script chạy trước khi trang hiện", () => {
  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.intro;
    history.replaceState(null, "", "/");
  });

  const boot = () => new Function(INTRO_BOOT)();

  it("lần đầu vào trang chủ thì phủ ảnh núi ngay để không lộ giao diện", () => {
    history.replaceState(null, "", "/");
    boot();
    expect(document.documentElement.dataset.intro).toBe("pending");
  });

  it("đã xem hoặc vào thẳng trang khác thì không phủ", () => {
    localStorage.setItem(INTRO_KEY, "1");
    boot();
    expect(document.documentElement.dataset.intro).toBeUndefined();
    localStorage.clear();
    history.replaceState(null, "", "/verify");
    boot();
    expect(document.documentElement.dataset.intro).toBeUndefined();
  });
});
