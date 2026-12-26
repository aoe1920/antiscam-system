"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RISK } from "@/lib/risk";
import { createIntroRenderer, type IntroRenderer, type Layer, type Pic } from "@/lib/introGl";
import { createFrameStore, loadImage, type FrameStore } from "@/lib/introFrames";
import {
  CLIPS,
  CUTS,
  IMPACT_Y,
  INTRO_END,
  INTRO_EVENT,
  approach,
  cutState,
  frameUrl,
  hasSeenIntro,
  introFrame,
  markIntroSeen,
  pickSet,
  revealMask,
  type IntroFrame,
} from "@/lib/intro";

type Store = FrameStore<Pic>;

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function beatStyle(id: string) {
  return { "--a": `var(--b-${id})`, "--d": `var(--d-${id})` } as React.CSSProperties;
}

function layer(store: Store, f: IntroFrame, i: number): Layer | null {
  const c = f.clips[i];
  const pair = store.pick(i, c.frame);
  return pair && { f0: pair.a, f1: pair.b, mix: pair.mix, scale: c.scale, x: c.x, y: c.y };
}

function film(r: IntroRenderer | null, store: Store | null, stage: HTMLElement | null, f: IntroFrame) {
  if (!r || !store) return;
  const { from, to, mode, t } = f.shot;
  store.focus(from);
  const a = layer(store, f, from);
  if (!a) return;
  const b = to === null ? null : layer(store, f, to);
  const cut = b ? CUTS[mode - 1] : null;
  const ok = r.draw({
    a,
    b,
    t,
    cut: cut ? { ...cutState(cut, t), from: cut.from, dir: cut.dir, soft: cut.soft } : null,
  });
  if (ok) stage?.classList.add("intro-film-on");
}

function paint(root: HTMLElement | null, stage: HTMLElement | null, f: IntroFrame, r: IntroRenderer | null, store: Store | null) {
  if (stage) {
    const vars: Record<string, number> = {
      mark: f.mark,
      spread: f.spread,
      hint: f.hint,
      scrim: f.scrim,
      lake: f.lake,
      r0: f.r0,
      r1: f.r1,
      r2: f.r2,
    };
    for (const [k, v] of Object.entries(vars)) stage.style.setProperty(`--i-${k}`, String(v));
    for (const [id, b] of Object.entries(f.beats)) {
      stage.style.setProperty(`--b-${id}`, String(b.alpha));
      stage.style.setProperty(`--d-${id}`, String(b.drift));
    }
  }
  if (root) {
    const mask = revealMask(f.reveal);
    root.style.setProperty("mask-image", mask);
    root.style.setProperty("-webkit-mask-image", mask);
  }
  document.documentElement.dataset.intro = f.reveal > 0 ? "reveal" : "open";
  film(r, store, stage, f);
}

