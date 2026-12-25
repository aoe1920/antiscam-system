import { describe, expect, it } from "vitest";
import { disputeDocs, realDocUrl, verificationOf } from "./dispute";

const SUPA = "https://x.supabase.co/storage/v1/object/public/kyc";

describe("realDocUrl", () => {
  it("chỉ nhận link https thật", () => {
    expect(realDocUrl(`${SUPA}/front.jpg`)).toBe(`${SUPA}/front.jpg`);
    expect(realDocUrl("  " + `${SUPA}/a.jpg` + " ")).toBe(`${SUPA}/a.jpg`);
    expect(realDocUrl("http://x.supabase.co/a.jpg")).toBeNull();
    expect(realDocUrl("javascript:alert(1)")).toBeNull();
    expect(realDocUrl("[REDACTED_ADMIN_ONLY]")).toBeNull();
    expect(realDocUrl("")).toBeNull();
    expect(realDocUrl(null)).toBeNull();
    expect(realDocUrl(42)).toBeNull();
  });

  it("bỏ link mặc định của backend vì không có ảnh thật", () => {
    expect(realDocUrl("https://storage.smartguard.vn/kyc/front.jpg")).toBeNull();
    expect(realDocUrl("https://cdn.storage.smartguard.vn.evil.com/a.jpg")).not.toBeNull();
  });
});

describe("disputeDocs", () => {
  it("giữ thứ tự mặt trước, mặt sau, ngân hàng và bỏ link giả", () => {
    expect(
      disputeDocs({
        bank_confirmation_url: `${SUPA}/bank.pdf`,
        citizen_id_back_url: `${SUPA}/back.jpg`,
        citizen_id_front_url: "https://storage.smartguard.vn/kyc/front.jpg",
      }),
    ).toEqual([
      { key: "citizen_id_back_url", label: "CCCD mặt sau", url: `${SUPA}/back.jpg` },
      { key: "bank_confirmation_url", label: "Xác nhận ngân hàng", url: `${SUPA}/bank.pdf` },
    ]);
    expect(disputeDocs({})).toEqual([]);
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

  it("chưa có ảnh CCCD thật thì điều kiện ảnh CCCD chuyển sang chưa đạt", () => {
    const raw = { verification_tier: "STANDARD_MANUAL_REVIEW", checks_passed: ["VALID_12_DIGIT_CCCD", "KYC_ID_IMAGES_ATTACHED"], checks_failed: ["OWNERSHIP_PROOF_NEEDS_MANUAL_CHECK"] };
    expect(verificationOf(raw, false)).toMatchObject({
      passed: ["Số CCCD đủ 12 chữ số"],
      failed: ["Chưa chứng minh được chính chủ", "Chưa có ảnh CCCD thật, mới có link mặc định"],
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
