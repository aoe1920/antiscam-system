export interface Box {
  width: number;
  height: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  t: number;
}

export const SPLASH_DELAY_MS = 180;
export const RING_STAGGER_MS = 120;
export const MAX_RING = 420;

/** Đường kính 3 vòng sóng khi giọt nước rơi, vòng sau nhỏ dần. */
export function splashRingSizes(box: Box): number[] {
  const longest = Math.max(box.width, box.height, 0);
  const base = Math.min(longest * 1.5, MAX_RING);
  return [base, base * 0.82, base * 0.64].map((s) => Math.round(s));
}

export const TRAIL = { minDist: 12, minGapMs: 45, maxLive: 16 } as const;
/** Vân nước trên nền hồ: thưa và lớn hơn để giống sóng lan trên mặt nước. */
export const TRAIL_BG = { minDist: 26, minGapMs: 70, maxLive: 14 } as const;

/** Có nên sinh thêm một vòng vệt nước ở vị trí con trỏ mới không. */
export function shouldSpawnWake(
  prev: TrailPoint | undefined,
  next: TrailPoint,
  liveCount: number,
  opts: { minDist: number; minGapMs: number; maxLive: number } = TRAIL,
): boolean {
  if (liveCount >= opts.maxLive) return false;
  if (!prev) return true;
  const dist = Math.hypot(next.x - prev.x, next.y - prev.y);
  return dist > opts.minDist && next.t - prev.t > opts.minGapMs;
}

/** Vị trí con trỏ theo phần trăm của phần tử, dùng cho vệt sáng trên kính. */
export function pointerPercent(x: number, y: number, box: Box): { mx: string; my: string } {
  const pct = (v: number, size: number) => {
    if (!(size > 0)) return 50;
    return Math.min(100, Math.max(0, (v / size) * 100));
  };
  return { mx: `${pct(x, box.width).toFixed(1)}%`, my: `${pct(y, box.height).toFixed(1)}%` };
}

/** Người dùng muốn giảm chuyển động (hệ thống hoặc lớp `still` trên html). */
export function prefersCalm(win: Window | undefined = typeof window === "undefined" ? undefined : window): boolean {
  if (!win) return true;
  if (win.document?.documentElement.classList.contains("still")) return true;
  return typeof win.matchMedia === "function" && win.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
