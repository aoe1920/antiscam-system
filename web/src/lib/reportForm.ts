import type { LatLng } from "./area";
import { normalizePhone } from "./verifyInput";

export type TargetType = "bank_account" | "phone_number" | "domain" | "social_profile";
export type IncidentType = "DEPOSIT_SCAM" | "TASK_SCAM" | "AUTHORITY_IMPERSONATION" | "PHISHING";

export const TARGETS: { id: TargetType; label: string; placeholder: string }[] = [
  { id: "bank_account", label: "STK", placeholder: "Số tài khoản đã nhận tiền" },
  { id: "phone_number", label: "SĐT", placeholder: "Số điện thoại kẻ gian dùng" },
  { id: "domain", label: "Website", placeholder: "vd: vietcombank-xacthuc.com" },
  { id: "social_profile", label: "Mạng xã hội", placeholder: "Link Facebook, Zalo hoặc Telegram" },
];

export const INCIDENTS: { id: IncidentType; label: string; hint: string }[] = [
  { id: "DEPOSIT_SCAM", label: "Lừa cọc phòng trọ, nhà ở", hint: "Chuyển cọc giữ chỗ rồi bị chặn liên lạc" },
  { id: "TASK_SCAM", label: "Việc nhẹ lương cao", hint: "Nạp tiền làm nhiệm vụ, hứa hoàn hoa hồng" },
  { id: "AUTHORITY_IMPERSONATION", label: "Mạo danh cơ quan", hint: "Giả công an, tòa án, yêu cầu chuyển tiền" },
  { id: "PHISHING", label: "Đường dẫn giả mạo", hint: "Trang giả ngân hàng hoặc dịch vụ công" },
];

export const DESC_MIN = 20;
export const DESC_MAX = 2000;
export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
const EVIDENCE_TYPES = ["image/png", "image/jpeg"];

export interface ReportDraft {
  targetType: TargetType;
  targetValue: string;
  incident: IncidentType | null;
  description: string;
  place: LatLng | null;
  evidence: File | null;
  agreed: boolean;
}

export type Errors<K extends string> = Partial<Record<K, string>>;

export const emptyReport = (targetType: TargetType = "bank_account", targetValue = ""): ReportDraft => ({
  targetType,
  targetValue,
  incident: null,
  description: "",
  place: null,
  evidence: null,
  agreed: false,
});

