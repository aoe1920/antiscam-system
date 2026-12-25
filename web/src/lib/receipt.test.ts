import { describe, expect, it } from "vitest";
import { formatVnd, toReceiptView } from "./receipt";

const forged = {
  verdict: "HIGH_RISK_FORGERY_OR_SCAM",
  anomaly_score: 90,
  calculated_phash: "f0f0f0f0f0f0f0f0",
  is_duplicate_scam_image: true,
  min_hamming_distance: 4,
  metadata_signatures: ["Adobe Photoshop"],
  embedded_qr: { raw_payload: "000201…", is_valid_vietqr: false, bank_bin: "970436", bank_name: "Vietcombank", account_number: "1903812940", amount: "1500000" },
  ocr_text: "Chuyển tiền thành công 1.500.000 VND",
  extracted_account: "1903812940",
  anomalies: ["Phát hiện dấu vết phần mềm chỉnh sửa: Adobe Photoshop", "", 42],
  balance_check_warning: "Luôn kiểm tra biến động số dư trong app ngân hàng.",
  account_verification: { risk_level: "CRITICAL", credit_score: 12, is_whitelisted: false },
};

describe("toReceiptView", () => {
  it("đọc đủ các dấu hiệu của biên lai giả", () => {
    const v = toReceiptView(forged);
    expect(v).toMatchObject({ verdict: "forged", label: "Nguy cơ giả mạo cao", tone: "no", score: 90 });
    expect(v.anomalies).toEqual(["Phát hiện dấu vết phần mềm chỉnh sửa: Adobe Photoshop"]);
    expect(v.duplicateDistance).toBe(4);
    expect(v.account).toBe("1903812940");
    expect(v.accountRisk).toBe("Nguy hiểm");
    expect(v.qr).toEqual({ bank: "Vietcombank", account: "1903812940", amount: "1500000", valid: false });
    expect(v.ocrText).toBe("Chuyển tiền thành công 1.500.000 VND");
    expect(v.warning).toContain("biến động số dư");
  });

  it("biên lai sạch thì nhãn xanh, không có trùng ảnh", () => {
    const v = toReceiptView({ verdict: "NO_TECHNICAL_ANOMALY_DETECTED", anomaly_score: 0, is_duplicate_scam_image: false, min_hamming_distance: 40, anomalies: [] });
    expect(v).toMatchObject({ verdict: "clean", tone: "ok", label: "Không thấy dấu hiệu chỉnh sửa" });
    expect(v.duplicateDistance).toBeNull();
    expect(v.qr).toBeNull();
    expect(v.accountRisk).toBeNull();
  });

  it("verdict lạ hoặc phản hồi rỗng không bị coi là sạch", () => {
    expect(toReceiptView({ verdict: "SOMETHING_NEW" }).verdict).toBe("suspicious");
    expect(toReceiptView(null)).toMatchObject({ verdict: "suspicious", score: null, anomalies: [], ocrText: "", account: null });
  });

  it("STK thụ hưởng chưa có dữ liệu thì không báo An toàn", () => {
    const v = toReceiptView({ ...forged, account_verification: { risk_level: "SAFE", credit_score: 100, is_whitelisted: false } });
    expect(v.accountRisk).toBe("Chưa có dữ liệu ghi nhận");
  });

  it("số tiền dạng số cũng đọc được", () => {
    const v = toReceiptView({ ...forged, embedded_qr: { ...forged.embedded_qr, amount: 250000 } });
    expect(v.qr?.amount).toBe("250000");
  });
});

describe("formatVnd", () => {
  it("định dạng số tiền kiểu Việt Nam", () => {
    expect(formatVnd("1500000")).toBe("1.500.000 đ");
  });
  it("chuỗi không phải số thì giữ nguyên", () => {
    expect(formatVnd("1,5tr")).toBe("1,5tr");
    expect(formatVnd("1e6")).toBe("1e6");
  });
});
