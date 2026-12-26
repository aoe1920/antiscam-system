import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  BEATS,
  CLIPS,
  FADE,
  IMPACT_Y,
  INTRO_BOOT,
  INTRO_END,
  INTRO_KEY,
  CUTS,
  approach,
  clipState,
  coverAt,
  cutState,
  frameUrl,
  pickSet,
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

  it("khung hình của mỗi cảnh chạy tiến từ khung đầu tới khung cuối, không vượt số khung đã cắt", () => {
    for (const c of CLIPS) {
      let prev = -1;
      for (const p of steps) {
        const f = clipState(p, c).frame;
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(c.count - 1);
        expect(f).toBeGreaterThanOrEqual(prev);
        prev = f;
      }
      expect(clipState(c.start, c).frame).toBe(0);
      expect(clipState(c.end, c).frame).toBe(c.count - 1);
    }
    const f = CLIPS[3];
    expect(clipState((f.start + f.end) / 2, f).frame).toBeCloseTo((f.count - 1) / 2);
  });

  it("giọt nước chỉ bắt đầu bung lên khi máy quay đã lia gần tới mặt hồ", () => {
    const lead = last.lead!;
    expect(lead).toBeGreaterThan(last.start + FADE / 2);
    expect(lead).toBeLessThan(last.start + FADE);
    expect(clipState(last.start + FADE / 2, last, true).frame).toBe(0);
    expect(clipState(lead, last, true).frame).toBe(0);
    expect(clipState(last.start + FADE, last, true).frame).toBeGreaterThan(0);
    expect(clipState(last.end, last, true).frame).toBe(last.count - 1);
    expect(clipState(last.start, last).scale).toBeCloseTo(last.zoom[0]);
    expect(clipState(lead, last, true).scale).toBeGreaterThan(last.zoom[0]);
  });

  it("máy quay đẩy từ khung đầu tới khung cuối của mỗi cảnh", () => {
    for (const c of CLIPS) {
      const a = clipState(c.start, c);
      const b = clipState(c.end, c);
      expect(a.scale).toBeCloseTo(c.zoom[0]);
      expect(b.scale).toBeCloseTo(c.zoom[1]);
      expect(Math.abs(a.x) + Math.abs(a.y)).toBe(0);
      expect(b.x).toBeCloseTo(c.pan[0]);
      expect(b.y).toBeCloseTo(c.pan[1]);
    }
  });

  it("cảnh chỉ bật trong khoảng của nó để trình duyệt khỏi giải mã thừa", () => {
    const c = CLIPS[3];
    expect(clipState(c.start - 0.001, c).on).toBe(false);
    expect(clipState(c.start, c).on).toBe(true);
    expect(clipState(c.end, c).on).toBe(true);
    expect(clipState(c.end + 0.001, c).on).toBe(false);
    expect(clipState(last.end + 0.05, last, true).on).toBe(true);
    expect(clipState(last.start - 0.001, last, true).on).toBe(false);
  });
});

