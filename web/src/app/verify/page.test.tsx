import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  api: {
    fetchHistory: vi.fn(),
    verifyEntity: vi.fn(),
    verifyPost: vi.fn(),
    verifyUrl: vi.fn(),
    verifyVietQR: vi.fn(),
    decodeQrImage: vi.fn(),
    verifyImagePhash: vi.fn(),
    fetchEntityGraph: vi.fn(),
    sos: { trigger: vi.fn() },
  },
  search: { current: new URLSearchParams() },
  replace: vi.fn(),
}));
const { api, replace } = h;
vi.mock("@/lib/api", async () => ({
  HISTORY_MAX: 100,
  smartGuardApi: h.api,
  currentUserKey: (await vi.importActual<typeof import("@/lib/api")>("@/lib/api")).currentUserKey,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => h.search.current,
  useRouter: () => ({ replace: h.replace }),
  usePathname: () => "/verify",
}));
vi.mock("next/dynamic", () => ({
  default: () => (p: { nodes: unknown[] }) => <div data-testid="graph">{p.nodes.length} nút</div>,
}));

import VerifyPage from "./page";
import { clearSession, saveSession } from "@/lib/auth";
import { LOCAL_HISTORY_KEY } from "@/lib/localHistory";

const signIn = () =>
  saveSession({ token: "t", user: { user_id: "u-1", full_name: "A", phone: "0912345678", role: "user" }, expiresAt: Date.now() + 60_000 });

const resp = (over: Record<string, unknown> = {}) => ({
  entity_type: "phone_number",
  entity_value: "0987654321",
  credit_score: 85,
  risk_level: "SAFE",
  penalties: { graph_penalty: 40, psychology_penalty: 0, community_penalty: 10, image_penalty: 0 },
  detected_patterns: [],
  detected_tactics: [],
  what_if_scenarios: [],
  trigger_sos: false,
  graph_depth: 0,
  message: "Thẩm định hoàn tất",
  ...over,
});

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};

