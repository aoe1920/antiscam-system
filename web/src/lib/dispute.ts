// Đọc các phần phụ của hồ sơ khiếu nại mà backend trả cho admin:
// link giấy tờ chính chủ và kết quả tự xác minh (auto_verification).

export type DocKey = (typeof DOC_FIELDS)[number][0];

export interface DisputeDoc {
  key: DocKey;
  label: string;
  url: string;
}

const DOC_FIELDS = [
  ["citizen_id_front_url", "CCCD mặt trước"],
  ["citizen_id_back_url", "CCCD mặt sau"],
  ["bank_confirmation_url", "Xác nhận ngân hàng"],
] as const;

// Backend điền sẵn link mặc định ở storage.smartguard.vn khi người khiếu nại
// không tải giấy tờ lên. Tên miền này không có ảnh thật nên không đưa ra.
const PLACEHOLDER_HOST = "storage.smartguard.vn";

export function realDocUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let u: URL;
  try {
    u = new URL(value.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.hostname === PLACEHOLDER_HOST) return null;
  return u.href;
}

export function disputeDocs(row: Partial<Record<DocKey, unknown>>): DisputeDoc[] {
  const out: DisputeDoc[] = [];
  for (const [key, label] of DOC_FIELDS) {
    const url = realDocUrl(row[key]);
    if (url) out.push({ key, label, url });
  }
  return out;
}

const TIER_LABEL: Record<string, string> = {
  AUTO_VERIFIED_ACCEPTED: "Đủ căn cứ, hệ thống đã tự gỡ nhãn",
  FAST_TRACK_REVIEW: "Có giấy tờ và khớp chủ sở hữu, nên xét nhanh",
  STANDARD_MANUAL_REVIEW: "Chưa đủ căn cứ, cần đối chiếu thủ công",
};

const KYC_OK = "KYC_ID_IMAGES_ATTACHED";
const KYC_FAKE = "KYC_ID_IMAGES_PLACEHOLDER";

const CHECK_LABEL: Record<string, string> = {
  [KYC_FAKE]: "Chưa có ảnh CCCD thật, mới có link mặc định",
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

// Backend coi link mặc định là "đã có ảnh CCCD". Nếu thực tế chưa có ảnh thật
// thì chuyển điều kiện đó sang chưa đạt để admin không hiểu nhầm.
export function verificationOf(raw: unknown, idImagesReal = true): VerificationView | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  let passed = strings(r.checks_passed);
  let failed = strings(r.checks_failed);
  if (!idImagesReal && passed.includes(KYC_OK)) {
    passed = passed.filter((c) => c !== KYC_OK);
    failed = [...failed, KYC_FAKE];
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
