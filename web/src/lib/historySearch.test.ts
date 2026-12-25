import { describe, expect, it } from "vitest";
import { foldVi, matchesQuery } from "./historySearch";

describe("foldVi", () => {
  it("bỏ dấu, đổi đ và về chữ thường", () => {
    expect(foldVi("Nguy hiểm ĐỎ đậm")).toBe("nguy hiem do dam");
  });
});

describe("matchesQuery", () => {
  const row = ["Một cửa hàng trực tuyến yêu cầu chuyển khoản", "Nội dung", "Thận trọng"];

  it("từ khóa rỗng hoặc toàn khoảng trắng thì khớp tất cả", () => {
    expect(matchesQuery(row, "")).toBe(true);
    expect(matchesQuery(row, "   ")).toBe(true);
  });

  it("gõ không dấu vẫn khớp chữ có dấu", () => {
    expect(matchesQuery(row, "cua hang")).toBe(true);
    expect(matchesQuery(row, "THAN TRONG")).toBe(true);
  });

  it("mọi từ phải có mặt, thiếu một từ là không khớp", () => {
    expect(matchesQuery(row, "cửa hàng chuyển")).toBe(true);
    expect(matchesQuery(row, "cửa hàng công an")).toBe(false);
  });

  it("tìm được theo loại và theo mức rủi ro, không chỉ theo giá trị", () => {
    expect(matchesQuery(["0365862273", "SĐT", "Nguy cơ cao"], "sdt")).toBe(true);
    expect(matchesQuery(["0365862273", "SĐT", "Nguy cơ cao"], "nguy co cao")).toBe(true);
  });

  it("số gõ có khoảng trắng hoặc dấu chấm vẫn khớp số liền", () => {
    expect(matchesQuery(["0365862273", "SĐT"], "0365 862")).toBe(true);
    expect(matchesQuery(["1903812940", "STK"], "1903.8129")).toBe(true);
    expect(matchesQuery(["0365862273", "SĐT"], "0365 999")).toBe(false);
  });

  it("số đã định dạng có khoảng trắng vẫn khớp khi gõ liền", () => {
    expect(matchesQuery(["0365 862 273", "SĐT"], "0365862")).toBe(true);
  });

  it("chuỗi quá ngắn chỉ gồm số không bị coi là tìm theo số", () => {
    expect(matchesQuery(["Lừa cọc phòng Q.10", "Nội dung"], "10")).toBe(true);
    expect(matchesQuery(["Lừa cọc phòng Q.5", "Nội dung"], "10")).toBe(false);
    expect(matchesQuery(["Phòng Q.1 tầng 2", "Nội dung"], "12")).toBe(false);
  });
});
