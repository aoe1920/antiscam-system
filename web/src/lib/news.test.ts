import { describe, expect, it } from "vitest";
import { formatDayLabel, formatPublished, NEWS } from "./news";

const now = new Date(2026, 11, 12, 10, 0);

describe("formatPublished", () => {
  it("cùng ngày ghi giờ kèm 'hôm nay'", () => {
    expect(formatPublished(new Date(2026, 11, 12, 9, 5).toISOString(), now)).toBe("Đăng lúc 09:05 hôm nay");
  });
  it("ngày trước ghi 'hôm qua', kể cả qua đầu tháng", () => {
    expect(formatPublished(new Date(2026, 11, 11, 20, 40).toISOString(), now)).toBe("Đăng hôm qua lúc 20:40");
    const first = new Date(2026, 11, 1, 8, 0);
    expect(formatPublished(new Date(2026, 10, 30, 23, 59).toISOString(), first)).toBe("Đăng hôm qua lúc 23:59");
  });
  it("cũ hơn ghi ngày/tháng", () => {
    expect(formatPublished(new Date(2026, 11, 10, 18, 20).toISOString(), now)).toBe("Đăng ngày 10/12 lúc 18:20");
  });
  it("ngày lỗi trả chuỗi rỗng", () => {
    expect(formatPublished("khong-phai-ngay", now)).toBe("");
  });
});

describe("formatDayLabel", () => {
  it("ghi thứ tiếng Việt và ngày", () => {
    expect(formatDayLabel(now)).toBe("Thứ Bảy 12");
    expect(formatDayLabel(new Date(2026, 11, 13))).toBe("Chủ Nhật 13");
  });
});

describe("NEWS", () => {
  it("id không trùng và ngày đăng hợp lệ", () => {
    expect(new Set(NEWS.map((n) => n.id)).size).toBe(NEWS.length);
    for (const n of NEWS) expect(Number.isNaN(new Date(n.publishedAt).getTime())).toBe(false);
  });
});
