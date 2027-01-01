"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { AREA_RADIUS_KM, VIETNAM_BOUNDS, formatDistance, type AreaAlert, type LatLng } from "@/lib/area";
import { riskOf } from "@/lib/risk";
import { STREET_TILES } from "./tiles";

export const PIN_RED = "#e5484d";
const USER_BLUE = "#1a73e8";

const SATELLITE_TILES = {
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
};

type MapType = "street" | "satellite";

interface Props {
  center: LatLng | null;
  alerts: AreaAlert[];
  focusAlert?: { id: string; seq: number } | null;
  onLocate?: () => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildPopupHtml(a: AreaAlert): string {
  const risk = riskOf(a.level);
  const dist = formatDistance(a.distance_meters);
  const meta = dist ? `${risk.label} · ${dist}` : risk.label;
  const gmHref = `https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`;
  return `<div class="gm-pop"><div class="gm-pop-title">${escapeHtml(a.title)}</div><div class="gm-pop-meta"><span class="gm-pop-dot" style="background:${risk.color}"></span><span>${escapeHtml(meta)}</span></div><a class="gm-pop-link" href="${gmHref}" target="_blank" rel="noopener noreferrer">Mở trên Google Maps &nearr;</a></div>`;
}

export default function AreaMap({ center, alerts, focusAlert, onLocate }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const initialCenter = useRef(center);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<Map<string, L.CircleMarker>>(new Map());
  const alertsRef = useRef<AreaAlert[]>(alerts);
  const fittedCenterRef = useRef<string | null>(null);
  const mountedTilesRef = useRef(false);

  const [mapType, setMapType] = useState<MapType>("street");
  const [isFull, setIsFull] = useState(false);

  alertsRef.current = alerts;

  useEffect(() => {
    if (!box.current) return;
    const at = initialCenter.current;
    const m = L.map(box.current, {
      center: at ? [at.lat, at.lng] : [16, 106.5],
      zoom: at ? 14 : 5,
      zoomSnap: 0.25,
      zoomDelta: 1,
      wheelPxPerZoomLevel: 60,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      touchZoom: true,
      boxZoom: true,
      keyboard: true,
      dragging: true,
      inertia: true,
      inertiaDeceleration: 3000,
      zoomControl: false,
      attributionControl: true,
    });
    const tiles = L.tileLayer(STREET_TILES.url, {
      maxZoom: 19,
      attribution: STREET_TILES.attribution,
    });
    tiles.addTo(m);
    tileRef.current = tiles;
    mountedTilesRef.current = true;
    const markers = markersRef.current;
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      map.current = null;
      layer.current = null;
      tileRef.current = null;
      mountedTilesRef.current = false;
      fittedCenterRef.current = null;
      markers.clear();
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !mountedTilesRef.current) return;
    const spec = mapType === "satellite" ? SATELLITE_TILES : STREET_TILES;
    if (tileRef.current && typeof tileRef.current.setUrl === "function") {
      tileRef.current.setUrl(spec.url);
      return;
    }
    tileRef.current?.remove?.();
    const next = L.tileLayer(spec.url, { maxZoom: 19, attribution: spec.attribution });
    next.addTo(m);
    tileRef.current = next;
  }, [mapType]);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    markersRef.current.clear();
    const radius = AREA_RADIUS_KM * 1000;
    if (center) {
      L.circle([center.lat, center.lng], {
        radius,
        color: USER_BLUE,
        weight: 2,
        fillColor: USER_BLUE,
        fillOpacity: 0.08,
      }).addTo(g);
      const me = L.circleMarker([center.lat, center.lng], {
        radius: 8,
        color: "#fff",
        weight: 3,
        fillColor: USER_BLUE,
        fillOpacity: 1,
      })
        .bindTooltip("Vị trí của bạn")
        .addTo(g);
      if (typeof me.bindPopup === "function") {
        const gmMe = `https://www.google.com/maps/search/?api=1&query=${center.lat},${center.lng}`;
        me.bindPopup(
          `<div class="gm-pop"><div class="gm-pop-title">Vị trí của bạn</div><div class="gm-pop-meta"><span class="gm-pop-dot" style="background:${USER_BLUE}"></span><span>Bán kính quét ${AREA_RADIUS_KM} km</span></div><a class="gm-pop-link" href="${gmMe}" target="_blank" rel="noopener noreferrer">Mở trên Google Maps &nearr;</a></div>`,
          { className: "gm-popup", closeButton: true },
        );
      }
    }

