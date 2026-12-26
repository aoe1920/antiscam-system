"use client";

import { forwardRef, useCallback, useId, useImperativeHandle, useRef, useState } from "react";
import { MoreVertical } from "lucide-react";
import { useDismiss } from "@/lib/useDismiss";

export interface MoreItem {
  label: string;
  onSelect?: () => void;
  href?: string;
  tone?: "no";
  disabled?: boolean;
}

interface Props {
  label: string;
  items: MoreItem[];
  note?: string;
}

export interface MoreMenuHandle {
  focus: () => void;
}

const MoreMenu = forwardRef<MoreMenuHandle, Props>(function MoreMenu({ label, items, note }, ref) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, wrap, btn);
  useImperativeHandle(ref, () => ({ focus: () => btn.current?.focus() }), []);

  return (
    <div className="more" ref={wrap}>
      <button
        ref={btn}
        type="button"
        className="more-btn"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreVertical size={18} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="more-panel" role="group" aria-label={label}>
          {items.map((it) =>
            it.href ? (
              <a key={it.label} className="more-item" href={it.href} onClick={close}>
                {it.label}
              </a>
            ) : (
              <button
                key={it.label}
                type="button"
                className="more-item"
                data-tone={it.tone}
                disabled={it.disabled}
                onClick={() => {
                  setOpen(false);
                  it.onSelect?.();
                }}
              >
                {it.label}
              </button>
            ),
          )}
          {note && <p className="more-note">{note}</p>}
        </div>
      )}
    </div>
  );
});

export default MoreMenu;
