import type { UserStatus } from "./userStatus";

export interface UserRow {
  user_id: string;
  full_name: string;
  phone_masked: string;
  role: string;
  status: UserStatus;
  suspended_until: string | null;
  created_at: string | null;
  is_me: boolean;
}

export interface UserPage {
  items: UserRow[];
  total: number;
  pages: number;
}

export const USERS_PER_PAGE = 20;

export const ROLE_LABEL: Record<string, string> = { user: "Người dùng", guardian: "Người bảo hộ", admin: "Quản trị viên" };

export const ACCOUNT_STATUS: Record<UserStatus, { label: string; tone: "ok" | "wait" | "no" }> = {
  active: { label: "Đang hoạt động", tone: "ok" },
  suspended: { label: "Khóa tạm", tone: "wait" },
  banned: { label: "Khóa vĩnh viễn", tone: "no" },
};

const text = (v: unknown) => (typeof v === "string" ? v : "");

export function toUserPage(data: unknown): UserPage {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const rows = Array.isArray(d.items) ? (d.items as (Record<string, unknown> | null)[]) : [];
  const items = rows.flatMap((r): UserRow[] => {
    if (!r || !text(r.user_id)) return [];
    return [
      {
        user_id: text(r.user_id),
        full_name: text(r.full_name),
        phone_masked: text(r.phone_masked),
        role: text(r.role),
        status: r.status === "suspended" || r.status === "banned" ? r.status : "active",
        suspended_until: text(r.suspended_until) || null,
        created_at: text(r.created_at) || null,
        is_me: r.is_me === true,
      },
    ];
  });
  const total = Math.max(items.length, Number(d.total) || 0);
  return { items, total, pages: Math.max(1, Math.ceil(total / (Number(d.page_size) || USERS_PER_PAGE))) };
}

export function untilText(iso: string | null): string {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return `đến ${d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })}`;
}
