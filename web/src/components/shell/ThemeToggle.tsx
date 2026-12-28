"use client";

import { MoonStar, Sun } from "lucide-react";
import { useRef } from "react";
import { currentTheme, toggleTheme } from "@/lib/theme";

const PHONE = "(max-width: 640px)";
const onPhone = () => typeof window.matchMedia === "function" && window.matchMedia(PHONE).matches;

export default function ThemeToggle() {
  const start = useRef<number | null>(null);
  const dragged = useRef(false);

  function release(button: HTMLButtonElement) {
    start.current = null;
    button.style.removeProperty("--slide");
    delete button.dataset.dragging;
  }

  return (
    <button
      type="button"
      className="glass theme-toggle"
      data-trail
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0 || onPhone()) return;
        start.current = e.clientX;
        dragged.current = false;
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={e => {
        if (start.current === null || !e.isPrimary) return;
        const dx = e.clientX - start.current;
        if (Math.abs(dx) < 4 && !dragged.current) return;
        dragged.current = true;
        const button = e.currentTarget;
        const value = Number(currentTheme() === "dark") + dx / (button.clientWidth / 2);
        button.dataset.dragging = "true";
        button.style.setProperty("--slide", String(Math.min(1, Math.max(0, value))));
      }}
      onPointerUp={e => {
        if (!e.isPrimary || start.current === null) return;
        const dark = Number(e.currentTarget.style.getPropertyValue("--slide")) > .5;
        if (dragged.current && dark !== (currentTheme() === "dark")) toggleTheme();
        release(e.currentTarget);
      }}
      onLostPointerCapture={e => release(e.currentTarget)}
      onPointerCancel={e => release(e.currentTarget)}
      onClick={e => {
        if (!dragged.current || e.detail === 0) toggleTheme();
        dragged.current = false;
      }}
    >
      <span className="theme-thumb" aria-hidden="true" />
      <Sun className="sun" size={20} strokeWidth={1.65} aria-hidden="true" />
      <MoonStar className="moon" size={20} strokeWidth={1.65} aria-hidden="true" />
      <span className="orbit" aria-hidden="true">
        <span className="orbit-ring" />
        <svg className="orbit-sun" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 1v2.5M12 20.5V23M1 12h2.5M20.5 12H23M4.2 4.2 6 6M18 18l1.8 1.8M4.2 19.8 6 18M18 6l1.8-1.8" />
        </svg>
        <svg className="orbit-moon" viewBox="0 0 24 24">
          <path d="M21 13a9.1 9.1 0 1 1-10-10 7.9 7.9 0 0 0 10 10Z" />
          <path d="M18 2v5M15.5 4.5h5" />
        </svg>
      </span>
      <span className="sr-only theme-night">Chuyển sang chế độ tối</span>
      <span className="sr-only theme-day">Chuyển sang chế độ sáng</span>
    </button>
  );
}
