import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ verifyReceipt: vi.fn() }));
vi.mock("@/lib/api", () => ({ smartGuardApi: { verifyReceipt: h.verifyReceipt } }));

import ReceiptCheck, { FETCH_FAILED } from "./ReceiptCheck";

const URL_OK = "https://x.supabase.co/storage/v1/object/public/evidence/a.png";
const forged = {
  verdict: "HIGH_RISK_FORGERY_OR_SCAM",
  anomaly_score: 83,
  is_duplicate_scam_image: false,
  embedded_qr: { is_valid_vietqr: true, bank_name: "Vietcombank", account_number: "1903812940", amount: "1500000" },
  ocr_text: "Chuyển tiền thành công 1.500.000 VND tới 1903812940",
  extracted_account: "1903812940",
  anomalies: ["Phát hiện dấu vết phần mềm chỉnh sửa: Adobe Photoshop", "Mâu thuẫn nội dung chứng từ: giờ giao dịch sai định dạng"],
  balance_check_warning: "Luôn kiểm tra biến động số dư trong app ngân hàng.",
  account_verification: { risk_level: "HIGH_RISK", credit_score: 40, is_whitelisted: false },
};

const fetchMock = vi.fn();

describe("ReceiptCheck", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    h.verifyReceipt.mockReset();
  });

  it("tải ảnh đính kèm, gửi đi phân tích và hiện đủ dấu hiệu", async () => {
    const user = userEvent.setup();
    const blob = new Blob(["png"], { type: "image/png" });
    fetchMock.mockResolvedValue({ ok: true, blob: async () => blob });
    h.verifyReceipt.mockResolvedValue(forged);
    render(<ReceiptCheck evidenceUrl={URL_OK} />);
    await user.click(screen.getByRole("button", { name: "Phân tích ảnh đính kèm" }));

    expect(await screen.findByText("Nguy cơ giả mạo cao")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(URL_OK);
    expect(h.verifyReceipt).toHaveBeenCalledWith(blob, undefined);
    const list = screen.getByRole("list", { name: "Dấu hiệu bất thường" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText(/Điểm bất thường/)).toHaveTextContent("Điểm bất thường 83/100");
    expect(screen.getByText("1903812940")).toBeInTheDocument();
    expect(screen.getByText(/Nguy cơ cao/)).toBeInTheDocument();
    expect(screen.getByText(/VietQR hợp lệ · Vietcombank · 1.500.000 đ/)).toBeInTheDocument();
    expect(screen.getByText("Chữ đọc được trên biên lai")).toBeInTheDocument();
    expect(screen.getByText(/biến động số dư/)).toBeInTheDocument();
  });

  it("biên lai sạch thì nói rõ là không thấy dấu hiệu, không hiện danh sách rỗng", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue({ ok: true, blob: async () => new Blob(["x"]) });
    h.verifyReceipt.mockResolvedValue({ verdict: "NO_TECHNICAL_ANOMALY_DETECTED", anomaly_score: 0, anomalies: [] });
    render(<ReceiptCheck evidenceUrl={URL_OK} />);
    await user.click(screen.getByRole("button", { name: "Phân tích ảnh đính kèm" }));
    expect(await screen.findByText("Không thấy dấu hiệu chỉnh sửa")).toBeInTheDocument();
    expect(screen.getByText("Không phát hiện dấu hiệu kỹ thuật bất thường.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("không tải được ảnh từ kho thì cho chọn ảnh từ máy và phân tích ảnh đó", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue({ ok: false, status: 404, blob: async () => new Blob(["<html>Not found</html>"], { type: "text/html" }) });
    h.verifyReceipt.mockResolvedValue(forged);
    render(<ReceiptCheck evidenceUrl="https://storage.smartguard.vn/evidence/x.png" />);
    await user.click(screen.getByRole("button", { name: "Phân tích ảnh đính kèm" }));
    expect(await screen.findByRole("status")).toHaveTextContent(FETCH_FAILED);
    expect(h.verifyReceipt).not.toHaveBeenCalled();
    const file = new File(["img"], "bien-lai.jpg", { type: "image/jpeg" });
    await user.upload(screen.getByLabelText("Chọn ảnh biên lai từ máy để phân tích"), file);
    expect(await screen.findByText("Nguy cơ giả mạo cao")).toBeInTheDocument();
    expect(h.verifyReceipt).toHaveBeenCalledWith(file, "bien-lai.jpg");
  });

  it("lỗi mạng khi tải ảnh cũng chuyển sang chọn ảnh từ máy", async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<ReceiptCheck evidenceUrl={URL_OK} />);
    await user.click(screen.getByRole("button", { name: "Phân tích ảnh đính kèm" }));
    expect(await screen.findByRole("status")).toHaveTextContent(FETCH_FAILED);
  });

  it("backend báo lỗi thì hiện câu lỗi và cho thử lại", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue({ ok: true, blob: async () => new Blob(["x"]) });
    h.verifyReceipt
      .mockRejectedValueOnce({ isAxiosError: true, response: { status: 413, data: { detail: { code: "IMAGE_TOO_LARGE", message: "Tệp ảnh vượt quá giới hạn 5MB" } } } })
      .mockResolvedValueOnce(forged);
    render(<ReceiptCheck evidenceUrl={URL_OK} />);
    await user.click(screen.getByRole("button", { name: "Phân tích ảnh đính kèm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("5MB");
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Nguy cơ giả mạo cao")).toBeInTheDocument();
    expect(h.verifyReceipt).toHaveBeenCalledTimes(2);
  });

  it("báo cáo không có ảnh thì chỉ cho chọn ảnh từ máy", () => {
    render(<ReceiptCheck evidenceUrl={null} />);
    expect(screen.queryByRole("button", { name: "Phân tích ảnh đính kèm" })).toBeNull();
    expect(screen.getByLabelText("Chọn ảnh biên lai từ máy để phân tích")).toBeInTheDocument();
  });

  it("đang phân tích thì khoá nút và đánh dấu đang bận", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue({ ok: true, blob: async () => new Blob(["x"]) });
    h.verifyReceipt.mockReturnValue(new Promise(() => {}));
    render(<ReceiptCheck evidenceUrl={URL_OK} />);
    await user.click(screen.getByRole("button", { name: "Phân tích ảnh đính kèm" }));
    expect(await screen.findByRole("button", { name: "Đang phân tích…" })).toBeDisabled();
    expect(screen.getByRole("region", { name: "Phân tích biên lai" })).toHaveAttribute("aria-busy", "true");
  });
});
