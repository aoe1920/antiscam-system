export const INTRO_KEY = "sg.intro.seen";
export const INTRO_EVENT = "sg-intro-open";
export const INTRO_END = 0.985;
export const IMPACT_Y = 62;
export const FADE = 0.02;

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

export type Clip = { id: string; start: number; end: number; dur: number; zoom: [number, number]; pan: [number, number] };

export const CLIPS: Clip[] = [
  { id: "peak", start: 0, end: 0.17, dur: 10, zoom: [1, 1.38], pan: [0, -4] },
  { id: "above", start: 0.15, end: 0.27, dur: 8, zoom: [1.05, 1.2], pan: [0, 3] },
  { id: "mist", start: 0.25, end: 0.37, dur: 10, zoom: [1.04, 1.16], pan: [0, 0] },
  { id: "forest", start: 0.35, end: 0.5, dur: 10, zoom: [1.04, 1.14], pan: [2, -2] },
  { id: "river", start: 0.48, end: 0.63, dur: 10, zoom: [1.04, 1.12], pan: [-2, 2] },
  { id: "town", start: 0.61, end: 0.74, dur: 7, zoom: [1.12, 1.03], pan: [0, 0] },
  { id: "leaf", start: 0.72, end: 0.84, dur: 10, zoom: [1.03, 1.15], pan: [0, 0] },
  { id: "splash", start: 0.82, end: 0.93, dur: 7, zoom: [1.02, 1.1], pan: [0, 0] },
];

export type Beat = { id: string; start: number; end: number };

export const BEATS: Beat[] = [
  { id: "t1", start: 0.03, end: 0.13 },
  { id: "t2", start: 0.17, end: 0.26 },
  { id: "t3", start: 0.28, end: 0.36 },
  { id: "f1", start: 0.38, end: 0.49 },
  { id: "f2", start: 0.51, end: 0.62 },
  { id: "f3", start: 0.64, end: 0.73 },
  { id: "t4", start: 0.75, end: 0.83 },
];

export type ClipState = { id: string; on: boolean; alpha: number; time: number; scale: number; x: number; y: number };

export function clipState(p: number, c: Clip, first: boolean): ClipState {
  const t = seg(p, c.start, c.end);
  const k = smooth(t);
  return {
    id: c.id,
    on: p >= c.start && p <= c.end,
    alpha: first ? 1 : smooth(seg(p, c.start, c.start + FADE)),
    time: Math.min(t * c.dur, c.dur - 0.05),
    scale: c.zoom[0] + (c.zoom[1] - c.zoom[0]) * k,
    x: c.pan[0] * k,
    y: c.pan[1] * k,
  };
}

export type IntroFrame = {
  clips: ClipState[];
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
    clips: CLIPS.map((c, i) => clipState(p, c, i === 0)),
    beats,
    mark: 1 - smooth(seg(p, 0.09, 0.14)),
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
