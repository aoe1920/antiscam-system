import type { PenaltyBreakdown, VerificationResponseData } from "./api";
import { describePhone, formatPhone, type PhoneMeta } from "./phone";
import { riskOf, verifiedRiskOf, type RiskInfo } from "./risk";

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
  isWhitelisted: boolean;
  subject: string;
  message: string;
  tactics: { code: string; label: string }[];
  penalties: PenaltyBreakdown | null;
  whatIf: string[];
  entities: { label: string; values: string[] }[];
  phoneMeta: PhoneMeta | null;
  qr: QrInfo | null;

  graphKey: string | null;
  sos: boolean;

  reportHref: string | null;
}

const POST_PLACEHOLDER = "post_analysis";

const reportLink = (type: "phone_number" | "bank_account", value: string | null) =>
  value ? `/report?${new URLSearchParams({ type, value }).toString()}` : null;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : []);

export function fromVerification(d: VerificationResponseData): ResultView {
  const score = num(d.credit_score);
  const isWhitelisted = d.is_whitelisted === true;
  const entities = Object.entries(d.extracted_entities ?? {})
    .map(([k, v]) => {
      const vals = strList(v);
      return {
        label: ENTITY_LABELS[k] ?? k,
        values: k === "phone_numbers" ? vals.map(formatPhone) : vals,
      };
    })
    .filter((e) => e.values.length > 0);
  const firstPhone = d.extracted_entities?.phone_numbers?.[0] ?? null;
  const graphKey = d.extracted_entities?.bank_accounts?.[0] || firstPhone || null;
  const isPhone = d.entity_type === "phone_number";
  const isEntity = isPhone || d.entity_type === "bank_account";
  const rawEntityVal = d.entity_value === POST_PLACEHOLDER ? null : str(d.entity_value);
  return {
    risk: verifiedRiskOf(d.risk_level, score ?? undefined, isWhitelisted),
    score,
    isWhitelisted,
    subject: isPhone && rawEntityVal ? formatPhone(rawEntityVal) : (rawEntityVal ?? ""),
    message: str(d.message) ?? "",
    tactics: strList(d.detected_tactics).map((code) => ({ code, label: TACTICS[code] ?? code })),
    penalties: d.penalties ?? null,
    whatIf: strList(d.what_if_scenarios),
    entities,
    phoneMeta: isPhone && rawEntityVal ? describePhone(rawEntityVal) : (firstPhone ? describePhone(firstPhone) : null),
    qr: null,
    graphKey: graphKey || (isEntity ? rawEntityVal : null),
    sos: d.trigger_sos === true,
    reportHref: isEntity ? reportLink(d.entity_type as "phone_number" | "bank_account", rawEntityVal) : null,
  };
}

export function fromVietQR(d: Record<string, unknown>): ResultView {
  const check = (d.account_verification ?? null) as {
    credit_score?: unknown;
    risk_level?: unknown;
    trigger_sos?: unknown;
    is_whitelisted?: unknown;
  } | null;
  const account = str(d.account_number);
  const score = check ? num(check.credit_score) : null;
  const isWhitelisted = check?.is_whitelisted === true;
  return {
    risk: check ? verifiedRiskOf(str(check.risk_level), score ?? undefined, isWhitelisted) : riskOf(null),
    score,
    isWhitelisted,
    subject: account ?? "Mã VietQR",
    message: check
      ? "Đã đọc mã VietQR và kiểm tra số tài khoản nhận tiền."
      : "Mã QR không có số tài khoản nhận tiền nên chưa kiểm tra được. Hỏi lại người gửi trước khi chuyển khoản.",
    tactics: [],
    penalties: null,
    whatIf: [],
    entities: [],
    phoneMeta: null,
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
