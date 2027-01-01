export type ReceiptMatchResult = "match" | "mismatch" | "unreadable" | "not_applicable";

export interface ReceiptMatchView {
  checked: boolean;
  saved: boolean;
  result: ReceiptMatchResult | null;
  reportedAccount: string | null;
  receiptAccount: string | null;
  partial: boolean;
  checkedAt: string | null;
}

export const RECEIPT_MATCH_META: Record<ReceiptMatchResult, { label: string; tone: "ok" | "no" | "wait" | "info" }> = {
  match: { label: "Khớp", tone: "ok" },
  mismatch: { label: "Không khớp", tone: "no" },
  unreadable: { label: "Chưa đọc được", tone: "wait" },
  not_applicable: { label: "Không áp dụng", tone: "info" },
};

const VALID_RESULTS = new Set<string>(["match", "mismatch", "unreadable", "not_applicable"]);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export function toReceiptMatch(raw: unknown): ReceiptMatchView {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawResult = str(r.result);
  const result = rawResult && VALID_RESULTS.has(rawResult) ? (rawResult as ReceiptMatchResult) : null;
  return {
    checked: r.checked === true,
    saved: r.saved === true,
    result,
    reportedAccount: str(r.reported_account),
    receiptAccount: str(r.receipt_account),
    partial: r.partial === true,
    checkedAt: str(r.checked_at),
  };
}
