import { describe, expect, it } from "vitest";
import { checkEvidence, checkPhoto, emptyReport, formatDeadline, normalizeTarget, validateDispute, validateReportStep, type ReportDraft } from "./reportForm";

const img = (size = 1000, type = "image/png") => {
  const f = new File(["x"], "bienlai.png", { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};

describe("normalizeTarget", () => {
  it("STK và SĐT chuẩn hóa như màn Kiểm tra", () => {
    expect(normalizeTarget("bank_account", "1029 3847-56")).toBe("1029384756");
    expect(normalizeTarget("bank_account", "12ab34")).toBeNull();
    expect(normalizeTarget("phone_number", "+84 987 654 321")).toBe("0987654321");
    expect(normalizeTarget("phone_number", "12345")).toBeNull();
  });

  it("tên miền: bỏ giao thức và đường dẫn, chữ thường", () => {
    expect(normalizeTarget("domain", "https://VCB-XacThuc.com/login?x=1")).toBe("vcb-xacthuc.com");
    expect(normalizeTarget("domain", "abc.gov.vn")).toBe("abc.gov.vn");
    expect(normalizeTarget("domain", "localhost")).toBeNull();
    expect(normalizeTarget("domain", "-bad.com")).toBeNull();
    expect(normalizeTarget("domain", "xn--bad-.com")).toBeNull();
  });

  it("mạng xã hội: không khoảng trắng, đủ dài", () => {
    expect(normalizeTarget("social_profile", "fb.com/ke.gian")).toBe("fb.com/ke.gian");
    expect(normalizeTarget("social_profile", "ke gian")).toBeNull();
    expect(normalizeTarget("social_profile", "ab")).toBeNull();
  });
});

describe("checkEvidence", () => {
  it("bắt buộc có ảnh PNG/JPG, không rỗng, tối đa 5 MB", () => {
    expect(checkEvidence(null)).toMatch(/biên lai/);
    expect(checkEvidence(img(1000, "application/pdf"))).toMatch(/PNG hoặc JPG/);
    expect(checkEvidence(img(0))).toMatch(/trống/);
    expect(checkEvidence(img(5 * 1024 * 1024 + 1))).toMatch(/5 MB/);
    expect(checkEvidence(img(5 * 1024 * 1024, "image/jpeg"))).toBeNull();
  });
});

describe("validateReportStep", () => {
  const full: ReportDraft = {
    ...emptyReport("bank_account", "1029384756"),
    incident: "DEPOSIT_SCAM",
    description: "Tôi chuyển cọc 2 triệu rồi bị chặn Zalo ngay sau đó",
    evidence: img(),
    agreed: true,
  };

  it("dữ liệu đủ thì cả ba bước không lỗi", () => {
    for (const s of [0, 1, 2]) expect(validateReportStep(s, full)).toEqual({});
  });

  it("mỗi bước chỉ báo lỗi của bước đó", () => {
    const bad = { ...emptyReport(), description: "ngắn" };
    expect(Object.keys(validateReportStep(0, bad))).toEqual(["targetValue"]);
    expect(Object.keys(validateReportStep(1, bad)).sort()).toEqual(["description", "incident"]);
    expect(Object.keys(validateReportStep(2, bad)).sort()).toEqual(["agreed", "evidence"]);
  });

  it("mô tả tính độ dài sau khi bỏ khoảng trắng hai đầu", () => {
    expect(validateReportStep(1, { ...full, description: "   " + "a".repeat(19) + "   " }).description).toBeDefined();
    expect(validateReportStep(1, { ...full, description: "a".repeat(20) }).description).toBeUndefined();
    expect(validateReportStep(1, { ...full, description: "a".repeat(2001) }).description).toBeDefined();
  });

  it("đổi loại đối tượng thì giá trị cũ phải hợp lệ theo loại mới", () => {
    expect(validateReportStep(0, { ...full, targetType: "domain" }).targetValue).toBeDefined();
  });
});

describe("validateDispute", () => {
  const ok = {
    reportId: "rep_demo_001",
    name: "Nguyễn Văn A",
    phone: "0987 654 321",
    citizenId: "0790 9900 1234",
    reason: "Đây là tiền cọc hợp pháp",
    front: img(),
    back: img(2000, "image/webp"),
    bank: null,
  };

  it("thiếu ảnh CCCD thì nói rõ thiếu mặt nào, giấy ngân hàng không bắt buộc", () => {
    expect(validateDispute({ ...ok, front: null })).toEqual({ front: "Còn thiếu ảnh mặt trước CCCD." });
    expect(validateDispute({ ...ok, back: null })).toEqual({ back: "Còn thiếu ảnh mặt sau CCCD." });
    expect(Object.keys(validateDispute({ ...ok, front: null, back: null }))).toEqual(["front", "back"]);
  });

  it("ảnh sai loại, trống hoặc quá 5 MB thì báo đúng ô", () => {
    expect(checkPhoto(img(1000, "image/heic"))).toMatch(/JPG, PNG hoặc WebP/);
    expect(checkPhoto(img(0))).toMatch(/trống/);
    expect(checkPhoto(img(5 * 1024 * 1024 + 1))).toMatch(/5 MB/);
    expect(checkPhoto(img(5 * 1024 * 1024, "image/jpeg"))).toBeUndefined();
    expect(Object.keys(validateDispute({ ...ok, bank: img(1000, "application/pdf") }))).toEqual(["bank"]);
  });

  it("hồ sơ hợp lệ thì không lỗi", () => {
    expect(validateDispute(ok)).toEqual({});
  });

  it("nhận mã hồ sơ dạng đầy đủ chữ thường, chữ hoa, có khoảng trắng hai đầu và giữ mẫu rep_ cũ", () => {
    const validIds = [
      "550e8400-e29b-41d4-a716-446655440000",
      "550E8400-E29B-41D4-A716-446655440000",
      "  550e8400-E29B-41d4-a716-446655440000  ",
      "rep_abc",
      "REP_123",
      "  rep_demo_001  ",
    ];
    for (const reportId of validIds) {
      expect(validateDispute({ ...ok, reportId })).toEqual({});
    }
  });

  it("từ chối mã hồ sơ sai định dạng và báo lỗi hướng dẫn nhập mã hồ sơ", () => {
    const invalidIds = [
      "",
      "   ",
      "demo_001",
      "550e8400-e29b-41d4-a716-44665544000",
      "550e8400-e29b-41d4-a716-4466554400000",
      "550e8400e29b41d4a716446655440000",
      "550e8400-e29b-41d4-a716-44665544000g",
      "rep_ab",
      "550e8400-e29b-41d4-a716-446655440000 550e8400-e29b-41d4-a716-446655440000",
      "550e8400-e29b-41d4-a716-446655440000rep_001",
      "rep_001 rep_002",
    ];
    for (const reportId of invalidIds) {
      const err = validateDispute({ ...ok, reportId }).reportId;
      expect(err).toBeDefined();
      expect(err).toMatch(/mã hồ sơ/i);
      expect(err).not.toMatch(/rep_xxxxxxxx|uuid|[—–]/i);
    }
  });

  it("CCCD đúng 12 số, họ tên không có số, mã báo cáo đúng dạng", () => {
    expect(validateDispute({ ...ok, citizenId: "12345678901" }).citizenId).toBeDefined();
    expect(validateDispute({ ...ok, citizenId: "1234567890123" }).citizenId).toBeDefined();
    expect(validateDispute({ ...ok, name: "A1" }).name).toBeDefined();
    expect(validateDispute({ ...ok, name: "A" }).name).toBeDefined();
    expect(validateDispute({ ...ok, name: "A".repeat(101) }).name).toBeDefined();
    expect(validateDispute({ ...ok, reportId: "demo_001" }).reportId).toBeDefined();
    expect(validateDispute({ ...ok, reason: "ngắn" }).reason).toBeDefined();
    expect(validateDispute({ ...ok, reason: "123456789" }).reason).toBeDefined();
    expect(validateDispute({ ...ok, phone: "123" }).phone).toBeDefined();
    expect(validateDispute({ ...ok, phone: "+84 933 100 201" })).toEqual({});
  });
});

describe("formatDeadline", () => {
  it("định dạng giờ và thứ theo giờ máy, chuỗi hỏng thì rỗng", () => {
    const d = new Date(2026, 11, 15, 17, 5);
    expect(formatDeadline(d.toISOString())).toBe("17:05 Thứ Ba, 15/12");
    expect(formatDeadline("không phải ngày")).toBe("");
  });
});
