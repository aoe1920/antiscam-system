import { describe, expect, it } from "vitest";
import { matchNav } from "./nav";

describe("matchNav", () => {
  it("trang gốc chỉ khớp Tổng quan", () => {
    expect(matchNav("/")).toBe("/");
  });

  it("khớp mục theo đường dẫn con", () => {
    expect(matchNav("/verify")).toBe("/verify");
    expect(matchNav("/verify/abc")).toBe("/verify");
    expect(matchNav("/admin/disputes")).toBe("/admin");
  });

  it("không nhầm tiền tố chung của chuỗi", () => {
    expect(matchNav("/verifyx")).toBeNull();
    expect(matchNav("/reports")).toBeNull();
  });

  it("bỏ qua dấu gạch chéo cuối, query và hash", () => {
    expect(matchNav("/report/")).toBe("/report");
    expect(matchNav("/report?step=2")).toBe("/report");
    expect(matchNav("/admin#top")).toBe("/admin");
  });

  it("đường dẫn rỗng hoặc lạ trả về null", () => {
    expect(matchNav(null)).toBeNull();
    expect(matchNav(undefined)).toBeNull();
    expect(matchNav("")).toBeNull();
    expect(matchNav("/khong-co")).toBeNull();
  });
});
