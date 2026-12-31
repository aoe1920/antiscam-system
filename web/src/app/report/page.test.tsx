import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  api: { submitReport: vi.fn(), submitDispute: vi.fn(), myDisputes: vi.fn(), trackDispute: vi.fn() },
  search: { current: new URLSearchParams() },
  replace: vi.fn(),
}));
const { api, replace } = h;
vi.mock("@/lib/api", () => ({ smartGuardApi: h.api }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => h.search.current,
  useRouter: () => ({ replace: h.replace }),
  usePathname: () => "/report",
}));

vi.mock("next/dynamic", () => ({ default: () => () => <div data-testid="place-map" /> }));

import ReportPage from "./page";
import { clearSession, saveSession } from "@/lib/auth";

const receipt = () => new File(["png-bytes"], "bienlai.png", { type: "image/png" });
const card = (side: string, type = "image/jpeg") => new File([side], `${side}.jpg`, { type });
async function attachCards(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(screen.getByLabelText("Ảnh CCCD mặt trước"), card("truoc"));
  await user.upload(screen.getByLabelText("Ảnh CCCD mặt sau"), card("sau"));
}
const next = () => screen.getByRole("button", { name: "Tiếp tục" });
const DESC = "Tôi chuyển cọc 2 triệu giữ phòng rồi bị chặn Zalo";

async function fillToLastStep(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Số tài khoản đã nhận tiền"), "1029 3847 56");
  await user.click(next());
  await user.click(screen.getByLabelText(/Lừa cọc phòng trọ/));
  await user.type(screen.getByLabelText("Diễn biến sự việc"), DESC);
  await user.click(next());
}

