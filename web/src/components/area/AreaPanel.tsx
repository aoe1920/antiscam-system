"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { LocateFixed } from "lucide-react";
import { smartGuardApi } from "@/lib/api";
import { AREA_RADIUS_KM, DEFAULT_CENTER, LOCATE_MESSAGE, formatDistance, locate, toAreaAlerts, type AreaAlert, type LatLng, type LocateError } from "@/lib/area";
import { riskOf } from "@/lib/risk";
import MapBoundary from "./MapBoundary";

const AreaMap = dynamic(() => import("./AreaMap"), {
  ssr: false,
  loading: () => <div className="area-map area-map-wait" aria-hidden="true" />,
});

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; items: AreaAlert[] };

/** Bảng cảnh báo khu vực: bản đồ 3 km và danh sách chữ tương ứng (cho người không xem được bản đồ). */
export default function AreaPanel() {
  const [center, setCenter] = useState<LatLng>(DEFAULT_CENTER);
  const [mine, setMine] = useState(false);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [locating, setLocating] = useState(false);
  const [locErr, setLocErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoad({ state: "loading" });
    smartGuardApi
      .fetchNearbyAlerts(center.lat, center.lng, AREA_RADIUS_KM)
      .then((d: unknown) => alive && setLoad({ state: "ready", items: toAreaAlerts(d) }))
      .catch(() => alive && setLoad({ state: "error" }));
    return () => {
      alive = false;
    };
  }, [center, tick]);

  const useMine = async () => {
    if (locating) return;
    setLocating(true);
    setLocErr(null);
    try {
      setCenter(await locate());
      setMine(true);
    } catch (e) {
      setLocErr(LOCATE_MESSAGE[(e as LocateError) in LOCATE_MESSAGE ? (e as LocateError) : "unavailable"]);
    } finally {
      setLocating(false);
    }
  };

  const items = load.state === "ready" ? load.items : [];

  return (
    <section className="area glass" aria-labelledby="area-title">
      <div className="area-head">
        <div>
          <h2 id="area-title" className="area-title">
            Bản đồ cảnh báo {AREA_RADIUS_KM} km
          </h2>
          <p className="area-sub">{mine ? "Quanh vị trí hiện tại của bạn" : "Quanh ĐH Khoa học Tự nhiên, Q.5 (mặc định)"}</p>
        </div>
        <button type="button" className="area-btn" onClick={useMine} disabled={locating} data-drop>
          <LocateFixed size={16} aria-hidden="true" />
          {locating ? "Đang lấy vị trí…" : "Dùng vị trí của tôi"}
        </button>
      </div>
      {locErr && (
        <p className="area-note" role="status">
          {locErr}
        </p>
      )}
      <div className="area-mapwrap" role="group" aria-label={`Bản đồ: vòng tròn ${AREA_RADIUS_KM} km và ${items.filter((a) => a.lat !== null).length} điểm cảnh báo`}>
        <MapBoundary>
          <AreaMap center={center} alerts={items} />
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
      {load.state === "ready" && items.length === 0 && <p className="area-note">Chưa có cảnh báo nào trong khu vực này.</p>}
      {items.length > 0 && (
        <ul className="area-list" aria-label="Danh sách cảnh báo">
          {items.map((a) => (
            <li key={a.id}>
              <span className="bell-dot" style={{ background: riskOf(a.level).color }} aria-hidden="true" />
              <span className="area-text">
                {a.title}
                <span className="sr-only">, mức {riskOf(a.level).label}</span>
              </span>
              <span className="area-dist">{formatDistance(a.distance_meters)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
