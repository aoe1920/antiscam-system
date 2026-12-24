import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from "axios";
import type { Errors } from "./reportForm";
import { normalizePhone } from "./verifyInput";

export type Role = "user" | "guardian" | "admin";

export interface SessionUser {
  user_id: string;
  full_name: string;
  phone: string;
  email?: string;
  role: Role;
}

export interface Session {
  token: string;
  user: SessionUser;

  expiresAt: number;
}

export const SESSION_KEY = "sg.session";

export const SESSION_EVENT = "sg:session";

const ROLES: readonly Role[] = ["user", "guardian", "admin"];

const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

function asUser(v: unknown): SessionUser | null {
  if (!v || typeof v !== "object") return null;
  const u = v as Record<string, unknown>;
  if (!isText(u.user_id) || !isText(u.phone) || typeof u.full_name !== "string") return null;
  if (!ROLES.includes(u.role as Role)) return null;
  const email = isText(u.email) ? u.email : undefined;
  return { user_id: u.user_id, full_name: u.full_name, phone: u.phone, ...(email ? { email } : {}), role: u.role as Role };
}

export function parseSession(raw: string | null, now = Date.now()): Session | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  const user = asUser(s.user);
  if (!isText(s.token) || !user) return null;
  if (typeof s.expiresAt !== "number" || !Number.isFinite(s.expiresAt) || s.expiresAt <= now) return null;
  return { token: s.token, user, expiresAt: s.expiresAt };
}

export function sessionFromLogin(data: unknown, now = Date.now()): Session {
  const d = (data ?? {}) as Record<string, unknown>;
  const user = asUser(d.user);
  const ttl = Number(d.expires_in);
  if (!isText(d.access_token) || !user || !Number.isFinite(ttl) || ttl <= 0) {
    throw new Error("Phản hồi đăng nhập thiếu dữ liệu");
  }
  return { token: d.access_token, user, expiresAt: now + ttl * 1000 };
}

const storage = (): Storage | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

const announce = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EVENT));
};

export function loadSession(now = Date.now()): Session | null {
  const st = storage();
  const raw = st?.getItem(SESSION_KEY) ?? null;
  const s = parseSession(raw, now);
  if (raw && !s) st?.removeItem(SESSION_KEY);
  return s;
}

export function saveSession(s: Session): void {
  storage()?.setItem(SESSION_KEY, JSON.stringify(s));
  announce();
}

export function clearSession(): void {
  const st = storage();
  if (!st?.getItem(SESSION_KEY)) return;
  st.removeItem(SESSION_KEY);
  announce();
}

let cacheRaw: string | null = null;
let cacheSession: Session | null = null;

export function sessionSnapshot(now = Date.now()): Session | null {
  const raw = storage()?.getItem(SESSION_KEY) ?? null;
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cacheSession = parseSession(raw, now);
  }
  return cacheSession && cacheSession.expiresAt > now ? cacheSession : null;
}

export function subscribeSession(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === SESSION_KEY) cb();
  };
  window.addEventListener(SESSION_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SESSION_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export const isAdmin = (s: Session | null): boolean => s?.user.role === "admin";

export const ROLE_LABEL: Record<Role, string> = { user: "Người dùng", guardian: "Người bảo hộ", admin: "Quản trị viên" };

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const first = Array.from(words[0])[0];
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] : "";
  return (first + last).toLocaleUpperCase("vi-VN");
}

export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  const path = next.split(/[?#]/)[0].replace(/\/+$/, "");
  if (path === "/login") return fallback;
  return next;
}

export function installAuth(client: AxiosInstance): () => void {
  const req = client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    const s = loadSession();
    if (s && !config.headers.has("Authorization")) config.headers.set("Authorization", `Bearer ${s.token}`);
    return config;
  });
  const res = client.interceptors.response.use(undefined, (err: AxiosError) => {
    if (err.response?.status === 401) {
      const sent = err.config?.headers?.get?.("Authorization");
      const s = loadSession();
      if (s && sent === `Bearer ${s.token}`) clearSession();
    }
    return Promise.reject(err);
  });
  return () => {
    client.interceptors.request.eject(req);
    client.interceptors.response.eject(res);
  };
}

export interface LoginDraft {
  phone: string;
  password: string;
}

export interface RegisterDraft extends LoginDraft {
  fullName: string;
  email: string;
  confirm: string;
}

export type LoginField = keyof LoginDraft;
export type RegisterField = keyof RegisterDraft;

export const PASSWORD_MIN = 6;

const phoneError = (raw: string) =>
  /^0\d{9,10}$/.test(normalizePhone(raw.trim())) ? undefined : "Số điện thoại phải có 10 hoặc 11 chữ số.";

export function validateLogin(d: LoginDraft): Errors<LoginField> {
  const e: Errors<LoginField> = {};
  const p = phoneError(d.phone);
  if (p) e.phone = p;
  if (!d.password) e.password = "Nhập mật khẩu.";
  return e;
}

export function validateRegister(d: RegisterDraft): Errors<RegisterField> {
  const e: Errors<RegisterField> = {};
  const name = d.fullName.trim();
  if (name.length < 2 || name.length > 100) e.fullName = "Họ tên từ 2 đến 100 ký tự.";
  else if (/\d/.test(name)) e.fullName = "Họ tên không chứa chữ số.";
  const p = phoneError(d.phone);
  if (p) e.phone = p;
  const mail = d.email.trim();
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) e.email = "Email chưa đúng định dạng.";
  if (d.password.length < PASSWORD_MIN) e.password = `Mật khẩu ít nhất ${PASSWORD_MIN} ký tự.`;
  else if (d.password.trim() === "") e.password = "Mật khẩu không được chỉ có khoảng trắng.";
  if (!e.password && d.confirm !== d.password) e.confirm = "Mật khẩu nhập lại không khớp.";
  return e;
}
