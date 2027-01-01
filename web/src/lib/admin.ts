import type { LatLng } from "./area";

export interface ReportEntity {
  entity_type: string;
  entity_value: string;
}

export interface ReportRow {
  report_id: string;
  entity_type: string;
  entity_value: string;
  incident_type: string;
  description: string;
  status: string;
  evidence_url?: string | null;
  lat?: number | null;
  lng?: number | null;
  created_at?: string;
  suggested_entities?: ReportEntity[];
  related_entities?: ReportEntity[];
}

export function reportPlace(r: ReportRow): LatLng | null {
  return typeof r.lat === "number" && typeof r.lng === "number" ? { lat: r.lat, lng: r.lng } : null;
}

export interface DisputeRow {
  dispute_id: string;
  report_id: string;
  applicant_name: string;
  applicant_phone: string;
  reason: string;
  status: string;
  deadline_at?: string;
  created_at?: string;
  documents?: string[];
  resolution_note?: string | null;
  auto_verification?: unknown;
}

export interface AuditRow {
  id: string;
  actor_id?: string;
  action: string;
  target_table: string;
  target_id: string;
  created_at?: string;
  actor_name?: string | null;
  actor_phone_masked?: string | null;
  old_values?: unknown;
  new_values?: unknown;
}

type Tone = "wait" | "ok" | "no" | "info";

export const REPORT_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING_VERIFICATION: { label: "Chờ duyệt", tone: "wait" },
  APPROVED: { label: "Đã duyệt", tone: "ok" },
  VERIFIED: { label: "Đã xác minh", tone: "ok" },
  REJECTED: { label: "Từ chối", tone: "no" },
  DISPUTED: { label: "Đã gỡ nhãn", tone: "info" },
};

export const DISPUTE_STATUS: Record<string, { label: string; tone: Tone }> = {
  PROCESSING: { label: "Đang xử lý", tone: "wait" },
  ACCEPTED: { label: "Đã gỡ nhãn", tone: "ok" },
  REJECTED: { label: "Giữ nguyên nhãn", tone: "no" },
};

export const statusOf = (map: Record<string, { label: string; tone: Tone }>, s: string) =>
  map[s] ?? { label: s || "Không rõ", tone: "info" as Tone };

export const INCIDENT_LABEL: Record<string, string> = {
  DEPOSIT_SCAM: "Lừa cọc",
  TASK_SCAM: "Việc nhẹ lương cao",
  AUTHORITY_IMPERSONATION: "Mạo danh cơ quan",
  PHISHING: "Đường dẫn giả",
};

export const TARGET_LABEL: Record<string, string> = {
  bank_account: "STK",
  phone_number: "SĐT",
  domain: "Website",
  social_profile: "MXH",
};

export const ACTION_LABEL: Record<string, string> = {
  MODERATE_REPORT: "Kiểm duyệt báo cáo",
  RESOLVE_DISPUTE: "Xử lý khiếu nại",
  UPDATE_SYSTEM_CONFIGS: "Đổi trọng số",
  UPDATE_USER_STATUS: "Đổi trạng thái người dùng",
  UPSERT_BANK: "Cập nhật ngân hàng",
  RETRY_OUTBOX: "Đồng bộ lại đồ thị",
  AUTO_RESOLVE_DISPUTE: "Tự gỡ nhãn theo khiếu nại",
  VIEW_DISPUTE_DOCUMENTS: "Mở ảnh giấy tờ",
  VIEW_USER_PHONE: "Xem số điện thoại",
  SYNC_THREAT_FEEDS: "Cập nhật danh sách tên miền xấu",
  ADD_OFFICIAL_DOMAIN: "Thêm trang chính thức",
  UPDATE_OFFICIAL_DOMAIN: "Sửa trang chính thức",
  CHECK_MALICIOUS_DOMAINS: "Kiểm tra tên miền lừa đảo",
};

export interface OutboxRetry {
  retried_count: number;
  failed_count?: number;
}

export function outboxNotice({ retried_count, failed_count = 0 }: OutboxRetry): { text: string; bad?: boolean } {
  const synced = retried_count - failed_count;
  if (failed_count > 0) {
    const done = synced > 0 ? `Đã đồng bộ lại ${synced} bản ghi, còn ` : "Còn ";
    return { text: `${done}${failed_count} bản ghi chưa đồng bộ được. Thử lại sau ít phút.`, bad: true };
  }
  return { text: synced > 0 ? `Đã đồng bộ lại ${synced} bản ghi sang đồ thị.` : "Không có bản ghi nào cần đồng bộ lại." };
}

export const isPendingReport = (r: ReportRow) => r.status === "PENDING_VERIFICATION";
export const isPendingDispute = (d: DisputeRow) => d.status === "PROCESSING";

