"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { LocateFixed } from "lucide-react";
import { smartGuardApi } from "@/lib/api";
import { AREA_RADIUS_KM, LOCATE_MESSAGE, alertsAround, formatDistance, locate, toAreaAlerts, type AreaAlert, type LatLng, type LocateError } from "@/lib/area";
import { riskOf } from "@/lib/risk";
import MapBoundary from "./MapBoundary";

const AreaMap = dynamic(() => import("./AreaMap"), {
  ssr: false,
  loading: () => <div className="area-map area-map-wait" aria-hidden="true" />,
});

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; items: AreaAlert[] };

export default function AreaPanel({ autoLocate = false, embedded = false }: { autoLocate?: boolean; embedded?: boolean }) {
  const [center, setCenter] = useState<LatLng | null>(null);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [locating, setLocating] = useState(false);
  const [locErr, setLocErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [focusAlert, setFocusAlert] = useState<{ id: string; seq: number } | null>(null);

  useEffect(() => {
    if (!autoLocate || typeof window === "undefined" || typeof navigator === "undefined" || !navigator.geolocation) return;
    try {
      if (window.sessionStorage.getItem("sg.geo_prompted")) return;
      window.sessionStorage.setItem("sg.geo_prompted", "1");
    } catch {
      return;
    }
    let alive = true;
    locate()
      .then((coords) => {
        if (alive) setCenter(coords);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [autoLocate]);

  useEffect(() => {
    let alive = true;
    setLoad({ state: "loading" });
    smartGuardApi
      .fetchNearbyAlerts()
      .then((d: unknown) => alive && setLoad({ state: "ready", items: toAreaAlerts(d) }))
      .catch(() => alive && setLoad({ state: "error" }));
    return () => {
      alive = false;
    };
  }, [tick]);

  const locateMe = async () => {
    if (locating) return;
    setLocating(true);
    setLocErr(null);
    try {
      setCenter(await locate());
    } catch (e) {
      setLocErr(LOCATE_MESSAGE[(e as LocateError) in LOCATE_MESSAGE ? (e as LocateError) : "unavailable"]);
    } finally {
      setLocating(false);
    }
  };

  const items = useMemo(() => {
    if (load.state !== "ready") return [];
    return center ? alertsAround(load.items, center) : load.items;
  }, [load, center]);

  return (
    <section className={embedded ? "area area-embedded" : "area glass"} aria-labelledby="area-title">
      <div className="area-head">
        <div>
          <h2 id="area-title" className={embedded ? "sr-only" : "area-title"}>
            Bản đồ cảnh báo {AREA_RADIUS_KM} km
          </h2>
          <p className="area-sub">{center ? "Quanh vị trí hiện tại của bạn" : "Đang hiện cảnh báo trên cả nước. Bấm nút vị trí để xem quanh bạn."}</p>
        </div>
        <button type="button" className="area-btn" onClick={locateMe} disabled={locating} data-drop>
          <LocateFixed size={16} aria-hidden="true" />
          {locating ? "Đang lấy vị trí…" : "Dùng vị trí của tôi"}
        </button>
      </div>
      {locErr && (
        <p className="area-note" role="status">
          {locErr}
        </p>
      )}
      <div className="area-mapwrap" role="group" aria-label={`Bản đồ: ${center ? `vòng tròn ${AREA_RADIUS_KM} km và ` : ""}${items.filter((a) => a.lat !== null).length} điểm cảnh báo`}>
        <MapBoundary>
          <AreaMap center={center} alerts={items} focusAlert={focusAlert} onLocate={center ? undefined : () => void locateMe()} />
        </MapBoundary>
      </div>
      {load.state === "loading" && <p className="area-note">Đang tải cảnh báo…</p>}
      {load.state === "error" && (
        <p className="area-note" role="status">
          Chưa tải được cảnh báo khu vực.{" "}
          <button type="button" className="vf-link" onClick={() => setTick((t) => t + 1)}>
            Thử lại
          </button>
        </p>
      )}
      {load.state === "ready" && items.length === 0 && <p className="area-note">{center ? "Chưa có cảnh báo nào trong khu vực này." : "Chưa có cảnh báo nào gần đây."}</p>}
      {items.length > 0 && (
        <ul className="area-list" aria-label="Danh sách cảnh báo">
          {items.map((a) => {
            const hasCoords = a.lat !== null && a.lng !== null;
            const inner = (
              <>
                <span className="bell-dot" style={{ background: riskOf(a.level).color }} aria-hidden="true" />
                <span className="area-text">
                  {a.title}
                  <span className="sr-only">, mức {riskOf(a.level).label}</span>
                </span>
                <span className="area-dist">{formatDistance(a.distance_meters)}</span>
              </>
            );
            return (
              <li key={a.id} className={hasCoords ? "area-li-pin" : undefined}>
                {hasCoords ? (
                  <button
                    type="button"
                    className="area-item-btn"
                    onClick={() => setFocusAlert((prev) => ({ id: a.id, seq: (prev?.seq ?? 0) + 1 }))}
                  >
                    {inner}
                  </button>
                ) : (
                  inner
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
