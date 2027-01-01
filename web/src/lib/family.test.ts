import { describe, expect, it } from "vitest";
import { FAMILY_MAX, memberTitle, nextOwner, toFamilyAlerts, toFamilyView, toSharedResults, validateInvite, type Family } from "./family";

const member = (phone: string, over: Record<string, unknown> = {}) => ({
  phone,
  full_name: null,
  status: "active",
  is_owner: false,
  is_me: false,
  muted: false,
  joined_at: "2026-12-26T01:00:00Z",
  ...over,
});

const familyOf = (members: unknown[], over: Record<string, unknown> = {}) => ({
  phone: "0912345678",
  family: { id: "f-1", owner_phone: "0911000111", is_owner: false, members, ...over },
  invites: [],
});

describe("dữ liệu gia đình", () => {
  it("dữ liệu lạ hoặc chưa có gia đình thì trả về rỗng", () => {
    expect(toFamilyView(null)).toEqual({ family: null, invites: [] });
    expect(toFamilyView([])).toEqual({ family: null, invites: [] });
    expect(toFamilyView({ family: { members: [] } })).toEqual({ family: null, invites: [] });
    expect(toFamilyView({ family: null, invites: "x" })).toEqual({ family: null, invites: [] });
  });

  it("đọc thành viên, ẩn tên tạm của app, mình lên đầu rồi tới người đã vào, người chờ xuống cuối", () => {
    const v = toFamilyView(
      familyOf([
        member("0911000111", { is_owner: true, full_name: "  Hoàng Minh " }),
        member("0922000222", { status: "pending" }),
        member("0912345678", { is_me: true, full_name: "SmartGuard 5678" }),
        member("0933000333", { muted: true, full_name: "Lan", status: "weird" }),
        member("0944000444"),
        { phone: "  " },
        null,
      ]),
    );
    const f = v.family!;
    expect(f).toMatchObject({ id: "f-1", ownerPhone: "0911000111", isOwner: false });
    expect(f.members.map((m) => m.phone)).toEqual(["0912345678", "0911000111", "0944000444", "0922000222", "0933000333"]);
    expect(f.members[0]).toEqual({ phone: "0912345678", name: null, status: "active", isOwner: false, isMe: true, muted: false, joinedAt: "2026-12-26T01:00:00Z", seesMine: false, sharesWithMe: false });
    expect(f.members[1]).toMatchObject({ name: "Hoàng Minh", isOwner: true });
    expect(f.members[4]).toMatchObject({ name: "Lan", status: "pending", muted: true });
    expect(toFamilyView(familyOf([member("0911000111", { joined_at: "" })], { owner_phone: 5 })).family).toMatchObject({
      ownerPhone: "",
      members: [{ joinedAt: null }],
    });
  });

  it("đọc lời mời, bỏ lời mời thiếu thông tin", () => {
    const v = toFamilyView({
      invites: [
        { family_id: "f-9", owner_phone: "0911000111", owner_name: "SmartGuard 0111", invited_by_phone: "0911000111", invited_by_name: "Minh", member_count: 3 },
        { family_id: "f-8", owner_phone: "0922000222", member_count: "2" },
        { family_id: "", owner_phone: "0922000222" },
        { family_id: "f-7" },
      ],
    });
    expect(v.invites).toEqual([
      { familyId: "f-9", ownerPhone: "0911000111", ownerName: null, invitedByPhone: "0911000111", invitedByName: "Minh", memberCount: 3 },
      { familyId: "f-8", ownerPhone: "0922000222", ownerName: null, invitedByPhone: null, invitedByName: null, memberCount: 0 },
    ]);
  });

  it("đọc cảnh báo gia đình", () => {
    expect(toFamilyAlerts(null)).toEqual([]);
    expect(toFamilyAlerts({ alerts: "x" })).toEqual([]);
    const list = toFamilyAlerts({
      alerts: [
        { alert_id: "a1", user_phone: "0911000111", full_name: "Minh", suspicious_entity: "0909111222", credit_score: 12, sent_time: "2026-12-26T07:30:00Z" },
        { user_phone: "0922000222", full_name: "SmartGuard 0222", credit_score: "12", sent_time: "hôm qua" },
        { suspicious_entity: "x" },
      ],
    });
    expect(list).toEqual([
      { id: "a1", phone: "0911000111", name: "Minh", entity: "0909111222", score: 12, at: new Date("2026-12-26T07:30:00Z") },
      { id: "alert-1", phone: "0922000222", name: null, entity: "", score: null, at: null },
    ]);
  });

  it("đọc quyền xem lịch sử hai chiều, thiếu thì coi là tắt", () => {
    const members = [
      { phone: "0987654321", status: "active", can_view_my_history: true },
      { phone: "0922000222", status: "active", shares_history_with_me: true },
      { phone: "0933000333", status: "active", can_view_my_history: "true" },
    ];
    const f = toFamilyView({ family: { id: "f", members } }).family!;
    expect(f.members.map((m) => [m.seesMine, m.sharesWithMe])).toEqual([
      [true, false],
      [false, true],
      [false, false],
    ]);
  });

  it("kết quả được chia sẻ chỉ giữ loại, mức và giờ", () => {
    const raw = { items: [{ label: "Số điện thoại", risk_level: "CRITICAL", created_at: "2026-12-26T00:30:00Z", entity_value: "0909" }, { risk_level: "CRITICAL" }, null] };
    expect(toSharedResults(raw)).toEqual([{ label: "Số điện thoại", level: "CRITICAL", at: new Date("2026-12-26T00:30:00Z") }]);
    expect(toSharedResults(null)).toEqual([]);
  });

  it("kiểm tra lời mời trước khi gửi", () => {
    const fam: Family = {
      id: "f",
      ownerPhone: "0912345678",
      isOwner: true,
      members: [
        { phone: "0912345678", name: null, status: "active", isOwner: true, isMe: true, muted: false, joinedAt: null, seesMine: false, sharesWithMe: false },
        { phone: "0987654321", name: null, status: "active", isOwner: false, isMe: false, muted: false, joinedAt: null, seesMine: false, sharesWithMe: false },
        { phone: "0911000111", name: null, status: "pending", isOwner: false, isMe: false, muted: false, joinedAt: null, seesMine: false, sharesWithMe: false },
      ],
    };
    expect(validateInvite("  ", "0912345678", null)).toBe("Hãy nhập số điện thoại của người thân.");
    expect(validateInvite("12345", "0912345678", null)).toBe("Số điện thoại phải có 10 hoặc 11 chữ số.");
    expect(validateInvite("+84 912 345 678", "0912345678", null)).toBe("Không thể tự mời chính mình.");
    expect(validateInvite("0987 654 321", "0912345678", fam)).toBe("Người này đã ở trong gia đình.");
    expect(validateInvite("0911000111", "0912345678", fam)).toBe("Đã gửi lời mời cho số này, đang chờ đồng ý.");
    expect(validateInvite("0933000333", "0912345678", fam)).toBeNull();
    expect(validateInvite("0933000333", "0912345678", null)).toBeNull();
    const full = { ...fam, members: Array.from({ length: FAMILY_MAX }, (_, i) => ({ ...fam.members[1], phone: `09000000${String(i).padStart(2, "0")}` })) };
    expect(validateInvite("0933000333", "0912345678", full)).toBe(`Gia đình đã đủ ${FAMILY_MAX} người.`);
    expect(validateInvite("0933000333", "0912345678", { ...full, members: full.members.slice(1) })).toBeNull();
  });

  it("tên hiển thị và người nhận quyền chủ gia đình", () => {
    expect(memberTitle({ name: "Lan", phone: "0911" })).toBe("Lan");
    expect(memberTitle({ name: null, phone: "0911" })).toBe("0911");
    const v = toFamilyView(
      familyOf([
        member("0912345678", { is_me: true, is_owner: true }),
        member("0922000222", { status: "pending" }),
        member("0933000333"),
        member("0944000444"),
      ]),
    );
    expect(nextOwner(v.family!)?.phone).toBe("0933000333");
    const alone = toFamilyView(familyOf([member("0912345678", { is_me: true }), member("0922000222", { status: "pending" })]));
    expect(nextOwner(alone.family!)).toBeNull();
  });
});