describe("Trang Kiểm tra", () => {
  beforeEach(() => {
    signIn();
    h.search.current = new URLSearchParams();
    api.fetchHistory.mockResolvedValue([]);
    api.fetchEntityGraph.mockResolvedValue({ nodes: [], edges: [] });
  });
  afterEach(() => {
    clearSession();
    localStorage.removeItem(LOCAL_HISTORY_KEY);
    Object.values(api).forEach((f) => "mockReset" in f && f.mockReset());
    api.sos.trigger.mockReset();
    replace.mockReset();
  });

  it("?type=phone mở sẵn chế độ SĐT; số sai thì báo lỗi và không gọi API", async () => {
    h.search.current = new URLSearchParams("type=phone");
    const user = userEvent.setup();
    render(<VerifyPage />);
    expect(screen.getByRole("radio", { name: "SĐT" })).toHaveAttribute("aria-checked", "true");
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "12345");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(screen.getByRole("alert")).toHaveTextContent("10 hoặc 11 chữ số");
    expect(screen.getByLabelText(/Số điện thoại cần kiểm tra/)).toHaveAttribute("aria-invalid", "true");
    expect(api.verifyEntity).not.toHaveBeenCalled();
  });

  it("chuẩn hóa số rồi gửi; mức backend thắng điểm và hiện cảnh báo dừng lại", async () => {
    h.search.current = new URLSearchParams("type=phone");
    api.verifyEntity.mockResolvedValue(resp({ credit_score: 85, risk_level: "CRITICAL" }));
    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "+84 987 654 321");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(api.verifyEntity).toHaveBeenCalledWith("phone_number", "0987654321");
    expect(await screen.findByTestId("result-score")).toHaveTextContent("85");
    expect(screen.getByText("Nguy hiểm · Nâng mức do có dấu hiệu lừa đảo")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Dừng lại");
    expect(api.fetchEntityGraph).toHaveBeenCalledWith("0987654321", 3);
    expect(screen.getByRole("link", { name: "Tố cáo số này" })).toHaveAttribute("href", "/report?type=phone_number&value=0987654321");
    expect(api.fetchHistory).toHaveBeenCalledTimes(2);
    expect(api.fetchHistory).toHaveBeenLastCalledWith(100);
  });

  it("chưa có dữ liệu ghi nhận thì hiện nhãn trung tính và vẫn cho phép tố cáo; thuộc whitelist chính thức thì hiện An toàn", async () => {
    h.search.current = new URLSearchParams("type=bank");
    api.verifyEntity.mockResolvedValueOnce(resp({ entity_type: "bank_account", entity_value: "1029384756", is_whitelisted: false }));
    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số tài khoản/), "1029 3847 56");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(api.verifyEntity).toHaveBeenCalledWith("bank_account", "1029384756");
    expect(await screen.findByTestId("result-score")).toHaveTextContent("–");
    expect(screen.getByText(/Chưa có dữ liệu ghi nhận · Cần cảnh giác/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("link", { name: "Tố cáo tài khoản này" })).toBeInTheDocument();

    api.verifyEntity.mockResolvedValueOnce(resp({ entity_type: "bank_account", entity_value: "1029384756", is_whitelisted: true, credit_score: 100 }));
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await screen.findByTestId("result-score")).toHaveTextContent("100");
    expect(screen.getByText(/An toàn · Đã xác minh chính thức/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Tố cáo/ })).toBeNull();
  });

  it("hiện đúng câu lỗi của backend và cho bấm lại", async () => {
    h.search.current = new URLSearchParams("type=qr");
    api.verifyVietQR.mockRejectedValue({
      response: { status: 400, data: { detail: { code: "INVALID_QR_PAYLOAD", message: "Chuỗi mã QR không đúng định dạng chuẩn VietQR/Napas" } } },
    });
    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Dán mã QR/), "000201xyz");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Chuỗi mã QR không đúng định dạng chuẩn VietQR/Napas");
    expect(screen.getByRole("button", { name: "Kiểm tra" })).toBeEnabled();
  });

  it("mất mạng thì báo không kết nối được", async () => {
    api.verifyPost.mockRejectedValue({ code: "ERR_NETWORK", message: "Network Error" });
    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Dán tin nhắn/), "Chuyển cọc giữ phòng ngay");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không kết nối được máy chủ");
  });

  it("chỉ chọn ảnh QR thì giải mã ảnh trước rồi mới kiểm tra", async () => {
    h.search.current = new URLSearchParams("type=qr");
    api.decodeQrImage.mockResolvedValue("000201010212");
    api.verifyVietQR.mockResolvedValue({
      bank_name: "MBBank",
      account_number: "1029384756",
      account_verification: { credit_score: 12, risk_level: "CRITICAL", trigger_sos: true },
    });
    const user = userEvent.setup();
    render(<VerifyPage />);
    const file = new File(["png"], "qr.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Chọn ảnh mã QR"), file);
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(api.decodeQrImage).toHaveBeenCalledWith(file);
    expect(api.verifyVietQR).toHaveBeenCalledWith("000201010212");
    expect(await screen.findByTestId("result-score")).toHaveTextContent("12");
  });

  it("quét QR bằng camera thì điền mã và tự kiểm tra ngay", async () => {
    h.search.current = new URLSearchParams("type=qr");
    const track = { stop: vi.fn() };
    const media = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
    const play = HTMLMediaElement.prototype.play;
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track] }) },
      configurable: true,
    });
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
    (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector = class {
      detect = async () => [{ rawValue: "000201010212CAM" }];
    };
    api.verifyVietQR.mockResolvedValue({
      bank_name: "MBBank",
      account_number: "1029384756",
      account_verification: { credit_score: 33, risk_level: "HIGH_RISK", trigger_sos: false },
    });
    try {
      const user = userEvent.setup();
      render(<VerifyPage />);
      await user.upload(screen.getByLabelText("Chọn ảnh mã QR"), new File(["png"], "old.png", { type: "image/png" }));
      await user.click(await screen.findByRole("button", { name: "Quét bằng camera" }));
      expect(await screen.findByTestId("result-score")).toHaveTextContent("33");
      expect(api.verifyVietQR).toHaveBeenCalledTimes(1);
      expect(api.verifyVietQR).toHaveBeenCalledWith("000201010212CAM");
      expect(api.decodeQrImage).not.toHaveBeenCalled();
      expect(screen.getByLabelText(/Dán mã QR/)).toHaveValue("000201010212CAM");
      expect(track.stop).toHaveBeenCalled();
    } finally {
      if (media) Object.defineProperty(navigator, "mediaDevices", media);
      else delete (navigator as { mediaDevices?: unknown }).mediaDevices;
      HTMLMediaElement.prototype.play = play;
      delete (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
    }
  });

  it("camera bị chặn thì hiện ghi chú trên trang, không kiểm tra", async () => {
    h.search.current = new URLSearchParams("type=qr");
    const media = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockRejectedValue(Object.assign(new Error("x"), { name: "NotAllowedError" })) },
      configurable: true,
    });
    try {
      const user = userEvent.setup();
      render(<VerifyPage />);
      await user.click(await screen.findByRole("button", { name: "Quét bằng camera" }));
      expect(await screen.findByText(/chưa cho dùng camera/)).toBeInTheDocument();
      expect(api.verifyVietQR).not.toHaveBeenCalled();
    } finally {
      if (media) Object.defineProperty(navigator, "mediaDevices", media);
      else delete (navigator as { mediaDevices?: unknown }).mediaDevices;
    }
  });

  it("chế độ khác QR thì không có nút camera", async () => {
    h.search.current = new URLSearchParams("type=phone");
    const media = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: vi.fn() }, configurable: true });
    try {
      render(<VerifyPage />);
      await screen.findByRole("radio", { name: "SĐT" });
      expect(screen.queryByRole("button", { name: "Quét bằng camera" })).toBeNull();
    } finally {
      if (media) Object.defineProperty(navigator, "mediaDevices", media);
      else delete (navigator as { mediaDevices?: unknown }).mediaDevices;
    }
  });

  it("lần kiểm tra sau bị lỗi thì gỡ kết quả của lần trước", async () => {
    h.search.current = new URLSearchParams("type=phone");
    api.verifyEntity.mockResolvedValueOnce(resp({ is_whitelisted: true }));
    const user = userEvent.setup();
    render(<VerifyPage />);
    const field = screen.getByLabelText(/Số điện thoại cần kiểm tra/);
    await user.type(field, "0987654321");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await screen.findByTestId("result-score")).toBeInTheDocument();
    api.verifyEntity.mockRejectedValueOnce({ code: "ERR_NETWORK", message: "Network Error" });
    await user.clear(field);
    await user.type(field, "0911222333");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không kết nối được máy chủ");
    expect(screen.queryByTestId("result-score")).toBeNull();
  });

  it("ảnh QR chứa đường dẫn thì kiểm tra link (không gọi VietQR); ảnh không có QR thì báo lỗi", async () => {
    h.search.current = new URLSearchParams("type=qr");
    api.decodeQrImage.mockResolvedValueOnce("https://example.com");
    api.verifyUrl.mockResolvedValueOnce({
      normalized_url: "https://example.com/",
      is_malicious: false,
      is_whitelisted: false,
      threat_type: null,
      target_brand: null,
      url_penalty: 0,
    });
    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.upload(screen.getByLabelText("Chọn ảnh mã QR"), new File(["png"], "a.png", { type: "image/png" }));
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await waitFor(() => expect(api.verifyUrl).toHaveBeenCalledWith("https://example.com"));
    expect(api.verifyVietQR).not.toHaveBeenCalled();

    api.decodeQrImage.mockResolvedValueOnce(null);
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ảnh này không chứa mã QR đọc được");
    expect(api.verifyVietQR).not.toHaveBeenCalled();
  });

  it("đổi chế độ khi đang chờ thì bỏ kết quả trả về muộn", async () => {
    h.search.current = new URLSearchParams("type=phone");
    const late = deferred<ReturnType<typeof resp>>();
    api.verifyEntity.mockReturnValue(late.promise);
    const user = userEvent.setup();
    const { rerender } = render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0987654321");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(screen.getByRole("button", { name: "Đang kiểm tra…" })).toBeDisabled();

    h.search.current = new URLSearchParams("type=bank");
    rerender(<VerifyPage />);
    await act(async () => late.resolve(resp({ risk_level: "CRITICAL", credit_score: 5 })));
    expect(screen.queryByTestId("result-score")).toBeNull();
    expect(screen.getByRole("button", { name: "Kiểm tra" })).toBeEnabled();
  });

  it("bấm chế độ khác thì cập nhật ?type trên địa chỉ", async () => {
    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.click(screen.getByRole("radio", { name: "STK" }));
    expect(replace).toHaveBeenCalledWith("/verify?type=bank", { scroll: false });
    screen.getByRole("radio", { name: "Nội dung" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(replace).toHaveBeenLastCalledWith("/verify?type=qr", { scroll: false });
  });

  it("mở chi tiết thấy điểm trừ theo nguồn và đồ thị", async () => {
    h.search.current = new URLSearchParams("type=phone");
    api.verifyEntity.mockResolvedValue(resp({ risk_level: "HIGH_RISK", credit_score: 40, what_if_scenarios: ["Bị yêu cầu chuyển thêm phí"] }));
    api.fetchEntityGraph.mockResolvedValue({ nodes: [{ id: "a" }, { id: "b" }], edges: [] });
    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0987654321");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await user.click(await screen.findByRole("button", { name: "Xem chi tiết" }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("Liên kết đồ thị").closest("li")).toHaveTextContent("40");
    expect(within(sheet).getByText("Bị yêu cầu chuyển thêm phí")).toBeInTheDocument();
    expect(await within(sheet).findByTestId("graph")).toHaveTextContent("2 nút");
  });

  it("lịch sử: hiện các lượt, lỗi thì cho thử lại", async () => {
    api.fetchHistory.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([
      { id: "1", entity_type: "bank_account", entity_value: "1029384756", credit_score: 12, risk_level: "CRITICAL", created_at: "2026-12-12T03:05:00Z" },
      { id: "2", entity_type: "phone_number", entity_value: "0911222333", credit_score: 90, risk_level: "SAFE" },
      null,
    ]);
    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.click(await screen.findByRole("button", { name: "Thử lại" }));
    const list = await screen.findByRole("list");
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("STK");
    expect(rows[0]).toHaveTextContent("Nguy hiểm");
    expect(rows[1]).toHaveTextContent("SĐT");
  });

  it("kết quả nguy hiểm khi đã đăng nhập thì tự báo cả nhà theo số của mình", async () => {
    h.search.current = new URLSearchParams("type=phone");
    api.verifyEntity.mockResolvedValue(resp({ credit_score: 9, risk_level: "CRITICAL", trigger_sos: true }));
    api.sos.trigger.mockResolvedValue({ deliveries: [{ guardian_phone: "0987000111", delivery_status: "SENT" }] });
    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0909 111 222");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await screen.findByText("Kết quả nguy hiểm nên SmartGuard đã báo cho 1 người thân trong gia đình.")).toBeInTheDocument();
    expect(api.sos.trigger).toHaveBeenCalledWith({ user_id: "0912345678", suspicious_entity: "0909111222", credit_score: 9, incident_type: "HIGH_RISK_CALL" });
  });

  it("không báo gia đình khi kết quả không cần SOS hoặc khi là khách", async () => {
    h.search.current = new URLSearchParams("type=phone");
    api.verifyEntity.mockResolvedValue(resp({ credit_score: 40, risk_level: "HIGH_RISK", trigger_sos: false }));
    const user = userEvent.setup();
    const { unmount } = render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0909111222");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await screen.findByTestId("result-score");
    unmount();
    clearSession();
    api.verifyEntity.mockResolvedValue(resp({ credit_score: 9, risk_level: "CRITICAL", trigger_sos: true }));
    render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0909111222");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await screen.findByTestId("result-score");
    expect(api.sos.trigger).not.toHaveBeenCalled();
  });

  it("tài khoản không có số điện thoại hợp lệ thì không báo", async () => {
    clearSession();
    saveSession({ token: "t", user: { user_id: "u-9", full_name: "G", phone: "google:abc", role: "user" }, expiresAt: Date.now() + 60_000 });
    h.search.current = new URLSearchParams("type=phone");
    api.verifyEntity.mockResolvedValue(resp({ credit_score: 9, risk_level: "CRITICAL", trigger_sos: true }));
    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0909111222");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await screen.findByTestId("result-score");
    expect(api.sos.trigger).not.toHaveBeenCalled();
  });

  it("đổi chế độ trước khi báo xong thì không hiện ghi chú cũ", async () => {
    h.search.current = new URLSearchParams("type=phone");
    api.verifyEntity.mockResolvedValue(resp({ credit_score: 9, risk_level: "CRITICAL", trigger_sos: true }));
    const later = deferred<{ deliveries: unknown[] }>();
    api.sos.trigger.mockReturnValue(later.promise);
    const user = userEvent.setup();
    const { rerender } = render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0909111222");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await waitFor(() => expect(api.sos.trigger).toHaveBeenCalled());
    h.search.current = new URLSearchParams("type=bank");
    rerender(<VerifyPage />);
    await act(async () => later.resolve({ deliveries: [{ guardian_phone: "0987000111" }] }));
    expect(screen.queryByText(/SmartGuard đã báo cho/)).toBeNull();
  });

  it("khách chưa đăng nhập: lịch sử lưu trên máy, đăng nhập thì chuyển sang lịch sử của tài khoản", async () => {
    clearSession();
    h.search.current = new URLSearchParams("type=phone");
    api.verifyEntity.mockResolvedValue(resp({ credit_score: 12, risk_level: "CRITICAL" }));
    const user = userEvent.setup();
    render(<VerifyPage />);
    const box = screen.getByRole("region", { name: "Lịch sử kiểm tra" });
    expect(within(box).getByText("Chưa có lượt kiểm tra nào.")).toBeInTheDocument();
    expect(within(box).getByText(/chỉ lưu trên trình duyệt này/)).toBeInTheDocument();
    expect(within(box).getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/login?next=/verify%23history");
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0987 654 321");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await within(box).findByText("0987 654 321")).toBeInTheDocument();
    expect(within(box).getByText(/12\/100/)).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(LOCAL_HISTORY_KEY) ?? "[]");
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ entity_type: "phone_number", entity_value: "0987654321", credit_score: 12, risk_level: "CRITICAL" });
    expect(api.fetchHistory).not.toHaveBeenCalled();

    act(() => signIn());
    await waitFor(() => expect(api.fetchHistory).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(box).getByText("Chưa có lượt kiểm tra nào.")).toBeInTheDocument());
    expect(within(box).queryByText("0987 654 321")).toBeNull();
    expect(within(box).queryByText(/chỉ lưu trên trình duyệt này/)).toBeNull();

    await user.clear(screen.getByLabelText(/Số điện thoại cần kiểm tra/));
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0911 222 333");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await waitFor(() => expect(api.fetchHistory).toHaveBeenCalledTimes(2));
    expect(JSON.parse(localStorage.getItem(LOCAL_HISTORY_KEY) ?? "[]")).toHaveLength(1);

    act(() => clearSession());
    expect(within(box).getByText("0987 654 321")).toBeInTheDocument();
  });

  it("đổi tài khoản thì không hiện lịch sử của người trước trong lúc tải", async () => {
    const later = deferred<unknown[]>();
    api.fetchHistory
      .mockResolvedValueOnce([{ id: "1", entity_type: "phone_number", entity_value: "0911222333", credit_score: 90, risk_level: "SAFE" }])
      .mockReturnValueOnce(later.promise);
    render(<VerifyPage />);
    expect(await screen.findByText("0911 222 333")).toBeInTheDocument();
    act(() => saveSession({ token: "t2", user: { user_id: "u-2", full_name: "B", phone: "0987000111", role: "user" }, expiresAt: Date.now() + 60_000 }));
    await waitFor(() => expect(api.fetchHistory).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("0911 222 333")).toBeNull();
    expect(screen.getByText("Đang tải…")).toBeInTheDocument();
    await act(async () => later.resolve([]));
    expect(await screen.findByText("Chưa có lượt kiểm tra nào.")).toBeInTheDocument();
  });

  const comeBack = () => act(async () => void window.dispatchEvent(new Event("focus")));
  const past = (value: string) => ({ ...resp({ entity_value: value }), id: value, created_at: "2026-12-26T01:00:00Z" });

  it("đang mở mà điện thoại vừa kiểm tra thì quay lại là thấy lượt mới", async () => {
    api.fetchHistory.mockResolvedValue([past("0911222333")]);
    render(<VerifyPage />);
    expect(await screen.findByText("0911 222 333")).toBeInTheDocument();
    api.fetchHistory.mockResolvedValue([past("0922333444"), past("0911222333")]);
    await comeBack();
    expect(screen.getByText("0922 333 444")).toBeInTheDocument();
    api.fetchHistory.mockRejectedValue(new Error("Network Error"));
    await new Promise((r) => setTimeout(r, 1_050));
    await comeBack();
    expect(api.fetchHistory).toHaveBeenCalledTimes(3);
    expect(screen.getByText("0922 333 444")).toBeInTheDocument();
  });

  it("lịch sử cũ về muộn không đè lịch sử mới", async () => {
    const late = deferred<unknown[]>();
    api.fetchHistory.mockReturnValueOnce(late.promise);
    render(<VerifyPage />);
    api.fetchHistory.mockResolvedValue([past("0922333444")]);
    await comeBack();
    await act(async () => late.resolve([]));
    expect(screen.getByText("0922 333 444")).toBeInTheDocument();
  });

  it("đến từ #history thì cuộn tới khung lịch sử sau khi tải", async () => {
    const targets: Element[] = [];
    const spy = vi.fn(function (this: Element) {
      targets.push(this);
    });
    Element.prototype.scrollIntoView = spy;
    window.history.replaceState(null, "", "/verify#history");
    render(<VerifyPage />);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(targets[0]).toBe(document.getElementById("history"));
    window.history.replaceState(null, "", "/verify");
  });

  it("nút Dán đưa số trong bộ nhớ tạm vào ô, tự định dạng và đặt con trỏ vào ô", async () => {
    h.search.current = new URLSearchParams("type=phone");
    const user = userEvent.setup();
    await navigator.clipboard.writeText("+84 365 862 273");
    render(<VerifyPage />);
    await user.click(await screen.findByRole("button", { name: "Dán từ bộ nhớ tạm" }));
    const field = screen.getByLabelText(/Số điện thoại cần kiểm tra/);
    await waitFor(() => expect(field).toHaveValue("0365 862 273"));
    expect(field).toHaveFocus();
    expect(api.verifyEntity).not.toHaveBeenCalled();
  });

  it("dán nội dung rồi bấm Kiểm tra: hai lần chạm là gửi được", async () => {
    const user = userEvent.setup();
    api.verifyPost.mockResolvedValue({ ...resp(), entity_type: "text" });
    await navigator.clipboard.writeText("Chuyển cọc giữ phòng gấp trong 30 phút vào STK 1903812940");
    render(<VerifyPage />);
    await user.click(await screen.findByRole("button", { name: "Dán từ bộ nhớ tạm" }));
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("Chuyển cọc giữ phòng gấp trong 30 phút vào STK 1903812940"));
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await waitFor(() => expect(api.verifyPost).toHaveBeenCalled());
    expect(JSON.stringify(api.verifyPost.mock.calls[0])).toContain("Chuyển cọc giữ phòng gấp trong 30 phút");
  });

  it("bộ nhớ tạm trống thì báo rõ và giữ nguyên nội dung đang gõ", async () => {
    h.search.current = new URLSearchParams("type=bank");
    const user = userEvent.setup();
    await navigator.clipboard.writeText("   ");
    render(<VerifyPage />);
    const field = screen.getByRole("textbox");
    await user.type(field, "1903");
    await user.click(await screen.findByRole("button", { name: "Dán từ bộ nhớ tạm" }));
    expect(await screen.findByText(/Bộ nhớ tạm đang trống/)).toBeInTheDocument();
    expect(field).toHaveValue("1903");
  });

  describe("dán một đường dẫn vào ô Nội dung", () => {
    const post = (over: Record<string, unknown> = {}) =>
      resp({ entity_type: "content_text", entity_value: "post_analysis", credit_score: 76.2, risk_level: "CAUTION", ...over });
    const bad = { normalized_url: "https://vietcombank-xacthuc.top/", is_malicious: true, threat_type: "FAKE_BANK", target_brand: "VIETCOMBANK", url_penalty: 95 };
    const check = async (text: string) => {
      const user = userEvent.setup();
      render(<VerifyPage />);
      await user.type(screen.getByRole("textbox"), text);
      await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
      return user;
    };

    it("link giả ngân hàng thì báo Nguy hiểm dù điểm bài đăng chỉ ở mức Thận trọng, và báo gia đình", async () => {
      api.verifyPost.mockResolvedValue(post());
      api.verifyUrl.mockResolvedValue(bad);
      api.sos.trigger.mockResolvedValue({ deliveries: [] });
      await check("vietcombank-xacthuc.top");
      expect(await screen.findByTestId("result-score")).toHaveTextContent(/^5/);
      expect(screen.getByText(/Nguy hiểm · 0–24/)).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("Dừng lại");
      expect(screen.getByRole("heading", { name: "https://vietcombank-xacthuc.top" })).toBeInTheDocument();
      expect(api.verifyUrl).toHaveBeenCalledWith("https://vietcombank-xacthuc.top");
      expect(api.verifyPost).toHaveBeenCalledWith({ content: "https://vietcombank-xacthuc.top", image_hashes: [] });
      await waitFor(() => expect(api.sos.trigger).toHaveBeenCalledTimes(1));
      expect(api.sos.trigger.mock.calls[0][0]).toMatchObject({ suspicious_entity: "https://vietcombank-xacthuc.top/", credit_score: 5 });
    });

    it("tin nhắn thường không gọi kiểm tra đường dẫn và không lộ mã nội bộ của máy chủ", async () => {
      api.verifyPost.mockResolvedValue(post());
      await check("Cho thuê phòng, xem tại https://abc.vn nhé");
      expect(await screen.findByRole("heading", { name: "Nội dung đã dán" })).toBeInTheDocument();
      expect(screen.queryByText(/post_analysis/)).toBeNull();
      expect(api.verifyUrl).not.toHaveBeenCalled();
      expect(api.verifyPost).toHaveBeenCalledWith({ content: "Cho thuê phòng, xem tại https://abc.vn nhé", image_hashes: [] });
      expect(screen.queryByText(/Chưa kiểm tra riêng được/)).toBeNull();
    });

    it("kiểm tra đường dẫn lỗi thì vẫn hiện kết quả nội dung và nói rõ là chưa đủ", async () => {
      api.verifyPost.mockResolvedValue(post());
      api.verifyUrl.mockRejectedValue({ response: { status: 503 } });
      await check("https://vietcombank-xacthuc.top");
      expect(await screen.findByText(/Thận trọng · 50–79/)).toBeInTheDocument();
      expect(screen.getByText(/Chưa kiểm tra riêng được đường dẫn này/)).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "https://vietcombank-xacthuc.top" })).toBeInTheDocument();
    });

    it("phần nội dung lỗi thì nói rõ kết quả có thể chưa đủ, trang chính thức vẫn An toàn", async () => {
      api.verifyPost.mockRejectedValue({ response: { status: 503 } });
      api.verifyUrl.mockResolvedValue({ normalized_url: "https://viettel.vn/", is_malicious: false, is_whitelisted: true, threat_type: null, target_brand: null, url_penalty: 0 });
      await check("https://viettel.vn");
      expect(await screen.findByText(/kết quả có thể chưa đủ/)).toBeInTheDocument();
      expect(screen.getAllByText(/An toàn/).length).toBeGreaterThan(0);
      expect(screen.queryByText(/Chưa có dữ liệu/)).toBeNull();
    });

    it("link đã Nguy hiểm thì không thêm ghi chú chưa đủ", async () => {
      api.verifyPost.mockRejectedValue({ response: { status: 503 } });
      api.verifyUrl.mockResolvedValue(bad);
      api.sos.trigger.mockResolvedValue({ deliveries: [] });
      await check("https://vietcombank-xacthuc.top");
      expect(await screen.findByText(/Nguy hiểm · 0–24/)).toBeInTheDocument();
      expect(screen.queryByText(/kết quả có thể chưa đủ/)).toBeNull();
    });

    it("kiểm tra nội dung lỗi thì vẫn hiện kết quả của đường dẫn; cả hai lỗi thì báo lỗi", async () => {
      api.verifyPost.mockRejectedValue({ code: "ERR_NETWORK", message: "Network Error" });
      api.verifyUrl.mockResolvedValueOnce(bad);
      api.sos.trigger.mockResolvedValue({ deliveries: [] });
      const user = await check("https://vietcombank-xacthuc.top");
      expect(await screen.findByText(/Nguy hiểm · 0–24/)).toBeInTheDocument();
      api.verifyUrl.mockRejectedValueOnce({ code: "ERR_NETWORK", message: "Network Error" });
      await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
      expect(await screen.findByText(/Không kết nối được/)).toBeInTheDocument();
      expect(screen.queryByTestId("result-score")).toBeNull();
    });
  });
});
