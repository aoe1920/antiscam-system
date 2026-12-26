export const INTRO_KEY = "sg.intro.seen";
export const INTRO_EVENT = "sg-intro-open";
export const INTRO_END = 0.985;
export const IMPACT_Y = 62;
export const FADE = 0.045;

export const INTRO_BOOT = `try{if(location.pathname==="/"&&!localStorage.getItem("${INTRO_KEY}"))document.documentElement.dataset.intro="pending"}catch(e){}`;

type Store = Pick<Storage, "getItem" | "setItem">;

export function hasSeenIntro(store: Store | null): boolean {
  if (!store) return true;
  try {
    return store.getItem(INTRO_KEY) !== null;
  } catch {
    return true;
  }
}

export function markIntroSeen(store: Store | null) {
  try {
    store?.setItem(INTRO_KEY, "1");
  } catch {
    return;
  }
}

export function clamp01(v: number) {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

function seg(p: number, a: number, b: number) {
  return clamp01((p - a) / (b - a));
}

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}

export type Clip = { id: string; start: number; end: number; count: number; lead?: number; zoom: [number, number]; pan: [number, number] };

export const CLIPS: Clip[] = [
  { id: "peak", start: 0, end: 0.175, count: 48, zoom: [1, 1.38], pan: [0, -4] },
  { id: "above", start: 0.13, end: 0.285, count: 40, zoom: [1.05, 1.2], pan: [0, 3] },
  { id: "mist", start: 0.24, end: 0.375, count: 48, zoom: [1.04, 1.16], pan: [0, 0] },
  { id: "forest", start: 0.33, end: 0.515, count: 48, zoom: [1.04, 1.14], pan: [2, -2] },
  { id: "river", start: 0.47, end: 0.655, count: 48, zoom: [1.04, 1.12], pan: [-2, 2] },
  { id: "town", start: 0.61, end: 0.785, count: 24, zoom: [1.12, 1.03], pan: [0, 0] },
  { id: "leaf", start: 0.74, end: 0.875, count: 50, zoom: [1.03, 1.15], pan: [0, 0] },
  { id: "splash", start: 0.83, end: 0.93, count: 48, lead: 0.866, zoom: [1.02, 1.1], pan: [0, 0] },
];

export type FrameSet = "d" | "m";

export function pickSet(w: number, h: number): FrameSet {
  return h >= w ? "m" : "d";
}

export function frameUrl(set: FrameSet, id: string, i: number) {
  return `/intro/${set}/${id}/${String(i).padStart(3, "0")}.webp`;
}

export type Beat = { id: string; start: number; end: number };

export const BEATS: Beat[] = [
  { id: "t1", start: 0.03, end: 0.12 },
  { id: "t2", start: 0.16, end: 0.245 },
  { id: "t3", start: 0.27, end: 0.345 },
  { id: "f1", start: 0.378, end: 0.468 },
  { id: "f2", start: 0.518, end: 0.608 },
  { id: "f3", start: 0.658, end: 0.738 },
  { id: "t4", start: 0.78, end: 0.84 },
];

export type ClipState = { id: string; on: boolean; frame: number; scale: number; x: number; y: number };

export function clipState(p: number, c: Clip, final = false): ClipState {
  const k = smooth(seg(p, c.start, c.end));
  return {
    id: c.id,
    on: p >= c.start && (final || p <= c.end),
    frame: seg(p, c.lead ?? c.start, c.end) * (c.count - 1),
    scale: c.zoom[0] + (c.zoom[1] - c.zoom[0]) * k,
    x: c.pan[0] * k,
    y: c.pan[1] * k,
  };
}

export type Rgb = [number, number, number];
export type Cut = { kind: "cloud" | "tilt"; from: [number, number]; dir: [number, number]; light: [Rgb, Rgb]; shade: [Rgb, Rgb]; soft: number };

export const CUTS: Cut[] = [
  { kind: "cloud", from: [0, -1], dir: [0.45, 0.15], light: [[1, 0.86, 0.76], [0.96, 0.92, 0.84]], shade: [[0.62, 0.47, 0.48], [0.6, 0.53, 0.47]], soft: 0.06 },
  { kind: "cloud", from: [0, -1], dir: [0, 1], light: [[0.97, 0.95, 0.9], [1, 0.93, 0.8]], shade: [[0.62, 0.58, 0.55], [0.68, 0.6, 0.5]], soft: 0.07 },
  { kind: "cloud", from: [0, 0], dir: [0, 0], light: [[1, 0.94, 0.82], [0.9, 0.86, 0.76]], shade: [[0.74, 0.66, 0.56], [0.52, 0.49, 0.42]], soft: 0.1 },
  { kind: "cloud", from: [0, 1], dir: [0, -1], light: [[0.88, 0.84, 0.74], [0.88, 0.8, 0.78]], shade: [[0.48, 0.45, 0.4], [0.5, 0.44, 0.47]], soft: 0.08 },
  { kind: "cloud", from: [1, 0], dir: [-0.5, 0.2], light: [[0.86, 0.78, 0.8], [0.8, 0.7, 0.78]], shade: [[0.4, 0.4, 0.5], [0.36, 0.34, 0.44]], soft: 0.07 },
  { kind: "cloud", from: [-1, 0], dir: [0.35, 0], light: [[0.3, 0.3, 0.4], [0.72, 0.74, 0.66]], shade: [[0.16, 0.17, 0.22], [0.42, 0.46, 0.4]], soft: 0.09 },
  { kind: "tilt", from: [0, 0], dir: [0, 0], light: [[1, 1, 1], [1, 1, 1]], shade: [[0, 0, 0], [0, 0, 0]], soft: 0 },
];

