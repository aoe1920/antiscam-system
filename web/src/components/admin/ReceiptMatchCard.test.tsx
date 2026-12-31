import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ receiptCheck: vi.fn(), runReceiptCheck: vi.fn() }));
vi.mock("@/lib/api", () => ({
  smartGuardApi: {
    admin: {
      receiptCheck: h.receiptCheck,
      runReceiptCheck: h.runReceiptCheck,
    },
  },
}));

import ReceiptMatchCard, { ADVISORY_TEXT } from "./ReceiptMatchCard";

const EVIDENCE = "https://storage.smartguard.vn/evidence/r1.jpg";

describe("ReceiptMatchCard", () => {
  afterEach(() => {
    h.receiptCheck.mockReset();
    h.runReceiptCheck.mockReset();
  });

  it("hiện kết quả khớp đã lưu mà không tự gọi đọc lại", async () => {
    h.receiptCheck.mockResolvedValue({
      checked: true,
      saved: true,
      result: "match",
      reported_account: "190000000041",
      receipt_account: "1900****0041",
      partial: true,
      checked_at: "2026-12-31T01:00:00Z",
    });

    render(<ReceiptMatchCard reportId="rep_1" evidenceUrl={EVIDENCE} />);

    expect(await screen.findByText("Khớp")).toBeInTheDocument();
    expect(screen.getByText("190000000041")).toBeInTheDocument();
    expect(screen.getByText("1900****0041")).toBeInTheDocument();
    expect(screen.getByText(/che bớt một phần số/)).toBeInTheDocument();
    expect(screen.getByText(ADVISORY_TEXT)).toBeInTheDocument();
    expect(h.receiptCheck).toHaveBeenCalledWith("rep_1");
    expect(h.runReceiptCheck).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Đọc lại biên lai" })).toBeInTheDocument();
  });

  it("không khớp thì hiện rõ cả hai số tài khoản", async () => {
    h.receiptCheck.mockResolvedValue({
      checked: true,
      saved: true,
      result: "mismatch",
      reported_account: "190000000041",
      receipt_account: "190000000099",
      partial: false,
      checked_at: "2026-12-31T01:00:00Z",
    });

    render(<ReceiptMatchCard reportId="rep_2" evidenceUrl={EVIDENCE} />);

    expect(await screen.findByText("Không khớp")).toBeInTheDocument();
    expect(screen.getByText("190000000041")).toBeInTheDocument();
    expect(screen.getByText("190000000099")).toBeInTheDocument();
    expect(screen.getByText(ADVISORY_TEXT)).toBeInTheDocument();
  });

  it("chưa có kết quả thì bấm mới gọi đọc; chưa đọc được không báo là không khớp", async () => {
    const user = userEvent.setup();
    h.receiptCheck.mockResolvedValue({ checked: false, saved: false, result: null, reported_account: "190000000041", receipt_account: null, partial: false, checked_at: null });
    h.runReceiptCheck.mockResolvedValue({ checked: true, saved: false, result: "unreadable", reported_account: "190000000041", receipt_account: null, partial: false, checked_at: null });

    render(<ReceiptMatchCard reportId="rep_3" evidenceUrl={EVIDENCE} />);

    await user.click(await screen.findByRole("button", { name: "Đọc biên lai" }));
    expect(h.runReceiptCheck).toHaveBeenCalledWith("rep_3", false);
    expect(await screen.findByText("Chưa đọc được")).toBeInTheDocument();
    expect(screen.queryByText("Không khớp")).toBeNull();
    expect(screen.getByText(/đang bận nên chưa lưu/)).toBeInTheDocument();
  });

  it("bấm đọc lại gửi cờ again=true", async () => {
    const user = userEvent.setup();
    h.receiptCheck.mockResolvedValue({
      checked: true,
      saved: true,
      result: "unreadable",
      reported_account: "190000000041",
      receipt_account: null,
      partial: false,
      checked_at: "2026-12-31T01:00:00Z",
    });
    h.runReceiptCheck.mockResolvedValue({
      checked: true,
      saved: true,
      result: "match",
      reported_account: "190000000041",
      receipt_account: "190000000041",
      partial: false,
      checked_at: "2026-12-31T01:05:00Z",
    });

    render(<ReceiptMatchCard reportId="rep_4" evidenceUrl={EVIDENCE} />);

    expect(await screen.findByText("Chưa đọc được")).toBeInTheDocument();
    expect(screen.getByText(/không phải kết luận hai số khác nhau/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Đọc lại biên lai" }));
    expect(h.runReceiptCheck).toHaveBeenCalledWith("rep_4", true);
    expect(await screen.findByText("Khớp")).toBeInTheDocument();
  });

  it("máy chủ báo thiếu cột dữ liệu thì hiện thông báo rõ ràng", async () => {
    h.receiptCheck.mockRejectedValue({
      isAxiosError: true,
      response: { status: 503, data: { detail: { code: "DATABASE_UPDATE_REQUIRED", message: "Cơ sở dữ liệu chưa được cập nhật." } } },
    });

    render(<ReceiptMatchCard reportId="rep_5" evidenceUrl={EVIDENCE} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Cơ sở dữ liệu chưa được cập nhật.");
    expect(screen.getByText(ADVISORY_TEXT)).toBeInTheDocument();
  });
});
