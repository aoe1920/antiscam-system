import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  family: {
    get: vi.fn(),
    invite: vi.fn(),
    respond: vi.fn(),
    leave: vi.fn(),
    remove: vi.fn(),
    mute: vi.fn(),
    alerts: vi.fn(),
    myCode: vi.fn(),
    inviteByCode: vi.fn(),
    shareHistory: vi.fn(),
    history: vi.fn(),
  },
  decodeQrImage: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ smartGuardApi: { family: h.family, decodeQrImage: h.decodeQrImage } }));

import FamilyPage from "./page";
import { clearSession, saveSession } from "@/lib/auth";

const ME = "0912345678";
const signIn = (phone = ME, lastsMs = 60_000) =>
  saveSession({ token: "t", user: { user_id: "u-1", full_name: "A", phone, role: "user" }, expiresAt: Date.now() + lastsMs });
const member = (phone: string, over: Record<string, unknown> = {}) => ({
  phone,
  full_name: null,
  status: "active",
  is_owner: false,
  is_me: phone === ME,
  muted: false,
  joined_at: "2026-12-26T01:00:00Z",
  ...over,
});
const view = (members: unknown[] | null, over: Record<string, unknown> = {}, invites: unknown[] = []) => ({
  phone: ME,
  family: members ? { id: "f-1", owner_phone: ME, is_owner: true, members, ...over } : null,
  invites,
});
const httpError = (status: number, detail: unknown) => Object.assign(new Error("x"), { response: { status, data: { detail } } });

const OWNED = () =>
  view([
    member(ME, { is_owner: true, full_name: "Hoàng Minh" }),
    member("0987654321", { full_name: "Trần Thị Lan" }),
    member("0911000111", { status: "pending" }),
  ]);
const AS_MEMBER = () =>
  view(
    [
      member("0987654321", { is_owner: true, full_name: "Trần Thị Lan" }),
      member(ME, { full_name: "Hoàng Minh" }),
      member("0922000222", { muted: true }),
    ],
    { owner_phone: "0987654321", is_owner: false },
  );

const list = () => screen.findByRole("list", { name: "Thành viên gia đình" });
const item = async (text: string) => (await within(await list()).findByText(text)).closest("li") as HTMLElement;
const familyMenu = () => screen.getByRole("button", { name: "Tác vụ gia đình" });

