import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ saveBank: vi.fn() }));
vi.mock("@/lib/api", () => ({ smartGuardApi: { admin: { saveBank: h.saveBank } } }));

import BanksPanel from "./BanksPanel";
import type { BankRow } from "@/lib/banks";

const VCB: BankRow = {
  bin: "970436",
  code: "VCB",
  short_name: "Vietcombank",
  name: "Ngân hàng Ngoại Thương",
  account_no_regex: "^[0-9]{10,13}$",
  logo_url: "https://logo.test/vcb.png",
  is_napas_supported: true,
  is_active: true,
};

const NO_LOGO: BankRow = {
  bin: "970422",
  code: "MB",
  short_name: "MBBank",
  name: "Ngân hàng Quân Đội",
  account_no_regex: "^[0-9]{9,15}$",
  logo_url: null,
  is_napas_supported: true,
  is_active: false,
};

describe("BanksPanel", () => {
  afterEach(() => {
    h.saveBank.mockReset();
  });

  it("hiện logo hợp lệ và ẩn ảnh khi không có hoặc tải lỗi mà vẫn giữ tên", () => {
    const { container } = render(<BanksPanel rows={[VCB, NO_LOGO]} onSaved={vi.fn()} />);

    const imgs = container.querySelectorAll("img.bk-logo");
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toHaveAttribute("src", "https://logo.test/vcb.png");
    expect(screen.getByRole("button", { name: /^MBBank ?, sửa$/ })).toBeInTheDocument();

    fireEvent.error(imgs[0]);
    expect(container.querySelectorAll("img.bk-logo")).toHaveLength(0);
    expect(screen.getByRole("button", { name: /^Vietcombank ?, sửa$/ })).toBeInTheDocument();
  });

  it("thêm ngân hàng kèm logo và mẫu số tài khoản, xóa logo gửi chuỗi rỗng", async () => {
    const onSaved = vi.fn();
    h.saveBank.mockImplementation(async (b: BankRow) => ({ ...b, logo_url: b.logo_url || null }));
    const user = userEvent.setup();

    render(<BanksPanel rows={[VCB]} onSaved={onSaved} />);

    await user.click(screen.getByRole("button", { name: "Thêm ngân hàng" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Mã BIN"), "970403");
    await user.type(within(dialog).getByLabelText("Mã ngân hàng"), "STB");
    await user.type(within(dialog).getByLabelText("Tên ngắn"), "Sacombank");
    await user.type(within(dialog).getByLabelText("Tên đầy đủ"), "Ngân hàng Sài Gòn Thương Tín");
    await user.type(within(dialog).getByLabelText(/Đường dẫn logo/), "https://logo.test/stb.png");
    expect(within(dialog).getByAltText("Xem trước logo ngân hàng")).toHaveAttribute("src", "https://logo.test/stb.png");
    const rx = within(dialog).getByLabelText("Biểu thức nhận diện số tài khoản");
    await user.clear(rx);
    await user.type(rx, "^[[0-9]{{12}$");
    await user.click(within(dialog).getByRole("button", { name: "Lưu ngân hàng" }));

    expect(h.saveBank).toHaveBeenLastCalledWith(
      {
        bin: "970403",
        code: "STB",
        short_name: "Sacombank",
        name: "Ngân hàng Sài Gòn Thương Tín",
        account_no_regex: "^[0-9]{12}$",
        logo_url: "https://logo.test/stb.png",
        is_napas_supported: true,
        is_active: true,
      },
      undefined,
    );

    await user.click(screen.getByRole("button", { name: /^Vietcombank ?, sửa$/ }));
    const edit = screen.getByRole("dialog");
    await user.clear(within(edit).getByLabelText(/Đường dẫn logo/));
    await user.click(within(edit).getByRole("button", { name: "Lưu ngân hàng" }));

    expect(h.saveBank).toHaveBeenLastCalledWith(expect.objectContaining({ bin: "970436", logo_url: "" }), "970436");
    expect(onSaved).toHaveBeenCalledTimes(2);
  });

  it("chặn đường dẫn logo không dùng https trước khi gửi", async () => {
    const user = userEvent.setup();
    render(<BanksPanel rows={[VCB]} onSaved={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /^Vietcombank ?, sửa$/ }));
    const dialog = screen.getByRole("dialog");
    const logo = within(dialog).getByLabelText(/Đường dẫn logo/);
    await user.clear(logo);
    await user.type(logo, "http://logo.test/bad.png");
    await user.click(within(dialog).getByRole("button", { name: "Lưu ngân hàng" }));

    expect(logo).toHaveFocus();
    expect(logo).toHaveAccessibleDescription(/https:\/\//);
    expect(h.saveBank).not.toHaveBeenCalled();
  });

  it("máy chủ trả 400 do mẫu STK không an toàn thì hiện lỗi tiếng Việt và giữ bảng mở", async () => {
    const user = userEvent.setup();
    h.saveBank.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 400,
        data: { detail: { code: "INVALID_BANK_CONFIG", message: "Mẫu số tài khoản chỉ dùng chữ, số, [0-9], \\d và số lần lặp như {8,16}" } },
      },
    });
    render(<BanksPanel rows={[VCB]} onSaved={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /^Vietcombank ?, sửa$/ }));
    const dialog = screen.getByRole("dialog");
    const rx = within(dialog).getByLabelText("Biểu thức nhận diện số tài khoản");
    await user.clear(rx);
    await user.type(rx, "^(\\d+)+$");
    await user.click(within(dialog).getByRole("button", { name: "Lưu ngân hàng" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Mẫu số tài khoản chỉ dùng chữ, số");
  });

  it("bật tắt nhận diện gửi trạng thái mới", async () => {
    const onSaved = vi.fn();
    h.saveBank.mockImplementation(async (b: BankRow) => ({ ...b }));
    const user = userEvent.setup();

    render(<BanksPanel rows={[NO_LOGO]} onSaved={onSaved} />);
    await user.click(screen.getByRole("switch", { name: "Nhận diện MBBank" }));

    expect(h.saveBank).toHaveBeenCalledWith({ ...NO_LOGO, is_active: true }, "970422");
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ bin: "970422", is_active: true }), "MBBank: đã bật nhận diện.");
  });
});
