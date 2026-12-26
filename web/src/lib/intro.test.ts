import { afterEach, describe, expect, it } from "vitest";
import {
  BEATS,
  CLIPS,
  FADE,
  IMPACT_Y,
  INTRO_BOOT,
  INTRO_END,
  INTRO_KEY,
  approach,
  clipState,
  shotAt,
  hasSeenIntro,
  introFrame,
  markIntroSeen,
  revealMask,
} from "./intro";

const steps = Array.from({ length: 2001 }, (_, i) => i / 2000);
const last = CLIPS[CLIPS.length - 1];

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

describe("chuỗi cảnh quay", () => {
  it("các cảnh nối tiếp theo thứ tự và chồng lên nhau đủ để hoà cảnh", () => {
    expect(CLIPS[0].start).toBe(0);
    for (let i = 1; i < CLIPS.length; i++) {
      expect(CLIPS[i].start).toBeGreaterThan(CLIPS[i - 1].start);
      expect(CLIPS[i].start + FADE).toBeLessThanOrEqual(CLIPS[i - 1].end);
    }
  });

  it("không có khoảnh khắc nào màn hình trống cho tới lúc chuyển sang mặt hồ", () => {
    for (const p of steps.filter((x) => x <= last.end)) {
      const f = introFrame(p);
      expect(f.clips.some((c) => c.on && c.alpha === 1)).toBe(true);
    }
  });

  it("cảnh mới hiện dần lên trên cảnh cũ thay vì cắt ngang", () => {
    const next = CLIPS[1];
    const mid = introFrame(next.start + FADE / 2).clips[1];
    expect(mid.on).toBe(true);
    expect(mid.alpha).toBeGreaterThan(0);
    expect(mid.alpha).toBeLessThan(1);
    expect(introFrame(next.start + FADE).clips[1].alpha).toBe(1);
    expect(introFrame(0).clips[0].alpha).toBe(1);
  });

  it("thời điểm tua video chạy tiến và không vượt quá độ dài clip", () => {
    for (const c of CLIPS) {
      let prev = -1;
      for (const p of steps) {
        const s = clipState(p, c, false);
        expect(s.time).toBeGreaterThanOrEqual(0);
        expect(s.time).toBeLessThan(c.dur);
        expect(s.time).toBeGreaterThanOrEqual(prev);
        prev = s.time;
      }
      expect(clipState(c.start, c, false).time).toBe(0);
      expect(clipState(c.end, c, false).time).toBeCloseTo(c.dur - 0.05);
      expect(clipState((c.start + c.end) / 2, c, false).time).toBeCloseTo(c.dur / 2);
    }
  });

  it("máy quay đẩy từ khung đầu tới khung cuối của mỗi cảnh", () => {
    for (const c of CLIPS) {
      const a = clipState(c.start, c, false);
      const b = clipState(c.end, c, false);
      expect(a.scale).toBeCloseTo(c.zoom[0]);
      expect(b.scale).toBeCloseTo(c.zoom[1]);
      expect(Math.abs(a.x) + Math.abs(a.y)).toBe(0);
      expect(b.x).toBeCloseTo(c.pan[0]);
      expect(b.y).toBeCloseTo(c.pan[1]);
    }
  });

  it("cảnh chỉ bật trong khoảng của nó để trình duyệt khỏi giải mã thừa", () => {
    const c = CLIPS[3];
    expect(clipState(c.start - 0.001, c, false).on).toBe(false);
    expect(clipState(c.start, c, false).on).toBe(true);
    expect(clipState(c.end, c, false).on).toBe(true);
    expect(clipState(c.end + 0.001, c, false).on).toBe(false);
    expect(clipState(last.end + 0.05, last, false, true).on).toBe(true);
    expect(clipState(last.start - 0.001, last, false, true).on).toBe(false);
  });
});

describe("chuyển cảnh", () => {
  it("giữa hai cảnh luôn có một đoạn chuyển, mỗi chỗ nối một hiệu ứng riêng", () => {
    const modes = new Set<number>();
    for (let i = 1; i < CLIPS.length; i++) {
      const mid = shotAt(CLIPS[i].start + FADE / 2);
      expect(mid).toEqual({ from: i - 1, to: i, t: expect.closeTo(0.5, 5), mode: i });
      modes.add(mid.mode);
    }
    expect(modes.size).toBe(CLIPS.length - 1);
  });

  it("ngoài đoạn chuyển thì chỉ có đúng cảnh đang chiếu", () => {
    expect(shotAt(0)).toEqual({ from: 0, to: null, t: 0, mode: 0 });
    expect(shotAt(CLIPS[3].start + FADE + 0.01)).toEqual({ from: 3, to: null, t: 0, mode: 0 });
    expect(shotAt(1)).toEqual({ from: CLIPS.length - 1, to: null, t: 0, mode: 0 });
    expect(shotAt(CLIPS[2].start)).toEqual({ from: 2, to: null, t: 0, mode: 0 });
  });

  it("tiến độ chuyển cảnh chạy từ 0 tới 1 và cảnh trước vẫn còn chiếu suốt đoạn chuyển", () => {
    for (let i = 1; i < CLIPS.length; i++) {
      let prev = -1;
      for (const p of steps) {
        const s = shotAt(p);
        if (s.to !== i) continue;
        expect(s.t).toBeGreaterThan(prev);
        prev = s.t;
        const f = introFrame(p);
        expect(f.clips[i - 1].on).toBe(true);
        expect(f.clips[i].on).toBe(true);
      }
      expect(prev).toBeGreaterThan(0.95);
    }
  });

  it("cảnh đang chiếu trong khung hình luôn là cảnh đang bật", () => {
    for (const p of steps) {
      const f = introFrame(p);
      expect(f.clips[f.shot.from].on).toBe(true);
    }
  });
});