describe("Trang Gia đình", () => {
  beforeEach(() => {
    signIn();
    h.family.get.mockResolvedValue(OWNED());
    h.family.alerts.mockResolvedValue({ alerts: [] });
    for (const k of ["invite", "respond", "leave", "remove", "mute", "shareHistory"] as const) h.family[k].mockResolvedValue({});
  });
  afterEach(() => {
    clearSession();
    Object.values(h.family).forEach((f) => f.mockReset());
  });

  it("chưa đăng nhập thì mời đăng nhập và không gọi API", () => {
    clearSession();
    render(<FamilyPage />);
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login?next=/family");
    expect(h.family.get).not.toHaveBeenCalled();
  });

  it("tải theo số đã chuẩn hoá; hiện thành viên, số điện thoại, tình trạng và nhãn", async () => {
    clearSession();
    signIn("+84 912 345 678");
    render(<FamilyPage />);
    const items = within(await list()).getAllByRole("listitem");
    expect(h.family.get).toHaveBeenCalledWith(ME);
    expect(h.family.alerts).toHaveBeenCalledWith(ME);
    expect(items.map((li) => li.querySelector("b")?.textContent)).toEqual(["Hoàng MinhBạnChủ gia đình", "Trần Thị Lan", "0911 000 111"]);
    expect(items[1]).toHaveTextContent("0987 654 321");
    expect(items[1]).toHaveTextContent("Đang trong gia đình");
    expect(items[2]).toHaveTextContent("Chờ đồng ý lời mời");
    expect(items[2]).toHaveAttribute("data-pending");
    expect(items[0].querySelector(".fm-avatar")).toHaveTextContent("HM");
    expect(items[2].querySelector(".fm-avatar")).toHaveTextContent("11");
    expect(within(items[0]).queryByRole("button", { name: /Tuỳ chọn/ })).toBeNull();
    expect(screen.getByText("2 thành viên · 1 lời mời đang chờ")).toBeInTheDocument();
    expect(screen.queryByLabelText("Số điện thoại người thân")).toBeNull();
    expect(screen.queryByText(/App SmartGuard trên điện thoại/)).toBeNull();
    expect(screen.queryByRole("region", { name: "Lời mời vào gia đình" })).toBeNull();
    expect(screen.queryByText(/biểu tượng chuông/)).toBeNull();
    expect(screen.queryByRole("switch", { name: /thông báo/i })).toBeNull();
    expect(screen.getByText("Chưa có cảnh báo nào từ người thân.")).toBeInTheDocument();
  });

  it("chưa có gia đình: có câu hướng dẫn và form tạo gia đình, mời số đã chuẩn hoá rồi tải lại", async () => {
    h.family.get.mockResolvedValue(view(null));
    const user = userEvent.setup();
    render(<FamilyPage />);
    expect(await screen.findByText(/Bạn chưa có gia đình/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tạo gia đình" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Cảnh báo gần đây" })).toBeNull();
    expect(screen.queryByText("Cảnh báo gần đây")).toBeNull();
    expect(screen.queryByRole("button", { name: "Tác vụ gia đình" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Thôi" })).toBeNull();
    await user.type(screen.getByLabelText("Số điện thoại người thân"), "+84 987 654 321");
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(h.family.invite).toHaveBeenCalledWith(ME, "0987654321");
    const done = await screen.findByRole("heading", { name: "Đã gửi lời mời" });
    expect(done).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Lời mời đã tới 0987 654 321");
    expect(h.family.get).toHaveBeenCalledTimes(2);
    expect(screen.queryByLabelText("Số điện thoại người thân")).toBeNull();
  });

  it("chủ gia đình mời thêm: thẻ riêng ở trên; gửi xong hiện dấu tích và lời xác nhận; Thôi hoặc Xong thì đóng", async () => {
    const user = userEvent.setup();
    render(<FamilyPage />);
    await list();
    expect(screen.queryByRole("region", { name: "Mời thêm người thân" })).toBeNull();
    await user.click(familyMenu());
    expect(familyMenu()).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByText("Chỉ chủ gia đình mới mời thêm người.")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Mời thêm người thân" }));
    expect(familyMenu()).toHaveAttribute("aria-expanded", "false");
    const card = screen.getByRole("region", { name: "Mời thêm người thân" });
    const familyCard = screen.getByRole("region", { name: "Gia đình của tôi" });
    expect(card.compareDocumentPosition(familyCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(familyCard).queryByLabelText("Số điện thoại người thân")).toBeNull();
    expect(within(card).getByRole("form", { name: "Mời thêm người thân" })).toBeInTheDocument();
    expect(within(card).getAllByRole("heading").map((x) => x.textContent)).toEqual(["Mời thêm người thân"]);
    expect(within(card).getByLabelText("Số điện thoại người thân")).toHaveFocus();
    await user.click(within(card).getByRole("button", { name: "Thôi" }));
    expect(screen.queryByRole("region", { name: "Mời thêm người thân" })).toBeNull();
    expect(familyMenu()).toHaveFocus();

    await user.click(familyMenu());
    await user.click(screen.getByRole("button", { name: "Mời thêm người thân" }));
    await user.type(screen.getByLabelText("Số điện thoại người thân"), "0933000333");
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(h.family.invite).toHaveBeenCalledWith(ME, "0933000333");
    const sent = await screen.findByRole("region", { name: "Đã gửi lời mời" });
    expect(within(sent).getByRole("heading", { name: "Đã gửi lời mời" })).toHaveFocus();
    expect(within(sent).getByRole("status")).toHaveTextContent("Lời mời đã tới 0933 000 333. Người thân mở tab Gia đình trên web hoặc app SmartGuard để đồng ý.");
    expect(sent.querySelector(".fm-check")).not.toBeNull();
    expect(screen.queryByLabelText("Số điện thoại người thân")).toBeNull();
    expect(h.family.get).toHaveBeenCalledTimes(2);

    await user.click(within(sent).getByRole("button", { name: "Mời thêm người khác" }));
    expect(screen.queryByRole("region", { name: "Đã gửi lời mời" })).toBeNull();
    expect(screen.getByLabelText("Số điện thoại người thân")).toHaveValue("");
    expect(screen.getByLabelText("Số điện thoại người thân")).toHaveFocus();
    h.family.invite.mockRejectedValueOnce(httpError(409, { code: "ALREADY_INVITED", message: "Đã mời người này rồi" }));
    await user.type(screen.getByLabelText("Số điện thoại người thân"), "0944000444");
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(await screen.findByText("Đã mời người này rồi")).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    await user.click(await screen.findByRole("button", { name: "Xong" }));
    expect(screen.queryByRole("region", { name: "Đã gửi lời mời" })).toBeNull();
    expect(familyMenu()).toHaveFocus();
  });

  it("đang xem xác nhận đã gửi mà chọn Rời gia đình thì thẻ xác nhận đóng", async () => {
    const user = userEvent.setup();
    render(<FamilyPage />);
    await list();
    await user.click(familyMenu());
    await user.click(screen.getByRole("button", { name: "Mời thêm người thân" }));
    await user.type(screen.getByLabelText("Số điện thoại người thân"), "0933000333");
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    await screen.findByRole("region", { name: "Đã gửi lời mời" });
    await user.click(familyMenu());
    await user.click(screen.getByRole("button", { name: "Rời gia đình" }));
    expect(screen.queryByRole("region", { name: "Đã gửi lời mời" })).toBeNull();
    expect(screen.getByText(/Rời gia đình\? Quyền chủ gia đình/)).toBeInTheDocument();
    await user.click(familyMenu());
    await user.click(screen.getByRole("button", { name: "Mời thêm người thân" }));
    expect(screen.queryByText(/Rời gia đình\? Quyền chủ gia đình/)).toBeNull();
  });

  it("đổi tài khoản thì đóng thẻ xác nhận đã gửi", async () => {
    const user = userEvent.setup();
    render(<FamilyPage />);
    await list();
    await user.click(familyMenu());
    await user.click(screen.getByRole("button", { name: "Mời thêm người thân" }));
    await user.type(screen.getByLabelText("Số điện thoại người thân"), "0933000333");
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    await screen.findByRole("region", { name: "Đã gửi lời mời" });
    act(() => signIn("0987654321"));
    await waitFor(() => expect(h.family.get).toHaveBeenLastCalledWith("0987654321"));
    await list();
    expect(screen.queryByRole("region", { name: "Đã gửi lời mời" })).toBeNull();
  });

  it("lời mời sai thì báo tại chỗ, không gọi API; máy chủ từ chối thì giữ form và ô nhập", async () => {
    const user = userEvent.setup();
    render(<FamilyPage />);
    await list();
    await user.click(familyMenu());
    await user.click(screen.getByRole("button", { name: "Mời thêm người thân" }));
    const input = screen.getByLabelText("Số điện thoại người thân");
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(screen.getByText("Hãy nhập số điện thoại của người thân.")).toBeInTheDocument();
    expect(input).toHaveFocus();
    await user.type(input, "0987654321");
    expect(screen.queryByText("Hãy nhập số điện thoại của người thân.")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(screen.getByText("Người này đã ở trong gia đình.")).toBeInTheDocument();
    expect(h.family.invite).not.toHaveBeenCalled();
    h.family.invite.mockRejectedValue(httpError(409, { code: "IN_OTHER_FAMILY", message: "Người này đang ở một gia đình khác" }));
    await user.clear(input);
    await user.type(input, "0933000333");
    await user.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    const err = await screen.findByText("Người này đang ở một gia đình khác");
    expect(input).toHaveAttribute("aria-describedby", err.id);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveFocus();
    expect(input).toHaveValue("0933000333");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(h.family.get).toHaveBeenCalledTimes(1);
    await user.type(input, "4");
    expect(screen.queryByText("Người này đang ở một gia đình khác")).toBeNull();
  });

  it("chủ gia đình mời một người ra khỏi gia đình phải xác nhận; bấm Thôi thì không làm gì", async () => {
    const user = userEvent.setup();
    render(<FamilyPage />);
    const lan = await item("Trần Thị Lan");
    const opts = within(lan).getByRole("button", { name: "Tuỳ chọn cho Trần Thị Lan" });
    await user.click(opts);
    expect(within(lan).getByRole("link", { name: "Gọi điện" })).toHaveAttribute("href", "tel:0987654321");
    await user.click(within(lan).getByRole("button", { name: "Mời ra khỏi gia đình" }));
    expect(opts).toHaveAttribute("aria-expanded", "false");
    expect(within(lan).getByText(/Mời Trần Thị Lan ra khỏi gia đình\?/)).toBeInTheDocument();
    expect(within(lan).getByRole("button", { name: "Mời ra khỏi gia đình" })).toHaveFocus();
    await user.click(within(lan).getByRole("button", { name: "Thôi" }));
    expect(h.family.remove).not.toHaveBeenCalled();
    expect(within(lan).queryByText(/ra khỏi gia đình\?/)).toBeNull();
    expect(opts).toHaveFocus();
    await user.click(opts);
    await user.click(within(lan).getByRole("button", { name: "Mời ra khỏi gia đình" }));
    await user.click(within(lan).getByRole("button", { name: "Mời ra khỏi gia đình" }));
    expect(h.family.remove).toHaveBeenCalledWith(ME, "0987654321");
    expect(await screen.findByRole("status")).toHaveTextContent("Đã mời Trần Thị Lan ra khỏi gia đình.");
  });

  it("lời mình gửi đang chờ thì chủ gia đình rút lời mời được, không có nút tắt thông báo", async () => {
    const user = userEvent.setup();
    render(<FamilyPage />);
    const pending = await item("0911 000 111");
    await user.click(within(pending).getByRole("button", { name: "Tuỳ chọn cho 0911 000 111" }));
    expect(within(pending).queryByRole("button", { name: "Tắt thông báo" })).toBeNull();
    expect(within(pending).getByRole("link", { name: "Gọi điện" })).toHaveAttribute("href", "tel:0911000111");
    await user.click(within(pending).getByRole("button", { name: "Rút lời mời" }));
    expect(within(pending).getByText("Rút lời mời gửi 0911 000 111?")).toBeInTheDocument();
    await user.click(within(pending).getByRole("button", { name: "Rút lời mời" }));
    expect(h.family.remove).toHaveBeenCalledWith(ME, "0911000111");
    expect(await screen.findByRole("status")).toHaveTextContent("Đã rút lời mời gửi 0911 000 111.");
  });

  it("thành viên thường: không mời hay đuổi được ai, nhưng tắt và bật lại thông báo từng người", async () => {
    h.family.get.mockResolvedValue(AS_MEMBER());
    const user = userEvent.setup();
    render(<FamilyPage />);
    const lan = await item("Trần Thị Lan");
    expect(screen.queryByRole("form", { name: /Mời/ })).toBeNull();
    expect(screen.queryByLabelText("Số điện thoại người thân")).toBeNull();
    expect(screen.queryByText("Chỉ chủ gia đình mới mời thêm người.")).toBeNull();
    await user.click(familyMenu());
    expect(screen.getByText("Chỉ chủ gia đình mới mời thêm người.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mời thêm người thân" })).toBeNull();
    expect(screen.getByRole("button", { name: "Rời gia đình" })).toBeInTheDocument();
    await user.click(familyMenu());
    await user.click(within(lan).getByRole("button", { name: "Tuỳ chọn cho Trần Thị Lan" }));
    expect(within(lan).queryByRole("button", { name: "Mời ra khỏi gia đình" })).toBeNull();
    await user.click(within(lan).getByRole("button", { name: "Tắt thông báo" }));
    expect(h.family.mute).toHaveBeenCalledWith(ME, "0987654321", true);
    expect(await screen.findByRole("status")).toHaveTextContent("Đã tắt thông báo từ Trần Thị Lan.");

    const muted = await item("0922 000 222");
    expect(muted).toHaveTextContent("Bạn đã tắt thông báo từ người này");
    expect(muted).toHaveAttribute("data-muted");
    await user.click(within(muted).getByRole("button", { name: "Tuỳ chọn cho 0922 000 222" }));
    await user.click(within(muted).getByRole("button", { name: "Bật lại thông báo" }));
    expect(h.family.mute).toHaveBeenLastCalledWith(ME, "0922000222", false);
  });

  it("mở tuỳ chọn người khác thì đóng tuỳ chọn người trước; bấm lại thì đóng", async () => {
    const user = userEvent.setup();
    render(<FamilyPage />);
    const lan = await item("Trần Thị Lan");
    const pending = await item("0911 000 111");
    const btn = within(lan).getByRole("button", { name: "Tuỳ chọn cho Trần Thị Lan" });
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    await user.click(within(pending).getByRole("button", { name: "Tuỳ chọn cho 0911 000 111" }));
    expect(btn).toHaveAttribute("aria-expanded", "false");
    expect(within(lan).queryByRole("group")).toBeNull();
    expect(within(pending).getByRole("group", { name: "Tuỳ chọn cho 0911 000 111" })).toBeInTheDocument();
    const other = within(pending).getByRole("button", { name: "Tuỳ chọn cho 0911 000 111" });
    await user.click(other);
    expect(within(pending).queryByRole("group")).toBeNull();
    await user.click(other);
    await user.keyboard("{Escape}");
    expect(within(pending).queryByRole("group")).toBeNull();
    expect(other).toHaveFocus();
  });

  it("bấm Gọi điện thì đóng menu; đang đổi thông báo thì không bấm lại được", async () => {
    let finish: (v: unknown) => void = () => undefined;
    h.family.mute.mockReturnValue(new Promise((r) => (finish = r)));
    const user = userEvent.setup();
    render(<FamilyPage />);
    const lan = await item("Trần Thị Lan");
    const opts = within(lan).getByRole("button", { name: "Tuỳ chọn cho Trần Thị Lan" });
    await user.click(opts);
    const call = within(lan).getByRole("link", { name: "Gọi điện" });
    call.addEventListener("click", (e) => e.preventDefault());
    await user.click(call);
    expect(opts).toHaveAttribute("aria-expanded", "false");
    await user.click(opts);
    await user.click(within(lan).getByRole("button", { name: "Tắt thông báo" }));
    await user.click(opts);
    expect(within(lan).getByRole("button", { name: "Tắt thông báo" })).toBeDisabled();
    await act(async () => finish({}));
    expect(await screen.findByRole("status")).toHaveTextContent("Đã tắt thông báo từ Trần Thị Lan.");
  });

  it("đổi tài khoản thì đóng form mời đang mở", async () => {
    const user = userEvent.setup();
    render(<FamilyPage />);
    await list();
    await user.click(familyMenu());
    await user.click(screen.getByRole("button", { name: "Mời thêm người thân" }));
    expect(screen.getByLabelText("Số điện thoại người thân")).toBeInTheDocument();
    act(() => signIn("0987654321"));
    await waitFor(() => expect(h.family.get).toHaveBeenLastCalledWith("0987654321"));
    await list();
    expect(screen.queryByLabelText("Số điện thoại người thân")).toBeNull();
  });

  it("lời mời vào gia đình: đồng ý, từ chối, ghi rõ ai mời", async () => {
    h.family.get.mockResolvedValue(
      view(null, {}, [
        { family_id: "f-9", owner_phone: "0987654321", owner_name: "Trần Thị Lan", invited_by_phone: "0987654321", member_count: 3 },
        { family_id: "f-8", owner_phone: "0911000111", owner_name: null, invited_by_phone: "0922000222", invited_by_name: "Bố", member_count: 2 },
      ]),
    );
    const user = userEvent.setup();
    render(<FamilyPage />);
    const box = await screen.findByRole("region", { name: "Lời mời vào gia đình" });
    const [lan, other] = within(box).getAllByRole("listitem");
    expect(lan).toHaveTextContent("Trần Thị Lan mời bạn vào gia đình");
    expect(lan.querySelector(".fm-avatar")).toHaveTextContent("TL");
    expect(other.querySelector(".fm-avatar")).toHaveTextContent("11");
    expect(lan).toHaveTextContent("3 thành viên");
    expect(lan).not.toHaveTextContent("do ");
    expect(other).toHaveTextContent("0911 000 111 mời bạn vào gia đình");
    expect(other).toHaveTextContent("2 thành viên · do Bố mời");
    await user.click(within(lan).getByRole("button", { name: "Đồng ý lời mời của Trần Thị Lan" }));
    expect(h.family.respond).toHaveBeenCalledWith(ME, "f-9", true);
    expect(await screen.findByRole("status")).toHaveTextContent("Bạn đã vào gia đình của Trần Thị Lan.");
    await user.click(within(other).getByRole("button", { name: "Từ chối lời mời của 0911 000 111" }));
    expect(h.family.respond).toHaveBeenLastCalledWith(ME, "f-8", false);
  });

  it("đang ở gia đình khác thì không đồng ý được lời mời mới, có giải thích", async () => {
    h.family.get.mockResolvedValue({ ...OWNED(), invites: [{ family_id: "f-9", owner_phone: "0987000111", member_count: 1 }] });
    render(<FamilyPage />);
    const box = await screen.findByRole("region", { name: "Lời mời vào gia đình" });
    expect(within(box).getByText(/Rời gia đình hiện tại trước/)).toBeInTheDocument();
    expect(within(box).getByRole("button", { name: /^Đồng ý/ })).toBeDisabled();
    expect(within(box).getByRole("button", { name: /^Từ chối/ })).toBeEnabled();
  });

  it("rời gia đình phải xác nhận, câu xác nhận nói rõ chuyện gì xảy ra", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<FamilyPage />);
    await list();
    const leave = async () => {
      await user.click(familyMenu());
      await user.click(screen.getByRole("button", { name: "Rời gia đình" }));
    };
    await leave();
    expect(screen.getByText("Rời gia đình? Quyền chủ gia đình sẽ chuyển cho Trần Thị Lan.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rời gia đình" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Thôi" }));
    expect(h.family.leave).not.toHaveBeenCalled();
    expect(screen.queryByText(/Quyền chủ gia đình sẽ chuyển/)).toBeNull();
    expect(familyMenu()).toHaveFocus();
    await leave();
    await user.click(screen.getByRole("button", { name: "Rời gia đình" }));
    expect(h.family.leave).toHaveBeenCalledWith(ME);
    expect(await screen.findByRole("status")).toHaveTextContent("Bạn đã rời gia đình.");
    await waitFor(() => expect(screen.queryByText(/Quyền chủ gia đình sẽ chuyển/)).toBeNull());
    unmount();

    h.family.get.mockResolvedValue(view([member(ME, { is_owner: true }), member("0911000111", { status: "pending" })]));
    const second = render(<FamilyPage />);
    await list();
    await leave();
    expect(screen.getByText("Rời gia đình? Gia đình sẽ giải tán và các lời mời đang chờ bị huỷ.")).toBeInTheDocument();
    second.unmount();

    h.family.get.mockResolvedValue(AS_MEMBER());
    render(<FamilyPage />);
    await list();
    await leave();
    expect(screen.getByText("Rời gia đình? Bạn sẽ không còn nhận và gửi cảnh báo cho cả nhà.")).toBeInTheDocument();
  });

  it("hiện cảnh báo gần đây của người thân", async () => {
    h.family.alerts.mockResolvedValue({
      alerts: [
        { alert_id: "a1", user_phone: "0987654321", full_name: "Trần Thị Lan", suspicious_entity: "0909111222", credit_score: 12, sent_time: "2026-12-26T07:30:00" },
        { alert_id: "a2", user_phone: "0911000111", full_name: null, suspicious_entity: "1029384756", credit_score: null },
      ],
    });
    render(<FamilyPage />);
    const alerts = await screen.findByRole("list", { name: "Cảnh báo gần đây của gia đình" });
    const [a, b] = within(alerts).getAllByRole("listitem");
    expect(a).toHaveTextContent("Trần Thị Lan gặp đối tượng nguy hiểm 0909 111 222 · điểm tín nhiệm 12/100");
    expect(a.querySelector("time")).toHaveTextContent("07:30 26/12");
    expect(b).toHaveTextContent("0911 000 111 gặp đối tượng nguy hiểm 1029384756");
    expect(b).not.toHaveTextContent("điểm tín nhiệm");
    expect(b.querySelector("time")).toBeNull();
  });

  it("không tải được cảnh báo thì vẫn hiện gia đình", async () => {
    h.family.alerts.mockRejectedValue(new Error("x"));
    render(<FamilyPage />);
    await list();
    expect(screen.getByText("Chưa tải được cảnh báo gần đây.")).toBeInTheDocument();
  });

  it("lỗi tải gia đình thì báo lỗi, bấm thử lại thì tải lại", async () => {
    h.family.get.mockRejectedValueOnce(httpError(503, { message: "Chưa kết nối được dữ liệu gia đình" }));
    const user = userEvent.setup();
    render(<FamilyPage />);
    expect(await screen.findByText("Chưa kết nối được dữ liệu gia đình")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    await list();
    expect(h.family.get).toHaveBeenCalledTimes(2);
  });

  const comeBack = () => act(async () => void window.dispatchEvent(new Event("focus")));

  it("người được mời đồng ý trên máy khác thì quay lại là thấy, lỗi mạng thì giữ danh sách", async () => {
    render(<FamilyPage />);
    await list();
    expect(await item("0911 000 111")).toHaveAttribute("data-pending");
    h.family.get.mockResolvedValue(view([member(ME, { is_owner: true, full_name: "Hoàng Minh" }), member("0911000111")]));
    await comeBack();
    expect(await item("0911 000 111")).not.toHaveAttribute("data-pending");
    h.family.get.mockRejectedValue(httpError(503, { message: "Chưa kết nối được dữ liệu gia đình" }));
    await new Promise((r) => setTimeout(r, 1_050));
    await comeBack();
    expect(h.family.get).toHaveBeenCalledTimes(3);
    expect(await item("0911 000 111")).toBeInTheDocument();
    expect(screen.queryByText("Chưa kết nối được dữ liệu gia đình")).toBeNull();
  });

  it("danh sách cũ về muộn không đè danh sách mới", async () => {
    let late!: (v: unknown) => void;
    h.family.get.mockReturnValueOnce(new Promise((r) => (late = r)));
    render(<FamilyPage />);
    h.family.get.mockResolvedValue(OWNED());
    await comeBack();
    await list();
    await act(async () => late(view(null)));
    expect(await list()).toBeInTheDocument();
  });

  describe("mã của tôi", () => {
    beforeEach(() => {
      h.family.get.mockResolvedValue(view(null));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("hiện mã, đếm ngược, hết hạn thì ẩn mã và cho tạo mã mới", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      signIn(ME, 3_600_000);
      h.family.myCode.mockResolvedValue({ code: "SGF1.x", qr: ["10", "01"], expires_in_sec: 600 });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<FamilyPage />);
      await user.click(await screen.findByRole("radio", { name: "Mã của tôi" }));
      expect(h.family.myCode).not.toHaveBeenCalled();
      expect(screen.queryByLabelText("Số điện thoại người thân")).toBeNull();
      await user.click(screen.getByRole("button", { name: "Hiện mã của tôi" }));
      expect(h.family.myCode).toHaveBeenCalledWith(ME);
      const picture = await screen.findByRole("img", { name: "Mã QR của tôi" });
      expect(picture).toHaveAttribute("viewBox", "0 0 10 10");
      expect(picture.querySelector("path")).toHaveAttribute("d", "M0 0h1v1h-1zM1 1h1v1h-1z");
      expect(screen.getByText(/Dùng được một lần/)).toHaveTextContent(/còn (10:00|9:5\d)/);
      act(() => void vi.advanceTimersByTime(600_000));
      expect(screen.queryByRole("img", { name: "Mã QR của tôi" })).toBeNull();
      expect(screen.getByText("Mã đã hết hạn. Hãy tạo mã mới.")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Tạo mã mới" }));
      expect(await screen.findByRole("img", { name: "Mã QR của tôi" })).toBeInTheDocument();
      expect(h.family.myCode).toHaveBeenCalledTimes(2);
    });

    it("máy chủ chưa mở chức năng thì báo đúng lời máy chủ", async () => {
      h.family.myCode.mockRejectedValue(httpError(503, { message: "Máy chủ chưa mở chức năng này, hãy thử lại sau" }));
      const user = userEvent.setup();
      render(<FamilyPage />);
      await user.click(await screen.findByRole("radio", { name: "Mã của tôi" }));
      await user.click(screen.getByRole("button", { name: "Hiện mã của tôi" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Máy chủ chưa mở chức năng này");
    });

    it("đọc mã từ ảnh rồi gửi lời mời; mã hết hạn thì báo tại chỗ", async () => {
      h.decodeQrImage.mockResolvedValue("SGF1.ma-cua-lan");
      h.family.inviteByCode.mockRejectedValueOnce(httpError(410, { message: "Mã đã hết hạn, hãy nhờ người thân tạo mã mới" }));
      const user = userEvent.setup();
      render(<FamilyPage />);
      const picture = new File(["x"], "ma.png", { type: "image/png" });
      await user.upload(await screen.findByLabelText("Chọn ảnh chụp mã"), picture);
      expect(await screen.findByRole("alert")).toHaveTextContent("Mã đã hết hạn");
      h.family.inviteByCode.mockResolvedValue({ member_phone: "0987654321" });
      await user.upload(screen.getByLabelText("Chọn ảnh chụp mã"), picture);
      expect(await screen.findByRole("heading", { name: "Đã gửi lời mời" })).toBeInTheDocument();
      expect(h.family.inviteByCode).toHaveBeenLastCalledWith(ME, "SGF1.ma-cua-lan");
      expect(screen.getByRole("status")).toHaveTextContent("0987 654 321");
    });
  });

  describe("lịch sử cảnh báo", () => {
    it("mặc định không ai xem được; bật cho một người thì gọi API và hiện tên người đó", async () => {
      const user = userEvent.setup();
      render(<FamilyPage />);
      const card = await screen.findByRole("region", { name: "Ai xem được lịch sử cảnh báo của tôi" });
      expect(within(card).getByText("Hiện không ai xem được.")).toBeInTheDocument();
      const switches = within(card).getAllByRole("switch");
      expect(switches).toHaveLength(1);
      expect(switches[0]).toHaveAttribute("aria-checked", "false");
      h.family.get.mockResolvedValue(
        view([member(ME, { is_owner: true }), member("0987654321", { full_name: "Trần Thị Lan", can_view_my_history: true })]),
      );
      await user.click(switches[0]);
      expect(h.family.shareHistory).toHaveBeenCalledWith(ME, "0987654321", true);
      expect(await within(card).findByText("Đang xem được: Trần Thị Lan")).toBeInTheDocument();
      await user.click(within(card).getByRole("switch", { name: /Trần Thị Lan/ }));
      expect(h.family.shareHistory).toHaveBeenLastCalledWith(ME, "0987654321", false);
    });

    it("chỉ người đã cho phép mới có nút xem; bảng chỉ có loại, mức và giờ", async () => {
      h.family.get.mockResolvedValue(
        view([
          member(ME, { is_owner: true }),
          member("0987654321", { full_name: "Trần Thị Lan", shares_history_with_me: true }),
          member("0922000222"),
        ]),
      );
      h.family.history.mockResolvedValue({
        member_phone: "0987654321",
        items: [{ entity_type: "text", label: "Tin nhắn, bài đăng", risk_level: "CRITICAL", created_at: "2026-12-26T00:30:00Z" }],
      });
      const user = userEvent.setup();
      render(<FamilyPage />);
      const card = await screen.findByRole("region", { name: "Người thân cho tôi xem lịch sử" });
      expect(within(card).getAllByRole("button")).toHaveLength(1);
      await user.click(within(card).getByRole("button", { name: "Xem lịch sử cảnh báo của Trần Thị Lan" }));
      expect(h.family.history).toHaveBeenCalledWith(ME, "0987654321");
      const sheet = screen.getByRole("dialog", { name: "Cảnh báo của Trần Thị Lan" });
      const row = await within(sheet).findByRole("listitem");
      expect(row).toHaveTextContent(/^Tin nhắn, bài đăngNguy hiểm\d\d:30 ngày 26\/12\/2026$/);
    });

    it("quyền vừa bị tắt thì bảng báo lỗi, không hiện dữ liệu cũ", async () => {
      h.family.get.mockResolvedValue(view([member(ME), member("0987654321", { shares_history_with_me: true })]));
      h.family.history.mockRejectedValue(httpError(403, { message: "Người này chưa cho bạn xem lịch sử cảnh báo" }));
      const user = userEvent.setup();
      render(<FamilyPage />);
      await user.click(await screen.findByRole("button", { name: /Xem lịch sử cảnh báo của/ }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Người này chưa cho bạn xem");
    });
  });

  it("đăng xuất giữa chừng thì quay về màn mời đăng nhập", async () => {
    render(<FamilyPage />);
    await list();
    act(() => clearSession());
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Thành viên gia đình" })).toBeNull();
  });
});
