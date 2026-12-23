"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { AREA_RADIUS_KM, formatDistance, type AreaAlert, type LatLng } from "@/lib/area";

export const PIN_RED = "#e5484d";
const USER_BLUE = "#2f6feb";

interface Props {
  center: LatLng;
  alerts: AreaAlert[];
}

export default function AreaMap({ center, alerts }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const initialCenter = useRef(center);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { center: [initialCenter.current.lat, initialCenter.current.lng], zoom: 14, zoomSnap: 0.25, scrollWheelZoom: false, attributionControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      map.current = null;
      layer.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const radius = AREA_RADIUS_KM * 1000;
    L.circle([center.lat, center.lng], {
      radius,
      color: USER_BLUE,
      weight: 2,
      fillColor: USER_BLUE,
      fillOpacity: 0.08,
    }).addTo(g);
    L.circleMarker([center.lat, center.lng], { radius: 7, color: "#fff", weight: 2, fillColor: USER_BLUE, fillOpacity: 1 })
      .bindTooltip("Vị trí của bạn")
      .addTo(g);
    for (const a of alerts) {
      if (a.lat === null || a.lng === null) continue;
      const dist = formatDistance(a.distance_meters);
      L.circleMarker([a.lat, a.lng], { radius: 9, color: "#fff", weight: 2, fillColor: PIN_RED, fillOpacity: 0.95 })
        .bindTooltip(dist ? `${a.title} · ${dist}` : a.title)
        .addTo(g);
    }

    m.fitBounds(L.latLng(center.lat, center.lng).toBounds(radius * 2), { padding: [12, 12] });
  }, [center, alerts]);

  return <div ref={box} className="area-map" data-testid="area-map" />;
}
