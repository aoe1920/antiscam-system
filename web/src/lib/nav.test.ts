import { describe, expect, it } from "vitest";
import { NAV_ITEMS, matchNav, navFor } from "./nav";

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

describe("navFor", () => {
  it("ẩn mục Quản trị với tài khoản thường, giữ thứ tự các mục còn lại", () => {
    expect(navFor(false).map((i) => i.href)).toEqual(["/", "/verify", "/report", "/family"]);
  });

  it("tài khoản admin thấy đủ các mục", () => {
    expect(navFor(true)).toEqual(NAV_ITEMS);
  });
});
