"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { smartGuardApi } from "@/lib/api";
import { riskOf } from "@/lib/risk";

interface Alert {
  id: string;
  title: string;
  distance_meters: number;
  level: string | null;
}

type Load = { state: "idle" } | { state: "loading" } | { state: "error" } | { state: "ready"; items: Alert[] };

function toAlerts(data: unknown): Alert[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter((a) => a && typeof a === "object" && typeof a.id === "string" && typeof a.title === "string")
    .map((a) => ({
      id: a.id,
      title: a.title,
      distance_meters: Number.isFinite(a.distance_meters) ? a.distance_meters : NaN,
      level: typeof a.risk_level === "string" ? a.risk_level : null,
    }));
}

const distance = (m: number) => (!Number.isFinite(m) ? "" : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} km`);

/** Chuông thông báo: mở danh sách cảnh báo lừa đảo trong bán kính 3 km. Tải khi mở lần đầu. */
export default function NotifyBell() {
  const [open, setOpen] = useState(false);
  const [load, setLoad] = useState<Load>({ state: "idle" });
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const fetchAlerts = () => {
    setLoad({ state: "loading" });
    smartGuardApi
      .fetchNearbyAlerts()
      .then((d: unknown) => setLoad({ state: "ready", items: toAlerts(d) }))
      .catch(() => setLoad({ state: "error" }));
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && (load.state === "idle" || load.state === "error")) fetchAlerts();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const items = load.state === "ready" ? load.items : [];

  return (
    <div className="bell" ref={wrap}>
      <button
        ref={btn}
        type="button"
        className="btn btn-icon glass tbar-btn"
        data-drop
        data-trail
        aria-label="Thông báo"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={toggle}
      >
        <Bell size={18} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="bell-panel glass" role="region" aria-label="Cảnh báo trong bán kính 3 km">
          <p className="bell-title">Cảnh báo quanh bạn (3 km)</p>
          {load.state === "loading" && <p className="bell-muted">Đang tải…</p>}
          {load.state === "error" && (
            <p className="bell-muted">
              Chưa tải được cảnh báo.{" "}
              <button type="button" className="bell-retry" onClick={fetchAlerts}>
                Thử lại
              </button>
            </p>
          )}
          {load.state === "ready" && items.length === 0 && <p className="bell-muted">Chưa có cảnh báo nào quanh khu vực.</p>}
          {items.length > 0 && (
            <ul className="bell-list">
              {items.map((a) => (
                <li key={a.id}>
                  <span className="bell-dot" style={{ background: riskOf(a.level).color }} aria-hidden="true" />
                  <span className="bell-text">{a.title}</span>
                  <span className="bell-dist">{distance(a.distance_meters)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
