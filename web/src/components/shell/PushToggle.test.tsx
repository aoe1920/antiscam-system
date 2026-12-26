import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ push: { publicKey: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn(), test: vi.fn() } }));
vi.mock("@/lib/api", () => ({ smartGuardApi: { push: h.push } }));

import PushToggle from "./PushToggle";
import { PUSH_OWNER_KEY } from "@/lib/webPush";
import { installPush, uninstallPush } from "@/test/pushStub";

const ME = "0912345678";
const KEY = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
const httpError = (status: number, detail: unknown) => Object.assign(new Error("x"), { response: { status, data: { detail } } });

describe("Công tắc thông báo trên máy tính", () => {
  beforeEach(() => {
    h.push.publicKey.mockResolvedValue({ enabled: true, public_key: KEY });
    h.push.subscribe.mockResolvedValue({});
    h.push.unsubscribe.mockResolvedValue({});
  });
  afterEach(() => {
    uninstallPush();
    localStorage.removeItem(PUSH_OWNER_KEY);
    Object.values(h.push).forEach((f) => f.mockReset());
  });

  it("trình duyệt không hỗ trợ thì nói rõ, không có công tắc", async () => {
    render(<PushToggle phone={ME} />);
    expect(await screen.findByText(/Trình duyệt này chưa hỗ trợ thông báo/)).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("đã chặn thông báo thì hướng dẫn mở lại trong cài đặt", async () => {
    installPush({ permission: "denied" });
    render(<PushToggle phone={ME} />);
    expect(await screen.findByText(/Bạn đã chặn thông báo của SmartGuard/)).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("bật thông báo rồi gửi thử", async () => {
    installPush();
    h.push.test.mockResolvedValue({ sent: 1, total: 1 });
    const user = userEvent.setup();
    render(<PushToggle phone={ME} />);
    const sw = await screen.findByRole("switch", { name: "Nhận cảnh báo trên máy tính này" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByRole("button", { name: "Gửi thử" })).toBeNull();
    await user.click(sw);
    await waitFor(() => expect(sw).toHaveAttribute("aria-checked", "true"));
    expect(h.push.subscribe).toHaveBeenCalledWith(ME, expect.anything(), expect.any(String));
    expect(screen.getByRole("status")).toHaveTextContent("Đã bật.");
    await user.click(screen.getByRole("button", { name: "Gửi thử" }));
    expect(h.push.test).toHaveBeenCalledWith(ME);
    expect(await screen.findByRole("status")).toHaveTextContent("Đã gửi thử");
  });

  it("gửi thử không tới được trình duyệt nào hoặc lỗi thì báo lỗi", async () => {
    installPush({ permission: "granted", existing: true });
    localStorage.setItem(PUSH_OWNER_KEY, ME);
    h.push.test.mockResolvedValueOnce({ sent: 0, total: 1 }).mockRejectedValueOnce(httpError(404, { message: "Trình duyệt này chưa bật nhận thông báo" }));
    const user = userEvent.setup();
    render(<PushToggle phone={ME} />);
    await user.click(await screen.findByRole("button", { name: "Gửi thử" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Chưa gửi được thông báo thử.");
    await user.click(screen.getByRole("button", { name: "Gửi thử" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Trình duyệt này chưa bật nhận thông báo"));
  });

  it("đang bật thì bấm để tắt", async () => {
    const { sub } = installPush({ permission: "granted", existing: true });
    localStorage.setItem(PUSH_OWNER_KEY, ME);
    const user = userEvent.setup();
    render(<PushToggle phone={ME} />);
    const sw = await screen.findByRole("switch");
    await waitFor(() => expect(sw).toHaveAttribute("aria-checked", "true"));
    await user.click(sw);
    await waitFor(() => expect(sw).toHaveAttribute("aria-checked", "false"));
    expect(sub.unsubscribe).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Đã tắt thông báo trên máy tính này.");
  });

  it("máy chủ chưa bật Web Push thì báo, công tắc vẫn tắt", async () => {
    installPush();
    h.push.publicKey.mockResolvedValue({ enabled: false, public_key: null });
    const user = userEvent.setup();
    render(<PushToggle phone={ME} />);
    const sw = await screen.findByRole("switch");
    await user.click(sw);
    expect(await screen.findByRole("alert")).toHaveTextContent("Máy chủ chưa bật thông báo trên máy tính");
    expect(sw).toHaveAttribute("aria-checked", "false");
  });

  it("người dùng từ chối quyền thì chuyển sang hướng dẫn mở lại", async () => {
    installPush({ ask: "denied" });
    const user = userEvent.setup();
    render(<PushToggle phone={ME} />);
    await user.click(await screen.findByRole("switch"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Bạn chưa cho phép thông báo");
    expect(screen.getByText(/Bạn đã chặn thông báo của SmartGuard/)).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("máy chủ từ chối đăng ký thì báo đúng lý do", async () => {
    installPush();
    h.push.subscribe.mockRejectedValue(httpError(403, { message: "Không được phép thao tác của số điện thoại khác" }));
    const user = userEvent.setup();
    render(<PushToggle phone={ME} />);
    await user.click(await screen.findByRole("switch"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không được phép thao tác của số điện thoại khác");
  });

  it("máy đang nhận thông báo cho tài khoản khác thì hiện là tắt", async () => {
    installPush({ permission: "granted", existing: true });
    localStorage.setItem(PUSH_OWNER_KEY, "0987654321");
    const { rerender } = render(<PushToggle phone={ME} />);
    const sw = await screen.findByRole("switch");
    expect(sw).toHaveAttribute("aria-checked", "false");
    rerender(<PushToggle phone="0987654321" />);
    await waitFor(() => expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true"));
  });
});