const KIND = { cloud: 1, tilt: 2 } as const;

export type CutState = { kind: number; cover: number; fog: number; showB: boolean; zoomA: number; zoomB: number; light: Rgb; shade: Rgb };

export function coverAt(raw: number) {
  const t = clamp01(raw);
  return smooth(seg(t, 0, 0.45)) * (1 - smooth(seg(t, 0.55, 1)));
}

export function cutState(cut: Cut, raw: number): CutState {
  const t = clamp01(raw);
  const k = smooth(seg(t, 0.25, 0.75));
  const tone = (pair: [Rgb, Rgb]) => pair[0].map((v, i) => v + (pair[1][i] - v) * k) as Rgb;
  const light = tone(cut.light);
  const shade = tone(cut.shade);
  if (cut.kind === "tilt") return { kind: KIND.tilt, cover: 0, fog: 0, showB: t >= 0.5, zoomA: 1, zoomB: 1, light, shade };
  const cover = coverAt(t);
  return {
    kind: KIND[cut.kind],
    cover,
    fog: smooth(seg(cover, 0.8, 1)),
    showB: t >= 0.5,
    zoomA: 1 + 0.3 * smooth(seg(t, 0, 0.5)),
    zoomB: 1 + 0.06 * smooth(seg(t, 0.5, 1)),
    light,
    shade,
  };
}

export type Shot = { from: number; to: number | null; t: number; mode: number };

export function shotAt(raw: number): Shot {
  const p = clamp01(raw);
  for (let i = 1; i < CLIPS.length; i++) {
    const c = CLIPS[i];
    if (p > c.start && p < c.start + FADE) return { from: i - 1, to: i, t: seg(p, c.start, c.start + FADE), mode: i };
  }
  let from = 0;
  CLIPS.forEach((c, i) => {
    if (p >= c.start) from = i;
  });
  return { from, to: null, t: 0, mode: 0 };
}

export type IntroFrame = {
  clips: ClipState[];
  shot: Shot;
  beats: Record<string, { alpha: number; drift: number }>;
  mark: number;
  spread: number;
  hint: number;
  scrim: number;
  lake: number;
  r0: number;
  r1: number;
  r2: number;
  reveal: number;
};

export function introFrame(raw: number): IntroFrame {
  const p = clamp01(raw);
  const beats: IntroFrame["beats"] = {};
  for (const b of BEATS) {
    const w = (b.end - b.start) * 0.22;
    beats[b.id] = {
      alpha: Math.min(smooth(seg(p, b.start, b.start + w)), 1 - smooth(seg(p, b.end - w, b.end))),
      drift: seg(p, b.start, b.end),
    };
  }
  return {
    clips: CLIPS.map((c, i) => clipState(p, c, i === CLIPS.length - 1)),
    shot: shotAt(p),
    beats,
    mark: 1 - smooth(seg(p, 0.08, 0.125)),
    spread: 6 + 34 * smooth(seg(p, 0, 0.15)),
    hint: 1 - seg(p, 0, 0.02),
    scrim: Math.max(beats.f1.alpha, beats.f2.alpha, beats.f3.alpha),
    lake: smooth(seg(p, 0.89, 0.92)),
    r0: seg(p, 0.905, 0.95),
    r1: seg(p, 0.915, 0.96),
    r2: seg(p, 0.925, 0.97),
    reveal: smooth(seg(p, 0.92, 0.975)),
  };
}

export function approach(cur: number, target: number, k = 0.12) {
  const d = target - cur;
  return Math.abs(d) < 0.0005 ? target : cur + d * k;
}

export function revealMask(reveal: number) {
  if (reveal <= 0) return "";
  const r = clamp01(reveal) * 160;
  return `radial-gradient(circle at 50% ${IMPACT_Y}%, transparent ${(r - 8).toFixed(2)}vmax, #000 ${r.toFixed(2)}vmax)`;
}
