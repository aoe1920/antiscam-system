import { describe, expect, it } from "vitest";
import { paperLinks, papersOf, toTracked, verificationOf } from "./dispute";

describe("papersOf", () => {
  it("giữ thứ tự mặt trước, mặt sau, ngân hàng và bỏ loại lạ", () => {
    expect(papersOf(["bank", "front", "khac"])).toEqual([
      { kind: "front", label: "CCCD mặt trước" },
      { kind: "bank", label: "Xác nhận ngân hàng" },
    ]);
    expect(papersOf(undefined)).toEqual([]);
  });
});

describe("paperLinks", () => {
  it("chỉ nhận link http(s) của loại giấy tờ đã biết", () => {
    expect(
      paperLinks([
        { kind: "back", url: "https://kho.test/b.jpg" },
        { kind: "front", url: "javascript:alert(1)" },
        { kind: "khac", url: "https://kho.test/x.jpg" },
        null,
      ]),
    ).toEqual([{ kind: "back", label: "CCCD mặt sau", url: "https://kho.test/b.jpg" }]);
    expect(paperLinks("x")).toEqual([]);
  });
});

describe("toTracked", () => {
  const row = {
    dispute_id: "dsp_1",
    status: "PROCESSING",
    created_at: new Date(2026, 11, 14, 9, 0).toISOString(),
    deadline_at: new Date(2026, 11, 16, 9, 0).toISOString(),
    is_overdue: false,
    resolution_note: null,
    resolved_at: null,
  };

  it("hồ sơ đang xử lý có hạn trả lời, chưa có lý do", () => {
    expect(toTracked(row)).toEqual({
      id: "dsp_1",
      tone: "wait",
      status: "Đang xử lý",
      sentAt: "09:00 Thứ Hai, 14/12",
      deadline: "09:00 Thứ Tư, 16/12",
      overdue: false,
      answeredAt: "",
      note: "",
    });
  });

  it("hồ sơ đã kết luận có lý do và lúc trả lời", () => {
    const done = toTracked({ ...row, status: "REJECTED", resolution_note: " Giấy tờ không khớp ", resolved_at: new Date(2026, 11, 15, 8, 30).toISOString() });
    expect(done).toMatchObject({ tone: "no", note: "Giấy tờ không khớp", answeredAt: "08:30 Thứ Ba, 15/12" });
    expect(done?.status).toMatch(/giữ nguyên/);
    expect(toTracked({ ...row, status: "ACCEPTED" })?.tone).toBe("ok");
  });

  it("dữ liệu lạ thì bỏ qua", () => {
    expect(toTracked(null)).toBeNull();
    expect(toTracked({ ...row, dispute_id: 5 })).toBeNull();
    expect(toTracked({ ...row, status: "LA" })).toBeNull();
  });
});

describe("verificationOf", () => {
  it("dịch mức xác minh và từng điều kiện", () => {
    const v = verificationOf({
      verification_tier: "STANDARD_MANUAL_REVIEW",
      confidence: 0.6,
      checks_passed: ["VALID_12_DIGIT_CCCD", "SOMETHING_NEW"],
      checks_failed: ["OWNERSHIP_PROOF_NEEDS_MANUAL_CHECK", ""],
      corroborating_approved_reports: 0,
    });
    expect(v).toEqual({
      tier: "Chưa đủ căn cứ, cần đối chiếu thủ công",
      passed: ["Số CCCD đủ 12 chữ số", "SOMETHING_NEW"],
      failed: ["Chưa chứng minh được chính chủ"],
      approvedReports: 0,
    });
  });

  it("hồ sơ không có ảnh CCCD thì điều kiện ảnh CCCD chuyển sang chưa đạt", () => {
    const raw = { verification_tier: "STANDARD_MANUAL_REVIEW", checks_passed: ["VALID_12_DIGIT_CCCD", "KYC_ID_IMAGES_ATTACHED"], checks_failed: ["OWNERSHIP_PROOF_NEEDS_MANUAL_CHECK"] };
    expect(verificationOf(raw, false)).toMatchObject({
      passed: ["Số CCCD đủ 12 chữ số"],
      failed: ["Chưa chứng minh được chính chủ", "Thiếu ảnh CCCD hai mặt"],
    });
    expect(verificationOf(raw, true)?.passed).toEqual(["Số CCCD đủ 12 chữ số", "Có ảnh CCCD hai mặt"]);
    expect(verificationOf(raw)?.failed).toEqual(["Chưa chứng minh được chính chủ"]);
    expect(verificationOf({ verification_tier: "X", checks_failed: ["INVALID_KYC_IMAGE_URLS"] }, false)?.failed).toEqual(["Thiếu ảnh CCCD hai mặt"]);
  });

  it("chỉ có danh sách điều kiện mà thiếu mức thì vẫn hiện", () => {
    expect(verificationOf({ checks_failed: ["CCCD_NOT_12_DIGITS"] })).toMatchObject({ tier: "Không rõ", failed: ["Số CCCD không đủ 12 chữ số"] });
  });

  it("không có dữ liệu thì trả null", () => {
    expect(verificationOf(undefined)).toBeNull();
    expect(verificationOf("x")).toBeNull();
    expect(verificationOf({})).toBeNull();
    expect(verificationOf({ checks_passed: [] })).toBeNull();
  });
});
