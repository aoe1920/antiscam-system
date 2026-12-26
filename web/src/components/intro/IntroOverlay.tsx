"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { IMPACT_Y, INTRO_END, INTRO_EVENT, hasSeenIntro, introFrame, markIntroSeen, revealMask, type IntroFrame } from "@/lib/intro";

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function setStage(root: HTMLElement | null, stage: HTMLElement | null, f: IntroFrame) {
  if (stage) {
    for (const [k, v] of Object.entries(f)) stage.style.setProperty(`--i-${k}`, String(v));
  }
  if (root) {
    const mask = revealMask(f.reveal);
    root.style.setProperty("mask-image", mask);
    root.style.setProperty("-webkit-mask-image", mask);
  }
  document.documentElement.dataset.intro = f.reveal > 0 ? "reveal" : "open";
}

export default function IntroOverlay() {
  const pathname = usePathname();
  const reduce = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const entry = useRef(pathname);

  useEffect(() => {
    if (entry.current === "/" && !hasSeenIntro(storage())) setOpen(true);
    else delete document.documentElement.dataset.intro;
    const replay = () => setOpen(true);
    window.addEventListener(INTRO_EVENT, replay);
    return () => window.removeEventListener(INTRO_EVENT, replay);
  }, []);

  const close = useCallback(() => {
    markIntroSeen(storage());
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    const el = root.current;
    el?.focus({ preventScroll: true });
    setStage(el, stage.current, introFrame(0));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      html.style.overflow = prev;
      delete html.dataset.intro;
      document.getElementById("main")?.focus({ preventScroll: true });
    };
  }, [open, close]);

  const onScroll = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const el = root.current;
      if (!el) return;
      const p = el.scrollTop / (el.scrollHeight - el.clientHeight);
      setStage(el, stage.current, introFrame(p));
      if (p >= INTRO_END) close();
    });
  }, [close]);

  if (!open) return null;

  return (
    <div
      ref={root}
      className={reduce ? "intro intro-still" : "intro"}
      role="dialog"
      aria-modal="true"
      aria-label="Giới thiệu SmartGuard"
      tabIndex={-1}
      onScroll={reduce ? undefined : onScroll}
    >
      <div className="intro-track">
        <div ref={stage} className="intro-stage">
          <div className="intro-peak" aria-hidden="true" />
          <div className="intro-shade" aria-hidden="true" />
          <p className="intro-mark" aria-label="SmartGuard">
            <span aria-hidden="true">SMART</span>
            <span aria-hidden="true">GUARD</span>
          </p>
          <p className="intro-line intro-line1">Bình yên bắt đầu từ sự tỉnh táo.</p>
          <div className="intro-fog" aria-hidden="true" />
          <div className="intro-lake" aria-hidden="true" />
          <p className="intro-line intro-line2">Mọi dòng chảy đều về nhà.</p>
          <span className="intro-drop" aria-hidden="true" />
          <span className="intro-ring" style={{ "--r": "var(--i-r0)", top: `${IMPACT_Y}%` } as React.CSSProperties} aria-hidden="true" />
          <span className="intro-ring" style={{ "--r": "var(--i-r1)", top: `${IMPACT_Y}%` } as React.CSSProperties} aria-hidden="true" />
          <span className="intro-ring" style={{ "--r": "var(--i-r2)", top: `${IMPACT_Y}%` } as React.CSSProperties} aria-hidden="true" />
          {reduce ? (
            <button type="button" className="intro-enter" onClick={close}>
              Vào SmartGuard
            </button>
          ) : (
            <p className="intro-hint" aria-hidden="true">
              Cuộn để khám phá
            </p>
          )}
          <button type="button" className="intro-skip" onClick={close}>
            Bỏ qua giới thiệu
          </button>
        </div>
      </div>
    </div>
  );
}