const time = (iso?: string) => {
  const t = iso ? new Date(iso).getTime() : NaN;
  return Number.isNaN(t) ? null : t;
};

export function sortReports(rows: ReportRow[]): ReportRow[] {
  return [...rows].sort((a, b) => {
    const p = Number(isPendingReport(b)) - Number(isPendingReport(a));
    if (p) return p;
    return (time(b.created_at) ?? 0) - (time(a.created_at) ?? 0);
  });
}

export function sortDisputes(rows: DisputeRow[]): DisputeRow[] {
  return [...rows].sort((a, b) => {
    const p = Number(isPendingDispute(b)) - Number(isPendingDispute(a));
    if (p) return p;
    const da = time(a.deadline_at) ?? Infinity;
    const db = time(b.deadline_at) ?? Infinity;
    return da === db ? 0 : da < db ? -1 : 1;
  });
}

export function deadlineText(iso: string | undefined, now: Date): { text: string; overdue: boolean; urgent: boolean } | null {
  const t = time(iso);
  if (t === null) return null;
  const diffH = Math.floor(Math.abs(t - now.getTime()) / 3_600_000);
  const overdue = t < now.getTime();
  const span = diffH >= 24 && !overdue ? `${Math.floor(diffH / 24)} ngày${diffH % 24 ? ` ${diffH % 24} giờ` : ""}` : diffH === 0 ? "dưới 1 giờ" : `${diffH} giờ`;
  return { text: overdue ? `Quá hạn ${span}` : `Còn ${span}`, overdue, urgent: !overdue && t - now.getTime() < 12 * 3_600_000 };
}

export const WEIGHT_KEYS = ["w_graph", "w_payment", "w_script", "w_image"] as const;
export type WeightKey = (typeof WEIGHT_KEYS)[number];
export const WEIGHT_LABEL: Record<WeightKey, string> = {
  w_graph: "Liên kết đồ thị",
  w_payment: "Thanh toán",
  w_script: "Kịch bản tâm lý",
  w_image: "Ảnh trùng lặp",
};

export const THRESHOLD_KEYS = ["threshold_safe", "threshold_caution", "threshold_high_risk"] as const;
export type ThresholdKey = (typeof THRESHOLD_KEYS)[number];
export const THRESHOLD_LABEL: Record<ThresholdKey, string> = {
  threshold_safe: "An toàn từ",
  threshold_caution: "Thận trọng từ",
  threshold_high_risk: "Nguy cơ cao từ",
};

export type ScoringForm = Record<WeightKey | ThresholdKey, string>;

export function toForm(cfg: Record<string, unknown>): ScoringForm {
  const f = {} as ScoringForm;
  for (const k of WEIGHT_KEYS) f[k] = String(Math.round(Number(cfg[k]) * 100) || 0);
  for (const k of THRESHOLD_KEYS) f[k] = String(Number(cfg[k]) || 0);
  return f;
}

const intIn = (v: string, min: number, max: number) => /^\d{1,3}$/.test(v.trim()) && +v >= min && +v <= max;

export function checkScoring(f: ScoringForm): { errors: Partial<Record<keyof ScoringForm | "sum" | "order", string>>; sum: number } {
  const errors: Partial<Record<keyof ScoringForm | "sum" | "order", string>> = {};
  let sum = 0;
  for (const k of WEIGHT_KEYS) {
    if (!intIn(f[k], 0, 100)) errors[k] = "Nhập số nguyên 0–100.";
    else sum += +f[k];
  }
  if (!WEIGHT_KEYS.some((k) => errors[k]) && sum !== 100) errors.sum = `Tổng trọng số phải bằng 100%, hiện là ${sum}%.`;
  for (const k of THRESHOLD_KEYS) if (!intIn(f[k], 1, 100)) errors[k] = "Nhập số nguyên 1–100.";
  if (!THRESHOLD_KEYS.some((k) => errors[k])) {
    const [s, c, h] = THRESHOLD_KEYS.map((k) => +f[k]);
    if (!(s > c && c > h)) errors.order = "Ngưỡng phải giảm dần: An toàn > Thận trọng > Nguy cơ cao.";
  }
  return { errors, sum };
}

export function toPayload(f: ScoringForm): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of WEIGHT_KEYS) out[k] = +f[k] / 100;
  for (const k of THRESHOLD_KEYS) out[k] = +f[k];
  return out;
}

export function rowsOf<T>(data: unknown, key: keyof T): T[] {
  if (!Array.isArray(data)) return [];
  return data.filter((r): r is T => !!r && typeof r === "object" && typeof (r as T)[key] === "string");
}

const pad = (n: number) => String(n).padStart(2, "0");
export function shortTime(iso?: string): string {
  const t = time(iso);
  if (t === null) return "—";
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}
