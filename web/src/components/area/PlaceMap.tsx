"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { VIETNAM_BOUNDS, type LatLng } from "@/lib/area";
import { STREET_TILES } from "./tiles";

const PIN = "#e5484d";

export interface PlaceView extends LatLng {
  zoom: number;
}

interface Props {
  value: LatLng | null;
  view: PlaceView | null;
  onPick: (at: LatLng) => void;
}

export default function PlaceMap({ value, view, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pin = useRef<L.CircleMarker | null>(null);
  const start = useRef<PlaceView | null>(view ?? (value ? { ...value, zoom: 14 } : null));
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { center: [16, 106.5], zoom: 5, zoomControl: false });
    if (start.current) m.setView([start.current.lat, start.current.lng], start.current.zoom);
    else m.fitBounds(VIETNAM_BOUNDS);
    L.control.zoom({ zoomInTitle: "Phóng to", zoomOutTitle: "Thu nhỏ" }).addTo(m);
    L.tileLayer(STREET_TILES.url, { maxZoom: 19, attribution: STREET_TILES.attribution }).addTo(m);
    m.on("click", (e: L.LeafletMouseEvent) => {
      const at = e.latlng.wrap();
      pick.current({ lat: at.lat, lng: at.lng });
    });
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
      pin.current = null;
    };
  }, []);

  useEffect(() => {
    if (view) map.current?.setView([view.lat, view.lng], view.zoom);
  }, [view]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    pin.current?.remove();
    pin.current = value
      ? L.circleMarker([value.lat, value.lng], { radius: 11, color: "#fff", weight: 3, fillColor: PIN, fillOpacity: 1 }).addTo(m)
      : null;
  }, [value]);

  return <div ref={box} className="area-map pl-map" data-testid="place-map" />;
}
