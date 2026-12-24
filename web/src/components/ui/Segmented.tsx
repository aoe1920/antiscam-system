"use client";

import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

interface Props<T extends string> {
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
}

type Glider = { left: number; top: number; width: number; height: number } | null;

export default function Segmented<T extends string>({ options, value, onChange, label, disabled }: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const current = options.findIndex((o) => o.id === value);
  const [glider, setGlider] = useState<Glider>(null);
  const [animated, setAnimated] = useState(false);
  const hadGlider = useRef(false);

  const labelsKey = options.map((o) => o.label).join("|");

  const measure = useCallback(() => {
    const el = refs.current[current];
    const wrap = box.current;
    if (el && el.offsetWidth > 0 && el.offsetHeight > 0) {
      setGlider({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight });
      if (hadGlider.current) setAnimated(true);
      else hadGlider.current = true;
    } else {
      setGlider(null);
    }
    if (!el || !wrap || wrap.scrollWidth <= wrap.clientWidth) return;
    const b = wrap.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const pad = 8;
    if (r.left < b.left) wrap.scrollLeft -= b.left - r.left + pad;
    else if (r.right > b.right) wrap.scrollLeft += r.right - b.right + pad;
  }, [current]);

  useLayoutEffect(() => {
    measure();
    let alive = true;
    document.fonts?.ready.then(() => alive && measure());
    return () => {
      alive = false;
    };
  }, [measure, labelsKey]);

  useLayoutEffect(() => {
    const wrap = box.current;
    if (!wrap || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(wrap);
    refs.current.forEach((btn) => btn && ro.observe(btn));
    return () => ro.disconnect();
  }, [measure, labelsKey]);

  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + options.length) % options.length;
    refs.current[next]?.focus();
    onChange(options[next].id);
  };

  return (
    <div ref={box} className="seg" data-glider={glider ? "ready" : undefined} role="radiogroup" aria-label={label}>
      {glider && (
        <span
          className={animated ? "seg-glider go" : "seg-glider"}
          aria-hidden="true"
          style={glider}
        />
      )}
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
