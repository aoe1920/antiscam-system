import { INCIDENT_LABEL } from "./admin";

export interface AreaAlert {
  id: string;
  title: string;

  lat: number | null;
  lng: number | null;
  distance_meters: number;
  level: string | null;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export const AREA_RADIUS_KM = 3;
export const VIETNAM_BOUNDS: [[number, number], [number, number]] = [
  [8.3, 102.1],
  [23.4, 109.6],
];

const EARTH_RADIUS_M = 6_371_000;

export function metersBetween(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Measured in the browser, so the position of the person never leaves it. */
export function alertsAround(alerts: AreaAlert[], center: LatLng): AreaAlert[] {
  return alerts
    .flatMap((a) => (a.lat === null || a.lng === null ? [] : [{ ...a, distance_meters: metersBetween(center, { lat: a.lat, lng: a.lng }) }]))
    .filter((a) => a.distance_meters <= AREA_RADIUS_KM * 1000)
    .sort((a, b) => a.distance_meters - b.distance_meters);
}

const coord = (v: unknown, limit: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= limit ? v : null;

export function tidyAlertTitle(title: string): string {
  const m = /^Cảnh báo lừa đảo \(([A-Z_]+)\):\s*([\s\S]*)$/.exec(title.trim());
  if (!m) return title.trim();
  const label = INCIDENT_LABEL[m[1]];
  const rest = m[2].trim();
  if (!rest) return label ?? "Cảnh báo lừa đảo";
  return label ? `${label}: ${rest}` : rest;
}

export function toAreaAlerts(data: unknown): AreaAlert[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter((a) => a && typeof a === "object" && typeof a.id === "string" && typeof a.title === "string")
    .map((a) => {
      const lat = coord(a.lat, 90);
      const lng = coord(a.lng, 180);
      const both = lat !== null && lng !== null;
      return {
        id: a.id,
        title: tidyAlertTitle(a.title),
        lat: both ? lat : null,
        lng: both ? lng : null,
        distance_meters: Number.isFinite(a.distance_meters) ? a.distance_meters : NaN,
        level: typeof a.risk_level === "string" ? a.risk_level : null,
      };
    });
}

export function formatDistance(m: number): string {
  if (!Number.isFinite(m)) return "";
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} km`;
}

export type LocateError = "unsupported" | "denied" | "unavailable";

export const LOCATE_MESSAGE: Record<LocateError, string> = {
  unsupported: "Trình duyệt không hỗ trợ lấy vị trí.",
  denied: "Bạn chưa cho phép truy cập vị trí.",
  unavailable: "Không lấy được vị trí lúc này. Thử lại sau.",
};

export function locate(geo: Geolocation | undefined = typeof navigator === "undefined" ? undefined : navigator.geolocation): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!geo) return reject("unsupported" satisfies LocateError);
    geo.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject((e.code === 1 ? "denied" : "unavailable") satisfies LocateError),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}
