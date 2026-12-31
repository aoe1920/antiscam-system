import { DISPUTE_STATUS, REPORT_STATUS, THRESHOLD_LABEL, WEIGHT_LABEL, shortTime, type AuditRow } from "./admin";
import { papersOf } from "./dispute";
import { ACCOUNT_STATUS } from "./users";

export interface AuditChange {
  label: string;
  before: string | null;
  after: string;
}

const FIELD_LABEL: Record<string, string> = {
  status: "Trạng thái",
  note: "Ghi chú",
  reason: "Lý do",
  suspended_until: "Khóa đến",
  documents: "Giấy tờ đã mở",
  short_name: "Tên ngắn",
  name: "Tên đầy đủ",
  code: "Mã",
  account_no_regex: "Mẫu số tài khoản",
  logo_url: "Logo",
  is_active: "Nhận diện",
  is_napas_supported: "Chuyển khoản nhanh",
  retried: "Đã gửi lại",
  synced: "Thành công",
  failed: "Còn lỗi",
  unique_domains_prepared: "Số tên miền",
  ...WEIGHT_LABEL,
  ...THRESHOLD_LABEL,
};

const NOT_SHOWN = new Set(["account", "bin", "sync_status", "verification_tier", "force_all", "dry_run", "postgres_synced", "neo4j_synced", "updated_at"]);

const STATUS_LABEL: Record<string, Record<string, { label: string }>> = {
  scam_reports: REPORT_STATUS,
  disputes: DISPUTE_STATUS,
  users: ACCOUNT_STATUS,
};

function show(field: string, value: unknown, table: string): string {
  if (value === null || value === undefined || value === "") return "trống";
  if (typeof value === "boolean") return value ? "bật" : "tắt";
  if (field === "status") return STATUS_LABEL[table]?.[String(value)]?.label ?? String(value);
  if (field in WEIGHT_LABEL && typeof value === "number") return `${Math.round(value * 100)}%`;
  if (field === "suspended_until") return shortTime(String(value));
  if (field === "documents")
    return papersOf(value)
      .map((p) => p.label)
      .join(", ");
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function auditChanges(row: AuditRow): AuditChange[] {
  const before = record(row.old_values);
  const after = record(row.new_values);
  return Object.keys(after).flatMap<AuditChange>((field) => {
    if (NOT_SHOWN.has(field)) return [];
    const next = show(field, after[field], row.target_table);
    const label = FIELD_LABEL[field] ?? field;
    if (!(field in before)) return next === "trống" ? [] : [{ label, before: null, after: next }];
    const prev = show(field, before[field], row.target_table);
    return prev === next ? [] : [{ label, before: prev, after: next }];
  });
}

export function auditActor(row: AuditRow): string {
  if (row.actor_id === "system") return "Hệ thống tự làm";
  return row.actor_name || row.actor_id || "Không rõ";
}

export function auditTarget(row: AuditRow): string {
  const after = record(row.new_values);
  if (row.target_table === "users" && typeof after.account === "string") return after.account;
  if (row.target_table === "banks" && typeof after.short_name === "string") return after.short_name;
  if (row.target_table === "system_configs") return "Trọng số và ngưỡng điểm";
  if (row.target_table === "malicious_domains") return "Danh sách tên miền xấu";
  if (row.target_id === "outbox") return "Đồ thị liên kết";
  return row.target_id;
}
