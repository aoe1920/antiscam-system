import { formatDeadline } from "./reportForm";

const PAPER_LABEL = {
  front: "CCCD mặt trước",
  back: "CCCD mặt sau",
  bank: "Xác nhận ngân hàng",
} as const;

export type PaperKind = keyof typeof PAPER_LABEL;

export interface Paper {
  kind: PaperKind;
  label: string;
}

const PAPER_KINDS = Object.keys(PAPER_LABEL) as PaperKind[];

export function papersOf(documents: unknown): Paper[] {
  const sent = Array.isArray(documents) ? documents : [];
  return PAPER_KINDS.filter((kind) => sent.includes(kind)).map((kind) => ({ kind, label: PAPER_LABEL[kind] }));
}

export function paperLinks(documents: unknown): (Paper & { url: string })[] {
  const rows = Array.isArray(documents) ? (documents as ({ kind?: unknown; url?: unknown } | null)[]) : [];
  return PAPER_KINDS.flatMap((kind) => {
    const url = rows.find((r) => r?.kind === kind)?.url;
    return typeof url === "string" && /^https?:\/\//.test(url) ? [{ kind, label: PAPER_LABEL[kind], url }] : [];
  });
}

export interface TrackedDispute {
  id: string;
  tone: "wait" | "ok" | "no";
  status: string;
  sentAt: string;
  deadline: string;
  overdue: boolean;
  answeredAt: string;
  note: string;
}

const APPLICANT_STATUS: Record<string, { tone: TrackedDispute["tone"]; status: string }> = {
  PROCESSING: { tone: "wait", status: "Đang xử lý" },
  ACCEPTED: { tone: "ok", status: "Đã chấp nhận, nhãn cảnh báo được gỡ" },
  REJECTED: { tone: "no", status: "Không chấp nhận, nhãn cảnh báo giữ nguyên" },
};

export function toTracked(raw: unknown): TrackedDispute | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const known = APPLICANT_STATUS[String(r.status)];
  if (typeof r.dispute_id !== "string" || !known) return null;
  const at = (v: unknown) => (typeof v === "string" ? formatDeadline(v) : "");
  return {
    id: r.dispute_id,
    ...known,
    sentAt: at(r.created_at),
    deadline: at(r.deadline_at),
    overdue: r.is_overdue === true,
    answeredAt: at(r.resolved_at),
    note: typeof r.resolution_note === "string" ? r.resolution_note.trim() : "",
  };
}

const TIER_LABEL: Record<string, string> = {
  AUTO_VERIFIED_ACCEPTED: "Đủ căn cứ, hệ thống đã tự gỡ nhãn",
  FAST_TRACK_REVIEW: "Có giấy tờ và khớp chủ sở hữu, nên xét nhanh",
  STANDARD_MANUAL_REVIEW: "Chưa đủ căn cứ, cần đối chiếu thủ công",
};

const KYC_OK = "KYC_ID_IMAGES_ATTACHED";
const KYC_MISSING = "KYC_ID_IMAGES_MISSING";

const CHECK_LABEL: Record<string, string> = {
  [KYC_MISSING]: "Thiếu ảnh CCCD hai mặt",
  VALID_12_DIGIT_CCCD: "Số CCCD đủ 12 chữ số",
  CCCD_NOT_12_DIGITS: "Số CCCD không đủ 12 chữ số",
  KYC_ID_IMAGES_ATTACHED: "Có ảnh CCCD hai mặt",
  INVALID_KYC_IMAGE_URLS: "Thiếu ảnh CCCD hai mặt",
  OFFICIAL_WHITELIST_DOMAIN_MATCH: "Tên miền thuộc danh sách chính thống",
  AUTHENTICATED_PHONE_OWNER_MATCH: "Số đăng nhập trùng với số bị tố cáo",
  BANK_STATEMENT_CONFIRMATION_ATTACHED: "Có xác nhận chủ tài khoản từ ngân hàng",
  OWNERSHIP_PROOF_NEEDS_MANUAL_CHECK: "Chưa chứng minh được chính chủ",
  NO_MULTI_REPORTER_CONSENSUS_AGAINST_APPLICANT: "Không có nhiều báo cáo đã duyệt cùng đối tượng",
  MULTIPLE_APPROVED_REPORTS_EXIST: "Đối tượng đã có nhiều báo cáo được duyệt",
  SOURCE_REPORT_LOW_TRUST_OR_FLAGGED: "Báo cáo gốc bị nghi spam hoặc người gửi uy tín thấp",
};

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];

export interface VerificationView {
  tier: string;
  passed: string[];
  failed: string[];
  approvedReports: number | null;
}

export function verificationOf(raw: unknown, hasIdPhotos = true): VerificationView | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  let passed = strings(r.checks_passed);
  let failed = strings(r.checks_failed);
  if (!hasIdPhotos && passed.includes(KYC_OK)) {
    passed = passed.filter((c) => c !== KYC_OK);
    failed = [...failed, KYC_MISSING];
  }
  const tierCode = typeof r.verification_tier === "string" ? r.verification_tier : "";
  if (!tierCode && passed.length === 0 && failed.length === 0) return null;
  const approved = r.corroborating_approved_reports;
  return {
    tier: TIER_LABEL[tierCode] ?? (tierCode || "Không rõ"),
    passed: passed.map((c) => CHECK_LABEL[c] ?? c),
    failed: failed.map((c) => CHECK_LABEL[c] ?? c),
    approvedReports: typeof approved === "number" && Number.isFinite(approved) ? approved : null,
  };
}
