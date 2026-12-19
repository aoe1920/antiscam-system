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

/**
 * Bản đồ OpenStreetMap: vòng tròn bán kính 3 km quanh tâm và ghim đỏ cho từng cảnh báo có tọa độ.
 * Tạo bản đồ một lần, sau đó chỉ vẽ lại lớp vòng tròn và ghim khi dữ liệu đổi.
 */
export default function AreaMap({ center, alerts }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!box.current) return;
    // Đặt góc nhìn ngay khi tạo: Leaflet chỉ gắn các lớp vào bản đồ sau khi bản đồ có góc nhìn
    const m = L.map(box.current, { center: [center.lat, center.lng], zoom: 14, zoomSnap: 0.25, scrollWheelZoom: false, attributionControl: true });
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
    // Bản đồ chỉ tạo một lần; tâm về sau cập nhật ở effect bên dưới
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    // Tính khung từ tâm và bán kính, không hỏi lớp vòng tròn (lớp đó chưa có tọa độ màn hình khi bản đồ chưa sẵn sàng)
    m.fitBounds(L.latLng(center.lat, center.lng).toBounds(radius * 2), { padding: [12, 12] });
  }, [center, alerts]);

  return <div ref={box} className="area-map" data-testid="area-map" />;
}
