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

/** Kích thước ảnh nhòe dựng sẵn cho một vệt (đơn vị CSS px), có lề để vệt nhòe không bị cắt. */
export function spriteBox(p: Shimmer, cfg: ShimmerCfg = SHIMMER): { rx: number; ry: number; pad: number; width: number; height: number } {
  const rx = (p.baseW * cfg.width) * 0.5;
  const ry = p.baseH * (0.85 + cfg.softness * 0.08);
  const pad = Math.ceil(cfg.softness * 3) + 1;
  return { rx, ry, pad, width: Math.ceil(rx * 2 + pad * 2), height: Math.ceil(ry * 2 + pad * 2) };
}

/**
 * Vẽ sẵn vệt với độ sáng tối đa và độ nhòe của bản mẫu vào một canvas nhỏ.
 * Nhòe và độ trong suốt đều tuyến tính, nên dán ảnh này với globalAlpha = alpha
 * cho đúng hình như vẽ lại có nhòe mỗi khung, mà rẻ hơn rất nhiều.
 */
export function paintSprite(ctx: CanvasRenderingContext2D, p: Shimmer, dpr: number, cfg: ShimmerCfg = SHIMMER): void {
  const { rx, ry, pad } = spriteBox(p, cfg);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (cfg.softness > 0) ctx.filter = `blur(${cfg.softness}px)`;
  const cx = pad + rx;
  const cy = pad + ry;
  const grad = ctx.createLinearGradient(cx - rx, cy, cx + rx, cy);
  grad.addColorStop(0, "rgba(255,255,255,0)");
  grad.addColorStop(0.5, shimmerColor(p, 1, cfg));
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Vẽ một khung hình: dán ảnh nhòe dựng sẵn của từng vệt theo vị trí và nhịp lấp lánh. */
export function drawShimmer(
  ctx: CanvasRenderingContext2D,
  list: Shimmer[],
  sprites: CanvasImageSource[],
  cw: number,
  ch: number,
  t: number,
  move: boolean,
  cfg: ShimmerCfg = SHIMMER,
): void {
  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  list.forEach((p, i) => {
    const y = shimmerY(p.depth, ch, cfg);
    if (move) advance(p, cw, cfg);
    const { rx, ry, pad, width, height } = spriteBox(p, cfg);
    ctx.globalAlpha = shimmerAlpha(p, t, cfg);
    ctx.drawImage(sprites[i], p.x - rx - pad, y - ry - pad, width, height);
  });
  ctx.restore();
}
