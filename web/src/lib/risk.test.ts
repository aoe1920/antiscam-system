import { describe, expect, it } from "vitest";
import { formatScore, levelFromScore, riskOf } from "./risk";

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
    // Backend ghi đè CRITICAL khi có liên kết đồ thị, dù điểm vẫn cao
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
