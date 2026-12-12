"use client";

import { useRef, type KeyboardEvent } from "react";
import { MODES, type VerifyMode } from "@/lib/verifyInput";

interface Props {
  mode: VerifyMode;
  onChange: (m: VerifyMode) => void;
  disabled?: boolean;
}

/** Bốn chế độ kiểm tra. Mũi tên trái/phải chuyển chế độ như một nhóm lựa chọn. */
export default function ModeTabs({ mode, onChange, disabled }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + MODES.length) % MODES.length;
    refs.current[next]?.focus();
    onChange(MODES[next].id);
  };

  return (
    <div className="vf-modes" role="radiogroup" aria-label="Loại kiểm tra">
      {MODES.map((m, i) => {
        const on = m.id === mode;
        return (
          <button
            key={m.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            disabled={disabled}
            className="vf-mode"
            data-drop
            onClick={() => onChange(m.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}
