"use client";

import { useState } from "react";
import { Clock, Heart } from "lucide-react";
import { useCarousel } from "@/hooks/useCarousel";
import { formatPublished, type NewsItem } from "@/lib/news";

interface Props {
  total: number | null;
  dayLabel: string;
  news: NewsItem[];
  now?: Date;
  onOpenDetail: () => void;
}

const fmt = new Intl.NumberFormat("vi-VN");

export default function OrbNews({ total, dayLabel, news, now, onOpenDetail }: Props) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const { index, goTo } = useCarousel(news.length, { paused: hover || focus });
  const item = news[index];
  const totalText = total === null ? "–" : fmt.format(total);

  return (
    <section className="ov-capsule" aria-label="Lượt kiểm chứng và bản tin cảnh báo" data-trail>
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
        aria-label="Bản tin cảnh báo"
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
            <div className="ov-ptop">
              <div key={item.id} className="ov-meta">
                <div className="ov-sub">Tin cảnh báo · {item.tag}</div>
                <h2 className="ov-title" aria-live={hover || focus ? "polite" : "off"}>
                  {item.title}
                </h2>
              </div>
              <button
                type="button"
                className="ov-fav"
                data-drop
                aria-label="Lưu bản tin"
                aria-pressed={!!saved[item.id]}
                onClick={() => setSaved((s) => ({ ...s, [item.id]: !s[item.id] }))}
              >
                <Heart size={16} aria-hidden="true" fill={saved[item.id] ? "currentColor" : "none"} />
              </button>
            </div>
            <div key={`t-${item.id}`} className="ov-when">
              <Clock size={13} aria-hidden="true" />
              <span suppressHydrationWarning>{formatPublished(item.publishedAt, now)}</span>
            </div>
            {news.length > 1 && (
              <div className="ov-dots" role="group" aria-label="Chọn bản tin">
                {news.map((n, i) => (
                  <button
                    key={n.id}
                    type="button"
                    aria-label={`Bản tin ${i + 1} trên ${news.length}`}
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
          <p className="ov-sub">Chưa có bản tin.</p>
        )}
      </article>
    </section>
  );
}
