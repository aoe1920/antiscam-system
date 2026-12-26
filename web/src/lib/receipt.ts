import { verifiedRiskOf } from "@/lib/risk";

export type ReceiptVerdict = "clean" | "suspicious" | "forged";

export interface ReceiptView {
  verdict: ReceiptVerdict;
  label: string;
  tone: "ok" | "wait" | "no";
  score: number | null;
  anomalies: string[];
  ocrText: string;
  account: string | null;
  accountRisk: string | null;
  qr: { bank: string | null; account: string | null; amount: string | null; valid: boolean } | null;
  duplicateDistance: number | null;
  warning: string | null;
}

const VERDICT: Record<string, { verdict: ReceiptVerdict; label: string; tone: ReceiptView["tone"] }> = {
  NO_TECHNICAL_ANOMALY_DETECTED: { verdict: "clean", label: "Không thấy dấu hiệu chỉnh sửa", tone: "ok" },
  SUSPICIOUS_ANOMALY: { verdict: "suspicious", label: "Có dấu hiệu bất thường", tone: "wait" },
  HIGH_RISK_FORGERY_OR_SCAM: { verdict: "forged", label: "Nguy cơ giả mạo cao", tone: "no" },
};

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Đọc kết quả `POST /verify/receipt`. Phản hồi thiếu hoặc lạ thì không đoán là "sạch":
 * verdict không nhận ra được coi là bất thường để admin xem kỹ lại.
 */
export function toReceiptView(raw: unknown): ReceiptView {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const v = VERDICT[String(r.verdict)] ?? VERDICT.SUSPICIOUS_ANOMALY;
  const qrRaw = r.embedded_qr && typeof r.embedded_qr === "object" ? (r.embedded_qr as Record<string, unknown>) : null;
  const acc = r.account_verification && typeof r.account_verification === "object" ? (r.account_verification as Record<string, unknown>) : null;
  const amount = qrRaw ? (num(qrRaw.amount) !== null ? String(qrRaw.amount) : str(qrRaw.amount)) : null;
  return {
    ...v,
    score: num(r.anomaly_score),
    anomalies: Array.isArray(r.anomalies) ? r.anomalies.filter((a): a is string => typeof a === "string" && a.trim() !== "") : [],
    ocrText: str(r.ocr_text) ?? "",
    account: str(r.extracted_account),
    accountRisk:
      acc && str(acc.risk_level)
        ? verifiedRiskOf(String(acc.risk_level), num(acc.credit_score) ?? undefined, acc.is_whitelisted === true).label
        : null,
    qr: qrRaw
      ? { bank: str(qrRaw.bank_name), account: str(qrRaw.account_number), amount, valid: qrRaw.is_valid_vietqr === true }
      : null,
    duplicateDistance: r.is_duplicate_scam_image === true ? num(r.min_hamming_distance) : null,
    warning: str(r.balance_check_warning),
  };
}

/** Số tiền trong VietQR là chuỗi số đồng; hiện theo kiểu Việt Nam "1.500.000 đ". */
export function formatVnd(amount: string): string {
  const n = Number(amount);
  return Number.isFinite(n) && /^\d+(\.\d+)?$/.test(amount) ? `${Math.round(n).toLocaleString("vi-VN")} đ` : amount;
}
