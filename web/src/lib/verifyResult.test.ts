import { describe, expect, it } from "vitest";
import type { VerificationResponseData } from "./api";
import { fromVerification, fromVietQR } from "./verifyResult";

const base: VerificationResponseData = {
  entity_type: "post_content",
  entity_value: "Cho thuê phòng",
  credit_score: 85,
  risk_level: "SAFE",
  penalties: { graph_penalty: 0, psychology_penalty: 0, community_penalty: 0, image_penalty: 0 },
  detected_patterns: [],
  what_if_scenarios: [],
  trigger_sos: false,
  graph_depth: 0,
  message: "ok",
};

describe("fromVerification", () => {
  it("mức backend thắng ngưỡng điểm", () => {
    const v = fromVerification({ ...base, credit_score: 85, risk_level: "HIGH_RISK" });
    expect(v.risk.level).toBe("HIGH_RISK");
  });

  it("không dùng mã post_analysis của máy chủ làm tiêu đề, còn nội dung thật thì giữ", () => {
    expect(fromVerification({ ...base, entity_value: "post_analysis" }).subject).toBe("");
    expect(fromVerification(base).subject).toBe("Cho thuê phòng");
  });

  it("đổi mã đòn tâm lý sang tiếng Việt, giữ mã lạ", () => {
    const v = fromVerification({ ...base, detected_tactics: ["DEPOSIT", "NEW_TRICK"] });
    expect(v.tactics).toEqual([
      { code: "DEPOSIT", label: "Đòi chuyển cọc hoặc phí trước" },
      { code: "NEW_TRICK", label: "NEW_TRICK" },
    ]);
  });

  it("đồ thị ưu tiên STK trích được, rồi tới SĐT", () => {
    const v = fromVerification({ ...base, extracted_entities: { phone_numbers: ["0987654321"], bank_accounts: ["1029384756"] } });
    expect(v.graphKey).toBe("1029384756");
    expect(fromVerification({ ...base, extracted_entities: { phone_numbers: ["0987654321"] } }).graphKey).toBe("0987654321");
  });

  it("tra SĐT trực tiếp thì vẽ đồ thị theo chính số đó; bài đăng không có thực thể thì không vẽ", () => {
    expect(fromVerification({ ...base, entity_type: "phone_number", entity_value: "0911222333" }).graphKey).toBe("0911222333");
    expect(fromVerification(base).graphKey).toBeNull();
  });

  it("bỏ nhóm thực thể rỗng và giá trị không phải chuỗi", () => {
    const v = fromVerification({
      ...base,
      extracted_entities: { phone_numbers: [], urls: ["http://x.vn", 3 as unknown as string] },
    });
    expect(v.entities).toEqual([{ label: "Đường dẫn", values: ["http://x.vn"] }]);
  });
  it("mặc định SAFE chưa xác minh thì gắn nhãn Chưa có dữ liệu ghi nhận; thuộc whitelist mới báo An toàn", () => {
    const unverified = fromVerification({ ...base, entity_type: "phone_number", entity_value: "0365862273" });
    expect(unverified.risk.label).toBe("Chưa có dữ liệu ghi nhận");
    expect(unverified.isWhitelisted).toBe(false);
    expect(unverified.subject).toBe("0365 862 273");
    expect(unverified.phoneMeta?.kind).toBe("Thuê bao di động Viettel");

    const official = fromVerification({ ...base, entity_type: "phone_number", entity_value: "1900545413", is_whitelisted: true });
    expect(official.risk.label).toBe("An toàn");
    expect(official.isWhitelisted).toBe(true);
    expect(official.subject).toBe("1900 545 413");
  });
});

describe("fromVietQR", () => {
  it("có kết quả kiểm tra tài khoản thì dùng mức đó", () => {
    const v = fromVietQR({
      bank_name: "MBBank",
      account_number: "1029384756",
      amount: 2000000,
      purpose: "coc phong",
      account_verification: { credit_score: 12, risk_level: "CRITICAL", trigger_sos: true },
    });
    expect(v.risk.level).toBe("CRITICAL");
    expect(v.score).toBe(12);
    expect(v.sos).toBe(true);
    expect(v.qr).toEqual({ bankName: "MBBank", account: "1029384756", amount: 2000000, purpose: "coc phong" });
    expect(v.graphKey).toBe("1029384756");
  });

  it("không có số tài khoản thì không bao giờ báo an toàn", () => {
    const v = fromVietQR({ bank_name: "MBBank", account_number: null, account_verification: null });
    expect(v.risk.level).not.toBe("SAFE");
    expect(v.score).toBeNull();
    expect(v.graphKey).toBeNull();
  });
});

describe("reportHref", () => {
  it("tra SĐT/STK thì có liên kết tố cáo điền sẵn; bài đăng thì không", () => {
    expect(fromVerification({ ...base, entity_type: "phone_number", entity_value: "0911222333" }).reportHref).toBe(
      "/report?type=phone_number&value=0911222333",
    );
    expect(fromVerification(base).reportHref).toBeNull();
    expect(fromVietQR({ account_number: "1029384756", account_verification: null }).reportHref).toBe("/report?type=bank_account&value=1029384756");
    expect(fromVietQR({ account_number: null }).reportHref).toBeNull();
  });
});
