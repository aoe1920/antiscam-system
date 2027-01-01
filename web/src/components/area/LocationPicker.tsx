"use client";

import { useId, useState } from "react";
import dynamic from "next/dynamic";
import { LocateFixed, X } from "lucide-react";
import { LOCATE_MESSAGE, VIETNAM_BOUNDS, locate, type LatLng, type LocateError } from "@/lib/area";
import { PROVINCES, describePlace } from "@/lib/places";
import MapBoundary from "./MapBoundary";
import type { PlaceView } from "./PlaceMap";

const PlaceMap = dynamic(() => import("./PlaceMap"), {
  ssr: false,
  loading: () => <div className="area-map pl-map" aria-hidden="true" />,
});

const PROVINCE_ZOOM = 10;
const PLACE_ZOOM = 13;
const OUTSIDE = "Nơi này nằm ngoài Việt Nam, hãy chọn lại.";

interface Props {
  value: LatLng | null;
  onChange: (at: LatLng | null) => void;
  disabled?: boolean;
  allowGps?: boolean;
  compact?: boolean;
}

const inBounds = ({ lat, lng }: LatLng) => {
  const [[south, west], [north, east]] = VIETNAM_BOUNDS;
  return lat >= south && lat <= north && lng >= west && lng <= east;
};

export default function LocationPicker({ value, onChange, disabled, allowGps = true, compact = false }: Props) {
  const id = useId();
  const [province, setProvince] = useState("");
  const [place, setPlace] = useState("");
  const [view, setView] = useState<PlaceView | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const places = PROVINCES.find((p) => p.name === province)?.places ?? [];

  const choose = (at: LatLng, zoom?: number) => {
    if (!inBounds(at)) return setError(OUTSIDE);
    setError(null);
    if (zoom) setView({ ...at, zoom });
    onChange(at);
  };

  const pickProvince = (name: string) => {
    setProvince(name);
    setPlace("");
    setError(null);
    const first = PROVINCES.find((p) => p.name === name)?.places[0];
    if (first) setView({ lat: first[1], lng: first[2], zoom: PROVINCE_ZOOM });
  };

  const pickPlace = (name: string) => {
    setPlace(name);
    const found = places.find((p) => p[0] === name);
    if (found) choose({ lat: found[1], lng: found[2] }, PLACE_ZOOM);
  };

  const pickHere = async () => {
    setLocating(true);
    setError(null);
    try {
      setProvince("");
      setPlace("");
      choose(await locate(), PLACE_ZOOM);
    } catch (e) {
      setError(LOCATE_MESSAGE[(e as LocateError) in LOCATE_MESSAGE ? (e as LocateError) : "unavailable"]);
    } finally {
      setLocating(false);
    }
  };

  const clear = () => {
    setPlace("");
    setError(null);
    onChange(null);
  };

  return (
    <div className={compact ? "pl pl-compact" : "pl"}>
      <div className="pl-selects">
        <div className="fld">
          <label htmlFor={`${id}-province`} className="vf-label">
            Tỉnh, thành phố
          </label>
          <select id={`${id}-province`} className="vf-field pl-select" value={province} disabled={disabled} onChange={(e) => pickProvince(e.target.value)}>
            <option value="">Chọn tỉnh, thành phố</option>
            {PROVINCES.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor={`${id}-place`} className="vf-label">
            Quận, huyện
          </label>
          <select id={`${id}-place`} className="vf-field pl-select" value={place} disabled={disabled || !province} onChange={(e) => pickPlace(e.target.value)}>
            <option value="">{province ? "Chọn quận, huyện" : "Chọn tỉnh trước"}</option>
            {places.map(([name]) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="vf-muted">Không thấy nơi cần tìm thì chạm vào bản đồ để chọn.</p>
      <div className="area-mapwrap" role="group" aria-label="Bản đồ chọn nơi xảy ra">
        <MapBoundary note="Hãy chọn tỉnh và quận, huyện ở trên.">
          <PlaceMap value={value} view={view} onPick={(at) => !disabled && choose(at)} />
        </MapBoundary>
      </div>
      <div className="pl-foot">
        <p className="pl-now" role="status">
          {value ? describePlace(value) : "Chưa chọn nơi nào"}
        </p>
        {value && (
          <button type="button" className="fm-btn" onClick={clear} disabled={disabled}>
            <X size={16} aria-hidden="true" />
            Bỏ chọn
          </button>
        )}
        {allowGps && (
          <button type="button" className="fm-btn" onClick={pickHere} disabled={disabled || locating}>
            <LocateFixed size={16} aria-hidden="true" />
            {locating ? "Đang lấy vị trí…" : "Tôi đang ở nơi đó"}
          </button>
        )}
      </div>
      {error && (
        <p className="vf-err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
