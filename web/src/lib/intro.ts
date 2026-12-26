export const INTRO_KEY = "sg.intro.seen";
export const INTRO_EVENT = "sg-intro-open";
export const INTRO_END = 0.985;
export const IMPACT_Y = 70;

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

export type IntroFrame = {
  zoom: number;
  lift: number;
  spread: number;
  mark: number;
  line1: number;
  hint: number;
  fog: number;
  fogScale: number;
  lake: number;
  line2: number;
  drop: number;
  dropY: number;
  r0: number;
  r1: number;
  r2: number;
  reveal: number;
};

export function introFrame(raw: number): IntroFrame {
  const p = clamp01(raw);
  const push = smooth(seg(p, 0, 0.5));
  const fogIn = seg(p, 0.36, 0.56);
  const fall = seg(p, 0.74, 0.8);
  return {
    zoom: 1 + 0.65 * push,
    lift: -7 * push,
    spread: 5 + 40 * push,
    mark: 1 - seg(p, 0.24, 0.42),
    line1: Math.min(seg(p, 0.05, 0.14), 1 - seg(p, 0.3, 0.4)),
    hint: 1 - seg(p, 0, 0.04),
    fog: Math.min(smooth(fogIn), 1 - smooth(seg(p, 0.6, 0.7))),
    fogScale: 1 + 1.6 * fogIn,
    lake: seg(p, 0.54, 0.6),
    line2: Math.min(seg(p, 0.6, 0.65), 1 - seg(p, 0.7, 0.74)),
    drop: fall > 0 && fall < 1 ? 1 : 0,
    dropY: -10 + (IMPACT_Y + 10) * fall * fall,
    r0: seg(p, 0.8, 0.9),
    r1: seg(p, 0.82, 0.93),
    r2: seg(p, 0.84, 0.96),
    reveal: smooth(seg(p, 0.81, 0.97)),
  };
}

export function revealMask(reveal: number) {
  if (reveal <= 0) return "";
  const r = clamp01(reveal) * 160;
  return `radial-gradient(circle at 50% ${IMPACT_Y}%, transparent ${(r - 8).toFixed(2)}vmax, #000 ${r.toFixed(2)}vmax)`;
}
