import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, AxiosHeaders } from "axios";

const h = vi.hoisted(() => ({
  api: {
    login: vi.fn(),
    register: vi.fn(),
    oauthConfig: vi.fn(async () => ({ google_enabled: false, google_client_id: null })),
    loginWithGoogle: vi.fn(),
  },
  search: { current: new URLSearchParams() },
  replace: vi.fn(),
}));
const { api, replace } = h;
vi.mock("@/lib/api", () => ({ authApi: h.api }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => h.search.current,
  useRouter: () => ({ replace: h.replace }),
  usePathname: () => "/login",
}));

import LoginPage from "./page";
import { SESSION_KEY, loadSession, saveSession, type Session } from "@/lib/auth";

const user = { user_id: "u-1", full_name: "Nguyễn Văn A", phone: "0912345678", role: "user" as const };
const session = (): Session => ({ token: "jwt", user, expiresAt: Date.now() + 3_600_000 });

function backendError(status: number, message: string) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError("fail", String(status), config, null, {
    status,
    statusText: "",
    headers: {},
    config,
    data: { detail: { code: "X", message } },
  });
}

const submitBtn = (name: RegExp) => screen.getByRole("button", { name });

describe("Trang Đăng nhập", () => {
  beforeEach(() => {
    localStorage.clear();
    h.search.current = new URLSearchParams();
  });
  afterEach(() => {
    api.login.mockReset();
    api.register.mockReset();
    replace.mockReset();
  });

  it("bỏ trống thì báo lỗi ở ô đầu tiên, ô đó nhận tiêu điểm và không gọi API", async () => {
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.click(submitBtn(/^Đăng nhập$/));
    const phone = screen.getByLabelText("Số điện thoại");
    expect(phone).toHaveAttribute("aria-invalid", "true");
    expect(phone).toHaveFocus();
    expect(screen.getByLabelText("Mật khẩu")).toHaveAccessibleDescription("Nhập mật khẩu.");
    expect(api.login).not.toHaveBeenCalled();
  });

  it("đăng nhập: chuẩn hóa số +84, lưu phiên và chuyển về trang next", async () => {
    h.search.current = new URLSearchParams("next=/admin");
    api.login.mockResolvedValue(session());
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.type(screen.getByLabelText("Số điện thoại"), "+84 912 345 678");
    await u.type(screen.getByLabelText("Mật khẩu"), "secret1");
    await u.click(submitBtn(/^Đăng nhập$/));
    expect(api.login).toHaveBeenCalledWith("0912345678", "secret1");
    expect(loadSession()?.token).toBe("jwt");
    expect(replace).toHaveBeenCalledWith("/admin");
  });

  it("không chuyển hướng ra trang ngoài khi next trỏ sang tên miền khác", async () => {
    h.search.current = new URLSearchParams("next=//evil.example");
    api.login.mockResolvedValue(session());
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.type(screen.getByLabelText("Số điện thoại"), "0912345678");
    await u.type(screen.getByLabelText("Mật khẩu"), "secret1");
    await u.click(submitBtn(/^Đăng nhập$/));
    expect(replace).toHaveBeenCalledWith("/");
  });

  it("hiện đúng câu lỗi backend trả về và không lưu phiên", async () => {
    api.login.mockRejectedValue(backendError(401, "Số điện thoại hoặc mật khẩu không chính xác"));
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.type(screen.getByLabelText("Số điện thoại"), "0912345678");
    await u.type(screen.getByLabelText("Mật khẩu"), "sai-mat-khau");
    await u.click(submitBtn(/^Đăng nhập$/));
    expect(screen.getByRole("alert")).toHaveTextContent("Số điện thoại hoặc mật khẩu không chính xác");
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it("phản hồi đăng nhập thiếu dữ liệu thì không báo nhầm là mất mạng", async () => {
    api.login.mockRejectedValue(new Error("Phản hồi đăng nhập thiếu dữ liệu"));
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.type(screen.getByLabelText("Số điện thoại"), "0912345678");
    await u.type(screen.getByLabelText("Mật khẩu"), "secret1");
    await u.click(submitBtn(/^Đăng nhập$/));
    expect(screen.getByRole("alert")).toHaveTextContent(/dữ liệu đăng nhập không đầy đủ/);
  });

  it("chặn bấm gửi hai lần khi đang chờ", async () => {
    let resolve: (s: Session) => void = () => {};
    api.login.mockReturnValue(new Promise<Session>((r) => (resolve = r)));
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.type(screen.getByLabelText("Số điện thoại"), "0912345678");
    await u.type(screen.getByLabelText("Mật khẩu"), "secret1");
    await u.click(submitBtn(/^Đăng nhập$/));
    expect(submitBtn(/Đang xử lý/)).toBeDisabled();
    await u.click(submitBtn(/Đang xử lý/));
    await u.type(screen.getByLabelText("Mật khẩu"), "{Enter}");
    expect(api.login).toHaveBeenCalledTimes(1);
    await act(async () => resolve(session()));
  });

  it("đăng ký: kiểm tra mật khẩu nhập lại trước khi gọi API", async () => {
    h.search.current = new URLSearchParams("mode=register");
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.type(screen.getByLabelText("Họ và tên"), "Trần Thị B");
    await u.type(screen.getByLabelText("Số điện thoại"), "0912345678");
    await u.type(screen.getByLabelText("Mật khẩu"), "abcdef");
    await u.type(screen.getByLabelText("Nhập lại mật khẩu"), "abcdeX");
    await u.click(submitBtn(/^Đăng ký$/));
    expect(screen.getByLabelText("Nhập lại mật khẩu")).toHaveFocus();
    expect(api.register).not.toHaveBeenCalled();
  });

  it("đăng ký thành công thì tự đăng nhập, không gửi email trống", async () => {
    api.register.mockResolvedValue({ ...user });
    api.login.mockResolvedValue(session());
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.click(screen.getByRole("radio", { name: "Đăng ký" }));
    await u.type(screen.getByLabelText("Họ và tên"), "  Trần Thị B ");
    await u.type(screen.getByLabelText("Số điện thoại"), "0912 345 678");
    await u.type(screen.getByLabelText("Mật khẩu"), "abcdef");
    await u.type(screen.getByLabelText("Nhập lại mật khẩu"), "abcdef");
    await u.click(submitBtn(/^Đăng ký$/));
    expect(api.register).toHaveBeenCalledWith({ full_name: "Trần Thị B", phone: "0912345678", password: "abcdef" });
    expect(api.login).toHaveBeenCalledWith("0912345678", "abcdef");
    expect(loadSession()?.token).toBe("jwt");
    expect(replace).toHaveBeenCalledWith("/");
  });

  it("đăng ký trùng số thì hiện lỗi backend và ở lại chế độ đăng ký", async () => {
    api.register.mockRejectedValue(backendError(400, "Số điện thoại đã được đăng ký"));
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.click(screen.getByRole("radio", { name: "Đăng ký" }));
    await u.type(screen.getByLabelText("Họ và tên"), "Trần Thị B");
    await u.type(screen.getByLabelText("Số điện thoại"), "0912345678");
    await u.type(screen.getByLabelText(/Email/), "b@example.com");
    await u.type(screen.getByLabelText("Mật khẩu"), "abcdef");
    await u.type(screen.getByLabelText("Nhập lại mật khẩu"), "abcdef");
    await u.click(submitBtn(/^Đăng ký$/));
    expect(api.register.mock.calls[0][0]).toMatchObject({ email: "b@example.com" });
    expect(screen.getByRole("alert")).toHaveTextContent("Số điện thoại đã được đăng ký");
    expect(screen.getByRole("radio", { name: "Đăng ký" })).toBeChecked();
    expect(api.login).not.toHaveBeenCalled();
  });

  it("đăng ký được nhưng đăng nhập lỗi thì chuyển sang đăng nhập, giữ số điện thoại", async () => {
    api.register.mockResolvedValue({ ...user });
    api.login.mockRejectedValue(backendError(500, "lỗi"));
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.click(screen.getByRole("radio", { name: "Đăng ký" }));
    await u.type(screen.getByLabelText("Họ và tên"), "Trần Thị B");
    await u.type(screen.getByLabelText("Số điện thoại"), "0912345678");
    await u.type(screen.getByLabelText("Mật khẩu"), "abcdef");
    await u.type(screen.getByLabelText("Nhập lại mật khẩu"), "abcdef");
    await u.click(submitBtn(/^Đăng ký$/));
    expect(screen.getByRole("radio", { name: "Đăng nhập" })).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("Đã tạo tài khoản");
    expect(screen.getByLabelText("Số điện thoại")).toHaveValue("0912345678");
    expect(screen.getByLabelText("Mật khẩu")).toHaveValue("");
  });

  it("đổi chế độ thì xóa lỗi cũ", async () => {
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.click(submitBtn(/^Đăng nhập$/));
    expect(screen.getByLabelText("Số điện thoại")).toHaveAttribute("aria-invalid", "true");
    await u.click(screen.getByRole("radio", { name: "Đăng ký" }));
    expect(screen.getByLabelText("Số điện thoại")).not.toHaveAttribute("aria-invalid");
  });

  it("nút con mắt MorphIcon trong khung mật khẩu bật/tắt hiển thị mật khẩu", async () => {
    const u = userEvent.setup();
    render(<LoginPage />);
    const pw = screen.getByLabelText("Mật khẩu");
    const toggle = screen.getByRole("button", { name: "Hiện mật khẩu" });
    expect(pw).toHaveAttribute("type", "password");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(pw.parentElement).toContainElement(toggle);
    await u.click(toggle);
    expect(pw).toHaveAttribute("type", "text");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    await u.click(toggle);
    expect(pw).toHaveAttribute("type", "password");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
  });

  it("đã đăng nhập thì hiện tài khoản, đăng xuất xong quay lại biểu mẫu", async () => {
    saveSession(session());
    const u = userEvent.setup();
    render(<LoginPage />);
    expect(screen.getByRole("status")).toHaveTextContent("Nguyễn Văn A");
    await u.click(screen.getByRole("button", { name: "Đăng xuất" }));
    expect(loadSession()).toBeNull();
    expect(screen.getByLabelText("Số điện thoại")).toBeInTheDocument();
  });

  it("có nút Tiếp tục với Google; chưa cấu hình client id thì báo hướng dẫn rõ ràng", async () => {
    const u = userEvent.setup();
    render(<LoginPage />);
    await u.click(screen.getByRole("button", { name: "Tiếp tục với Google" }));
    expect(screen.getByRole("status")).toHaveTextContent(/GOOGLE_CLIENT_ID/);
  });
});
