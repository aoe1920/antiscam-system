import { describe, expect, it } from "vitest";
import { memberTitle, toFamilyLinks, validateInvite } from "./family";

const row = (over: Record<string, unknown> = {}) => ({
  phone: "0987654321",
  full_name: "Nguyễn Văn A",
  relationship: "Con",
  is_confirmed: true,
  can_receive_sos: true,
  created_at: "2026-12-01",
  ...over,
});

describe("toFamilyLinks", () => {
  it("đọc hai danh sách, lời mời đang chờ lên đầu", () => {
    const v = toFamilyLinks({
      guardians: [row(), row({ phone: "0911000111", is_confirmed: false, relationship: " Mẹ " })],
      wards: [row({ phone: "0922000222", can_receive_sos: false })],
    });
    expect(v.guardians.map((m) => [m.phone, m.confirmed, m.relationship])).toEqual([
      ["0911000111", false, "Mẹ"],
      ["0987654321", true, "Con"],
    ]);
    expect(v.wards[0]).toEqual({ phone: "0922000222", name: "Nguyễn Văn A", relationship: "Con", confirmed: true, receivesSos: false, since: "2026-12-01" });
  });

  it("bỏ tên tự sinh của backend và mục hỏng", () => {
    const v = toFamilyLinks({ guardians: [row({ full_name: "SmartGuard 4321" }), row({ phone: "" }), null, "x", row({ phone: 12 })], wards: "x" });
    expect(v.guardians).toHaveLength(1);
    expect(v.guardians[0].name).toBeNull();
    expect(v.wards).toEqual([]);
  });

  it("giá trị lạ thì mặc định an toàn", () => {
    const [m] = toFamilyLinks({ guardians: [{ phone: " 0987654321 ", is_confirmed: "true", created_at: "" }] }).guardians;
    expect(m).toEqual({ phone: "0987654321", name: null, relationship: "", confirmed: false, receivesSos: true, since: null });
    expect(toFamilyLinks(null)).toEqual({ guardians: [], wards: [] });
  });

  it("tiêu đề là tên nếu có, không thì là số", () => {
    const [named, plain] = toFamilyLinks({ guardians: [row(), row({ phone: "0911000111", full_name: "  " })] }).guardians;
    expect(memberTitle(named)).toBe("Nguyễn Văn A");
    expect(memberTitle(plain)).toBe("0911000111");
  });
});

describe("validateInvite", () => {
  const links = toFamilyLinks({ guardians: [row({ phone: "0911000111" })] });
  const ok = { phone: "0987 654 321", relationship: "Con" };

  it("hợp lệ thì không có lỗi", () => {
    expect(validateInvite(ok, "0912345678", links)).toEqual({});
    expect(validateInvite({ ...ok, phone: "+84 987 654 321" }, "0912345678", links)).toEqual({});
  });

  it("báo lỗi số điện thoại", () => {
    expect(validateInvite({ ...ok, phone: " " }, "0912345678", links).phone).toMatch(/Hãy nhập/);
    expect(validateInvite({ ...ok, phone: "12345" }, "0912345678", links).phone).toMatch(/10 hoặc 11/);
    expect(validateInvite({ ...ok, phone: "+84912345678" }, "0912 345 678", links).phone).toMatch(/chính mình/);
    expect(validateInvite({ ...ok, phone: "0911.000.111" }, "0912345678", links).phone).toMatch(/đã có/);
  });

  it("báo lỗi mối quan hệ", () => {
    expect(validateInvite({ ...ok, relationship: "  " }, "0912345678", links).relationship).toMatch(/Chọn hoặc nhập/);
    expect(validateInvite({ ...ok, relationship: "x".repeat(51) }, "0912345678", links).relationship).toMatch(/50/);
    expect(validateInvite({ ...ok, relationship: "x".repeat(50) }, "0912345678", links)).toEqual({});
  });
});
