"use client";

import { useState } from "react";
import { Lightbulb } from "lucide-react";
import { useCarousel } from "@/hooks/useCarousel";
import type { ScamTip } from "@/lib/tips";

interface Props {
  total: number | null;
  dayLabel: string;
  tips: ScamTip[];
  onOpenDetail: () => void;
}

const fmt = new Intl.NumberFormat("vi-VN");

export default function OrbNews({ total, dayLabel, tips, onOpenDetail }: Props) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const { index, goTo } = useCarousel(tips.length, { paused: hover || focus });
  const item = tips[index];
  const totalText = total === null ? "–" : fmt.format(total);

  return (
    <section className="ov-capsule" aria-label="Lượt kiểm chứng và mẹo phòng tránh lừa đảo" data-trail>
      <div className="ov-halo">
        <button
          type="button"
          className="ov-dial"
          data-drop
          onClick={onOpenDetail}
        >
          <span className="ov-digits">{totalText}</span>{" "}
          <span className="ov-date">
            lượt kiểm chứng
            <span className="block whitespace-nowrap" suppressHydrationWarning>
              {dayLabel}
            </span>
          </span>
          <span className="sr-only">, mở chi tiết</span>
        </button>
      </div>

      <article
        className="ov-panel"
        aria-label="Mẹo phòng tránh lừa đảo"
        aria-roledescription="băng chuyền"
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onFocus={() => setFocus(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false);
        }}
      >
        {item ? (
          <>
            <div key={item.id} className="ov-meta" aria-live={hover || focus ? "polite" : "off"}>
              <div className="ov-sub">Mẹo phòng tránh · {item.tag}</div>
              <h2 className="ov-title">{item.title}</h2>
              <p className="ov-tip">
                <Lightbulb size={14} aria-hidden="true" />
                <span>{item.tip}</span>
              </p>
            </div>
            {tips.length > 1 && (
              <div className="ov-dots" role="group" aria-label="Chọn mẹo">
                {tips.map((n, i) => (
                  <button
                    key={n.id}
                    type="button"
                    aria-label={`Mẹo ${i + 1} trên ${tips.length}`}
                    aria-current={i === index ? "true" : undefined}
                    onClick={() => goTo(i)}
                  >
                    <span />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="ov-sub">Chưa có mẹo nào.</p>
        )}
      </article>
    </section>
  );
}
