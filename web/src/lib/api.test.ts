import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient, smartGuardApi, currentUserKey } from "./api";
import { clearSession, saveSession } from "./auth";

describe("smartGuardApi.fetchHistory", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("không gửi limit vượt giới hạn 1–100 của backend", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { data: [] } });
    await smartGuardApi.fetchHistory(200);
    await smartGuardApi.fetchHistory(0);
    await smartGuardApi.fetchHistory(Number.NaN);
    expect(get.mock.calls.map((c) => (c[1] as { params: { limit: number } }).params.limit)).toEqual([100, 1, 10]);
  });
});

describe("smartGuardApi.decodeQrImage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("trả chuỗi gốc của mã QR", async () => {
    vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: { is_valid: true, raw_payload: "000201abc" } } });
    expect(await smartGuardApi.decodeQrImage(new File(["x"], "qr.png"))).toBe("000201abc");
  });
});

describe("gắn user_id khi kiểm chứng", () => {
  const login = () =>
    saveSession({ token: "t", user: { user_id: "u-9", full_name: "A", phone: "0912345678", role: "user" }, expiresAt: Date.now() + 60_000 });
  afterEach(() => {
    clearSession();
    vi.restoreAllMocks();
  });

  it("đã đăng nhập: gửi số điện thoại làm user_id để app và web chung lịch sử", async () => {
    login();
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: {} } });
    await smartGuardApi.verifyEntity("phone_number", "0987654321");
    await smartGuardApi.verifyPost({ content: "abc" });
    expect(post.mock.calls[0][1]).toMatchObject({ user_id: "0912345678" });
    expect(post.mock.calls[1][1]).toEqual({ content: "abc" });
    expect(post.mock.calls[1][2]).toEqual({ params: { user_id: "0912345678" } });
  });

  it("số trong phiên dạng +84 được chuẩn hoá; số hỏng thì dùng user_id", () => {
    saveSession({ token: "t", user: { user_id: "u-9", full_name: "A", phone: "+84 912 345 678", role: "user" }, expiresAt: Date.now() + 60_000 });
    expect(currentUserKey()).toBe("0912345678");
    saveSession({ token: "t", user: { user_id: "u-9", full_name: "A", phone: "google-123", role: "user" }, expiresAt: Date.now() + 60_000 });
    expect(currentUserKey()).toBe("u-9");
    clearSession();
    expect(currentUserKey()).toBeUndefined();
  });

  it("lịch sử chỉ lấy của người đang đăng nhập", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { data: [] } });
    await smartGuardApi.fetchHistory(20);
    expect(get).toHaveBeenLastCalledWith("/verify/history", { params: { limit: 20 } });
    login();
    await smartGuardApi.fetchHistory(20);
    expect(get).toHaveBeenLastCalledWith("/verify/history", { params: { limit: 20, user_id: "0912345678" } });
  });

  it("chưa đăng nhập: không gửi user_id", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: {} } });
    await smartGuardApi.verifyEntity("phone_number", "0987654321");
    await smartGuardApi.verifyPost({ content: "abc" });
    expect(JSON.parse(JSON.stringify(post.mock.calls[0][1]))).not.toHaveProperty("user_id");
    expect(post.mock.calls[1][2]).toBeUndefined();
  });
});
