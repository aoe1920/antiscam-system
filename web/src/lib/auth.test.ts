import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SESSION_EVENT,
  SESSION_KEY,
  clearSession,
  initialsOf,
  installAuth,
  isAdmin,
  loadSession,
  parseSession,
  safeNext,
  saveSession,
  sessionFromLogin,
  sessionSnapshot,
  subscribeSession,
  validateLogin,
  validateRegister,
  type Session,
} from "./auth";
import { apiClient, authApi } from "./api";

const NOW = 1_800_000_000_000;
const user = { user_id: "u-1", full_name: "Nguyễn Văn A", phone: "0912345678", role: "user" as const };
const session = (over: Partial<Session> = {}): Session => ({ token: "tok-1", user, expiresAt: NOW + 60_000, ...over });

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("parseSession", () => {
  it("đọc phiên hợp lệ còn hạn", () => {
    expect(parseSession(JSON.stringify(session()), NOW)).toEqual(session());
  });

  it.each([
    ["chuỗi rỗng", ""],
    ["JSON hỏng", "{tok"],
    ["không phải object", "42"],
    ["thiếu token", JSON.stringify({ ...session(), token: "" })],
    ["vai trò lạ", JSON.stringify({ ...session(), user: { ...user, role: "root" } })],
    ["thiếu user_id", JSON.stringify({ ...session(), user: { ...user, user_id: undefined } })],
    ["expiresAt dạng chuỗi", JSON.stringify({ ...session(), expiresAt: String(NOW + 60_000) })],
  ])("bỏ qua %s", (_, raw) => {
    expect(parseSession(raw, NOW)).toBeNull();
  });

  it("bỏ phiên hết hạn đúng tại mốc expiresAt", () => {
    const raw = JSON.stringify(session({ expiresAt: NOW }));
    expect(parseSession(raw, NOW - 1)).not.toBeNull();
    expect(parseSession(raw, NOW)).toBeNull();
  });
});

describe("sessionFromLogin", () => {
  const data = { access_token: "jwt", token_type: "bearer", expires_in: 86400, user };

  it("tính mốc hết hạn từ expires_in (giây)", () => {
    expect(sessionFromLogin(data, NOW)).toEqual({ token: "jwt", user, expiresAt: NOW + 86_400_000 });
  });

  it.each([
    ["thiếu token", { ...data, access_token: undefined }],
    ["expires_in âm", { ...data, expires_in: -5 }],
    ["thiếu user", { ...data, user: undefined }],
    ["data null", null],
  ])("ném lỗi khi %s", (_, d) => {
    expect(() => sessionFromLogin(d, NOW)).toThrow();
  });
});

describe("lưu và đọc phiên", () => {
  it("lưu rồi đọc lại đúng phiên, xóa thì mất", () => {
    saveSession(session({ expiresAt: Date.now() + 60_000 }));
    expect(loadSession()?.token).toBe("tok-1");
    clearSession();
    expect(loadSession()).toBeNull();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("loadSession xóa phiên hết hạn khỏi localStorage", () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ expiresAt: NOW })));
    expect(loadSession(NOW + 1)).toBeNull();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("báo cho người đăng ký khi lưu và khi xóa, không báo khi xóa phiên không tồn tại", () => {
    const cb = vi.fn();
    const off = subscribeSession(cb);
    saveSession(session());
    clearSession();
    clearSession();
    off();
    saveSession(session());
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("nhận thay đổi từ tab khác qua sự kiện storage đúng khóa", () => {
    const cb = vi.fn();
    const off = subscribeSession(cb);
    window.dispatchEvent(new StorageEvent("storage", { key: "khac" }));
    window.dispatchEvent(new StorageEvent("storage", { key: SESSION_KEY }));
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    off();
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("sessionSnapshot giữ nguyên đối tượng khi dữ liệu không đổi và trả null khi hết hạn", () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session()));
    const a = sessionSnapshot(NOW);
    expect(a).not.toBeNull();
    expect(sessionSnapshot(NOW + 1)).toBe(a);
    expect(sessionSnapshot(NOW + 60_000)).toBeNull();
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ token: "tok-2" })));
    expect(sessionSnapshot(NOW)?.token).toBe("tok-2");
  });

  it("isAdmin chỉ đúng với vai trò admin", () => {
    expect(isAdmin(null)).toBe(false);
    expect(isAdmin(session())).toBe(false);
    expect(isAdmin(session({ user: { ...user, role: "admin" } }))).toBe(true);
  });

  it("phát sự kiện trong tab hiện tại", () => {
    const cb = vi.fn();
    window.addEventListener(SESSION_EVENT, cb);
    saveSession(session());
    window.removeEventListener(SESSION_EVENT, cb);
    expect(cb).toHaveBeenCalledOnce();
  });
});

describe("safeNext", () => {
  it.each([
    ["/verify", "/verify"],
    ["/report?tab=dispute", "/report?tab=dispute"],
    ["/admin#x", "/admin#x"],
  ])("giữ đường dẫn nội bộ %s", (input, out) => {
    expect(safeNext(input)).toBe(out);
  });

  it.each([null, "", "verify", "//evil.com", "/\\evil.com", "https://evil.com", "/login", "/login/", "/login?next=/x", "/a\nb"])(
    "trả về mặc định với %j",
    (input) => {
      expect(safeNext(input)).toBe("/");
    },
  );
});

