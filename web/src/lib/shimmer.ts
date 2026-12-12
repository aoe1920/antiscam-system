/**
 * Hiệu ứng "Water Shimmer" lấy nguyên từ bản mẫu Millpond, thông số mặc định.
 * Các vệt sáng hình elip trôi ngang bên dưới đường chân trời, nhấp nháy theo nhịp sin.
 */
export const SHIMMER = {
  count: 42,
  speed: 1.0,
  softness: 3.0,
  opacity: 0.26,
  width: 1.0,
  pulse: 1.45,
  warmPct: 58,
  horizonPct: 50.5,
} as const;

export type ShimmerCfg = typeof SHIMMER;

export interface Shimmer {
  x: number;
  depth: number;
  y: number;
  baseW: number;
  baseH: number;
  baseSpeed: number;
  phase: number;
  warmRoll: number;
}

export function horizonOf(ch: number, cfg: ShimmerCfg = SHIMMER): number {
  return ch * (cfg.horizonPct / 100);
}

/** Vị trí dọc của vệt theo độ sâu: sát chân trời khi depth = 0, sát đáy khi depth = 1. */
export function shimmerY(depth: number, ch: number, cfg: ShimmerCfg = SHIMMER): number {
  const horizon = horizonOf(ch, cfg);
  return horizon + 6 + depth * (ch - horizon - 12);
}

export function seedShimmers(cw: number, ch: number, cfg: ShimmerCfg = SHIMMER, rand: () => number = Math.random): Shimmer[] {
  return Array.from({ length: cfg.count }, () => {
    const depth = rand();
    return {
      x: rand() * cw,
      depth,
      y: shimmerY(depth, ch, cfg),
      baseW: 24 + depth * 95 + rand() * 45,
      baseH: 1.2 + depth * 2.2,
      baseSpeed: (0.14 + depth * 0.35) * (rand() > 0.5 ? 1 : -1),
      phase: rand() * Math.PI * 2,
      warmRoll: rand() * 100,
    };
  });
}

/** Dịch vệt một khung hình, ra khỏi mép này thì quay lại từ mép kia. */
export function advance(p: Shimmer, cw: number, cfg: ShimmerCfg = SHIMMER): void {
  const w = p.baseW * cfg.width;
  p.x += p.baseSpeed * cfg.speed;
  if (p.x > cw + w) p.x = -w;
  if (p.x < -w) p.x = cw + w;
}

export function shimmerAlpha(p: Shimmer, t: number, cfg: ShimmerCfg = SHIMMER): number {
  const pulse = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(t * cfg.pulse + p.phase));
  return cfg.opacity * pulse;
}

export function shimmerColor(p: Shimmer, alpha: number, cfg: ShimmerCfg = SHIMMER): string {
  const isWarm = p.warmRoll < cfg.warmPct;
  return isWarm ? `rgba(255, 224, 194, ${alpha.toFixed(3)})` : `rgba(218, 234, 255, ${alpha.toFixed(3)})`;
}

/** Vẽ một khung hình, đúng như renderFxFrame của bản mẫu ở chế độ shimmer. */
export function drawShimmer(ctx: CanvasRenderingContext2D, list: Shimmer[], cw: number, ch: number, t: number, move: boolean, cfg: ShimmerCfg = SHIMMER): void {
  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  if (cfg.softness > 0) ctx.filter = `blur(${cfg.softness}px)`;
  for (const p of list) {
    const w = p.baseW * cfg.width;
    const h = p.baseH * (0.85 + cfg.softness * 0.08);
    const y = shimmerY(p.depth, ch, cfg);
    if (move) advance(p, cw, cfg);
    const col = shimmerColor(p, shimmerAlpha(p, t, cfg), cfg);
    const grad = ctx.createLinearGradient(p.x - w * 0.5, y, p.x + w * 0.5, y);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.5, col);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(p.x, y, w * 0.5, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
