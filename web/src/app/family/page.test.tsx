import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  family: { list: vi.fn(), invite: vi.fn(), confirm: vi.fn(), unlink: vi.fn() },
}));
vi.mock("@/lib/api", () => ({ smartGuardApi: { family: h.family } }));

import FamilyPage from "./page";
import { clearSession, saveSession } from "@/lib/auth";

const ME = "0912345678";
const signIn = (phone = ME) =>
  saveSession({ token: "t", user: { user_id: "u-1", full_name: "A", phone, role: "user" }, expiresAt: Date.now() + 60_000 });
const link = (phone: string, over: Record<string, unknown> = {}) => ({
  phone,
  full_name: null,
  relationship: "Con",
  is_confirmed: true,
  can_receive_sos: true,
  ...over,
});
const httpError = (status: number, detail: unknown) => Object.assign(new Error("x"), { response: { status, data: { detail } } });

describe("Trang Gia đình", () => {
  beforeEach(() => {
    signIn();
    h.family.list.mockResolvedValue({ guardians: [], wards: [] });
    h.family.invite.mockResolvedValue({});
    h.family.confirm.mockResolvedValue({});
    h.family.unlink.mockResolvedValue({});
  });
  afterEach(() => {
    clearSession();
    Object.values(h.family).forEach((f) => f.mockReset());
  });

  it("chưa đăng nhập thì mời đăng nhập và không gọi API", () => {
    clearSession();
    render(<FamilyPage />);
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login?next=/family");
    expect(h.family.list).not.toHaveBeenCalled();
  });

  it("tải danh sách theo số đã chuẩn hoá và nói rõ app dùng chung số này", async () => {
    clearSession();
    signIn("+84 912 345 678");
    h.family.list.mockResolvedValue({
      guardians: [link("0987654321", { full_name: "Trần Thị B", relationship: "Mẹ" }), link("0911000111", { is_confirmed: false })],
      wards: [link("0922000222", { relationship: "Bố" })],
    });
    render(<FamilyPage />);
    const mine = await screen.findByRole("list", { name: "Người bảo hộ của tôi" });
    expect(h.family.list).toHaveBeenCalledWith(ME);
    const items = within(mine).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("0911000111");
    expect(items[0]).toHaveTextContent("Chờ người thân đồng ý");
    expect(items[1]).toHaveTextContent("Trần Thị B");
    expect(items[1]).toHaveTextContent("Mẹ · 0987 654 321");
    expect(items[1]).toHaveTextContent("Đã liên kết");
    expect(items[0].querySelector(".fm-avatar")).toHaveTextContent(/^C$/);
    expect(items[1].querySelector(".fm-avatar")).toHaveTextContent("TB");
    expect(within(screen.getByRole("list", { name: "Người tôi đang bảo hộ" })).getByText("0922000222")).toBeInTheDocument();
    expect(screen.getByText(/App SmartGuard trên điện thoại dùng số/)).toHaveTextContent("0912 345 678");
  });

  it("danh sách trống thì có câu hướng dẫn", async () => {
    render(<FamilyPage />);
    expect(await screen.findByText("Bạn chưa có người bảo hộ nào.")).toBeInTheDocument();
    expect(screen.getByText("Bạn chưa bảo hộ ai.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Lời mời bảo hộ" })).toBeNull();
  });

  it("lỗi tải thì báo lỗi, bấm thử lại thì tải lại", async () => {
    h.family.list.mockRejectedValueOnce(httpError(404, "Not Found")).mockResolvedValueOnce({ guardians: [], wards: [] });
    const user = userEvent.setup();
    render(<FamilyPage />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Bạn chưa có người bảo hộ nào.")).toBeInTheDocument();
    expect(h.family.list).toHaveBeenCalledTimes(2);
  });

  it("gửi lời mời: chọn nhanh mối quan hệ, gửi số đã chuẩn hoá rồi tải lại", async () => {
    const user = userEvent.setup();
    render(<FamilyPage />);
    await screen.findByText("Bạn chưa có người bảo hộ nào.");
    await user.type(screen.getByLabelText("Số điện thoại người thân"), "+84 987 654 321");
    await user.click(screen.getByRole("button", { name: "Mẹ" }));
    expect(screen.getByRole("button", { name: "Mẹ" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Người này là gì của bạn")).toHaveValue("Mẹ");
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(h.family.invite).toHaveBeenCalledWith(ME, "0987654321", "Mẹ");
    expect(await screen.findByRole("status")).toHaveTextContent("Đã gửi lời mời tới 0987 654 321");
    expect(h.family.list).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("Số điện thoại người thân")).toHaveValue("");
  });

  it("lời mời sai thì báo lỗi tại chỗ và không gọi API", async () => {
    const user = userEvent.setup();
    render(<FamilyPage />);
    await screen.findByText("Bạn chưa có người bảo hộ nào.");
    await user.type(screen.getByLabelText("Số điện thoại người thân"), ME);
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(screen.getByLabelText("Số điện thoại người thân")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Số điện thoại người thân")).toHaveFocus();
    expect(screen.getByText(/chính mình/)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Số điện thoại người thân"));
    await user.type(screen.getByLabelText("Số điện thoại người thân"), "0987654321");
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(screen.getByLabelText("Người này là gì của bạn")).toHaveFocus();
    expect(h.family.invite).not.toHaveBeenCalled();
  });

  it("máy chủ từ chối lời mời thì giữ nguyên ô nhập và báo lý do", async () => {
    h.family.invite.mockRejectedValue(httpError(400, { code: "DUPLICATE_GUARDIAN_LINK", message: "Cặp liên kết bảo hộ này đã tồn tại" }));
    const user = userEvent.setup();
    render(<FamilyPage />);
    await screen.findByText("Bạn chưa có người bảo hộ nào.");
    await user.type(screen.getByLabelText("Số điện thoại người thân"), "0987654321");
    await user.type(screen.getByLabelText("Người này là gì của bạn"), "Cô");
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("đã tồn tại");
    expect(screen.getByLabelText("Số điện thoại người thân")).toHaveValue("0987654321");
    expect(h.family.list).toHaveBeenCalledTimes(1);
  });

  it("đồng ý lời mời bảo hộ: người bảo hộ là mình", async () => {
    h.family.list.mockResolvedValue({ guardians: [], wards: [link("0922000222", { is_confirmed: false, relationship: "Bố" }), link("0933000333")] });
    const user = userEvent.setup();
    render(<FamilyPage />);
    const wards = await screen.findByRole("list", { name: "Lời mời bảo hộ đang chờ" });
    expect(within(wards).getAllByRole("listitem")).toHaveLength(1);
    expect(within(wards).getByText("Đang chờ bạn đồng ý")).toBeInTheDocument();
    const regions = screen.getAllByRole("region").map((r) => r.getAttribute("aria-labelledby"));
    expect(regions.indexOf("fm-requests")).toBeLessThan(regions.indexOf("fm-guardians"));
    const mine = screen.getByRole("region", { name: "Tôi đang bảo hộ" });
    expect(within(mine).queryByText("0922000222")).toBeNull();
    expect(within(mine).getByText("0933000333")).toBeInTheDocument();
    await user.click(within(wards).getByRole("button", { name: "Đồng ý: 0922000222" }));
    expect(h.family.confirm).toHaveBeenCalledWith("0922000222", ME);
    expect(await screen.findByRole("status")).toHaveTextContent("Bạn đã trở thành người bảo hộ của 0922000222.");
  });

  it("huỷ liên kết phải xác nhận; bấm Thôi thì không huỷ", async () => {
    h.family.list.mockResolvedValue({ guardians: [link("0987654321", { full_name: "Trần Thị B" })], wards: [] });
    const user = userEvent.setup();
    render(<FamilyPage />);
    const mine = await screen.findByRole("list", { name: "Người bảo hộ của tôi" });
    await user.click(within(mine).getByRole("button", { name: "Huỷ liên kết: Trần Thị B" }));
    expect(within(mine).getByText("Huỷ liên kết với Trần Thị B?")).toBeInTheDocument();
    await user.click(within(mine).getByRole("button", { name: "Thôi" }));
    expect(h.family.unlink).not.toHaveBeenCalled();
    await user.click(within(mine).getByRole("button", { name: "Huỷ liên kết: Trần Thị B" }));
    await user.click(within(mine).getByRole("button", { name: "Huỷ liên kết" }));
    expect(h.family.unlink).toHaveBeenCalledWith(ME, "0987654321");
    expect(await screen.findByRole("status")).toHaveTextContent("Đã huỷ liên kết với Trần Thị B.");
  });

  it("từ chối lời mời bảo hộ thì huỷ liên kết theo đúng chiều", async () => {
    h.family.list.mockResolvedValue({ guardians: [], wards: [link("0922000222", { is_confirmed: false })] });
    const user = userEvent.setup();
    render(<FamilyPage />);
    const wards = await screen.findByRole("list", { name: "Lời mời bảo hộ đang chờ" });
    await user.click(within(wards).getByRole("button", { name: "Từ chối: 0922000222" }));
    await user.click(within(wards).getByRole("button", { name: "Từ chối" }));
    expect(h.family.unlink).toHaveBeenCalledWith("0922000222", ME);
  });

  it("lời mình gửi đang chờ thì nút là Rút lời mời", async () => {
    h.family.list.mockResolvedValue({ guardians: [link("0911000111", { is_confirmed: false })], wards: [link("0922000222")] });
    render(<FamilyPage />);
    expect(await screen.findByRole("button", { name: "Rút lời mời: 0911000111" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Huỷ liên kết: 0922000222" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Đồng ý/ })).toBeNull();
  });

  it("đăng xuất giữa chừng thì quay về màn mời đăng nhập", async () => {
    render(<FamilyPage />);
    await screen.findByText("Bạn chưa có người bảo hộ nào.");
    act(() => clearSession());
    await waitFor(() => expect(screen.getByRole("link", { name: "Đăng nhập" })).toBeInTheDocument());
  });
});