    for (const a of alerts) {
      if (a.lat === null || a.lng === null) continue;
      const dist = formatDistance(a.distance_meters);
      const pin = L.circleMarker([a.lat, a.lng], {
        radius: 9,
        color: "#fff",
        weight: 2.5,
        fillColor: PIN_RED,
        fillOpacity: 0.96,
      })
        .bindTooltip(dist ? `${a.title} · ${dist}` : a.title)
        .addTo(g);
      if (typeof pin.bindPopup === "function") {
        pin.bindPopup(buildPopupHtml(a), { className: "gm-popup", closeButton: true, autoPan: true });
      }
      if (typeof pin.on === "function") {
        const lat = a.lat;
        const lng = a.lng;
        pin.on("click", () => {
          const targetZoom = typeof m.getZoom === "function" ? Math.max(m.getZoom(), 15) : 15;
          if (typeof m.flyTo === "function") m.flyTo([lat, lng], targetZoom, { duration: 0.45 });
        });
      }
      markersRef.current.set(a.id, pin);
    }

    const centerKey = center ? `${center.lat},${center.lng}` : "all";
    if (fittedCenterRef.current !== centerKey) {
      fittedCenterRef.current = centerKey;
      if (center) m.fitBounds(L.latLng(center.lat, center.lng).toBounds(radius * 2), { padding: [12, 12] });
      else m.fitBounds(VIETNAM_BOUNDS);
    }
  }, [center, alerts]);

  useEffect(() => {
    const m = map.current;
    if (!m || !focusAlert) return;
    const target = alertsRef.current.find((a) => a.id === focusAlert.id);
    if (!target || target.lat === null || target.lng === null) return;
    const targetZoom = typeof m.getZoom === "function" ? Math.max(m.getZoom(), 16) : 16;
    if (typeof m.flyTo === "function") m.flyTo([target.lat, target.lng], targetZoom, { duration: 0.5 });
    else if (typeof m.setView === "function") m.setView([target.lat, target.lng], targetZoom);
    const pin = markersRef.current.get(target.id);
    pin?.openPopup?.();
  }, [focusAlert]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement && document.fullscreenElement === wrapRef.current);
      setIsFull(active);
      requestAnimationFrame(() => map.current?.invalidateSize?.());
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFull && !document.fullscreenElement) {
        setIsFull(false);
        requestAnimationFrame(() => map.current?.invalidateSize?.());
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKey);
    };
  }, [isFull]);

  const recenter = useCallback(() => {
    onLocate?.();
    const m = map.current;
    if (!m) return;
    const bounds = center ? L.latLng(center.lat, center.lng).toBounds(AREA_RADIUS_KM * 2000) : VIETNAM_BOUNDS;
    if (typeof m.flyToBounds === "function") m.flyToBounds(bounds, { padding: [12, 12], duration: 0.5 });
    else m.fitBounds(bounds, { padding: [12, 12] });
  }, [center, onLocate]);

  const toggleFullscreen = useCallback(async () => {
    const el = wrapRef.current;
    if (!el || typeof document === "undefined") return;
    if (document.fullscreenElement === el) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (!isFull && typeof el.requestFullscreen === "function") {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        setIsFull(true);
      }
    } else {
      setIsFull((v) => !v);
    }
    requestAnimationFrame(() => map.current?.invalidateSize?.());
  }, [isFull]);

  return (
    <div ref={wrapRef} className={isFull ? "area-gm area-gm-expanded" : "area-gm"}>
      <div ref={box} className="area-map" data-map-type={mapType} data-testid="area-map" />

      <div className="gm-types" role="group" aria-label="Kiểu bản đồ">
        <button
          type="button"
          className="gm-type-btn"
          aria-pressed={mapType === "street"}
          onClick={() => setMapType("street")}
        >
          Bản đồ
        </button>
        <button
          type="button"
          className="gm-type-btn"
          aria-pressed={mapType === "satellite"}
          onClick={() => setMapType("satellite")}
        >
          Vệ tinh
        </button>
      </div>

      <button
        type="button"
        className="gm-ctrl-btn gm-fs-btn"
        aria-label={isFull ? "Thoát toàn màn hình bản đồ" : "Toàn màn hình bản đồ"}
        onClick={() => void toggleFullscreen()}
      >
        {isFull ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M8 3v5H3M16 3v5h5M8 21v-5H3M16 21v-5h5" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M3 8V3h5M21 8V3h-5M3 16v5h5M21 16v5h-5" />
          </svg>
        )}
      </button>

      <div className="gm-dock-br">
        <button
          type="button"
          className="gm-ctrl-btn gm-locate-btn"
          aria-label="Về tâm vị trí trên bản đồ"
          onClick={recenter}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
            <circle cx="12" cy="12" r="7" />
            <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
        </button>
        <div className="gm-zoom-stack" role="group" aria-label="Thu phóng bản đồ">
          <button
            type="button"
            className="gm-ctrl-btn"
            aria-label="Phóng to bản đồ"
            onClick={() => map.current?.zoomIn?.(1)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <span className="gm-zoom-div" aria-hidden="true" />
          <button
            type="button"
            className="gm-ctrl-btn"
            aria-label="Thu nhỏ bản đồ"
            onClick={() => map.current?.zoomOut?.(1)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
              <path d="M5 12h14" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
