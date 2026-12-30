import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  admin: {
    reports: vi.fn(),
    disputes: vi.fn(),
    configs: vi.fn(),
    auditLogs: vi.fn(),
    moderate: vi.fn(),
    resolve: vi.fn(),
    saveConfigs: vi.fn(),
    retryOutbox: vi.fn(),
    banks: vi.fn(),
    saveBank: vi.fn(),
    setUserStatus: vi.fn(),
  },
  search: { current: new URLSearchParams() },
  replace: vi.fn(),
}));
const { admin, replace } = h;
vi.mock("@/lib/api", () => ({ smartGuardApi: { admin: h.admin } }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => h.search.current,
  useRouter: () => ({ replace: h.replace }),
  usePathname: () => "/admin",
}));

import AdminPage from "./page";
import { clearSession, saveSession } from "@/lib/auth";

const REPORTS = [
  { report_id: "rep_old", entity_type: "bank_account", entity_value: "1029384756", incident_type: "DEPOSIT_SCAM", description: "Đã xác minh", status: "VERIFIED", created_at: "2026-11-05T14:20:00Z" },
  { report_id: "rep_new", entity_type: "phone_number", entity_value: "0911222333", incident_type: "TASK_SCAM", description: "Bị dụ nạp tiền làm nhiệm vụ", status: "PENDING_VERIFICATION", created_at: "2026-12-12T01:00:00Z" },
];
const CFG = { w_graph: 0.4, w_payment: 0.25, w_script: 0.2, w_image: 0.15, threshold_safe: 80, threshold_caution: 50, threshold_high_risk: 25 };
const BANKS = [
  { bin: "970436", code: "VCB", short_name: "Vietcombank", name: "Ngân hàng TMCP Ngoại Thương Việt Nam", account_no_regex: "^[0-9]{10,13}$", is_napas_supported: true, is_active: true },
  { bin: "970415", code: "ICB", short_name: "VietinBank", name: "Ngân hàng TMCP Công Thương Việt Nam", account_no_regex: "^[0-9]{8,16}$", is_napas_supported: true, is_active: false },
];
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

