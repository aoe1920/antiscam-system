import { describe, expect, it } from "vitest";
import { RISK, UNVERIFIED_RISK, VERIFIED_SAFE_RISK, formatScore, levelFromScore, rangeText, riskOf } from "./risk";

describe("levelFromScore", () => {
  it("dùng đúng ngưỡng của ScoringService ở các mép", () => {
    expect(levelFromScore(100)).toBe("SAFE");
    expect(levelFromScore(80)).toBe("SAFE");
    expect(levelFromScore(79.9)).toBe("CAUTION");
    expect(levelFromScore(50)).toBe("CAUTION");
    expect(levelFromScore(49.99)).toBe("HIGH_RISK");
    expect(levelFromScore(25)).toBe("HIGH_RISK");
    expect(levelFromScore(24.9)).toBe("CRITICAL");
    expect(levelFromScore(0)).toBe("CRITICAL");
  });

  it("không bao giờ coi điểm không hợp lệ là an toàn", () => {
    expect(levelFromScore(Number.NaN)).not.toBe("SAFE");
    expect(levelFromScore(Number.POSITIVE_INFINITY)).not.toBe("SAFE");
    expect(levelFromScore(undefined as unknown as number)).not.toBe("SAFE");
  });
});

describe("riskOf", () => {
  it("ưu tiên mức backend trả về dù điểm thuộc ngưỡng khác", () => {

    expect(riskOf("CRITICAL", 85).label).toBe("Nguy hiểm");
    expect(riskOf("HIGH_RISK", 70).level).toBe("HIGH_RISK");
  });

  it("suy từ điểm khi mức thiếu hoặc lạ", () => {
    expect(riskOf(undefined, 18.5).level).toBe("CRITICAL");
    expect(riskOf("UNVERIFIED_OFFLINE", 92).level).toBe("SAFE");
    expect(riskOf(null).level).toBe("CAUTION");
  });
});

describe("formatScore", () => {
  it("dùng dấu phẩy thập phân và tối đa một chữ số lẻ", () => {
    expect(formatScore(18.5)).toBe("18,5");
    expect(formatScore(92)).toBe("92");
    expect(formatScore(33.333)).toBe("33,3");
  });

  it("giới hạn trong 0–100 và xử lý giá trị hỏng", () => {
    expect(formatScore(120)).toBe("100");
    expect(formatScore(-3)).toBe("0");
    expect(formatScore(Number.NaN)).toBe("–");
  });
});

describe("rangeText", () => {
  it("điểm nằm đúng khoảng của mức thì ghi khoảng điểm", () => {
    expect(rangeText(RISK.HIGH_RISK, 49.9)).toBe("25–49");
    expect(rangeText(RISK.CRITICAL, 15)).toBe("0–24");
    expect(rangeText(RISK.CAUTION, 50)).toBe("50–79");
    expect(rangeText(RISK.CAUTION, 10)).toBe("50–79");
  });

  it("mức bị nâng cao hơn điểm thì nói lý do thay vì ghi khoảng điểm sai", () => {
    expect(rangeText(RISK.HIGH_RISK, 67.7)).toBe("Nâng mức do có dấu hiệu lừa đảo");
    expect(rangeText(RISK.CAUTION, 88)).toBe("Nâng mức do có dấu hiệu lừa đảo");
    expect(rangeText(RISK.CRITICAL, 33)).toBe("Nâng mức do có dấu hiệu lừa đảo");
  });

  it("không có điểm, chưa có ghi nhận hoặc đã xác minh thì giữ chữ cũ", () => {
    expect(rangeText(RISK.CRITICAL, null)).toBe("0–24");
    expect(rangeText(UNVERIFIED_RISK, 100)).toBe("Cần cảnh giác");
    expect(rangeText(VERIFIED_SAFE_RISK, 100)).toBe("Đã xác minh chính thức");
  });
});