describe("chuyển cảnh", () => {
  it("giữa hai cảnh luôn có một đoạn chuyển và mỗi chỗ nối có cách nối riêng", () => {
    expect(CUTS).toHaveLength(CLIPS.length - 1);
    for (let i = 1; i < CLIPS.length; i++) {
      expect(shotAt(CLIPS[i].start + FADE / 2)).toEqual({ from: i - 1, to: i, t: expect.closeTo(0.5, 5), mode: i });
    }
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

describe("lớp mây che chỗ nối", () => {
  const ts = Array.from({ length: 1001 }, (_, i) => i / 1000);
  const clouds = CUTS.filter((c) => c.kind === "cloud");

  it("các chỗ nối trên đường bay đều đi xuyên qua mây hoặc sương, riêng chỗ cuối lia theo giọt nước", () => {
    expect(clouds).toHaveLength(CUTS.length - 1);
    expect(CUTS[CUTS.length - 1].kind).toBe("tilt");
  });

  it("mây phủ dần từ không tới kín rồi tan hẳn", () => {
    expect(coverAt(0)).toBe(0);
    expect(coverAt(1)).toBe(0);
    expect(coverAt(0.1)).toBeLessThan(0.2);
    for (const t of ts.filter((x) => x >= 0.45 && x <= 0.55)) expect(coverAt(t)).toBe(1);
    for (let i = 1; i < ts.length; i++) {
      if (ts[i] <= 0.45) expect(coverAt(ts[i])).toBeGreaterThanOrEqual(coverAt(ts[i - 1]));
      if (ts[i - 1] >= 0.55) expect(coverAt(ts[i])).toBeLessThanOrEqual(coverAt(ts[i - 1]));
    }
    expect(coverAt(-1)).toBe(0);
    expect(coverAt(2)).toBe(0);
  });

  it("chỉ đổi sang video sau khi mây đã che kín khung hình", () => {
    for (const c of clouds) {
      let flips = 0;
      for (let i = 1; i < ts.length; i++) {
        const a = cutState(c, ts[i - 1]);
        const b = cutState(c, ts[i]);
        if (a.showB !== b.showB) {
          flips++;
          expect(a.fog).toBe(1);
          expect(b.fog).toBe(1);
        }
      }
      expect(flips).toBe(1);
      expect(cutState(c, 0).showB).toBe(false);
      expect(cutState(c, 1).showB).toBe(true);
    }
  });

  it("sương dày chỉ phủ phẳng trong khoảnh khắc ngắn quanh lúc đổi cảnh", () => {
    const c = clouds[0];
    const any = ts.filter((t) => cutState(c, t).fog > 0).length / ts.length;
    const flat = ts.filter((t) => cutState(c, t).fog === 1).length / ts.length;
    expect(any).toBeGreaterThan(0.1);
    expect(any).toBeLessThan(0.4);
    expect(flat).toBeLessThan(0.15);
    expect(cutState(c, 0.3).fog).toBe(0);
    expect(cutState(c, 0.7).fog).toBe(0);
  });

  it("sương dày lên và tan đi từ từ chứ không bật tắt đột ngột", () => {
    for (const c of clouds) {
      for (let i = 10; i < ts.length; i++) {
        expect(Math.abs(cutState(c, ts[i]).fog - cutState(c, ts[i - 10]).fog)).toBeLessThan(0.2);
      }
    }
  });

  it("máy quay luôn lao tới trước, không bao giờ lùi lại", () => {
    for (const c of clouds) {
      for (let i = 1; i < ts.length; i++) {
        expect(cutState(c, ts[i]).zoomA).toBeGreaterThanOrEqual(cutState(c, ts[i - 1]).zoomA);
        expect(cutState(c, ts[i]).zoomB).toBeGreaterThanOrEqual(cutState(c, ts[i - 1]).zoomB);
      }
      expect(cutState(c, 0).zoomA).toBe(1);
      expect(cutState(c, 0.5).zoomA).toBeCloseTo(1.3);
      expect(cutState(c, 0.5).zoomB).toBe(1);
      expect(cutState(c, 1).zoomB).toBeCloseTo(1.06);
    }
  });

  it("màu sáng và màu bóng của mây đổi từ tông cảnh trước sang tông cảnh sau", () => {
    for (const c of CUTS) {
      for (const key of ["light", "shade"] as const) {
        cutState(c, 0)[key].forEach((v, i) => expect(v).toBeCloseTo(c[key][0][i], 10));
        cutState(c, 1)[key].forEach((v, i) => expect(v).toBeCloseTo(c[key][1][i], 10));
        cutState(c, 0.5)[key].forEach((v, i) => expect(v).toBeCloseTo((c[key][0][i] + c[key][1][i]) / 2));
      }
    }
  });

  it("qua lúc đổi cảnh thì bóng mây đã ngả về tông cảnh sau", () => {
    const dist = (x: number[], y: number[]) => x.reduce((s, v, i) => s + Math.abs(v - y[i]), 0);
    for (const c of clouds) {
      const shade = cutState(c, 0.75).shade;
      expect(dist(shade, c.shade[1])).toBeLessThan(dist(shade, c.shade[0]));
    }
  });

  it("màu mây chỉ đổi khi mây đã dày quá nửa khung hình và đổi dần từng chút", () => {
    for (const c of clouds) {
      for (let i = 1; i < ts.length; i++) {
        const a = cutState(c, ts[i - 1]);
        const b = cutState(c, ts[i]);
        const moved = a.light.some((v, k) => v !== b.light[k]) || a.shade.some((v, k) => v !== b.shade[k]);
        if (moved) expect(Math.min(a.cover, b.cover)).toBeGreaterThan(0.5);
        if (i % 10 === 0) {
          const back = cutState(c, ts[i - 10]);
          b.light.forEach((v, k) => expect(Math.abs(v - back.light[k])).toBeLessThan(0.02));
          b.shade.forEach((v, k) => expect(Math.abs(v - back.shade[k])).toBeLessThan(0.02));
        }
      }
    }
  });

  it("chỗ nối cuối không phủ mây mà lia máy theo giọt nước", () => {
    const tilt = CUTS[CUTS.length - 1];
    for (const t of ts) expect(cutState(tilt, t).cover).toBe(0);
    expect(cutState(tilt, 0.6)).toMatchObject({ kind: 2, fog: 0, showB: true, zoomA: 1, zoomB: 1 });
    expect(cutState(tilt, 0.6).shade).toEqual([0, 0, 0]);
    expect(cutState(tilt, 0.4).showB).toBe(false);
  });

  it("mây trôi vào từ phía hợp với hướng bay của từng chỗ nối", () => {
    expect(CUTS[0].from).toEqual([0, -1]);
    expect(CUTS[1].dir).toEqual([0, 1]);
    expect(CUTS[3].from).toEqual([0, 1]);
    expect(CUTS[3].dir).toEqual([0, -1]);
  });
});

describe("bộ khung hình", () => {
  const root = join(process.cwd(), "public/intro/");

  it("màn ngang dùng bộ ảnh ngang, màn dọc hoặc vuông dùng bộ ảnh dọc", () => {
    expect(pickSet(1280, 800)).toBe("d");
    expect(pickSet(390, 844)).toBe("m");
    expect(pickSet(800, 800)).toBe("m");
  });

  it("đường dẫn khung có số thứ tự ba chữ số", () => {
    expect(frameUrl("d", "peak", 7)).toBe("/intro/d/peak/007.webp");
    expect(frameUrl("m", "splash", 47)).toBe("/intro/m/splash/047.webp");
  });

  it("số khung khai báo khớp đúng số ảnh đã xuất cho cả hai bộ", () => {
    for (const set of ["d", "m"] as const) {
      expect(readdirSync(`${root}${set}`).sort()).toEqual(CLIPS.map((c) => c.id).sort());
      for (const c of CLIPS) {
        const files = readdirSync(`${root}${set}/${c.id}`).sort();
        expect(files).toEqual(Array.from({ length: c.count }, (_, i) => frameUrl(set, c.id, i).split("/").pop()));
      }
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
