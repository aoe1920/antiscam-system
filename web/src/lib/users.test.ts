import { describe, expect, it } from "vitest";
import { toUserPage, untilText } from "./users";

describe("toUserPage", () => {
  it("giữ dòng hợp lệ, tính số trang", () => {
    const page = toUserPage({
      items: [{ user_id: "u-1", full_name: "Lan", phone_masked: "090****001", role: "user", status: "banned", is_me: false }, null, { full_name: "thiếu mã" }],
      total: 41,
      page: 1,
      page_size: 20,
    });
    expect(page.items).toEqual([
      { user_id: "u-1", full_name: "Lan", phone_masked: "090****001", role: "user", status: "banned", suspended_until: null, created_at: null, is_me: false },
    ]);
    expect(page).toMatchObject({ total: 41, pages: 3 });
  });

  it("dữ liệu hỏng thì ra trang trống", () => {
    expect(toUserPage(null)).toEqual({ items: [], total: 0, pages: 1 });
  });
});

describe("untilText", () => {
  it("ghi rõ ngày giờ, thiếu hoặc hỏng thì rỗng", () => {
    const text = untilText(new Date(2027, 0, 5, 18, 0).toISOString());
    expect(text).toMatch(/^đến /);
    expect(text).toContain("18:00");
    expect(text).toContain("2027");
    expect(untilText(null)).toBe("");
    expect(untilText("hỏng")).toBe("");
  });
});
