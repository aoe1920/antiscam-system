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

describe("vị trí của cảnh báo và tố cáo", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("tải cảnh báo mà không gửi vị trí của người dùng", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { data: [] } });
    await smartGuardApi.fetchNearbyAlerts();
    expect(get.mock.calls).toEqual([["/alerts/nearby"]]);
  });

  it("tố cáo chỉ có tọa độ khi người gửi đã chọn nơi xảy ra", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: {} } });
    const report = { entity_type: "domain", entity_value: "a.top", incident_type: "PHISHING", description: "d", evidence: new File(["x"], "a.png") };
    await smartGuardApi.submitReport(report);
    await smartGuardApi.submitReport({ ...report, place: { lat: 21.03, lng: 105.85 } });
    const [without, withPlace] = post.mock.calls.map((c) => c[1] as FormData);
    expect([without.has("lat"), without.has("lng")]).toEqual([false, false]);
    expect([withPlace.get("lat"), withPlace.get("lng")]).toEqual(["21.03", "105.85"]);
  });

  it("duyệt giữ vị trí cũ khi không đổi gì, gửi vị trí mới hoặc yêu cầu bỏ khi có đổi", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: {} } });
    await smartGuardApi.admin.moderate("r1", "APPROVED", "ok");
    await smartGuardApi.admin.moderate("r1", "APPROVED", "ok", { lat: 21.03, lng: 105.85 });
    await smartGuardApi.admin.moderate("r1", "APPROVED", "ok", { remove_location: true });
    expect(post.mock.calls.map((c) => c[1])).toEqual([
      { decision: "APPROVED", reviewer_note: "ok" },
      { decision: "APPROVED", reviewer_note: "ok", lat: 21.03, lng: 105.85 },
      { decision: "APPROVED", reviewer_note: "ok", remove_location: true },
    ]);
  });
});

describe("smartGuardApi.verifyImage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearSession();
  });

  it("gửi multipart FormData tới /verify/image kèm content, user_id và channel khi có", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: { unreadable: false } } });
    const file = new File(["img"], "chup.png", { type: "image/png" });
    await smartGuardApi.verifyImage(file);
    const [url1, form1, opts1] = post.mock.calls[0] as [string, FormData, { timeout: number }];
    expect(url1).toBe("/verify/image");
    expect(form1.get("image")).toBe(file);
    expect(form1.has("content")).toBe(false);
    expect(form1.has("user_id")).toBe(false);
    expect(form1.get("channel")).toBe("WEB");
    expect(opts1.timeout).toBeGreaterThanOrEqual(60_000);

    saveSession({ token: "t", user: { user_id: "u-1", full_name: "A", phone: "0900000009", role: "user" }, expiresAt: Date.now() + 60_000 });
    await smartGuardApi.verifyImage(file, "  Nội dung đã sửa  ");
    const form2 = post.mock.calls[1][1] as FormData;
    expect(form2.get("content")).toBe("Nội dung đã sửa");
    expect(form2.get("user_id")).toBe("0900000009");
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

describe("smartGuardApi.submitDispute", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  const draft = {
    report_id: "rep_1",
    applicant_name: "A",
    applicant_phone: "0900000001",
    citizen_id: "079099001234",
    reason: "Tiền cọc hợp pháp",
    front: new File(["f"], "truoc.jpg", { type: "image/jpeg" }),
    back: new File(["b"], "sau.jpg", { type: "image/jpeg" }),
  };

  it("gửi dạng biểu mẫu có tệp, đủ thời gian cho ảnh lớn", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: { dispute_id: "dsp_1" } } });
    await smartGuardApi.submitDispute({ ...draft, bank: null });
    const [url, form, opts] = post.mock.calls[0] as [string, FormData, { timeout: number }];
    expect(url).toBe("/disputes/submit");
    expect(Array.from(form.keys())).toEqual(["report_id", "applicant_name", "applicant_phone", "citizen_id", "reason", "citizen_id_front", "citizen_id_back"]);
    expect((form.get("citizen_id_back") as File).name).toBe("sau.jpg");
    expect(opts.timeout).toBeGreaterThanOrEqual(60_000);
    await smartGuardApi.submitDispute({ ...draft, bank: new File(["n"], "nganhang.jpg") });
    expect((post.mock.calls[1][1] as FormData).has("bank_confirmation")).toBe(true);
  });
});

