import { describe, expect, it } from "vitest";
import { summarizeHistory } from "./stats";

const now = new Date(2026, 11, 12, 15, 0);
const at = (h: number, day = 12) => new Date(2026, 11, day, h, 0).toISOString();

describe("summarizeHistory", () => {
  it("chỉ đếm bản ghi trong ngày", () => {
    const s = summarizeHistory(
      [
        { risk_level: "SAFE", credit_score: 90, created_at: at(9) },
        { risk_level: "CRITICAL", credit_score: 10, created_at: at(23, 11) },
        { risk_level: "SAFE", credit_score: 95, created_at: at(1, 13) },
      ],
      now,
    );
    expect(s.total).toBe(1);
    expect(s.counts.SAFE).toBe(1);
  });

  it("ưu tiên mức backend trả về hơn điểm", () => {
    const s = summarizeHistory([{ risk_level: "CRITICAL", credit_score: 92, created_at: at(10) }], now);
    expect(s.counts.CRITICAL).toBe(1);
    expect(s.counts.SAFE).toBe(0);
    expect(s.dangerous).toBe(1);
  });

  it("thiếu mức thì suy từ điểm, mức lạ cũng suy từ điểm", () => {
    const s = summarizeHistory(
      [
        { credit_score: 30, created_at: at(10) },
        { risk_level: "UNKNOWN", credit_score: 85, created_at: at(11) },
      ],
      now,
    );
    expect(s.counts.HIGH_RISK).toBe(1);
    expect(s.counts.SAFE).toBe(1);
  });

  it("bỏ qua bản ghi hỏng", () => {
    const s = summarizeHistory(
      [null, 5, "x", {}, { created_at: "abc", risk_level: "SAFE" }, { created_at: at(9) }, { created_at: at(9), credit_score: NaN }],
      now,
    );
    expect(s.total).toBe(0);
    expect(s.safePercent).toBeNull();
  });

  it("dữ liệu không phải mảng thì coi như rỗng", () => {
    expect(summarizeHistory(undefined, now).total).toBe(0);
    expect(summarizeHistory({ data: [] }, now).total).toBe(0);
  });

  it("tính phần trăm an toàn làm tròn và cộng nguy hiểm đúng", () => {
    const recs = [
      { risk_level: "SAFE", created_at: at(8) },
      { risk_level: "SAFE", created_at: at(9) },
      { risk_level: "CAUTION", created_at: at(10) },
      { risk_level: "HIGH_RISK", created_at: at(11) },
      { risk_level: "CRITICAL", created_at: at(12) },
      { risk_level: "CRITICAL", created_at: at(13) },
    ];
    const s = summarizeHistory(recs, now);
    expect(s.total).toBe(6);
    expect(s.dangerous).toBe(3);
    expect(s.safePercent).toBe(33);
  });
});
