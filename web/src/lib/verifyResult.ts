import type { PenaltyBreakdown, VerificationResponseData } from "./api";
import { riskOf, type RiskInfo } from "./risk";

export const TACTICS: Record<string, string> = {
  URGENCY: "Hối thúc, tạo khan hiếm giả",
  DEPOSIT: "Đòi chuyển cọc hoặc phí trước",
  COMMISSION: "Mồi việc nhẹ lương cao, hoa hồng",
  AUTHORITY: "Mạo danh công an, tòa án",
};

export const PENALTY_ROWS: { key: keyof PenaltyBreakdown; label: string; weight: number }[] = [
  { key: "graph_penalty", label: "Liên kết đồ thị", weight: 0.4 },
  { key: "psychology_penalty", label: "Kịch bản thao túng", weight: 0.25 },
  { key: "community_penalty", label: "Báo cáo cộng đồng", weight: 0.2 },
  { key: "image_penalty", label: "Ảnh trùng lặp", weight: 0.15 },
];

const ENTITY_LABELS: Record<string, string> = {
  phone_numbers: "Số điện thoại",
  bank_accounts: "Số tài khoản",
  urls: "Đường dẫn",
  social_profiles: "Mạng xã hội",
};

export interface QrInfo {
  bankName: string | null;
  account: string | null;
  amount: number | null;
  purpose: string | null;
}

export interface ResultView {
  risk: RiskInfo;
  score: number | null;
  subject: string;
  message: string;
  tactics: { code: string; label: string }[];
  penalties: PenaltyBreakdown | null;
  whatIf: string[];
  entities: { label: string; values: string[] }[];
  qr: QrInfo | null;
  /** Thực thể dùng để vẽ đồ thị liên kết */
  graphKey: string | null;
  sos: boolean;
  /** Liên kết sang form tố cáo, điền sẵn đối tượng. Chỉ có khi tra SĐT hoặc STK. */
  reportHref: string | null;
}

const reportLink = (type: "phone_number" | "bank_account", value: string | null) =>
  value ? `/report?${new URLSearchParams({ type, value }).toString()}` : null;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : []);

export function fromVerification(d: VerificationResponseData): ResultView {
  const score = num(d.credit_score);
  const entities = Object.entries(d.extracted_entities ?? {})
    .map(([k, v]) => ({ label: ENTITY_LABELS[k] ?? k, values: strList(v) }))
    .filter((e) => e.values.length > 0);
  const graphKey = d.extracted_entities?.bank_accounts?.[0] || d.extracted_entities?.phone_numbers?.[0] || null;
  const isEntity = d.entity_type === "phone_number" || d.entity_type === "bank_account";
  return {
    risk: riskOf(d.risk_level, score ?? undefined),
    score,
    subject: str(d.entity_value) ?? "",
    message: str(d.message) ?? "",
    tactics: strList(d.detected_tactics).map((code) => ({ code, label: TACTICS[code] ?? code })),
    penalties: d.penalties ?? null,
    whatIf: strList(d.what_if_scenarios),
    entities,
    qr: null,
    graphKey: graphKey || (isEntity ? str(d.entity_value) : null),
    sos: d.trigger_sos === true,
    reportHref: isEntity ? reportLink(d.entity_type as "phone_number" | "bank_account", str(d.entity_value)) : null,
  };
}

/** Kết quả từ /verify/vietqr. Không có số tài khoản thì không kết luận an toàn. */
export function fromVietQR(d: Record<string, unknown>): ResultView {
  const check = (d.account_verification ?? null) as { credit_score?: unknown; risk_level?: unknown; trigger_sos?: unknown } | null;
  const account = str(d.account_number);
  const score = check ? num(check.credit_score) : null;
  return {
    risk: check ? riskOf(str(check.risk_level), score ?? undefined) : riskOf(null),
    score,
    subject: account ?? "Mã VietQR",
    message: check
      ? "Đã đọc mã VietQR và kiểm tra số tài khoản nhận tiền."
      : "Mã QR không có số tài khoản nhận tiền nên chưa kiểm tra được. Hỏi lại người gửi trước khi chuyển khoản.",
    tactics: [],
    penalties: null,
    whatIf: [],
    entities: [],
    qr: {
      bankName: str(d.bank_name),
      account,
      amount: num(d.amount),
      purpose: str(d.purpose),
    },
    graphKey: account,
    sos: check?.trigger_sos === true,
    reportHref: reportLink("bank_account", account),
  };
}
