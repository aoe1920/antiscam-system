import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  api: {
    fetchScoringConfig: vi.fn(),
    fetchHistory: vi.fn(),
    verifyEntity: vi.fn(),
    verifyPost: vi.fn(),
    verifyUrl: vi.fn(),
    verifyVietQR: vi.fn(),
    decodeQrImage: vi.fn(),
    verifyImage: vi.fn(),
    verifyImagePhash: vi.fn(),
    fetchEntityGraph: vi.fn(),
    sos: { trigger: vi.fn() },
  },
  search: { current: new URLSearchParams() },
}));

vi.mock("@/lib/api", async () => ({
  HISTORY_MAX: 100,
  smartGuardApi: h.api,
  currentUserKey: (await vi.importActual<typeof import("@/lib/api")>("@/lib/api")).currentUserKey,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => h.search.current,
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/verify",
}));
vi.mock("next/dynamic", () => ({
  default: () => () => <div data-testid="graph">Đồ thị</div>,
}));

import VerifyPage from "./page";
import { clearSession } from "@/lib/auth";
import { LOCAL_HISTORY_KEY } from "@/lib/localHistory";

const imgBase = (over: Record<string, unknown> = {}) => ({
  entity_type: "content_text",
  entity_value: "post_analysis",
  credit_score: 18,
  risk_level: "CRITICAL",
  trigger_sos: true,
  graph_depth: 1,
  message: "Phát hiện STK đã bị báo cáo trong ảnh.",
  detected_patterns: [],
  detected_tactics: ["DEPOSIT"],
  extracted_entities: { bank_accounts: ["190000000999"] },
  what_if_scenarios: ["Bước 1: Giục chuyển tiền.", "Bước 2: Báo lỗi.", "Bước 3: Chặn liên lạc."],
  penalties: { graph_penalty: 80, psychology_penalty: 40, community_penalty: 60, image_penalty: 0 },
  score_explanation: null,
  graph_path: null,
  graph_note: null,
  is_whitelisted: false,
  ocr_text: "",
  edited_content: null,
  unreadable: false,
  image_match: {
    is_duplicate: false,
    similarity_percent: 0,
    min_hamming_distance: 64,
    matched_report_id: null,
    phash: "0000000000000000",
  },
  qr: null,
  verification: null,
  ...over,
});

