import { describe, expect, it } from "vitest";
import { checkEvidence, emptyReport, formatDeadline, normalizeTarget, validateDispute, validateReportStep, type ReportDraft } from "./reportForm";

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
  const ok = { reportId: "rep_demo_001", name: "Nguyễn Văn A", phone: "0987 654 321", citizenId: "0790 9900 1234", reason: "Đây là tiền cọc hợp pháp" };

  it("hồ sơ hợp lệ thì không lỗi", () => {
    expect(validateDispute(ok)).toEqual({});
  });

  it("CCCD đúng 12 số, họ tên không có số, mã báo cáo đúng dạng", () => {
    expect(validateDispute({ ...ok, citizenId: "12345678901" }).citizenId).toBeDefined();
    expect(validateDispute({ ...ok, citizenId: "1234567890123" }).citizenId).toBeDefined();
    expect(validateDispute({ ...ok, name: "A1" }).name).toBeDefined();
    expect(validateDispute({ ...ok, name: "A" }).name).toBeDefined();
    expect(validateDispute({ ...ok, reportId: "demo_001" }).reportId).toBeDefined();
    expect(validateDispute({ ...ok, reason: "ngắn" }).reason).toBeDefined();
    expect(validateDispute({ ...ok, phone: "123" }).phone).toBeDefined();
  });
});

describe("formatDeadline", () => {
  it("định dạng giờ và thứ theo giờ máy, chuỗi hỏng thì rỗng", () => {
    const d = new Date(2026, 11, 15, 17, 5);
    expect(formatDeadline(d.toISOString())).toBe("17:05 Thứ Ba, 15/12");
    expect(formatDeadline("không phải ngày")).toBe("");
  });
});
