const TICKS = 56;

/** Vòng 56 vạch quanh nút tròn, sáng theo phần trăm. */
export default function TickRing({ percent }: { percent: number }) {
  const p = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  const lit = Math.round((p / 100) * TICKS);
  return (
    <svg className="ov-ring" viewBox="0 0 140 140" aria-hidden="true" data-lit={lit}>
      {Array.from({ length: TICKS }, (_, i) => {
        const a = (i / TICKS) * Math.PI * 2 - Math.PI / 2;
        return (
          <line
            key={i}
            x1={(70 + Math.cos(a) * 57).toFixed(2)}
            y1={(70 + Math.sin(a) * 57).toFixed(2)}
            x2={(70 + Math.cos(a) * 64).toFixed(2)}
            y2={(70 + Math.sin(a) * 64).toFixed(2)}
            stroke={i < lit ? "rgba(222,234,252,.92)" : "rgba(255,255,255,.08)"}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}