export function normalizeTarget(type: TargetType, raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  switch (type) {
    case "bank_account": {
      const s = v.replace(/[\s.\-]/g, "");
      return /^\d{6,19}$/.test(s) ? s : null;
    }
    case "phone_number": {
      const s = normalizePhone(v);
      return /^0\d{9,10}$/.test(s) ? s : null;
    }
    case "domain": {
      const host = v.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[/?#]/)[0].toLowerCase();
      return /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(host) ? host : null;
    }
    case "social_profile":
      return v.length >= 3 && v.length <= 256 && !/\s/.test(v) ? v : null;
  }
}

const TARGET_ERROR: Record<TargetType, string> = {
  bank_account: "Số tài khoản chỉ gồm chữ số, dài từ 6 đến 19 số.",
  phone_number: "Số điện thoại phải có 10 hoặc 11 chữ số, bắt đầu bằng 0 hoặc +84.",
  domain: "Tên miền chưa đúng, ví dụ: tenmien.com",
  social_profile: "Nhập đường dẫn hoặc tên tài khoản, không chứa khoảng trắng.",
};

export function checkEvidence(file: File | null): string | null {
  if (!file) return "Cần ảnh biên lai chuyển khoản để chống tố cáo sai sự thật.";
  if (!EVIDENCE_TYPES.includes(file.type)) return "Ảnh phải là PNG hoặc JPG.";
  if (file.size === 0) return "Tệp ảnh trống.";
  if (file.size > EVIDENCE_MAX_BYTES) return "Ảnh lớn hơn 5 MB. Hãy chụp lại hoặc nén ảnh.";
  return null;
}

export type ReportField = "targetValue" | "incident" | "description" | "evidence" | "agreed";

export function validateReportStep(step: number, d: ReportDraft): Errors<ReportField> {
  const e: Errors<ReportField> = {};
  if (step === 0) {
    if (!d.targetValue.trim()) e.targetValue = "Hãy nhập thông tin đối tượng.";
    else if (!normalizeTarget(d.targetType, d.targetValue)) e.targetValue = TARGET_ERROR[d.targetType];
  } else if (step === 1) {
    if (!d.incident) e.incident = "Hãy chọn loại lừa đảo.";
    const len = d.description.trim().length;
    if (len < DESC_MIN) e.description = `Mô tả ít nhất ${DESC_MIN} ký tự để kiểm duyệt viên hiểu sự việc.`;
    else if (len > DESC_MAX) e.description = `Mô tả tối đa ${DESC_MAX.toLocaleString("vi-VN")} ký tự.`;
  } else if (step === 2) {
    const ev = checkEvidence(d.evidence);
    if (ev) e.evidence = ev;
    if (!d.agreed) e.agreed = "Hãy xác nhận thông tin là đúng sự thật.";
  }
  return e;
}

export interface DisputeDraft {
  reportId: string;
  name: string;
  phone: string;
  citizenId: string;
  reason: string;
  front: File | null;
  back: File | null;
  bank: File | null;
}

export type DisputeField = keyof DisputeDraft;
export type PhotoField = "front" | "back" | "bank";

const PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp"];

export function checkPhoto(file: File): string | undefined {
  if (!PHOTO_TYPES.includes(file.type)) return "Ảnh phải là JPG, PNG hoặc WebP.";
  if (file.size === 0) return "Tệp ảnh trống. Hãy chọn ảnh khác.";
  if (file.size > EVIDENCE_MAX_BYTES) return "Ảnh lớn hơn 5 MB. Hãy chụp lại hoặc chọn ảnh nhỏ hơn.";
  return undefined;
}

export const REASON_MIN = 10;

const SHORT_REPORT_ID = /^rep_[a-z0-9_]{3,}$/i;
const UUID_REPORT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidReportId(raw: string): boolean {
  const value = raw.trim();
  return SHORT_REPORT_ID.test(value) || UUID_REPORT_ID.test(value);
}

export function validateDispute(d: DisputeDraft): Errors<DisputeField> {
  const e: Errors<DisputeField> = {};
  if (!isValidReportId(d.reportId)) e.reportId = "Mã báo cáo chưa đúng. Nhập mã hồ sơ nhận được khi gửi tố cáo.";
  const name = d.name.trim();
  if (name.length < 2 || name.length > 100) e.name = "Họ tên từ 2 đến 100 ký tự.";
  else if (/\d/.test(name)) e.name = "Họ tên không chứa chữ số.";
  if (!/^0\d{9,10}$/.test(normalizePhone(d.phone.trim()))) e.phone = "Số điện thoại phải có 10 hoặc 11 chữ số.";
  if (!/^\d{12}$/.test(d.citizenId.replace(/\s/g, ""))) e.citizenId = "Số CCCD gồm đúng 12 chữ số.";
  const front = d.front ? checkPhoto(d.front) : "Còn thiếu ảnh mặt trước CCCD.";
  if (front) e.front = front;
  const back = d.back ? checkPhoto(d.back) : "Còn thiếu ảnh mặt sau CCCD.";
  if (back) e.back = back;
  const bank = d.bank ? checkPhoto(d.bank) : undefined;
  if (bank) e.bank = bank;
  if (d.reason.trim().length < REASON_MIN) e.reason = `Giải trình ít nhất ${REASON_MIN} ký tự.`;
  return e;
}

export function formatDeadline(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  const days = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${days[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}