export default function IntroOverlay() {
  const pathname = usePathname();
  const reduce = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<IntroRenderer | null>(null);
  const store = useRef<Store | null>(null);
  const last = useRef<IntroFrame | null>(null);
  const frame = useRef(0);
  const cur = useRef(0);
  const target = useRef(0);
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

  const tick = useCallback(() => {
    frame.current = 0;
    cur.current = approach(cur.current, target.current);
    last.current = introFrame(cur.current);
    paint(root.current, stage.current, last.current, renderer.current, store.current);
    if (cur.current >= INTRO_END) {
      close();
      return;
    }
    if (cur.current !== target.current) frame.current = requestAnimationFrame(tick);
  }, [close]);

  const kick = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(tick);
  }, [tick]);

  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    cur.current = 0;
    target.current = 0;
    root.current?.focus({ preventScroll: true });
    renderer.current = canvas.current ? createIntroRenderer(canvas.current) : null;
    if (renderer.current) {
      const set = pickSet(window.innerWidth, window.innerHeight);
      store.current = createFrameStore<Pic>(
        (c, i) => frameUrl(set, CLIPS[c].id, i),
        CLIPS.map((c) => c.count),
        loadImage,
        (c) => {
          const shot = last.current?.shot;
          if (shot && (c === shot.from || c === shot.to)) kick();
        },
      );
    }
    last.current = introFrame(0);
    paint(root.current, stage.current, last.current, renderer.current, store.current);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      store.current?.dispose();
      store.current = null;
      renderer.current?.dispose();
      renderer.current = null;
      html.style.overflow = prev;
      delete html.dataset.intro;
      document.getElementById("main")?.focus({ preventScroll: true });
    };
  }, [open, close, kick]);

  const onScroll = useCallback(() => {
    const el = root.current;
    if (!el) return;
    target.current = el.scrollTop / (el.scrollHeight - el.clientHeight);
    kick();
  }, [kick]);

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
          {!reduce && <canvas ref={canvas} className="intro-film" aria-hidden="true" />}
          <div className="intro-scrim" aria-hidden="true" />
          <div className="intro-lake" aria-hidden="true" />
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="intro-ring"
              style={{ "--r": `var(--i-r${i})`, top: `${IMPACT_Y}%` } as React.CSSProperties}
              aria-hidden="true"
            />
          ))}

          <p className="intro-mark" aria-label="SmartGuard">
            <span aria-hidden="true">SMART</span>
            <span aria-hidden="true">GUARD</span>
          </p>
          <p className="intro-cap intro-cap-low intro-t1" style={beatStyle("t1")}>
            Bình yên bắt đầu từ sự tỉnh táo.
          </p>
          <p className="intro-cap" style={beatStyle("t2")}>
            Có những cuộc gọi, tin nhắn, đường link được gửi đi chỉ để lấy đi niềm tin.
          </p>
          <p className="intro-cap intro-cap-ink" style={beatStyle("t3")}>
            SmartGuard kiểm chứng trước khi bạn tin.
          </p>

          <section className="intro-feat" style={beatStyle("f1")} aria-labelledby="intro-f1">
            <div className="intro-feat-text">
              <p className="intro-eyebrow">01 · Kiểm chứng</p>
              <h2 id="intro-f1">Tra trước khi tin.</h2>
              <p>
                Dán số điện thoại, đường link hoặc số tài khoản. SmartGuard đối chiếu báo cáo của cộng đồng và đồ thị liên kết để
                chấm mức rủi ro trong vài giây.
              </p>
            </div>
            <div className="intro-ui" aria-hidden="true">
              <div className="intro-ui-field">0912 345 678</div>
              <div className="intro-ui-row">
                <span className="intro-ui-dot" style={{ background: RISK.CRITICAL.color }} />
                <b>{RISK.CRITICAL.label}</b>
                <span className="intro-ui-score">
                  <small>Điểm tín nhiệm</small>
                  18/100
                </span>
              </div>
              <p className="intro-ui-note">12 báo cáo từ cộng đồng · liên kết với 3 số tài khoản bị tố cáo</p>
            </div>
          </section>

          <section className="intro-feat" style={beatStyle("f2")} aria-labelledby="intro-f2">
            <div className="intro-feat-text">
              <p className="intro-eyebrow">02 · Gia đình</p>
              <h2 id="intro-f2">Không ai phải xoay xở một mình.</h2>
              <p>
                Kết nối người thân trong một nhóm gia đình. Khi ai đó gặp cuộc gọi đáng ngờ hoặc bấm SOS, cả nhà cùng nhận được
                cảnh báo.
              </p>
            </div>
            <div className="intro-ui" aria-hidden="true">
              <div className="intro-ui-member">
                <span className="intro-ui-av">MẸ</span>
                <span>
                  <b>Mẹ</b>
                  <small>Vừa nhận cuộc gọi nghi lừa đảo · 2 phút trước</small>
                </span>
                <span className="intro-ui-dot" style={{ background: RISK.HIGH_RISK.color }} />
              </div>
              <div className="intro-ui-member">
                <span className="intro-ui-av">BA</span>
                <span>
                  <b>Ba</b>
                  <small>An toàn</small>
                </span>
                <span className="intro-ui-dot" style={{ background: RISK.SAFE.color }} />
              </div>
            </div>
          </section>

          <section className="intro-feat" style={beatStyle("f3")} aria-labelledby="intro-f3">
            <div className="intro-feat-text">
              <p className="intro-eyebrow">03 · Cộng đồng</p>
              <h2 id="intro-f3">Cả khu phố cùng cảnh giác.</h2>
              <p>
                Báo cáo lừa đảo trong bán kính 3 km hiện ngay trên bản đồ, để bạn biết chiêu nào đang nhắm tới nơi mình sống.
              </p>
            </div>
            <div className="intro-ui intro-ui-map" aria-hidden="true">
              <span className="intro-ui-radar" />
              <span className="intro-ui-pin" style={{ left: "32%", top: "38%" }} />
              <span className="intro-ui-pin" style={{ left: "61%", top: "30%" }} />
              <span className="intro-ui-pin" style={{ left: "55%", top: "64%" }} />
              <span className="intro-ui-me" />
              <p className="intro-ui-note">3 km quanh bạn · 5 cảnh báo mới hôm nay</p>
            </div>
          </section>

          <p className="intro-cap intro-cap-low" style={beatStyle("t4")}>
            Và mọi dòng chảy đều về nhà.
          </p>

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
