import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
const h = vi.hoisted(() => ({ push: { unsubscribe: vi.fn(), publicKey: vi.fn(), subscribe: vi.fn(), test: vi.fn() } }));
vi.mock("@/lib/api", () => ({ smartGuardApi: { fetchNearbyAlerts: async () => [], push: h.push } }));

import AccountMenu from "./AccountMenu";
import TopBar from "./TopBar";
import { clearSession, loadSession, saveSession, type Role } from "@/lib/auth";
import { PUSH_OWNER_KEY } from "@/lib/webPush";
import { installPush, uninstallPush } from "@/test/pushStub";

const login = (role: Role, full_name = "Nguyễn Văn An") =>
  saveSession({ token: "t", user: { user_id: "u-1", full_name, phone: "0912345678", role }, expiresAt: Date.now() + 60_000 });

describe("AccountMenu", () => {
  beforeEach(() => {
    localStorage.clear();
    pathname = "/";
  });

  it("chưa đăng nhập: dẫn tới /login kèm trang đang xem", () => {
    pathname = "/verify";
    render(<AccountMenu />);
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login?next=%2Fverify");
  });

  it("ở trang chủ hoặc trang đăng nhập thì không kèm next", () => {
    const { rerender } = render(<AccountMenu />);
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login");
    pathname = "/login";
    rerender(<AccountMenu />);
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login");
  });

  it("đã đăng nhập: hiện chữ viết tắt, mở bảng có tên, số điện thoại và vai trò", async () => {
    login("user");
    const u = userEvent.setup();
    render(<AccountMenu />);
    const btn = screen.getByRole("button", { name: "Tài khoản" });
    expect(btn).toHaveTextContent("NA");
    expect(btn).toHaveAttribute("aria-expanded", "false");
    await u.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("region", { name: "Tài khoản" });
    expect(panel).toHaveTextContent("Nguyễn Văn An");
    expect(panel).toHaveTextContent("0912 345 678 · Người dùng");
    expect(screen.queryByRole("link", { name: "Trang quản trị" })).toBeNull();
  });

  it("tài khoản admin có lối vào trang quản trị", async () => {
    login("admin");
    const u = userEvent.setup();
    render(<AccountMenu />);
    await u.click(screen.getByRole("button", { name: "Tài khoản" }));
    expect(screen.getByRole("link", { name: "Trang quản trị" })).toHaveAttribute("href", "/admin");
    expect(screen.getByRole("region")).toHaveTextContent("Quản trị viên");
  });

  it("đăng xuất xóa phiên và trở về nút Đăng nhập", async () => {
    login("user");
    const u = userEvent.setup();
    render(<AccountMenu />);
    await u.click(screen.getByRole("button", { name: "Tài khoản" }));
    await u.click(screen.getByRole("button", { name: "Đăng xuất" }));
    expect(loadSession()).toBeNull();
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toBeInTheDocument();
  });

  it("đăng xuất thì máy này thôi nhận thông báo của tài khoản vừa thoát", async () => {
    const { sub } = installPush({ permission: "granted", existing: true });
    localStorage.setItem(PUSH_OWNER_KEY, "0912345678");
    h.push.unsubscribe.mockResolvedValue({});
    try {
      saveSession({ token: "t", user: { user_id: "u-1", full_name: "An", phone: "+84 912 345 678", role: "user" }, expiresAt: Date.now() + 60_000 });
      const u = userEvent.setup();
      render(<AccountMenu />);
      await u.click(screen.getByRole("button", { name: "Tài khoản" }));
      await u.click(screen.getByRole("button", { name: "Đăng xuất" }));
      expect(await screen.findByRole("link", { name: "Đăng nhập" })).toBeInTheDocument();
      expect(h.push.unsubscribe).toHaveBeenCalledWith("0912345678", "https://push.example/sub-1");
      expect(sub.unsubscribe).toHaveBeenCalled();
      expect(localStorage.getItem(PUSH_OWNER_KEY)).toBeNull();
    } finally {
      uninstallPush();
      h.push.unsubscribe.mockReset();
    }
  });

  it("máy chủ không trả lời thì vẫn đăng xuất sau một lúc chờ", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    installPush({ permission: "granted", existing: true });
    h.push.unsubscribe.mockReturnValue(new Promise(() => {}));
    try {
      login("user");
      const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<AccountMenu />);
      await u.click(screen.getByRole("button", { name: "Tài khoản" }));
      await u.click(screen.getByRole("button", { name: "Đăng xuất" }));
      expect(loadSession()).not.toBeNull();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });
      expect(loadSession()).toBeNull();
    } finally {
      vi.useRealTimers();
      uninstallPush();
      h.push.unsubscribe.mockReset();
    }
  });

  it("Esc đóng bảng và trả tiêu điểm về nút, bấm ra ngoài cũng đóng", async () => {
    login("user");
    const u = userEvent.setup();
    render(
      <>
        <AccountMenu />
        <p>ngoài</p>
      </>,
    );
    const btn = screen.getByRole("button", { name: "Tài khoản" });
    await u.click(btn);
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("region")).toBeNull();
    expect(btn).toHaveFocus();
    await u.click(btn);
    fireEvent.pointerDown(screen.getByRole("region"));
    expect(screen.getByRole("region")).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByText("ngoài"));
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("họ tên rỗng thì dùng biểu tượng, bảng hiện số điện thoại", async () => {
    login("guardian", "");
    const u = userEvent.setup();
    render(<AccountMenu />);
    const btn = screen.getByRole("button", { name: "Tài khoản" });
    expect(btn.textContent).toBe("");
    expect(btn.querySelector("svg")).not.toBeNull();
    await u.click(btn);
    expect(screen.getByRole("region")).toHaveTextContent("Người bảo hộ");
  });
});

describe("TopBar theo vai trò", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("tab Quản trị chỉ hiện với admin và cập nhật ngay khi đăng nhập, đăng xuất", () => {
    render(<TopBar />);
    expect(screen.queryByRole("link", { name: "Quản trị" })).toBeNull();
    act(() => login("user"));
    expect(screen.queryByRole("link", { name: "Quản trị" })).toBeNull();
    act(() => login("admin"));
    expect(screen.getByRole("link", { name: "Quản trị" })).toBeInTheDocument();
    act(() => clearSession());
    expect(screen.queryByRole("link", { name: "Quản trị" })).toBeNull();
  });

  it("đăng nhập ở tab khác cũng cập nhật", () => {
    render(<TopBar />);
    act(() => {
      localStorage.setItem(
        "sg.session",
        JSON.stringify({ token: "t", user: { user_id: "a", full_name: "Q T", phone: "0900000000", role: "admin" }, expiresAt: Date.now() + 60_000 }),
      );
      window.dispatchEvent(new StorageEvent("storage", { key: "sg.session" }));
    });
    expect(screen.getByRole("link", { name: "Quản trị" })).toBeInTheDocument();
  });
});