describe("Trang Tố cáo", () => {
  beforeEach(() => {
    h.search.current = new URLSearchParams();
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
  });
  afterEach(() => {
    api.submitReport.mockReset();
    api.submitDispute.mockReset();
    replace.mockReset();
    vi.unstubAllGlobals();
  });

  it("bước 1 bỏ trống thì không qua được, lỗi gắn vào ô và ô nhận tiêu điểm", async () => {
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.click(next());
    const input = screen.getByLabelText("Số tài khoản đã nhận tiền");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/Hãy nhập thông tin đối tượng/);
    expect(input).toHaveFocus();
    expect(screen.getByRole("heading", { name: /Bước 1\/3/ })).toBeInTheDocument();
  });

  it("đổi loại đối tượng thì kiểm theo loại mới", async () => {
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.type(screen.getByLabelText("Số tài khoản đã nhận tiền"), "1029384756");
    await user.click(screen.getByRole("radio", { name: "Website" }));
    await user.click(next());
    expect(screen.getByText(/Tên miền chưa đúng/)).toBeInTheDocument();
  });

  it("bước 2 thiếu loại và mô tả ngắn thì báo cả hai", async () => {
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.type(screen.getByLabelText("Số tài khoản đã nhận tiền"), "1029384756");
    await user.click(next());
    expect(screen.getByRole("heading", { name: /Bước 2\/3: Sự việc/ })).toHaveFocus();
    await user.type(screen.getByLabelText("Diễn biến sự việc"), "bị lừa");
    await user.click(next());
    expect(screen.getByText("Hãy chọn loại lừa đảo.")).toBeInTheDocument();
    expect(screen.getByText(/ít nhất 20 ký tự/)).toBeInTheDocument();
  });

  it("quay lại không mất dữ liệu đã nhập", async () => {
    const user = userEvent.setup();
    render(<ReportPage />);
    await fillToLastStep(user);
    await user.click(screen.getByRole("button", { name: "Quay lại" }));
    expect(screen.getByLabelText("Diễn biến sự việc")).toHaveValue(DESC);
    expect(screen.getByLabelText(/Lừa cọc phòng trọ/)).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Quay lại" }));
    expect(screen.getByLabelText("Số tài khoản đã nhận tiền")).toHaveValue("1029 3847 56");
  });

  it("bước 3 bắt buộc ảnh biên lai và cam kết, chưa đủ thì không gọi API", async () => {
    const user = userEvent.setup();
    render(<ReportPage />);
    await fillToLastStep(user);
    await user.click(screen.getByRole("button", { name: "Gửi tố cáo" }));
    expect(screen.getByText(/Cần ảnh biên lai/)).toBeInTheDocument();
    expect(screen.getByText(/Hãy xác nhận/)).toBeInTheDocument();
    expect(api.submitReport).not.toHaveBeenCalled();
  });

  it("gửi đủ thì gọi API với dữ liệu đã chuẩn hóa và hiện mã hồ sơ", async () => {
    api.submitReport.mockResolvedValue({ report_id: "rep_ab12cd34", status: "PENDING_VERIFICATION" });
    const user = userEvent.setup();
    render(<ReportPage />);
    await fillToLastStep(user);
    const file = receipt();
    await user.upload(screen.getByLabelText(/Ảnh biên lai chuyển khoản/), file);
    expect(within(screen.getByLabelText("Tóm tắt")).getByText("STK: 1029384756")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Gửi tố cáo" }));
    expect(api.submitReport).toHaveBeenCalledWith({
      entity_type: "bank_account",
      entity_value: "1029384756",
      incident_type: "DEPOSIT_SCAM",
      description: DESC,
      evidence: file,
    });
    expect(api.submitReport.mock.calls[0][0]).not.toHaveProperty("place");
    expect(await screen.findByRole("heading", { name: "Đã nhận tố cáo" })).toHaveFocus();
    expect(screen.getByText("rep_ab12cd34")).toBeInTheDocument();
  });

  it("chọn quận, huyện nơi xảy ra thì gửi kèm vị trí, không đọc vị trí của máy", async () => {
    const get = vi.fn();
    vi.stubGlobal("navigator", { ...navigator, geolocation: { getCurrentPosition: get } });
    api.submitReport.mockResolvedValue({ report_id: "rep_ab12cd34", status: "PENDING_VERIFICATION" });
    const user = userEvent.setup();
    render(<ReportPage />);
    await fillToLastStep(user);
    expect(within(screen.getByLabelText("Tóm tắt")).getByText("Không ghi")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Quay lại" }));
    expect(screen.getByRole("group", { name: "Nơi xảy ra (không bắt buộc)" })).toHaveAccessibleDescription(/chỉ thấy khu vực gần đúng/);
    await user.selectOptions(screen.getByLabelText("Tỉnh, thành phố"), "Hà Nội");
    await user.selectOptions(screen.getByLabelText("Quận, huyện"), "Quận Cầu Giấy");
    await user.click(next());
    expect(within(screen.getByLabelText("Tóm tắt")).getByText("Gần Quận Cầu Giấy, Hà Nội")).toBeInTheDocument();
    await user.upload(screen.getByLabelText(/Ảnh biên lai chuyển khoản/), receipt());
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Gửi tố cáo" }));
    expect(api.submitReport).toHaveBeenCalledWith(expect.objectContaining({ place: { lat: 21.034, lng: 105.79 } }));
    expect(get).not.toHaveBeenCalled();
  });

  it("gửi lỗi thì giữ nguyên dữ liệu, hiện câu lỗi backend, bấm đúp chỉ gửi một lần", async () => {
    let reject!: (e: unknown) => void;
    api.submitReport.mockReturnValue(new Promise((_, r) => (reject = r)));
    const user = userEvent.setup();
    render(<ReportPage />);
    await fillToLastStep(user);
    await user.upload(screen.getByLabelText(/Ảnh biên lai chuyển khoản/), receipt());
    await user.click(screen.getByRole("checkbox"));
    const send = screen.getByRole("button", { name: "Gửi tố cáo" });
    await user.dblClick(send);

    fireEvent.submit(send.closest("form")!);
    expect(api.submitReport).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Đang gửi…" })).toBeDisabled();
    await act(async () => reject({ response: { status: 400, data: { detail: { code: "INVALID_IMAGE", message: "Không thể xử lý tệp ảnh bằng chứng" } } } }));
    expect(screen.getByRole("alert")).toHaveTextContent("Không thể xử lý tệp ảnh bằng chứng");
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByRole("button", { name: "Gửi tố cáo" })).toBeEnabled();
  });

  it("đến từ màn Kiểm tra thì điền sẵn đối tượng", () => {
    h.search.current = new URLSearchParams("type=phone_number&value=0911222333");
    render(<ReportPage />);
    expect(screen.getByRole("radio", { name: "SĐT" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByLabelText("Số điện thoại kẻ gian dùng")).toHaveValue("0911222333");
  });

  it("chuyển sang tab khiếu nại cập nhật địa chỉ", async () => {
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.click(screen.getByRole("radio", { name: "Khiếu nại gỡ nhãn" }));
    expect(replace).toHaveBeenCalledWith("/report?tab=dispute", { scroll: false });
  });
});

describe("Khiếu nại gỡ nhãn", () => {
  beforeEach(() => {
    h.search.current = new URLSearchParams("tab=dispute");
  });
  afterEach(() => {
    api.submitDispute.mockReset();
  });

  it("sai thì báo từng ô, tiêu điểm về ô sai đầu tiên", async () => {
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.type(screen.getByLabelText("Mã báo cáo bị khiếu nại"), "rep_demo_001");
    await user.type(screen.getByLabelText("Họ và tên chủ tài khoản"), "Nguyễn Văn A");
    await user.type(screen.getByLabelText("Số điện thoại liên hệ"), "0987654321");
    await user.type(screen.getByLabelText("Số CCCD"), "12345");
    await user.click(screen.getByRole("button", { name: "Gửi khiếu nại" }));
    expect(screen.getByLabelText("Số CCCD")).toHaveFocus();
    expect(screen.getByLabelText("Số CCCD")).toHaveAccessibleDescription(/đúng 12 chữ số/);
    expect(screen.getByLabelText("Lý do khiếu nại")).toHaveAttribute("aria-invalid", "true");
    expect(api.submitDispute).not.toHaveBeenCalled();
  });

  it("gửi đúng thì chuẩn hóa SĐT, CCCD và hiện hạn xử lý", async () => {
    api.submitDispute.mockResolvedValue({ dispute_id: "dsp_1a2b3c4d", status: "PROCESSING", deadline_at: new Date(2026, 11, 15, 17, 0).toISOString() });
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.type(screen.getByLabelText("Mã báo cáo bị khiếu nại"), "rep_demo_001");
    await user.type(screen.getByLabelText("Họ và tên chủ tài khoản"), "Nguyễn Văn A");
    await user.type(screen.getByLabelText("Số điện thoại liên hệ"), "+84 987 654 321");
    await user.type(screen.getByLabelText("Số CCCD"), "0790 9900 1234");
    await user.type(screen.getByLabelText("Lý do khiếu nại"), "Đây là tiền cọc hợp pháp của khách");
    await attachCards(user);
    await user.click(screen.getByRole("button", { name: "Gửi khiếu nại" }));
    expect(api.submitDispute).toHaveBeenCalledWith({
      report_id: "rep_demo_001",
      applicant_name: "Nguyễn Văn A",
      applicant_phone: "0987654321",
      citizen_id: "079099001234",
      reason: "Đây là tiền cọc hợp pháp của khách",
      front: expect.objectContaining({ name: "truoc.jpg" }),
      back: expect.objectContaining({ name: "sau.jpg" }),
      bank: null,
    });
    const ok = await screen.findByRole("status");
    expect(ok).toHaveTextContent("dsp_1a2b3c4d");
    expect(ok).toHaveTextContent("17:00 Thứ Ba, 15/12");
    expect(within(ok).getByRole("link", { name: "Xem kết quả khiếu nại" })).toHaveAttribute("href", "/report?tab=track");

    await user.click(screen.getByRole("button", { name: "Gửi khiếu nại khác" }));
    expect(screen.getByLabelText("Số CCCD")).toHaveValue("");
    expect(screen.getByLabelText("Họ và tên chủ tài khoản")).toHaveValue("");
  });

  it("thiếu ảnh CCCD thì không gửi, nói rõ thiếu mặt nào", async () => {
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.type(screen.getByLabelText("Mã báo cáo bị khiếu nại"), "rep_demo_001");
    await user.type(screen.getByLabelText("Họ và tên chủ tài khoản"), "Nguyễn Văn A");
    await user.type(screen.getByLabelText("Số điện thoại liên hệ"), "0900000001");
    await user.type(screen.getByLabelText("Số CCCD"), "079099001234");
    await user.type(screen.getByLabelText("Lý do khiếu nại"), "Đây là tiền cọc hợp pháp của khách");
    await user.upload(screen.getByLabelText("Ảnh CCCD mặt trước"), card("truoc"));
    await user.click(screen.getByRole("button", { name: "Gửi khiếu nại" }));
    const back = screen.getByLabelText("Ảnh CCCD mặt sau");
    expect(back).toHaveFocus();
    expect(back).toHaveAccessibleDescription("Còn thiếu ảnh mặt sau CCCD.");
    expect(screen.getByLabelText("Ảnh CCCD mặt trước")).not.toHaveAttribute("aria-invalid");
    expect(api.submitDispute).not.toHaveBeenCalled();
  });

  it("chọn ảnh sai loại thì báo ngay tại ô đó", async () => {
    render(<ReportPage />);
    const front = screen.getByLabelText("Ảnh CCCD mặt trước");
    fireEvent.change(front, { target: { files: [card("truoc", "image/heic")] } });
    expect(front).toHaveAccessibleDescription("Ảnh phải là JPG, PNG hoặc WebP.");
  });

  it("mã báo cáo không tồn tại thì hiện lỗi 404 của backend", async () => {
    api.submitDispute.mockRejectedValue({ response: { status: 404, data: { detail: { code: "REPORT_NOT_FOUND", message: "Không tìm thấy mã báo cáo bị khiếu nại" } } } });
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.type(screen.getByLabelText("Mã báo cáo bị khiếu nại"), "rep_khongco");
    await user.type(screen.getByLabelText("Họ và tên chủ tài khoản"), "Nguyễn Văn A");
    await user.type(screen.getByLabelText("Số điện thoại liên hệ"), "0987654321");
    await user.type(screen.getByLabelText("Số CCCD"), "079099001234");
    await user.type(screen.getByLabelText("Lý do khiếu nại"), "Đây là tiền cọc hợp pháp");
    await attachCards(user);
    await user.click(screen.getByRole("button", { name: "Gửi khiếu nại" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không tìm thấy mã báo cáo bị khiếu nại");
    expect(screen.getByLabelText("Số CCCD")).toHaveValue("079099001234");
  });

  it("gõ mã hồ sơ có khoảng trắng hai đầu thì gửi một lần với mã đã bỏ khoảng trắng", async () => {
    api.submitDispute.mockResolvedValue({ dispute_id: "dsp_99887766", status: "PROCESSING", deadline_at: new Date(2026, 11, 15, 17, 0).toISOString() });
    const user = userEvent.setup();
    render(<ReportPage />);
    const input = screen.getByLabelText("Mã báo cáo bị khiếu nại");
    const placeholder = input.getAttribute("placeholder") ?? "";
    expect(placeholder).toMatch(/mã hồ sơ/i);
    expect(placeholder).not.toMatch(/rep_xxxxxxxx|uuid|[—–]/i);

    await user.type(input, "  550e8400-e29b-41d4-a716-446655440000  ");
    await user.type(screen.getByLabelText("Họ và tên chủ tài khoản"), "Nguyễn Văn B");
    await user.type(screen.getByLabelText("Số điện thoại liên hệ"), "0933100201");
    await user.type(screen.getByLabelText("Số CCCD"), "0790 9900 1234");
    await user.type(screen.getByLabelText("Lý do khiếu nại"), "Giao dịch hoàn toàn hợp pháp có biên lai");
    await attachCards(user);
    await user.click(screen.getByRole("button", { name: "Gửi khiếu nại" }));

    expect(api.submitDispute).toHaveBeenCalledTimes(1);
    expect(api.submitDispute).toHaveBeenCalledWith({
      report_id: "550e8400-e29b-41d4-a716-446655440000",
      applicant_name: "Nguyễn Văn B",
      applicant_phone: "0933100201",
      citizen_id: "079099001234",
      reason: "Giao dịch hoàn toàn hợp pháp có biên lai",
      front: expect.any(File),
      back: expect.any(File),
      bank: null,
    });
    expect(await screen.findByRole("status")).toHaveTextContent("dsp_99887766");
  });

  it("gửi mã hồ sơ gặp lỗi 404 thì hiện lỗi và giữ nguyên toàn bộ dữ liệu đã nhập", async () => {
    api.submitDispute.mockRejectedValue({
      response: { status: 404, data: { detail: { code: "REPORT_NOT_FOUND", message: "Không tìm thấy mã báo cáo bị khiếu nại" } } },
    });
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.type(screen.getByLabelText("Mã báo cáo bị khiếu nại"), "550e8400-e29b-41d4-a716-446655440000");
    await user.type(screen.getByLabelText("Họ và tên chủ tài khoản"), "Nguyễn Văn C");
    await user.type(screen.getByLabelText("Số điện thoại liên hệ"), "0933100202");
    await user.type(screen.getByLabelText("Số CCCD"), "079099001235");
    await user.type(screen.getByLabelText("Lý do khiếu nại"), "Tôi bị nhầm số tài khoản trong bài tố cáo");
    await attachCards(user);
    await user.click(screen.getByRole("button", { name: "Gửi khiếu nại" }));

    expect(api.submitDispute).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("alert")).toHaveTextContent("Không tìm thấy mã báo cáo bị khiếu nại");
    expect(screen.getByLabelText("Mã báo cáo bị khiếu nại")).toHaveValue("550e8400-e29b-41d4-a716-446655440000");
    expect(screen.getByLabelText("Họ và tên chủ tài khoản")).toHaveValue("Nguyễn Văn C");
    expect(screen.getByLabelText("Số điện thoại liên hệ")).toHaveValue("0933100202");
    expect(screen.getByLabelText("Số CCCD")).toHaveValue("079099001235");
    expect(screen.getByLabelText("Lý do khiếu nại")).toHaveValue("Tôi bị nhầm số tài khoản trong bài tố cáo");
  });
});

describe("Xem kết quả khiếu nại", () => {
  const row = {
    dispute_id: "dsp_1a2b3c4d",
    status: "PROCESSING",
    created_at: new Date(2026, 11, 14, 9, 0).toISOString(),
    deadline_at: new Date(2026, 11, 16, 9, 0).toISOString(),
    is_overdue: false,
    resolution_note: null,
    resolved_at: null,
  };
  const signIn = () =>
    saveSession({ token: "t", user: { user_id: "u-1", full_name: "A", phone: "0900000001", role: "user" }, expiresAt: Date.now() + 3_600_000 });

  beforeEach(() => {
    h.search.current = new URLSearchParams("tab=track");
  });
  afterEach(() => {
    clearSession();
    api.myDisputes.mockReset();
    api.trackDispute.mockReset();
  });

  it("chưa đăng nhập: tra bằng mã và số điện thoại, không tải danh sách riêng", async () => {
    api.trackDispute.mockResolvedValue({ ...row, status: "REJECTED", resolution_note: "Giấy tờ không khớp", resolved_at: new Date(2026, 11, 15, 8, 30).toISOString() });
    const user = userEvent.setup();
    render(<ReportPage />);
    expect(api.myDisputes).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Mã khiếu nại"), " dsp_1a2b3c4d ");
    await user.type(screen.getByLabelText("Số điện thoại trong hồ sơ"), "+84 900 000 001");
    await user.click(screen.getByRole("button", { name: "Xem kết quả" }));
    expect(api.trackDispute).toHaveBeenCalledWith("dsp_1a2b3c4d", "0900000001");
    const found = screen.getByRole("status");
    expect(found).toHaveTextContent("Không chấp nhận, nhãn cảnh báo giữ nguyên");
    expect(found).toHaveTextContent("Giấy tờ không khớp");
    expect(found).toHaveTextContent("08:30 Thứ Ba, 15/12");
  });

  it("để trống thì báo từng ô; sai mã thì hiện lời máy chủ trả về", async () => {
    api.trackDispute.mockRejectedValue({ response: { status: 404, data: { detail: { code: "DISPUTE_NOT_FOUND", message: "Không tìm thấy hồ sơ với mã và số điện thoại này" } } } });
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.click(screen.getByRole("button", { name: "Xem kết quả" }));
    expect(screen.getByLabelText("Mã khiếu nại")).toHaveFocus();
    expect(screen.getByLabelText("Số điện thoại trong hồ sơ")).toHaveAttribute("aria-invalid", "true");
    expect(api.trackDispute).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Mã khiếu nại"), "dsp_sai");
    await user.type(screen.getByLabelText("Số điện thoại trong hồ sơ"), "0900000001");
    await user.click(screen.getByRole("button", { name: "Xem kết quả" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không tìm thấy hồ sơ");
  });

  it("đã đăng nhập: thấy trạng thái, hạn trả lời và lý do của hồ sơ mình", async () => {
    signIn();
    api.myDisputes.mockResolvedValue([{ ...row, is_overdue: true }, { ...row, dispute_id: "dsp_xong", status: "ACCEPTED", resolution_note: "Đúng chính chủ" }]);
    render(<ReportPage />);
    const items = within(await screen.findByRole("list", { name: "Khiếu nại bạn đã gửi" })).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Đang xử lý");
    expect(items[0]).toHaveTextContent("Hạn trả lời09:00 Thứ Tư, 16/12");
    expect(items[0]).toHaveTextContent("đã quá hạn trả lời");
    expect(items[1]).toHaveTextContent("Đúng chính chủ");
  });

  it("tải danh sách lỗi thì thử lại được", async () => {
    signIn();
    api.myDisputes.mockRejectedValueOnce(new Error("mất mạng")).mockResolvedValueOnce([]);
    const user = userEvent.setup();
    render(<ReportPage />);
    await user.click(await screen.findByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Tài khoản này chưa gửi khiếu nại nào.")).toBeInTheDocument();
  });
});