describe("Trang Kiểm tra: gửi ảnh không cần chữ (5.1) và QR ba loại (5.2)", () => {
  beforeEach(() => {
    clearSession();
    localStorage.removeItem(LOCAL_HISTORY_KEY);
    h.search.current = new URLSearchParams();
    h.api.fetchHistory.mockResolvedValue([]);
    h.api.fetchEntityGraph.mockResolvedValue({ nodes: [], edges: [] });
    h.api.fetchScoringConfig.mockResolvedValue({
      weights: { graph: 0.4, psychology: 0.25, community: 0.2, image: 0.15 },
      thresholds: { safe: 80, caution: 50, high_risk: 25 },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.values(h.api).forEach((f) => "mockReset" in f && f.mockReset());
    h.api.sos.trigger.mockReset();
  });

  it("5.1-1 & 5.1-4: gửi chỉ ảnh không cần chữ, điền chữ OCR để sửa rồi bấm Kiểm tra lại gửi chữ đã sửa", async () => {
    h.api.verifyImage
      .mockResolvedValueOnce(imgBase({ ocr_text: "Chuyen coc vao STK 190000000111" }))
      .mockResolvedValueOnce(
        imgBase({
          ocr_text: "Chuyen coc vao STK 190000000111",
          edited_content: "Chuyen coc vao STK 190000000999",
          extracted_entities: { bank_accounts: ["190000000999"] },
        }),
      );

    const user = userEvent.setup();
    render(<VerifyPage />);
    const file = new File(["img"], "tin-nhan.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Chọn ảnh trong bài đăng (không bắt buộc)"), file);
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));

    await waitFor(() => expect(h.api.verifyImage).toHaveBeenCalledWith(file, undefined));
    expect(await screen.findByText(/Nguy hiểm · 0–24/)).toBeInTheDocument();
    expect(screen.getByText(/Chữ đọc từ ảnh — sửa nếu chưa đúng rồi bấm Kiểm tra lại/)).toBeInTheDocument();

    const box = screen.getByRole("textbox");
    expect(box).toHaveValue("Chuyen coc vao STK 190000000111");

    await user.clear(box);
    await user.type(box, "Chuyen coc vao STK 190000000999");
    await user.click(screen.getByRole("button", { name: "Kiểm tra lại" }));

    await waitFor(() =>
      expect(h.api.verifyImage).toHaveBeenLastCalledWith(file, "Chuyen coc vao STK 190000000999"),
    );

    await user.click(screen.getByRole("button", { name: "Xem chi tiết" }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("190000000999")).toBeInTheDocument();
  });

  it("5.1-2: ảnh có mã VietQR hiện số tài khoản đọc được từ mã trong chi tiết", async () => {
    h.api.verifyImage.mockResolvedValueOnce(
      imgBase({
        ocr_text: "",
        extracted_entities: { bank_accounts: ["190000000555"] },
        qr: {
          raw_payload: "00020101021238",
          qr_kind: "vietqr",
          group_invite_platform: null,
          group_invite_warning: null,
          reason: null,
        },
        verification: { bank_name: "MBBank", account_number: "190000000555", amount: 500000, purpose: "coc" },
      }),
    );

    const user = userEvent.setup();
    render(<VerifyPage />);
    const file = new File(["qr"], "vietqr.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Chọn ảnh trong bài đăng (không bắt buộc)"), file);
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));

    await user.click(await screen.findByRole("button", { name: "Xem chi tiết" }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("MBBank")).toBeInTheDocument();
    expect(within(sheet).getAllByText("190000000555").length).toBeGreaterThan(0);
  });

  it("5.1-3: ảnh trùng kho lừa đảo hiện khối Ảnh trùng với độ giống, không ghi Chưa có dữ liệu", async () => {
    h.api.verifyImage.mockResolvedValueOnce(
      imgBase({
        credit_score: 85,
        risk_level: "SAFE",
        is_whitelisted: false,
        trigger_sos: false,
        image_match: {
          is_duplicate: true,
          similarity_percent: 96,
          min_hamming_distance: 2,
          matched_report_id: "rep-dup-1",
          phash: "abcdef0123456789",
        },
      }),
    );

    const user = userEvent.setup();
    render(<VerifyPage />);
    const file = new File(["dup"], "bien-lai.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Chọn ảnh trong bài đăng (không bắt buộc)"), file);
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));

    const dup = await screen.findByTestId("duplicate-image-box");
    expect(dup).toHaveTextContent("Ảnh trùng kho lừa đảo");
    expect(dup).toHaveTextContent("96%");
    expect(screen.queryByText(/Chưa có dữ liệu ghi nhận/)).toBeNull();
    expect(screen.queryByText(/^An toàn/)).toBeNull();
  });

  it("5.1-5: ảnh không có chữ, không QR, không trùng thì nói rõ chưa đọc được và không ghi An toàn hay Chưa có dữ liệu", async () => {
    h.api.verifyImage.mockResolvedValueOnce(
      imgBase({
        credit_score: 100,
        risk_level: "SAFE",
        is_whitelisted: false,
        trigger_sos: false,
        unreadable: true,
        message: "Chưa đọc được chữ hay mã QR trong ảnh này.",
      }),
    );

    const user = userEvent.setup();
    render(<VerifyPage />);
    const file = new File(["blank"], "trang.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Chọn ảnh trong bài đăng (không bắt buộc)"), file);
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));

    expect(await screen.findByText(/Chưa đọc được ảnh · Cần tự kiểm tra/)).toBeInTheDocument();
    expect(screen.getByTestId("result-score")).toHaveTextContent("–");
    expect(screen.queryByText(/An toàn/)).toBeNull();
    expect(screen.queryByText(/Chưa có dữ liệu ghi nhận/)).toBeNull();
  });

  it("bấm Bỏ ảnh thì gỡ ảnh và lần kiểm tra sau gọi verifyPost", async () => {
    h.api.verifyImage.mockResolvedValueOnce(imgBase({ ocr_text: "Tin nhắn đã đọc" }));
    h.api.verifyPost.mockResolvedValueOnce({
      entity_type: "content_text",
      entity_value: "post_analysis",
      credit_score: 82,
      risk_level: "SAFE",
      penalties: { graph_penalty: 0, psychology_penalty: 0, community_penalty: 0, image_penalty: 0 },
      detected_patterns: [],
      what_if_scenarios: [],
      trigger_sos: false,
      graph_depth: 0,
      message: "Đã kiểm tra chữ",
    });

    const user = userEvent.setup();
    render(<VerifyPage />);
    const file = new File(["img"], "ocr.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Chọn ảnh trong bài đăng (không bắt buộc)"), file);
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await screen.findByRole("button", { name: "Kiểm tra lại" });

    await user.click(screen.getByRole("button", { name: "Bỏ ảnh" }));
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await waitFor(() => expect(h.api.verifyPost).toHaveBeenCalledWith({ content: "Tin nhắn đã đọc", image_hashes: [] }));
  });

  it("5.2-1 & 5.2-4: chế độ QR định tuyến đúng VietQR, link, text và không tự mở cửa sổ mới", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    h.search.current = new URLSearchParams("type=qr");
    h.api.verifyVietQR.mockResolvedValueOnce({
      bank_name: "MBBank",
      account_number: "190000000123",
      account_verification: { credit_score: 12, risk_level: "CRITICAL", trigger_sos: true },
    });
    h.api.verifyUrl.mockResolvedValueOnce({
      normalized_url: "https://example.top/",
      is_malicious: true,
      threat_type: "PHISHING",
      url_penalty: 90,
    });
    h.api.verifyPost.mockResolvedValueOnce({
      entity_type: "content_text",
      entity_value: "post_analysis",
      credit_score: 60,
      risk_level: "CAUTION",
      penalties: { graph_penalty: 0, psychology_penalty: 30, community_penalty: 0, image_penalty: 0 },
      detected_patterns: [],
      what_if_scenarios: [],
      trigger_sos: false,
      graph_depth: 0,
      message: "Cần thận trọng",
    });

    const user = userEvent.setup();
    render(<VerifyPage />);
    const box = screen.getByRole("textbox");

    await user.type(box, "000201 010212");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await waitFor(() => expect(h.api.verifyVietQR).toHaveBeenCalledWith("000201010212"));

    await user.clear(box);
    await user.type(box, "example.top");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await waitFor(() => expect(h.api.verifyUrl).toHaveBeenCalledWith("https://example.top"));

    await user.clear(box);
    await user.type(box, "chuyển cọc giữ chỗ ngay");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await waitFor(() => expect(h.api.verifyPost).toHaveBeenCalledWith({ content: "chuyển cọc giữ chỗ ngay" }));

    expect(openSpy).not.toHaveBeenCalled();
  });

  it("5.2-2: lời mời nhóm Zalo/Telegram/Messenger gọi verifyUrl và hiện cảnh báo riêng về nhóm lạ", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    h.search.current = new URLSearchParams("type=qr");
    h.api.verifyUrl.mockResolvedValue({
      normalized_url: "https://zalo.me/g/abc123",
      is_malicious: false,
      is_whitelisted: false,
      threat_type: null,
      target_brand: null,
      url_penalty: 0,
    });

    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByRole("textbox"), "zalo.me/g/abc123");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));

    await waitFor(() => expect(h.api.verifyUrl).toHaveBeenCalledWith("https://zalo.me/g/abc123"));
    expect(await screen.findByText(/Cảnh báo nhóm lạ:/)).toBeInTheDocument();
    expect(screen.getByText(/lời mời vào nhóm Zalo/i)).toBeInTheDocument();
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("5.2-2: lời mời nhóm thuộc tên miền chính thức (zalo.me/g/...) không hiện thẻ xanh 100 An toàn", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    h.search.current = new URLSearchParams("type=qr");
    h.api.verifyUrl.mockResolvedValue({
      normalized_url: "https://zalo.me/g/demo_group_123",
      credit_score: 100,
      risk_level: "SAFE",
      is_malicious: false,
      is_whitelisted: true,
      threat_type: null,
      target_brand: null,
      url_penalty: 0,
    });

    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByRole("textbox"), "https://zalo.me/g/demo_group_123");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));

    expect(await screen.findByText(/Cảnh báo nhóm lạ:/)).toBeInTheDocument();
    expect(screen.getByTestId("result-score")).toHaveTextContent("–");
    expect(screen.getByText("Thận trọng với nhóm lạ · Cần xác minh người mời")).toBeInTheDocument();
    expect(screen.queryByText(/Đã xác minh chính thức/)).not.toBeInTheDocument();
    expect(screen.queryByText(/An toàn/)).not.toBeInTheDocument();
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("5.2-3: mã Wi-Fi, danh thiếp và chuỗi quá 2.000 ký tự hiện thẻ giải thích an toàn và không gọi API", async () => {
    h.search.current = new URLSearchParams("type=qr");
    const user = userEvent.setup();
    render(<VerifyPage />);
    const box = screen.getByRole("textbox");

    await user.type(box, "WIFI:T:WPA;S:Coffee;P:12345678;;");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await screen.findByRole("heading", { name: "Chưa hỗ trợ loại mã QR này" })).toBeInTheDocument();
    expect(screen.getByText(/Wi-Fi/)).toBeInTheDocument();

    await user.clear(box);
    await user.type(box, "BEGIN:VCARD FN:Minh END:VCARD");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await screen.findByText(/danh thiếp/i)).toBeInTheDocument();

    await user.clear(box);
    await user.click(box);
    await user.paste("x".repeat(2005));
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    expect(await screen.findByText(/quá dài/i)).toBeInTheDocument();

    expect(h.api.verifyVietQR).not.toHaveBeenCalled();
    expect(h.api.verifyUrl).not.toHaveBeenCalled();
    expect(h.api.verifyPost).not.toHaveBeenCalled();
  });
});
