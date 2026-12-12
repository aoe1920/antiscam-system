"use client";

import { useEffect, useRef } from "react";
import {
  RING_STAGGER_MS,
  SPLASH_DELAY_MS,
  TRAIL_BG,
  TrailPoint,
  pointerPercent,
  prefersCalm,
  shouldSpawnWake,
  splashRingSizes,
} from "@/lib/water";

function spawn(host: HTMLElement, cls: string, x: number, y: number, size?: number, delay?: number) {
  const el = document.createElement("span");
  el.className = cls;
  el.setAttribute("aria-hidden", "true");
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  if (size) {
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
  }
  if (delay) el.style.animationDelay = `${delay}ms`;
  el.addEventListener("animationend", () => el.remove());
  host.appendChild(el);
  return el;
}

function isDisabled(el: HTMLElement) {
  return el.matches(":disabled") || el.getAttribute("aria-disabled") === "true";
}

/** Giọt nước rơi vào chậu: giọt rơi, loé sáng, 3 vòng sóng, phần tử nhún nhẹ. */
export function splashAt(host: HTMLElement, x: number, y: number) {
  const rect = host.getBoundingClientRect();
  spawn(host, "wfx-drop", x, y);
  window.setTimeout(() => {
    spawn(host, "wfx-splash", x, y);
    splashRingSizes(rect).forEach((size, i) => spawn(host, "wfx-ring", x, y, size, i * RING_STAGGER_MS));
    if (typeof host.animate === "function") {
      host.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(.965)", offset: 0.2 },
          { transform: "scale(1.012)", offset: 0.5 },
          { transform: "scale(.996)", offset: 0.78 },
          { transform: "scale(1)" },
        ],
        { duration: 650, easing: "ease-out" },
      );
    }
  }, SPLASH_DELAY_MS);
}

/**
 * Gắn hiệu ứng nước cho toàn trang:
 * - phần tử có `data-drop`: giọt nước rơi khi bấm
 * - phần tử có `data-trail`: vệt nước và ánh sáng theo con trỏ khi rê chuột
 */
export default function WaterFx() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const last = new WeakMap<HTMLElement, TrailPoint>();

    const onDown = (e: PointerEvent) => {
      const host = (e.target as Element | null)?.closest<HTMLElement>("[data-drop]");
      if (!host || isDisabled(host) || prefersCalm()) return;
      const r = host.getBoundingClientRect();
      splashAt(host, e.clientX - r.left, e.clientY - r.top);
    };

    // Bấm bằng bàn phím (Enter, Space) tạo click có detail = 0: giọt rơi vào giữa
    const onClick = (e: MouseEvent) => {
      if (e.detail !== 0) return;
      const host = (e.target as Element | null)?.closest<HTMLElement>("[data-drop]");
      if (!host || isDisabled(host) || prefersCalm()) return;
      const r = host.getBoundingClientRect();
      splashAt(host, r.width / 2, r.height / 2);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const host = (e.target as Element | null)?.closest<HTMLElement>("[data-trail]");
      if (!host) {
        // Ngoài các khối kính: vân nước lan trên mặt hồ (lớp nằm dưới nội dung, trên ảnh nền).
        const sea = layer.current;
        if (!sea || prefersCalm()) return;
        const p = { x: e.clientX, y: e.clientY, t: performance.now() };
        if (shouldSpawnWake(last.get(sea), p, sea.childElementCount, TRAIL_BG)) {
          spawn(sea, "wfx-ripple", p.x, p.y);
          last.set(sea, p);
        }
        return;
      }
      const r = host.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const { mx, my } = pointerPercent(x, y, r);
      host.style.setProperty("--mx", mx);
      host.style.setProperty("--my", my);
      if (prefersCalm()) return;
      const next = { x, y, t: performance.now() };
      if (shouldSpawnWake(last.get(host), next, host.querySelectorAll(":scope > .wfx-wake").length)) {
        spawn(host, "wfx-wake", x, y);
        last.set(host, next);
      }
    };

    document.addEventListener("pointerdown", onDown);
    document.addEventListener("click", onClick);
    document.addEventListener("pointermove", onMove);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("click", onClick);
      document.removeEventListener("pointermove", onMove);
    };
  }, []);

  return <div ref={layer} className="sea-fx" aria-hidden="true" />;
}
