"use client";

import { useLayoutEffect, useRef, type KeyboardEvent } from "react";

interface Props<T extends string> {
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
}

/** Nhóm lựa chọn dạng viên. Mũi tên trái/phải chuyển lựa chọn, chỉ lựa chọn đang bật nhận Tab. */
export default function Segmented<T extends string>({ options, value, onChange, label, disabled }: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const current = options.findIndex((o) => o.id === value);

  // Nhãn đổi độ rộng (số đếm tải xong, font web nạp xong) thì phải căn lại
  const labelsKey = options.map((o) => o.label).join("|");

  // Nhóm cuộn ngang trên màn hẹp: giữ lựa chọn đang bật trong khung nhìn, chỉ cuộn ngang nhóm, không cuộn trang
  useLayoutEffect(() => {
    const reveal = () => {
      const el = refs.current[current];
      const wrap = box.current;
      if (!el || !wrap || wrap.scrollWidth <= wrap.clientWidth) return;
      const b = wrap.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const pad = 8;
      if (r.left < b.left) wrap.scrollLeft -= b.left - r.left + pad;
      else if (r.right > b.right) wrap.scrollLeft += r.right - b.right + pad;
    };
    reveal();
    let alive = true;
    document.fonts?.ready.then(() => alive && reveal());
    return () => {
      alive = false;
    };
  }, [current, labelsKey]);

  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + options.length) % options.length;
    refs.current[next]?.focus();
    onChange(options[next].id);
  };

  return (
    <div ref={box} className="seg" role="radiogroup" aria-label={label}>
      {options.map((o, i) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            disabled={disabled}
            className="seg-opt"
            data-drop
            onClick={() => onChange(o.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
