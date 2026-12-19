import { describe, expect, it } from "vitest";
import { MAX_SUSPEND_DAYS, emptyUserStatus, minLocal, parseLocal, toUserStatusPayload, validateUserStatus, type UserStatusDraft } from "./userStatus";

const NOW = new Date(2026, 11, 19, 10, 30); // 10:30 ngày 19/12/2026 theo giờ máy
const draft = (p: Partial<UserStatusDraft> = {}): UserStatusDraft => ({
  ...emptyUserStatus(),
  phone: "0912345678",
  until: "2026-12-26T18:00",
  reason: "Gửi tin nhắn lừa đảo hàng loạt",
  ...p,
});

describe("parseLocal", () => {
  it("đọc theo giờ máy", () => {
    expect(parseLocal("2026-12-26T18:05")?.getTime()).toBe(new Date(2026, 11, 26, 18, 5).getTime());
  });
  it.each(["", "2026-12-26", "2026-12-26 18:00", "2026-02-31T10:00", "2026-13-01T10:00", "2026-12-26T24:00"])("bỏ %j", (v) => {
    expect(parseLocal(v)).toBeNull();
  });
});

describe("validateUserStatus", () => {
  it("khóa tạm hợp lệ", () => {
    expect(validateUserStatus(draft(), NOW)).toEqual({});
  });

  it("hạn khóa thiếu, ở quá khứ, đúng lúc này hoặc quá một năm thì báo", () => {
    expect(validateUserStatus(draft({ until: "" }), NOW).until).toMatch(/Chọn/);
    expect(validateUserStatus(draft({ until: "2026-12-19T10:29" }), NOW).until).toMatch(/tương lai/);
    expect(validateUserStatus(draft({ until: "2026-12-19T10:30" }), NOW).until).toMatch(/tương lai/);
    expect(validateUserStatus(draft({ until: "2026-12-19T10:31" }), NOW)).toEqual({});
    const limit = new Date(NOW.getTime() + MAX_SUSPEND_DAYS * 86_400_000);
    const at = (d: Date) => minLocal(new Date(d.getTime() - 60_000));
    expect(validateUserStatus(draft({ until: at(limit) }), NOW)).toEqual({});
    expect(validateUserStatus(draft({ until: at(new Date(limit.getTime() + 60_000)) }), NOW).until).toMatch(/tối đa/);
  });

  it("chỉ khóa tạm mới cần hạn", () => {
    expect(validateUserStatus(draft({ status: "banned", until: "", confirmBan: true }), NOW)).toEqual({});
    expect(validateUserStatus(draft({ status: "active", until: "xx" }), NOW)).toEqual({});
  });

  it("khóa cần lý do, mở khóa thì không", () => {
    expect(Object.keys(validateUserStatus(draft({ reason: " abc " }), NOW))).toEqual(["reason"]);
    expect(validateUserStatus(draft({ status: "active", reason: "" }), NOW)).toEqual({});
    expect(validateUserStatus(draft({ status: "active", reason: "x".repeat(301) }), NOW).reason).toMatch(/tối đa/);
  });

  it("khóa vĩnh viễn phải xác nhận", () => {
    expect(Object.keys(validateUserStatus(draft({ status: "banned" }), NOW))).toEqual(["confirmBan"]);
  });

  it("không cho tự khóa chính mình, kể cả khi nhập dạng +84; mở khóa chính mình thì được", () => {
    expect(validateUserStatus(draft({ phone: "+84 912 345 678" }), NOW, "0912345678").phone).toMatch(/tự khóa/);
    expect(validateUserStatus(draft({ status: "active" }), NOW, "0912345678")).toEqual({});
  });

  it("số điện thoại sai", () => {
    expect(Object.keys(validateUserStatus(draft({ phone: "12345" }), NOW))).toEqual(["phone"]);
  });
});

describe("toUserStatusPayload", () => {
  it("chuẩn hóa số, đổi hạn sang ISO, cắt khoảng trắng lý do", () => {
    expect(toUserStatusPayload(draft({ phone: "+84 912 345 678", reason: "  spam  " }))).toEqual({
      phone: "0912345678",
      body: { status: "suspended", suspended_until: new Date(2026, 11, 26, 18, 0).toISOString(), reason: "spam" },
    });
  });

  it("không phải khóa tạm thì không gửi hạn", () => {
    expect(toUserStatusPayload(draft({ status: "banned" })).body.suspended_until).toBeNull();
    expect(toUserStatusPayload(draft({ status: "active" })).body.suspended_until).toBeNull();
  });
});

describe("minLocal", () => {
  it("là phút kế tiếp, đúng định dạng datetime-local", () => {
    expect(minLocal(new Date(2026, 11, 31, 23, 59))).toBe("2027-01-01T00:00");
  });
});
