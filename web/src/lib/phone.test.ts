import { describe, expect, it } from "vitest";
import { describePhone, formatAccountIdentifier, formatPhone, formatPhoneAsTyped } from "./phone";

describe("formatPhone & describePhone", () => {
  it("tách nhóm số di động 4-3-3 và nhận diện đúng nhà mạng", () => {
    expect(formatPhone("0365862273")).toBe("0365 862 273");
    expect(formatPhone("+84 912-345-678")).toBe("0912 345 678");
    const meta = describePhone("0365.862.273");
    expect(meta?.formatted).toBe("0365 862 273");
    expect(meta?.kind).toBe("Thuê bao di động Viettel");
    expect(meta?.origin).toContain("Không cố định theo tỉnh/thành");
  });

  it("nhận diện đúng mã vùng cố định tỉnh/thành Việt Nam", () => {
    expect(describePhone("02838354266")).toMatchObject({
      formatted: "028 3835 4266",
      kind: "Điện thoại cố định (028)",
      origin: "TP. Hồ Chí Minh",
    });
    expect(describePhone("02063852468")).toMatchObject({
      formatted: "0206 385 2468",
      kind: "Điện thoại cố định (0206)",
      origin: "Tỉnh Cao Bằng",
    });
  });

  it("định dạng tổng đài 1900/1800 và tài khoản Google", () => {
    expect(formatPhone("1900545413")).toBe("1900 545 413");
    expect(formatPhoneAsTyped("0365862273")).toBe("0365 862 273");
    expect(formatAccountIdentifier("gg_a1b2c3d4e5f6", "user@gmail.com")).toBe("user@gmail.com");
  });
});