describe("chữ và thẻ tính năng", () => {
  it("không bao giờ có hai đoạn chữ cùng hiện", () => {
    for (const p of steps) {
      const on = Object.values(introFrame(p).beats).filter((b) => b.alpha > 0);
      expect(on.length).toBeLessThanOrEqual(1);
    }
  });

  it("mỗi đoạn hiện đủ rõ ở giữa khoảng của nó và tắt hẳn ở hai đầu", () => {
    for (const b of BEATS) {
      expect(introFrame((b.start + b.end) / 2).beats[b.id].alpha).toBe(1);
      expect(introFrame(b.start).beats[b.id].alpha).toBe(0);
      expect(introFrame(b.end).beats[b.id].alpha).toBe(0);
      expect(introFrame(b.start).beats[b.id].drift).toBe(0);
      expect(introFrame(b.end).beats[b.id].drift).toBe(1);
    }
  });

  it("thẻ tính năng chỉ hiện khi cảnh đã đứng yên, không chồng lên đoạn chuyển cảnh", () => {
    for (const id of ["f1", "f2", "f3"]) {
      const b = BEATS.find((x) => x.id === id)!;
      for (const p of steps.filter((x) => x > b.start && x < b.end)) expect(shotAt(p).to).toBeNull();
    }
  });

  it("lớp tối sau chữ chỉ có khi thẻ tính năng đang hiện", () => {
    for (const p of steps) {
      const f = introFrame(p);
      expect(f.scrim).toBe(Math.max(f.beats.f1.alpha, f.beats.f2.alpha, f.beats.f3.alpha));
    }
    expect(introFrame(0.05).scrim).toBe(0);
  });

  it("chữ SMARTGUARD tách dần rồi tắt trước khi rời cảnh núi", () => {
    expect(introFrame(0).spread).toBe(6);
    expect(introFrame(0.15).spread).toBe(40);
    expect(introFrame(0).mark).toBe(1);
    expect(introFrame(CLIPS[0].end).mark).toBe(0);
    expect(introFrame(0).hint).toBe(1);
    expect(introFrame(0.03).hint).toBe(0);
  });
});

describe("kết thúc bằng giọt nước loang ra", () => {
  it("mặt hồ phủ kín trước khi cảnh cuối kết thúc", () => {
    expect(introFrame(last.end).lake).toBe(1);
    expect(introFrame(last.start).lake).toBe(0);
  });

  it("chỉ loang khi mặt hồ đã phủ kín và lộ hết trước lúc tự đóng", () => {
    for (const p of steps) {
      const f = introFrame(p);
      if (f.reveal > 0) expect(f.lake).toBe(1);
    }
    expect(introFrame(INTRO_END).reveal).toBe(1);
    expect(introFrame(INTRO_END - 0.03).reveal).toBeLessThan(1);
  });

  it("ba vòng sóng nối tiếp nhau, vòng ngoài luôn đi trước", () => {
    for (const p of steps) {
      const f = introFrame(p);
      expect(f.r0).toBeGreaterThanOrEqual(f.r1);
      expect(f.r1).toBeGreaterThanOrEqual(f.r2);
    }
    expect(introFrame(0.9).r0).toBe(0);
  });

  it("vùng loang chỉ lớn dần", () => {
    for (let i = 1; i < steps.length; i++) {
      expect(introFrame(steps[i]).reveal).toBeGreaterThanOrEqual(introFrame(steps[i - 1]).reveal);
    }
  });

  it("giá trị ngoài khoảng hoặc NaN được kẹp về đầu và cuối", () => {
    expect(introFrame(-0.4)).toEqual(introFrame(0));
    expect(introFrame(Number.NaN)).toEqual(introFrame(0));
    expect(introFrame(3)).toEqual(introFrame(1));
  });
});

describe("làm mượt chuyển động cuộn", () => {
  it("tiến dần về đích, không vượt quá và dừng hẳn khi đủ gần", () => {
    let cur = 0;
    let n = 0;
    while (cur !== 1 && n < 500) {
      const next = approach(cur, 1);
      expect(next).toBeGreaterThan(cur);
      expect(next).toBeLessThanOrEqual(1);
      cur = next;
      n++;
    }
    expect(cur).toBe(1);
    expect(n).toBeGreaterThan(20);
    expect(n).toBeLessThan(80);
  });

  it("cuộn ngược cũng lùi về mượt", () => {
    expect(approach(0.5, 0.1)).toBeCloseTo(0.452);
    expect(approach(0.5, 0.4996)).toBe(0.4996);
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

  it("lần đầu vào trang chủ thì phủ cảnh mở đầu ngay để không lộ giao diện", () => {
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
