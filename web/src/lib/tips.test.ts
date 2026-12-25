import { describe, expect, it } from "vitest";
import { formatDayLabel, SCAM_TIPS } from "./tips";

const now = new Date(2026, 11, 12, 10, 0);

describe("formatDayLabel", () => {
  it("ghi thứ tiếng Việt và ngày", () => {
    expect(formatDayLabel(now)).toBe("Thứ Bảy 12");
    expect(formatDayLabel(new Date(2026, 11, 13))).toBe("Chủ Nhật 13");
  });
});

describe("SCAM_TIPS", () => {
  it("id không trùng, mỗi loại đều có nhãn, mô tả và mẹo", () => {
    expect(SCAM_TIPS.length).toBeGreaterThanOrEqual(5);
    expect(new Set(SCAM_TIPS.map((t) => t.id)).size).toBe(SCAM_TIPS.length);
    for (const t of SCAM_TIPS) {
      expect(t.tag.trim()).not.toBe("");
      expect(t.title.trim()).not.toBe("");
      expect(t.tip.trim()).not.toBe("");
    }
  });

  it("đủ ngắn để không bị cắt trên khung", () => {
    for (const t of SCAM_TIPS) {
      expect(t.title.length).toBeLessThanOrEqual(70);
      expect(t.tip.length).toBeLessThanOrEqual(120);
    }
  });
});
