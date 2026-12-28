"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowRight, Pause, Play } from "lucide-react";
import { bindJourney, duration, type FilmState } from "./journeyMotion";
import "./intro.css";

const viewed = "smartguard.intro.v1";
const scenes = [
  { name: "peak", title: "SmartGuard", text: "Bình yên bắt đầu từ sự tỉnh táo." },
  { name: "cloud", title: "Có những cuộc gọi, những tin nhắn, những đường link…", text: "Được gửi đi chỉ để lấy mất niềm tin." },
  { name: "forest", title: "Nhìn rõ điều ẩn sau.", text: "Kiểm chứng số điện thoại, tài khoản ngân hàng, đường dẫn và mã QR trước khi đặt niềm tin." },
  { name: "river", title: "Kết nối để bảo vệ nhau.", text: "Mỗi cảnh báo được chia sẻ hôm nay có thể giúp một người tránh khỏi rủi ro ngày mai." },
  { name: "falls", title: "Khi nguy hiểm đến gần.", text: "SmartGuard giúp bạn nhận biết những cảnh báo trong bán kính 3 km quanh mình." },
  { name: "leaf", title: "Vì những người bạn yêu thương.", text: "Sự an tâm của bạn cũng là sự bình yên của gia đình." },
  { name: "lake", title: "SmartGuard", text: "An tâm trong thế giới số." },
];

function Journey() {
  const path = usePathname();
  const replay = useSearchParams().get("intro") === "1";
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const controls = useRef({ toggle() {}, grab() {} });
  const [open, setOpen] = useState(false);
  const [film, setFilm] = useState<FilmState>("waiting");
  useEffect(() => {
    if (path !== "/") return;
    try {
      if (!replay && (localStorage.getItem(viewed) || location.search || location.hash)) return;
    } catch {
      if (!replay) return;
    }
    setOpen(true);
    return () => setOpen(false);
  }, [path, replay]);

  const finish = useCallback(() => {
    try {
      localStorage.setItem(viewed, "1");
    } catch {}
    finished.current = true;
    setOpen(false);
    if (replay) router.replace("/", { scroll: false });
  }, [replay, router]);

  useEffect(() => {
    const modal = dialog.current;
    const track = scroll.current;
    if (!open || !modal || !track) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    modal.showModal();
    setFilm("waiting");
    const { unbind, ...rest } = bindJourney(modal, track, finish, setFilm);
    controls.current = rest;
    return () => {
      unbind();
      modal.close();
      if (!finished.current) return;
      finished.current = false;
      document.getElementById("main")?.focus({ preventScroll: true });
    };
  }, [open, finish]);

  function advance(amount: number) {
    const track = scroll.current;
    if (!track) return;
    controls.current.grab();
    track.scrollBy({
      top: amount * track.clientHeight,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  if (!open) return null;
  return (
    <dialog ref={dialog} className="journey" aria-label="Giới thiệu SmartGuard"
      onCancel={(event) => { event.preventDefault(); finish(); }}
      onKeyDown={(event) => {
        const distances: Record<string, number> = {
          ArrowDown: .3, ArrowRight: .3, ArrowUp: -.3, ArrowLeft: -.3,
          PageDown: 1, PageUp: -1, Home: -duration, End: duration,
        };
        if (event.key in distances) {
          event.preventDefault();
          advance(distances[event.key]);
        }
      }}>
      <div className="journey-landscape" aria-hidden="true">
        {[...scenes.slice(0, 5), { name: "forest" }, ...scenes.slice(5)].map(({name}, index) => (
          <div key={index} className={'journey-scene j-' + name}>
            <div className={name === "lake" ? "journey-photo sea" : "journey-photo"} />
            {index < 2 && <div className="journey-mist" />}
          </div>
        ))}
        <div className="journey-flight">
          <canvas hidden />
          <video muted playsInline preload="metadata" disablePictureInPicture />
        </div>
        <div className="journey-spray">
          {Array.from({ length: 36 }, (_, index) => <i key={index} />)}
        </div>
        <div className="journey-drop" />
        <div className="journey-wave" />
      </div>
      <div className="day-titles" aria-hidden="true">
        <div className="day-title day-start">SmartGuard<small>Bình yên bắt đầu từ sự tỉnh táo.</small></div>
        <div className="day-title day-cloud">Nhìn rõ <em>điều ẩn sau.</em></div>
        <div className="day-title day-river">Kết nối để <em>bảo vệ nhau.</em><small>Chia sẻ cảnh báo để cộng đồng cùng tránh rủi ro.</small></div>
        <div className="day-title day-alert">Khi <em>nguy hiểm</em> đến gần.</div>
        <div className="day-title day-pause">Dừng lại một nhịp.</div>
        <div className="day-title day-trees">Kiểm tra trước khi chuyển tiền.<small>Tra số điện thoại, số tài khoản hoặc quét mã QR với SmartGuard.</small></div>
        <div className="day-title day-family">Một lời cảnh báo,<br />thêm bình an cho <em>người thân.</em></div>
        <span className="day-brand">SmartGuard</span>
        <span className="day-tagline">An tâm trong thế giới số.</span>
        <div className="day-flare" />
      </div>
      {scenes.map(({name, title, text}) => (
        <section key={name} className={'journey-copy j-' + name}>
          <h2>{title}</h2>
          <p>{text}</p>
        </section>
      ))}
      <p className="journey-quote">Mọi dòng chảy đều về nhà.</p>
      <div className="journey-scroll" ref={scroll} aria-hidden="true" tabIndex={-1}>
        <div style={{ height: (duration + 1) * 100 + "%" }} />
      </div>
      <div className="journey-head">
        <span className="font-display" aria-hidden="true">SmartGuard</span>
        <div className="journey-tools">
          {film !== "waiting" && (
            <button className="journey-play" onClick={() => controls.current.toggle()}
              aria-label={film === "paused" ? "Chạy tiếp" : "Tạm dừng"}>
              {film === "paused" ? <Play size={16} /> : <Pause size={16} />}
            </button>
          )}
          <button onClick={finish}>Bỏ qua <ArrowRight size={16} /></button>
        </div>
      </div>
      <button className="journey-hint" onClick={() => advance(1)}>
        Cuộn để khám phá <ArrowDown size={18} />
      </button>

    </dialog>
  );
}

export default function Intro() {
  return <Suspense fallback={null}><Journey /></Suspense>;
}
