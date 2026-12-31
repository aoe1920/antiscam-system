import { describe, expect, it } from "vitest";
import { checkInput, normalizePhone, parseMode } from "./verifyInput";

describe("parseMode", () => {
  it("nhận đúng bốn chế độ, giá trị lạ về nội dung", () => {
    expect(parseMode("phone")).toBe("phone");
    expect(parseMode("bank")).toBe("bank");
    expect(parseMode("qr")).toBe("qr");
    expect(parseMode("post")).toBe("post");
    expect(parseMode("PHONE")).toBe("post");
    expect(parseMode("toString")).toBe("post");
    expect(parseMode(null)).toBe("post");
  });
});

describe("normalizePhone", () => {
  it("bỏ ký tự phân cách và đổi đầu số quốc tế", () => {
    expect(normalizePhone("0987 654.321")).toBe("0987654321");
    expect(normalizePhone("+84 987-654-321")).toBe("0987654321");
    expect(normalizePhone("84987654321")).toBe("0987654321");
    expect(normalizePhone("(028) 3835 4321")).toBe("02838354321");
  });
});

describe("checkInput", () => {
  it("báo lỗi khi bỏ trống, kể cả chỉ có khoảng trắng", () => {
    for (const m of ["post", "phone", "bank", "qr"] as const) {
      const r = checkInput(m, "   \n");
      expect(r.ok).toBe(false);
    }
  });

  it("số điện thoại sai độ dài hoặc có chữ thì từ chối", () => {
    expect(checkInput("phone", "098765432")).toMatchObject({ ok: false });
    expect(checkInput("phone", "098765432123")).toMatchObject({ ok: false });
    expect(checkInput("phone", "09876abc21")).toMatchObject({ ok: false });
    expect(checkInput("phone", "1987654321")).toMatchObject({ ok: false });
    expect(checkInput("phone", " +84 987 654 321 ")).toEqual({ ok: true, value: "0987654321" });
  });

  it("số tài khoản chỉ gồm 6 đến 19 chữ số", () => {
    expect(checkInput("bank", "1029 3847 56")).toEqual({ ok: true, value: "1029384756" });
    expect(checkInput("bank", "12345")).toMatchObject({ ok: false });
    expect(checkInput("bank", "1".repeat(20))).toMatchObject({ ok: false });
    expect(checkInput("bank", "1".repeat(19))).toMatchObject({ ok: true });
    expect(checkInput("bank", "12345a789")).toMatchObject({ ok: false });
  });

  it("chế độ QR chấp nhận mọi loại mã QR (VietQR, link, chữ, mã chưa hỗ trợ) và chỉ từ chối chuỗi trống", () => {
    expect(checkInput("qr", "https://img.vietqr.io/image/970422-190000000123-compact.png")).toEqual({
      ok: true,
      value: "https://img.vietqr.io/image/970422-190000000123-compact.png",
    });
    expect(checkInput("qr", "https://example.com")).toEqual({ ok: true, value: "https://example.com" });
    expect(checkInput("qr", "WIFI:T:WPA;S:Test;;")).toEqual({ ok: true, value: "WIFI:T:WPA;S:Test;;" });
    expect(checkInput("qr", "000201 010212")).toEqual({ ok: true, value: "000201010212" });
  });

  it("nội dung quá dài thì từ chối, đúng giới hạn thì nhận", () => {
    expect(checkInput("post", "a".repeat(5000))).toMatchObject({ ok: true });
    expect(checkInput("post", "a".repeat(5001))).toMatchObject({ ok: false });
    expect(checkInput("post", "  chuyển cọc  ")).toEqual({ ok: true, value: "chuyển cọc" });
  });
});
