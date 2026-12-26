"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RISK } from "@/lib/risk";
import { createIntroGl, type IntroGl } from "@/lib/introGl";
import {
  CLIPS,
  CUTS,
  IMPACT_Y,
  INTRO_END,
  INTRO_EVENT,
  approach,
  cutState,
  hasSeenIntro,
  introFrame,
  markIntroSeen,
  revealMask,
  type IntroFrame,
} from "@/lib/intro";

type Videos = Record<string, HTMLVideoElement | null>;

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

function drawGl(gl: IntroGl | null, stage: HTMLElement | null, videos: Videos, f: IntroFrame) {
  if (!gl) return;
  const a = f.clips[f.shot.from];
  const b = f.shot.to === null ? null : f.clips[f.shot.to];
  const ea = videos[a.id];
  const eb = b ? videos[b.id] : null;
  if (!ea) return;
  const cut = b && eb ? CUTS[f.shot.mode - 1] : null;
  const ok = gl.draw({
    a: { el: ea, scale: a.scale, x: a.x, y: a.y },
    b: b && eb ? { el: eb, scale: b.scale, x: b.x, y: b.y } : null,
    t: f.shot.t,
    cut: cut ? { ...cutState(cut, f.shot.t), shade: cut.shade, from: cut.from, dir: cut.dir, soft: cut.soft } : null,
  });
  if (ok) stage?.classList.add("intro-gl-on");
}

function paint(root: HTMLElement | null, stage: HTMLElement | null, videos: Videos, f: IntroFrame, gl: IntroGl | null) {
  for (const c of f.clips) {
    const v = videos[c.id];
    if (!v) continue;
    v.style.visibility = c.on ? "visible" : "hidden";
    v.style.opacity = String(c.alpha);
    v.style.transform = `translate(${c.x}%, ${c.y}%) scale(${c.scale})`;
    if (c.on && Math.abs(v.currentTime - c.time) > 0.02) {
      try {
        v.currentTime = c.time;
      } catch {
        continue;
      }
    }
  }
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
  drawGl(gl, stage, videos, f);
}

export default function IntroOverlay() {
  const pathname = usePathname();
  const reduce = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const videos = useRef<Videos>({});
  const canvas = useRef<HTMLCanvasElement>(null);
  const gl = useRef<IntroGl | null>(null);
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

  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    cur.current = 0;
    target.current = 0;
    root.current?.focus({ preventScroll: true });
    gl.current = canvas.current ? createIntroGl(canvas.current) : null;
    last.current = introFrame(0);
    paint(root.current, stage.current, videos.current, last.current, gl.current);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      gl.current?.dispose();
      gl.current = null;
      html.style.overflow = prev;
      delete html.dataset.intro;
      document.getElementById("main")?.focus({ preventScroll: true });
    };
  }, [open, close]);

  const tick = useCallback(() => {
    frame.current = 0;
    cur.current = approach(cur.current, target.current);
    last.current = introFrame(cur.current);
    paint(root.current, stage.current, videos.current, last.current, gl.current);
    if (cur.current >= INTRO_END) {
      close();
      return;
    }
    if (cur.current !== target.current) frame.current = requestAnimationFrame(tick);
  }, [close]);

  const redraw = useCallback(() => {
    if (last.current) drawGl(gl.current, stage.current, videos.current, last.current);
  }, []);

  const onScroll = useCallback(() => {
    const el = root.current;
    if (!el) return;
    target.current = el.scrollTop / (el.scrollHeight - el.clientHeight);
    if (!frame.current) frame.current = requestAnimationFrame(tick);
  }, [tick]);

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
          {!reduce &&
            CLIPS.map((c, i) => (
              <video
                key={c.id}
                ref={(el) => {
                  videos.current[c.id] = el;
                }}
                className="intro-clip"
                src={`/intro/${c.id}.mp4`}
                poster={`/intro/${c.id}.jpg`}
                muted
                playsInline
                preload="auto"
                aria-hidden="true"
                tabIndex={-1}
                style={{ visibility: i === 0 ? "visible" : "hidden" }}
                onSeeked={redraw}
                onLoadedData={redraw}
              />
            ))}
          {!reduce && <canvas ref={canvas} className="intro-gl" aria-hidden="true" />}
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
            Mỗi ngày, hàng nghìn cuộc gọi, tin nhắn và đường link được gửi đi chỉ để lấy đi niềm tin.
          </p>
          <p className="intro-cap intro-cap-ink" style={beatStyle("t3")}>
            SmartGuard giúp bạn nhìn rõ trước khi tin.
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
                <span className="intro-ui-score">18/100</span>
              </div>
              <p className="intro-ui-note">12 báo cáo từ cộng đồng · liên kết với 3 số tài khoản bị tố cáo</p>
            </div>
          </section>

          <section className="intro-feat" style={beatStyle("f2")} aria-labelledby="intro-f2">
            <div className="intro-feat-text">
              <p className="intro-eyebrow">02 · Cảnh báo quanh bạn</p>
              <h2 id="intro-f2">Cả khu phố cùng cảnh giác.</h2>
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

          <section className="intro-feat" style={beatStyle("f3")} aria-labelledby="intro-f3">
            <div className="intro-feat-text">
              <p className="intro-eyebrow">03 · Gia đình</p>
              <h2 id="intro-f3">Không ai phải xoay xở một mình.</h2>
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

          <p className="intro-cap intro-cap-low" style={beatStyle("t4")}>
            Mọi dòng chảy đều về nhà.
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