describe("Trang Quản trị", () => {
  beforeEach(() => {
    localStorage.clear();
    saveSession({ token: "t-admin", user: { user_id: "a-1", full_name: "Quản Trị", phone: "0900000000", role: "admin" }, expiresAt: Date.now() + 3_600_000 });
    h.search.current = new URLSearchParams();
    admin.reports.mockResolvedValue(REPORTS.map((r) => ({ ...r })));
    admin.disputes.mockResolvedValue([]);
    admin.configs.mockResolvedValue({ ...CFG });
    admin.auditLogs.mockResolvedValue([]);
    admin.banks.mockResolvedValue(BANKS.map((b) => ({ ...b })));
  });
  afterEach(() => {
    Object.values(admin).forEach((f) => f.mockReset());
    replace.mockReset();
  });

  it("mặc định chỉ hiện báo cáo chờ duyệt, số chờ hiện trên tab", async () => {
    render(<AdminPage />);
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent("rep_new");
    expect(rows[0]).toHaveTextContent("Chờ duyệt");
    expect(screen.getByRole("radio", { name: "Báo cáo (1)" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("radio", { name: "Tất cả (2)" }));
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(3);
  });

  it("duyệt báo cáo: gửi ghi chú, cập nhật dòng, tải lại nhật ký", async () => {
    admin.moderate.mockResolvedValue({ status: "APPROVED", sync_status: "SYNCED" });
    const user = userEvent.setup();
    render(<AdminPage />);
    await user.click(await screen.findByRole("button", { name: /rep_new/ }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("Bị dụ nạp tiền làm nhiệm vụ")).toBeInTheDocument();
    expect(within(sheet).getByText(/bán kính 3 km/)).toBeInTheDocument();
    expect(within(sheet).getByRole("region", { name: "Phân tích biên lai" })).toBeInTheDocument();
    await user.type(within(sheet).getByLabelText(/Ghi chú/), "  Biên lai khớp  ");
    await user.click(within(sheet).getByRole("button", { name: "Duyệt, gắn nhãn" }));
    expect(admin.moderate).toHaveBeenCalledWith("rep_new", "APPROVED", "Biên lai khớp");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("rep_new: đã duyệt.");
    expect(screen.getByText("Không còn báo cáo nào chờ duyệt.")).toBeInTheDocument();
    expect(admin.auditLogs).toHaveBeenCalledTimes(2);
  });

  it("đồng bộ đồ thị lỗi thì nhắc bấm đồng bộ lại", async () => {
    admin.moderate.mockResolvedValue({ status: "APPROVED", sync_status: "FAILED" });
    const user = userEvent.setup();
    render(<AdminPage />);
    await user.click(await screen.findByRole("button", { name: /rep_new/ }));
    await user.click(screen.getByRole("button", { name: "Duyệt, gắn nhãn" }));
    expect(screen.getByRole("status")).toHaveTextContent("Đồng bộ đồ thị lỗi");
  });

  it("duyệt lỗi thì giữ bảng mở, báo lỗi, không đổi trạng thái; bấm đúp chỉ gửi một lần", async () => {
    let reject!: (e: unknown) => void;
    admin.moderate.mockReturnValue(new Promise((_, r) => (reject = r)));
    const user = userEvent.setup();
    render(<AdminPage />);
    await user.click(await screen.findByRole("button", { name: /rep_new/ }));
    const approve = screen.getByRole("button", { name: "Duyệt, gắn nhãn" });
    await user.dblClick(approve);
    expect(admin.moderate).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Từ chối" })).toBeDisabled();
    await act(async () => reject({ response: { status: 404, data: { detail: { message: "Không tìm thấy báo cáo cần duyệt" } } } }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByRole("alert")).toHaveTextContent("Không tìm thấy báo cáo cần duyệt");
    expect(within(sheet).getByRole("button", { name: "Duyệt, gắn nhãn" })).toBeEnabled();
    await user.keyboard("{Escape}");
    expect(within(screen.getByRole("table")).getByText("Chờ duyệt")).toBeInTheDocument();
  });

  it("hồ sơ đã quyết thì chỉ xem, không có nút quyết định", async () => {
    const user = userEvent.setup();
    render(<AdminPage />);
    await user.click(await screen.findByRole("radio", { name: "Tất cả (2)" }));
    await user.click(screen.getByRole("button", { name: /rep_old/ }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).queryByRole("button", { name: /Duyệt/ })).toBeNull();
    expect(within(sheet).queryByLabelText(/Ghi chú/)).toBeNull();
  });

  it("khiếu nại: hạn gần lên đầu, quá hạn được đánh dấu; gỡ nhãn thì tải lại báo cáo", async () => {
    h.search.current = new URLSearchParams("tab=disputes");
    admin.disputes.mockResolvedValue([
      { dispute_id: "dsp_late", report_id: "rep_old", applicant_name: "B", applicant_phone: "0911", reason: "r", status: "PROCESSING", deadline_at: inHours(30) },
      { dispute_id: "dsp_over", report_id: "rep_old", applicant_name: "A", applicant_phone: "0987", reason: "Tiền cọc hợp pháp", status: "PROCESSING", deadline_at: inHours(-3) },
    ]);
    admin.resolve.mockResolvedValue({ status: "ACCEPTED", sync_status: "SYNCED" });
    const user = userEvent.setup();
    render(<AdminPage />);
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("dsp_over");
    expect(rows[0]).toHaveTextContent("STK 1029384756");
    expect(within(rows[0]).getByText(/Quá hạn/)).toHaveAttribute("data-state", "over");
    expect(admin.reports).toHaveBeenCalledTimes(1);
    await user.click(within(rows[0]).getByRole("button"));
    await user.click(screen.getByRole("button", { name: "Chấp nhận, gỡ nhãn" }));
    expect(admin.resolve).toHaveBeenCalledWith("dsp_over", "ACCEPTED", "");
    expect(admin.reports).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("radio", { name: "Khiếu nại (1)" })).toBeInTheDocument();
  });

  it("trọng số: tổng khác 100% thì không gửi; sửa đúng thì gửi số thập phân", async () => {
    h.search.current = new URLSearchParams("tab=scoring");
    admin.saveConfigs.mockImplementation(async (u: Record<string, number>) => ({ ...CFG, ...u }));
    const user = userEvent.setup();
    render(<AdminPage />);
    const graph = await screen.findByLabelText("Liên kết đồ thị");
    expect(graph).toHaveValue("40");
    expect(screen.getByRole("button", { name: "Lưu cấu hình" })).toBeDisabled();
    await user.clear(graph);
    await user.type(graph, "45");
    expect(screen.getByText("Tổng: 105%")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Lưu cấu hình" }));
    expect(screen.getByText(/phải bằng 100%, hiện là 105%/)).toBeInTheDocument();
    expect(admin.saveConfigs).not.toHaveBeenCalled();
    const image = screen.getByLabelText("Ảnh trùng lặp");
    await user.clear(image);
    await user.type(image, "10");
    await user.click(screen.getByRole("button", { name: "Lưu cấu hình" }));
    expect(admin.saveConfigs).toHaveBeenCalledWith({
      w_graph: 0.45,
      w_payment: 0.25,
      w_script: 0.2,
      w_image: 0.1,
      threshold_safe: 80,
      threshold_caution: 50,
      threshold_high_risk: 25,
    });
    expect(await screen.findByText(/Đã lưu/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lưu cấu hình" })).toBeDisabled();
  });

  it("trọng số: backend từ chối thì hiện lý do, giữ số đang nhập", async () => {
    h.search.current = new URLSearchParams("tab=scoring");
    admin.saveConfigs.mockRejectedValue({ response: { status: 400, data: { detail: { message: "Tổng 4 trọng số phải bằng 1.00 (hiện tại: 1.0100)." } } } });
    const user = userEvent.setup();
    render(<AdminPage />);
    const thr = await screen.findByLabelText("An toàn từ");
    await user.clear(thr);
    await user.type(thr, "85");
    await user.click(screen.getByRole("button", { name: "Lưu cấu hình" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Tổng 4 trọng số phải bằng 1.00");
    expect(screen.getByLabelText("An toàn từ")).toHaveValue("85");
  });

  it("tải lỗi thì có nút thử lại; đồng bộ lại báo số bản ghi", async () => {
    admin.reports.mockRejectedValueOnce(new Error("down"));
    admin.retryOutbox.mockResolvedValue({ retried_count: 2 });
    const user = userEvent.setup();
    render(<AdminPage />);
    await user.click(await screen.findByRole("button", { name: "Thử lại" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Đồng bộ lại đồ thị" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Đã đồng bộ lại 2 bản ghi");
  });

  it("đồng bộ lại còn bản ghi hỏng thì báo lỗi và tải lại nhật ký", async () => {
    admin.retryOutbox.mockResolvedValue({ retried_count: 5, failed_count: 5 });
    const user = userEvent.setup();
    render(<AdminPage />);
    await screen.findByRole("table");
    const before = admin.auditLogs.mock.calls.length;
    await user.click(screen.getByRole("button", { name: "Đồng bộ lại đồ thị" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Còn 5 bản ghi chưa đồng bộ được");
    expect(screen.queryByText(/Đã đồng bộ lại/)).toBeNull();
    expect(admin.auditLogs.mock.calls.length).toBe(before + 1);
  });

  it("đổi tab cập nhật địa chỉ", async () => {
    const user = userEvent.setup();
    render(<AdminPage />);
    await user.click(screen.getByRole("radio", { name: "Nhật ký" }));
    expect(replace).toHaveBeenCalledWith("/admin?tab=audit", { scroll: false });
  });

  it("chưa đăng nhập thì chặn trang và không gọi API quản trị", () => {
    localStorage.clear();
    render(<AdminPage />);
    expect(screen.getByRole("heading", { name: "Trang dành cho quản trị viên" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login?next=%2Fadmin");
    expect(admin.reports).not.toHaveBeenCalled();
    expect(admin.configs).not.toHaveBeenCalled();
  });

  it("tài khoản không phải admin bị chặn và được báo lý do", () => {
    saveSession({ token: "t", user: { user_id: "u", full_name: "Người Dùng", phone: "0912345678", role: "user" }, expiresAt: Date.now() + 60_000 });
    render(<AdminPage />);
    expect(screen.getByRole("status")).toHaveTextContent("Tài khoản Người Dùng không có quyền quản trị.");
    expect(screen.getByRole("link", { name: "Đổi tài khoản" })).toBeInTheDocument();
    expect(admin.reports).not.toHaveBeenCalled();
  });

  it("phiên bị xóa (ví dụ token hết hạn) thì trang quay về màn chặn", async () => {
    render(<AdminPage />);
    await screen.findByRole("heading", { name: "Quản trị" });
    act(() => clearSession());
    expect(screen.getByRole("heading", { name: "Trang dành cho quản trị viên" })).toBeInTheDocument();
  });

  describe("tab Ngân hàng", () => {
    beforeEach(() => {
      h.search.current = new URLSearchParams("tab=banks");
    });

    it("liệt kê, tìm không dấu theo tên đầy đủ", async () => {
      const u = userEvent.setup();
      render(<AdminPage />);
      const table = await screen.findByRole("table");
      expect(within(table).getAllByRole("row")).toHaveLength(3);
      await u.type(screen.getByLabelText("Tìm ngân hàng"), "cong thuong");
      expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(2);
      expect(screen.getByRole("button", { name: /^VietinBank ?, sửa$/ })).toBeInTheDocument();
      expect(screen.getByLabelText("Tìm ngân hàng")).toHaveAccessibleDescription(/1\/2/);
    });

    it("bật tắt gửi PUT theo BIN với đủ trường, cập nhật dòng và nhật ký", async () => {
      admin.saveBank.mockImplementation(async (b: Record<string, unknown>) => ({ ...b }));
      const u = userEvent.setup();
      render(<AdminPage />);
      const sw = await screen.findByRole("switch", { name: "Nhận diện VietinBank" });
      expect(sw).toHaveAttribute("aria-checked", "false");
      const auditCalls = admin.auditLogs.mock.calls.length;
      await u.click(sw);
      expect(admin.saveBank).toHaveBeenCalledWith({ ...BANKS[1], is_active: true }, "970415");
      expect(screen.getByRole("switch", { name: "Nhận diện VietinBank" })).toHaveAttribute("aria-checked", "true");
      expect(screen.getByRole("status")).toHaveTextContent("VietinBank: đã bật nhận diện.");
      expect(admin.auditLogs.mock.calls.length).toBe(auditCalls + 1);
    });

    it("bật tắt lỗi thì giữ trạng thái cũ và báo lỗi", async () => {
      admin.saveBank.mockRejectedValue(new Error("x"));
      const u = userEvent.setup();
      render(<AdminPage />);
      await u.click(await screen.findByRole("switch", { name: "Nhận diện Vietcombank" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Không kết nối được máy chủ");
      expect(screen.getByRole("switch", { name: "Nhận diện Vietcombank" })).toHaveAttribute("aria-checked", "true");
    });

    it("thêm ngân hàng: chặn BIN trùng, sửa đúng thì POST và thêm vào bảng", async () => {
      admin.saveBank.mockImplementation(async (b: Record<string, unknown>) => ({ ...b }));
      const u = userEvent.setup();
      render(<AdminPage />);
      await u.click(await screen.findByRole("button", { name: "Thêm ngân hàng" }));
      const dialog = screen.getByRole("dialog");
      await u.type(within(dialog).getByLabelText("Mã BIN"), "970436");
      await u.type(within(dialog).getByLabelText("Mã ngân hàng"), "stb");
      await u.type(within(dialog).getByLabelText("Tên ngắn"), "Sacombank");
      await u.type(within(dialog).getByLabelText("Tên đầy đủ"), "Ngân hàng TMCP Sài Gòn Thương Tín");
      await u.click(within(dialog).getByRole("button", { name: "Lưu ngân hàng" }));
      expect(within(dialog).getByLabelText("Mã BIN")).toHaveFocus();
      expect(within(dialog).getByLabelText("Mã BIN")).toHaveAccessibleDescription(/đã có/);
      expect(admin.saveBank).not.toHaveBeenCalled();

      await u.clear(within(dialog).getByLabelText("Mã BIN"));
      await u.type(within(dialog).getByLabelText("Mã BIN"), "970403");
      await u.click(within(dialog).getByRole("button", { name: "Lưu ngân hàng" }));
      expect(admin.saveBank).toHaveBeenCalledWith(
        { bin: "970403", code: "STB", short_name: "Sacombank", name: "Ngân hàng TMCP Sài Gòn Thương Tín", account_no_regex: "^[0-9]{6,19}$", is_napas_supported: true, is_active: true },
        undefined,
      );
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getByRole("button", { name: /^Sacombank ?, sửa$/ })).toBeInTheDocument();
    });

    it("sửa ngân hàng: BIN chỉ đọc, thử số tài khoản mẫu, lưu gửi PUT", async () => {
      admin.saveBank.mockImplementation(async (b: Record<string, unknown>) => ({ ...b }));
      const u = userEvent.setup();
      render(<AdminPage />);
      await u.click(await screen.findByRole("button", { name: /^Vietcombank ?, sửa$/ }));
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByLabelText("Mã BIN")).toHaveAttribute("readonly");
      await u.type(within(dialog).getByLabelText(/Thử với một số tài khoản/), "0071000123");
      expect(within(dialog).getByRole("status")).toHaveTextContent("Khớp");
      const rx = within(dialog).getByLabelText("Biểu thức nhận diện số tài khoản");
      await u.clear(rx);
      await u.type(rx, "^[[0-9]{{13}$");
      expect(within(dialog).getByRole("status")).toHaveTextContent("Không khớp");
      await u.click(within(dialog).getByRole("button", { name: "Lưu ngân hàng" }));
      expect(admin.saveBank).toHaveBeenCalledWith(expect.objectContaining({ bin: "970436", account_no_regex: "^[0-9]{13}$" }), "970436");
    });

    it("máy chủ từ chối thì hiện lý do, giữ bảng mở", async () => {
      admin.saveBank.mockRejectedValue({ response: { status: 400, data: { detail: { message: "Cấu hình ngân hàng không hợp lệ: bad regex" } } } });
      const u = userEvent.setup();
      render(<AdminPage />);
      await u.click(await screen.findByRole("button", { name: /^Vietcombank ?, sửa$/ }));
      await u.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Lưu ngân hàng" }));
      expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent("bad regex");
    });
  });

  describe("tab Tài khoản", () => {
    beforeEach(() => {
      h.search.current = new URLSearchParams("tab=users");
    });
    const local = (d: Date) => {
      const p = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
    };

    it("khóa tạm: gửi số đã chuẩn hóa, hạn ISO và lý do; báo kết quả, tải lại nhật ký", async () => {
      const until = new Date(Date.now() + 3 * 86_400_000);
      until.setSeconds(0, 0);
      admin.setUserStatus.mockImplementation(async (phone: string, b: { status: string; suspended_until: string }) => ({ phone, ...b }));
      const u = userEvent.setup();
      render(<AdminPage />);
      await u.type(await screen.findByLabelText("Số điện thoại tài khoản"), "+84 911 222 333");
      fireEvent.change(screen.getByLabelText("Khóa đến"), { target: { value: local(until) } });
      await u.type(screen.getByLabelText("Lý do khóa"), "Lừa cọc nhiều người");
      const auditCalls = admin.auditLogs.mock.calls.length;
      await u.click(screen.getByRole("button", { name: "Khóa tạm" }));
      expect(admin.setUserStatus).toHaveBeenCalledWith("0911222333", { status: "suspended", suspended_until: until.toISOString(), reason: "Lừa cọc nhiều người" });
      expect(screen.getByRole("status")).toHaveTextContent(/0911222333: đã khóa tạm đến/);
      expect(screen.getByRole("list")).toHaveTextContent("0911222333");
      expect(admin.auditLogs.mock.calls.length).toBe(auditCalls + 1);
      expect(screen.getByLabelText("Số điện thoại tài khoản")).toHaveValue("");
    });

    it("thiếu hạn và lý do thì không gửi, tiêu điểm về ô lỗi đầu tiên", async () => {
      const u = userEvent.setup();
      render(<AdminPage />);
      await u.type(await screen.findByLabelText("Số điện thoại tài khoản"), "0911222333");
      await u.click(screen.getByRole("button", { name: "Khóa tạm" }));
      expect(screen.getByLabelText("Khóa đến")).toHaveFocus();
      expect(screen.getByLabelText("Lý do khóa")).toHaveAttribute("aria-invalid", "true");
      expect(admin.setUserStatus).not.toHaveBeenCalled();
    });

    it("khóa vĩnh viễn phải tick xác nhận; mở khóa không cần lý do", async () => {
      admin.setUserStatus.mockImplementation(async (phone: string, b: { status: string }) => ({ phone, ...b, suspended_until: null }));
      const u = userEvent.setup();
      render(<AdminPage />);
      await u.type(await screen.findByLabelText("Số điện thoại tài khoản"), "0911222333");
      await u.click(screen.getByRole("radio", { name: "Khóa vĩnh viễn" }));
      expect(screen.queryByLabelText("Khóa đến")).toBeNull();
      await u.type(screen.getByLabelText("Lý do khóa"), "Tái phạm nhiều lần");
      await u.click(screen.getByRole("button", { name: "Khóa vĩnh viễn" }));
      expect(admin.setUserStatus).not.toHaveBeenCalled();
      expect(screen.getByRole("checkbox")).toHaveFocus();
      expect(screen.getByRole("checkbox")).toHaveAccessibleDescription("Xác nhận trước khi khóa vĩnh viễn.");
      await u.click(screen.getByRole("checkbox"));
      await u.click(screen.getByRole("button", { name: "Khóa vĩnh viễn" }));
      expect(admin.setUserStatus).toHaveBeenLastCalledWith("0911222333", { status: "banned", suspended_until: null, reason: "Tái phạm nhiều lần" });

      await u.type(screen.getByLabelText("Số điện thoại tài khoản"), "0911222333");
      await u.click(screen.getByRole("radio", { name: "Mở khóa" }));
      await u.click(screen.getByRole("button", { name: "Mở khóa" }));
      expect(admin.setUserStatus).toHaveBeenLastCalledWith("0911222333", { status: "active", suspended_until: null, reason: "" });
      expect(screen.getByRole("status")).toHaveTextContent("0911222333: đã mở khóa.");
    });

    it("không cho admin tự khóa tài khoản đang đăng nhập", async () => {
      const u = userEvent.setup();
      render(<AdminPage />);
      await u.type(await screen.findByLabelText("Số điện thoại tài khoản"), "0900000000");
      await u.click(screen.getByRole("radio", { name: "Khóa vĩnh viễn" }));
      await u.click(screen.getByRole("button", { name: "Khóa vĩnh viễn" }));
      expect(screen.getByLabelText("Số điện thoại tài khoản")).toHaveAccessibleDescription("Không thể tự khóa tài khoản đang đăng nhập.");
      expect(admin.setUserStatus).not.toHaveBeenCalled();
    });

    it("không tìm thấy tài khoản thì hiện lý do của máy chủ, giữ dữ liệu đã nhập", async () => {
      admin.setUserStatus.mockRejectedValue({ response: { status: 404, data: { detail: { code: "USER_NOT_FOUND", message: "Không tìm thấy tài khoản người dùng" } } } });
      const u = userEvent.setup();
      render(<AdminPage />);
      await u.type(await screen.findByLabelText("Số điện thoại tài khoản"), "0911222333");
      await u.click(screen.getByRole("radio", { name: "Mở khóa" }));
      await u.click(screen.getByRole("button", { name: "Mở khóa" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Không tìm thấy tài khoản người dùng");
      expect(screen.getByLabelText("Số điện thoại tài khoản")).toHaveValue("0911222333");
    });
  });
});