describe("mã QR vào lịch sử tài khoản", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearSession();
  });

  it("gửi kèm tài khoản khi đã đăng nhập, để trống khi chưa", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: {} } });
    await smartGuardApi.verifyVietQR("000201");
    expect(post).toHaveBeenLastCalledWith("/verify/vietqr", { qr_payload: "000201", channel: "WEB", user_id: undefined });
    saveSession({ token: "t", user: { user_id: "u-1", full_name: "A", phone: "0912 345 678", role: "user" }, expiresAt: Date.now() + 60_000 });
    await smartGuardApi.verifyVietQR("000201");
    expect(post).toHaveBeenLastCalledWith("/verify/vietqr", { qr_payload: "000201", channel: "WEB", user_id: "0912345678" });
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

describe("smartGuardApi.admin đối chiếu biên lai", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gọi đúng đường dẫn xem kết quả đã lưu và đọc lại biên lai", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { data: { checked: true } } });
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: { checked: true, saved: true } } });
    await smartGuardApi.admin.receiptCheck("rep/1");
    await smartGuardApi.admin.runReceiptCheck("rep/1");
    await smartGuardApi.admin.runReceiptCheck("rep/1", true);
    expect(get).toHaveBeenCalledWith("/admin/reports/rep%2F1/receipt-check");
    expect(post.mock.calls[0]).toEqual(["/admin/reports/rep%2F1/receipt-check", null, { params: undefined, timeout: 60_000 }]);
    expect(post.mock.calls[1]).toEqual(["/admin/reports/rep%2F1/receipt-check", null, { params: { again: true }, timeout: 60_000 }]);
  });
});

describe("API gia đình, thông báo và SOS", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gọi đúng đường dẫn và tham số", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { data: { ok: 1 } } });
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { data: { ok: 2 }, deliveries: [] } });
    const me = "0912345678";
    expect(await smartGuardApi.family.get(me)).toEqual({ ok: 1 });
    await smartGuardApi.family.alerts(me);
    await smartGuardApi.push.publicKey();
    expect(get.mock.calls).toEqual([
      ["/family", { params: { phone: me } }],
      ["/family/alerts", { params: { phone: me, limit: 10 } }],
      ["/push/web/public-key"],
    ]);
    expect(await smartGuardApi.family.invite(me, "0987654321")).toEqual({ ok: 2 });
    await smartGuardApi.family.respond(me, "f-1", false);
    await smartGuardApi.family.leave(me);
    await smartGuardApi.family.remove(me, "0987654321");
    await smartGuardApi.family.mute(me, "0987654321", true);
    await smartGuardApi.push.subscribe(me, { endpoint: "e" }, "UA");
    await smartGuardApi.push.unsubscribe(me, "e");
    await smartGuardApi.push.test(me);
    const sos = await smartGuardApi.sos.trigger({ user_id: me, suspicious_entity: "x", credit_score: 1, incident_type: "HIGH_RISK_CALL" });
    expect(sos).toEqual({ data: { ok: 2 }, deliveries: [] });
    expect(post.mock.calls).toEqual([
      ["/family/invite", { phone: me, member_phone: "0987654321" }],
      ["/family/respond", { phone: me, family_id: "f-1", accept: false }],
      ["/family/leave", { phone: me }],
      ["/family/remove", { phone: me, member_phone: "0987654321" }],
      ["/family/mute", { phone: me, member_phone: "0987654321", muted: true }],
      ["/push/web/subscribe", { phone: me, subscription: { endpoint: "e" }, user_agent: "UA" }],
      ["/push/web/unsubscribe", { phone: me, endpoint: "e" }],
      ["/push/web/test", { phone: me }],
      ["/sos/trigger", { user_id: me, suspicious_entity: "x", credit_score: 1, incident_type: "HIGH_RISK_CALL" }],
    ]);
  });
});
