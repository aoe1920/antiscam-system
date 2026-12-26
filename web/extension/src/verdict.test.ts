import { describe, expect, it } from "vitest";
import { isVerdict, threatLabel, toVerdict, WARN_AT } from "./verdict";

describe("toVerdict", () => {
  it("is danger when the server says malicious", () => {
    const v = toVerdict(
      "vietcombank-xacthuc.top",
      { is_malicious: true, threat_type: "FAKE_BANK", target_brand: "VIETCOMBANK", url_penalty: 95 },
      7,
    );
    expect(v).toEqual({
      host: "vietcombank-xacthuc.top",
      level: "danger",
      threat: "FAKE_BANK",
      brand: "VIETCOMBANK",
      partial: false,
      at: 7,
    });
  });

  it("is danger even when the penalty is low but the server flags it", () => {
    expect(toVerdict("a.vn", { is_malicious: true, url_penalty: 0 }, 0).level).toBe("danger");
  });

  it("is warn from the threshold up when not malicious", () => {
    expect(toVerdict("a.xyz", { is_malicious: false, url_penalty: WARN_AT, threat_type: "SUSPICIOUS_TLD" }, 0)).toMatchObject({
      level: "warn",
      threat: "SUSPICIOUS_TLD",
    });
    expect(toVerdict("a.xyz", { is_malicious: false, url_penalty: WARN_AT - 0.5 }, 0).level).toBe("safe");
  });

  it("drops threat details on a safe verdict and keeps the partial flag", () => {
    expect(toVerdict("a.vn", { is_malicious: false, url_penalty: 0, threat_type: "X", is_partial_result: true }, 0)).toMatchObject({
      level: "safe",
      threat: null,
      brand: null,
      partial: true,
    });
  });

  it("is unknown for a missing or odd payload", () => {
    expect(toVerdict("a.vn", null, 3)).toMatchObject({ level: "unknown", partial: true, at: 3 });
    expect(toVerdict("a.vn", "boom", 3).level).toBe("unknown");
  });

  it("treats non-boolean malicious flags and string scores as not malicious", () => {
    expect(toVerdict("a.vn", { is_malicious: "true", url_penalty: "99" }, 0).level).toBe("safe");
  });
});

describe("isVerdict", () => {
  it("accepts stored verdicts and rejects anything else", () => {
    expect(isVerdict(toVerdict("a.vn", { url_penalty: 0 }, 1))).toBe(true);
    expect(isVerdict({ host: "a.vn", at: 1, level: "evil" })).toBe(false);
    expect(isVerdict({ host: "a.vn", level: "safe" })).toBe(false);
    expect(isVerdict(undefined)).toBe(false);
  });
});

describe("threatLabel", () => {
  it("names each threat the server sends", () => {
    expect(threatLabel("PHISHING")).toBe("Trang lừa đảo đánh cắp thông tin");
    expect(threatLabel("FAKE_BANK")).toBe("Giả mạo ngân hàng");
    expect(threatLabel("SCAM_ECOMMERCE")).toBe("Giả mạo sàn thương mại điện tử");
    expect(threatLabel("MALWARE_APK_DROP")).toBe("Phát tán phần mềm độc hại");
    expect(threatLabel("MALWARE")).toBe("Phát tán phần mềm độc hại");
    expect(threatLabel("SUSPICIOUS_TLD")).toBe("Tên miền có đuôi thường bị dùng để lừa đảo");
    expect(threatLabel("FAKE_ECOMMERCE")).toBe("Giả mạo thương hiệu");
  });

  it("falls back to a generic label", () => {
    expect(threatLabel(null)).toBe("Có dấu hiệu lừa đảo");
    expect(threatLabel("SOMETHING_NEW")).toBe("Có dấu hiệu lừa đảo");
  });
});
