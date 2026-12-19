import { INCIDENT_LABEL } from "./admin";

/** Cảnh báo lừa đảo theo khu vực từ `GET /alerts/nearby`. */
export interface AreaAlert {
  id: string;
  title: string;
  /** Tọa độ có thể thiếu ở dữ liệu cũ: khi đó chỉ hiện trong danh sách, không ghim lên bản đồ */
  lat: number | null;
  lng: number | null;
  distance_meters: number;
  level: string | null;
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** Tâm mặc định: Trường ĐH Khoa học Tự nhiên, 227 Nguyễn Văn Cừ, Q.5 (trùng giá trị mặc định của backend) */
export const DEFAULT_CENTER: LatLng = { lat: 10.762622, lng: 106.682333 };
export const AREA_RADIUS_KM = 3;

const coord = (v: unknown, limit: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= limit ? v : null;

/**
 * Backend ghép tiêu đề dạng "Cảnh báo lừa đảo (DEPOSIT_SCAM): mô tả". Đổi mã loại vụ việc sang nhãn tiếng Việt;
 * mã lạ thì bỏ phần mã, giữ mô tả. Tiêu đề không theo mẫu thì giữ nguyên.
 */
export function tidyAlertTitle(title: string): string {
  const m = /^Cảnh báo lừa đảo \(([A-Z_]+)\):\s*([\s\S]*)$/.exec(title.trim());
  if (!m) return title.trim();
  const label = INCIDENT_LABEL[m[1]];
  const rest = m[2].trim();
  if (!rest) return label ?? "Cảnh báo lừa đảo";
  return label ? `${label}: ${rest}` : rest;
}

/** Lọc phản hồi của máy chủ: bỏ mục thiếu id hoặc tiêu đề, tọa độ sai thì để null. */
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

/** "420 m", "2,4 km". Không có số thì trả chuỗi rỗng. */
export function formatDistance(m: number): string {
  if (!Number.isFinite(m)) return "";
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} km`;
}

export type LocateError = "unsupported" | "denied" | "unavailable";

export const LOCATE_MESSAGE: Record<LocateError, string> = {
  unsupported: "Trình duyệt không hỗ trợ lấy vị trí.",
  denied: "Bạn chưa cho phép truy cập vị trí. Bản đồ đang dùng vị trí mặc định.",
  unavailable: "Không lấy được vị trí lúc này. Thử lại sau.",
};

/** Lấy vị trí hiện tại một lần. Chỉ gọi khi người dùng bấm nút, để trình duyệt không tự hỏi quyền. */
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
