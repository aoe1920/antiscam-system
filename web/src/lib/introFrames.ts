export type Tex<T> = { key: string; img: T };
export type FramePair<T> = { a: Tex<T>; b: Tex<T>; mix: number };

export type FrameStore<T> = {
  focus(clip: number): void;
  pick(clip: number, frame: number): FramePair<T> | null;
  dispose(): void;
};

export function level(i: number, count: number) {
  if (i === 0 || i === count - 1) return 0;
  if (i % 8 === 0) return 1;
  if (i % 4 === 0) return 2;
  if (i % 2 === 0) return 3;
  return 4;
}

export function rank(clip: number, i: number, count: number, focus: number): number[] {
  const lv = level(i, count);
  const dist = clip >= focus ? (clip - focus) * 2 : (focus - clip) * 2 + 1;
  const near = clip === focus || clip === focus + 1;
  return [lv <= 1 ? 0 : near ? 1 : 2, lv, dist, i];
}

function before(a: number[], b: number[]) {
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k];
  return false;
}

export function bracket(frame: number, count: number, has: (i: number) => boolean) {
  const f = Math.min(Math.max(Number.isFinite(frame) ? frame : 0, 0), count - 1);
  let lo = Math.floor(f);
  while (lo >= 0 && !has(lo)) lo--;
  let hi = Math.ceil(f);
  while (hi < count && !has(hi)) hi++;
  if (lo < 0 && hi >= count) return null;
  if (lo < 0) return { lo: hi, hi, mix: 0 };
  if (hi >= count) return { lo, hi: lo, mix: 0 };
  return { lo, hi, mix: hi === lo ? 0 : (f - lo) / (hi - lo) };
}

const PENDING = 0;
const LOADING = 1;
const DONE = 2;
const FAILED = 3;

export function createFrameStore<T>(
  url: (clip: number, i: number) => string,
  counts: number[],
  load: (url: string) => Promise<T>,
  onLoad: (clip: number, i: number) => void,
  limit = 6,
): FrameStore<T> {
  const imgs: (T | undefined)[][] = counts.map((n) => new Array<T | undefined>(n));
  const state = counts.map((n) => new Uint8Array(n));
  let focused = 0;
  let active = 0;
  let dead = false;

  const next = (): [number, number] | null => {
    let best: [number, number] | null = null;
    let bestRank: number[] = [];
    for (let c = 0; c < state.length; c++) {
      const s = state[c];
      for (let i = 0; i < s.length; i++) {
        if (s[i] !== PENDING) continue;
        const r = rank(c, i, s.length, focused);
        if (!best || before(r, bestRank)) {
          best = [c, i];
          bestRank = r;
        }
      }
    }
    return best;
  };

  const pump = () => {
    while (!dead && active < limit) {
      const job = next();
      if (!job) return;
      const [c, i] = job;
      state[c][i] = LOADING;
      active++;
      load(url(c, i)).then(
        (img) => {
          active--;
          if (dead) return;
          imgs[c][i] = img;
          state[c][i] = DONE;
          onLoad(c, i);
          pump();
        },
        () => {
          active--;
          if (dead) return;
          state[c][i] = FAILED;
          pump();
        },
      );
    }
  };

  pump();

  return {
    focus(clip) {
      if (clip === focused) return;
      focused = clip;
      pump();
    },
    pick(clip, frame) {
      const s = state[clip];
      if (dead || !s) return null;
      const b = bracket(frame, s.length, (i) => s[i] === DONE);
      if (!b) return null;
      return {
        a: { key: `${clip}:${b.lo}`, img: imgs[clip][b.lo] as T },
        b: { key: `${clip}:${b.hi}`, img: imgs[clip][b.hi] as T },
        mix: b.mix,
      };
    },
    dispose() {
      dead = true;
      imgs.forEach((row) => row.fill(undefined));
    },
  };
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(src));
    img.src = src;
  });
}