describe("validateLogin và validateRegister", () => {
  it("chấp nhận số điện thoại có +84 và khoảng trắng", () => {
    expect(validateLogin({ phone: "+84 912 345 678", password: "x" })).toEqual({});
  });

  it("báo lỗi số điện thoại sai và mật khẩu trống", () => {
    const e = validateLogin({ phone: "12345", password: "" });
    expect(Object.keys(e).sort()).toEqual(["password", "phone"]);
  });

  const ok = { fullName: "Trần Thị B", phone: "0912345678", email: "", password: "abcdef", confirm: "abcdef" };

  it("biểu mẫu đăng ký hợp lệ không có lỗi, email để trống được", () => {
    expect(validateRegister(ok)).toEqual({});
  });

  it.each([
    ["fullName", { fullName: "A" }],
    ["fullName", { fullName: "Bao 123" }],
    ["email", { email: "a@b" }],
    ["password", { password: "abcde", confirm: "abcde" }],
    ["password", { password: "      ", confirm: "      " }],
    ["confirm", { confirm: "abcdeg" }],
  ])("báo lỗi ở %s", (field, patch) => {
    expect(Object.keys(validateRegister({ ...ok, ...patch }))).toEqual([field]);
  });

  it("mật khẩu quá ngắn thì không báo thêm lỗi nhập lại", () => {
    expect(validateRegister({ ...ok, password: "abc", confirm: "xyz" })).toEqual({ password: expect.any(String) });
  });
});

/** Adapter giả: ghi lại request và trả về status cho trước, chạy qua toàn bộ interceptor của axios. */
function fakeAdapter(status: number) {
  const seen: InternalAxiosRequestConfig[] = [];
  const adapter: AxiosAdapter = async (config) => {
    seen.push(config);
    const response = { data: {}, status, statusText: "", headers: {}, config };
    if (status >= 400) throw new AxiosError("fail", String(status), config, null, response);
    return response;
  };
  return { adapter, seen };
}

describe("installAuth", () => {
  it("không gắn header khi chưa đăng nhập", async () => {
    const client = axios.create();
    installAuth(client);
    const { adapter, seen } = fakeAdapter(200);
    await client.get("/x", { adapter });
    expect(seen[0].headers.get("Authorization")).toBeUndefined();
  });

  it("gắn Bearer token của phiên và không ghi đè header có sẵn", async () => {
    saveSession(session({ expiresAt: Date.now() + 60_000 }));
    const client = axios.create();
    installAuth(client);
    const { adapter, seen } = fakeAdapter(200);
    await client.get("/x", { adapter });
    await client.get("/y", { adapter, headers: { Authorization: "Bearer khac" } });
    expect(seen.map((c) => c.headers.get("Authorization"))).toEqual(["Bearer tok-1", "Bearer khac"]);
  });

  it("401 với token của phiên thì xóa phiên", async () => {
    saveSession(session({ expiresAt: Date.now() + 60_000 }));
    const client = axios.create();
    installAuth(client);
    await expect(client.get("/x", { adapter: fakeAdapter(401).adapter })).rejects.toBeInstanceOf(AxiosError);
    expect(loadSession()).toBeNull();
  });

  it("giữ phiên khi lỗi 401 đến từ token khác hoặc lỗi không phải 401", async () => {
    saveSession(session({ expiresAt: Date.now() + 60_000 }));
    const client = axios.create();
    installAuth(client);
    await expect(
      client.get("/x", { adapter: fakeAdapter(401).adapter, headers: { Authorization: "Bearer cu" } }),
    ).rejects.toThrow();
    await expect(client.get("/x", { adapter: fakeAdapter(403).adapter })).rejects.toThrow();
    await expect(client.get("/x", { adapter: fakeAdapter(500).adapter })).rejects.toThrow();
    expect(loadSession()?.token).toBe("tok-1");
  });

  it("gỡ interceptor thì thôi gắn token", async () => {
    saveSession(session({ expiresAt: Date.now() + 60_000 }));
    const client = axios.create();
    const off = installAuth(client);
    off();
    const { adapter, seen } = fakeAdapter(200);
    await client.get("/x", { adapter });
    expect(seen[0].headers.get("Authorization")).toBeUndefined();
  });

  it("apiClient của ứng dụng đã được cài sẵn", async () => {
    saveSession(session({ expiresAt: Date.now() + 60_000 }));
    const { adapter, seen } = fakeAdapter(200);
    await apiClient.get("/verify/history", { adapter });
    expect(seen[0].headers.get("Authorization")).toBe("Bearer tok-1");
  });
});

describe("authApi", () => {
  it("login gửi số điện thoại và mật khẩu, trả về phiên", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({
      data: { data: { access_token: "jwt", expires_in: 60, user } },
    });
    const s = await authApi.login("0912345678", "abcdef");
    expect(post).toHaveBeenCalledWith("/auth/login", { phone: "0912345678", password: "abcdef" });
    expect(s.token).toBe("jwt");
    expect(s.expiresAt).toBeGreaterThan(Date.now());
  });

  it("register luôn gửi vai trò user", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: user } });
    await authApi.register({ full_name: "A B", phone: "0912345678", password: "abcdef" });
    expect(post.mock.calls[0][1]).toMatchObject({ role: "user" });
  });
});

describe("initialsOf", () => {
  it.each([
    ["Nguyễn Văn An", "NA"],
    ["  đặng   quang tiến ", "ĐT"],
    ["Khang", "K"],
    ["", ""],
    ["   ", ""],
  ])("%j → %j", (name, out) => {
    expect(initialsOf(name)).toBe(out);
  });
});
