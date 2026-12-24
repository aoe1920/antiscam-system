import type { Errors } from "./reportForm";
import { normalizePhone } from "./verifyInput";

export type UserStatus = "active" | "suspended" | "banned";

export const USER_STATUS: { id: UserStatus; label: string; done: string }[] = [
  { id: "active", label: "Mở khóa", done: "đã mở khóa" },
  { id: "suspended", label: "Khóa tạm", done: "đã khóa tạm" },
  { id: "banned", label: "Khóa vĩnh viễn", done: "đã khóa vĩnh viễn" },
];

export const REASON_MAX = 300;
export const REASON_MIN = 5;

export const MAX_SUSPEND_DAYS = 365;

export interface UserStatusDraft {
  phone: string;
  status: UserStatus;

  until: string;
  reason: string;
  confirmBan: boolean;
}

export type UserStatusField = "phone" | "until" | "reason" | "confirmBan";
export const USER_STATUS_FIELDS: UserStatusField[] = ["phone", "until", "reason", "confirmBan"];

export const emptyUserStatus = (): UserStatusDraft => ({ phone: "", status: "suspended", until: "", reason: "", confirmBan: false });

export function parseLocal(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const t = new Date(y, mo - 1, d, h, mi);

  if (t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== d || t.getHours() !== h || t.getMinutes() !== mi) return null;
  return t;
}

export function validateUserStatus(d: UserStatusDraft, now: Date, selfPhone?: string): Errors<UserStatusField> {
  const e: Errors<UserStatusField> = {};
  const phone = normalizePhone(d.phone.trim());
  if (!/^0\d{9,10}$/.test(phone)) e.phone = "Số điện thoại phải có 10 hoặc 11 chữ số.";
  else if (d.status !== "active" && selfPhone && phone === normalizePhone(selfPhone)) e.phone = "Không thể tự khóa tài khoản đang đăng nhập.";

  if (d.status === "suspended") {
    const t = parseLocal(d.until);
    if (!t) e.until = "Chọn thời điểm hết hạn khóa.";
    else if (t.getTime() <= now.getTime()) e.until = "Hạn khóa phải ở tương lai.";
    else if (t.getTime() - now.getTime() > MAX_SUSPEND_DAYS * 86_400_000) e.until = `Khóa tạm tối đa ${MAX_SUSPEND_DAYS} ngày. Lâu hơn hãy chọn Khóa vĩnh viễn.`;
  }
  const reason = d.reason.trim();
  if (d.status !== "active" && reason.length < REASON_MIN) e.reason = `Ghi lý do khóa, ít nhất ${REASON_MIN} ký tự.`;
  else if (reason.length > REASON_MAX) e.reason = `Lý do tối đa ${REASON_MAX} ký tự.`;
  if (d.status === "banned" && !d.confirmBan) e.confirmBan = "Xác nhận trước khi khóa vĩnh viễn.";
  return e;
}

export function toUserStatusPayload(d: UserStatusDraft): { phone: string; body: { status: UserStatus; suspended_until: string | null; reason: string } } {
  const until = d.status === "suspended" ? parseLocal(d.until) : null;
  return {
    phone: normalizePhone(d.phone.trim()),
    body: { status: d.status, suspended_until: until ? until.toISOString() : null, reason: d.reason.trim() },
  };
}

export function minLocal(now: Date): string {
  const t = new Date(now.getTime() + 60_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}`;
}
