"use client";

import { useEffect, useRef } from "react";
import { drawShimmer, paintSprite, seedShimmers, spriteBox, type Shimmer } from "@/lib/shimmer";
import { prefersCalm } from "@/lib/water";

/** Lớp canvas phủ lên nền hồ, vẽ ánh nước gợn lấp lánh dưới đường chân trời. */
export default function WaterShimmer() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let cw = 0;
    let ch = 0;
    let list: Shimmer[] = [];
    let sprites: HTMLCanvasElement[] = [];
    let raf = 0;
    const calm = prefersCalm();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cw = window.innerWidth;
      ch = window.innerHeight;
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      list = seedShimmers(cw, ch);
      sprites = list.map((p) => {
        const box = spriteBox(p);
        const sprite = document.createElement("canvas");
        sprite.width = Math.ceil(box.width * dpr);
        sprite.height = Math.ceil(box.height * dpr);
        const sctx = sprite.getContext("2d");
        if (sctx) paintSprite(sctx, p, dpr);
        return sprite;
      });
      // Giảm chuyển động: giữ một khung hình tĩnh để nền vẫn có ánh nước
      if (calm) drawShimmer(ctx, list, sprites, cw, ch, 0, false);
    };

    const frame = (ts: number) => {
      drawShimmer(ctx, list, sprites, cw, ch, ts * 0.001, true);
      raf = requestAnimationFrame(frame);
    };

    resize();
    window.addEventListener("resize", resize);
    if (!calm) raf = requestAnimationFrame(frame);
    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={ref} className="sea-shimmer" aria-hidden="true" data-testid="sea-shimmer" />;
}
