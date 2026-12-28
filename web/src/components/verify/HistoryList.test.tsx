import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import HistoryList, { HISTORY_SHOWN } from "./HistoryList";

const row = (i: number, over: Record<string, unknown> = {}) => ({
  id: `r${i}`,
  entity_type: "text",
  entity_value: `Bài đăng số ${i}`,
  credit_score: 70,
  risk_level: "CAUTION",
  created_at: "2026-12-25T09:30:00Z",
  ...over,
});

const ready = (items: unknown[]) => ({ state: "ready" as const, items });
const rowsOf = () => within(screen.getByRole("list")).getAllByRole("listitem");

describe("HistoryList", () => {
  it("không tìm thì chỉ hiện các lượt gần nhất", () => {
    render(<HistoryList history={ready(Array.from({ length: 25 }, (_, i) => row(i)))} onRetry={() => {}} />);
    expect(rowsOf()).toHaveLength(HISTORY_SHOWN);
    expect(HISTORY_SHOWN).toBe(10);
  });

  it("tìm trên toàn bộ lịch sử đã tải, kể cả lượt cũ không hiện sẵn", async () => {
    const user = userEvent.setup();
    const items = Array.from({ length: 25 }, (_, i) => row(i));
    items.push(row(99, { entity_type: "phone_number", entity_value: "0365862273", credit_score: 18, risk_level: "CRITICAL" }));
    render(<HistoryList history={ready(items)} onRetry={() => {}} />);
    expect(screen.queryByText("0365 862 273")).toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "Tìm trong lịch sử kiểm tra" }), "0365 862");
    expect(rowsOf()).toHaveLength(1);
    expect(screen.getByText("0365 862 273")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Tìm thấy 1 lượt khớp “0365 862”");
  });

  it("lượt quét QR và lượt kiểm tra link từ app hiện đúng loại", () => {
    const items = [
      row(1, { entity_type: "vietqr", entity_value: "1903812940" }),
      row(2, { entity_type: "domain", entity_value: "https://vietcombank-xacthuc.top/" }),
    ];
    render(<HistoryList history={ready(items)} onRetry={() => {}} />);
    expect(rowsOf()[0]).toHaveTextContent("QR");
    expect(rowsOf()[1]).toHaveTextContent("Link");
    expect(rowsOf()[1]).not.toHaveTextContent("domain");
  });

  it("tìm theo mức rủi ro và theo loại, gõ không dấu", async () => {
    const user = userEvent.setup();
    const items = [
      row(1, { entity_type: "bank_account", entity_value: "1903812940", credit_score: 12, risk_level: "CRITICAL" }),
      row(2),
      row(3, { entity_type: "phone_number", entity_value: "0911222333", credit_score: 40, risk_level: "HIGH_RISK" }),
    ];
    render(<HistoryList history={ready(items)} onRetry={() => {}} />);
    const box = screen.getByRole("searchbox");
    await user.type(box, "nguy co cao");
    expect(rowsOf()).toHaveLength(1);
    expect(rowsOf()[0]).toHaveTextContent("0911 222 333");
    await user.clear(box);
    await user.type(box, "stk");
    expect(rowsOf()).toHaveLength(1);
    expect(rowsOf()[0]).toHaveTextContent("1903812940");
  });

  it("lượt chưa có dữ liệu ghi nhận tìm được bằng chữ “chưa rõ”, không bị coi là An toàn", async () => {
    const user = userEvent.setup();
    const items = [row(1, { entity_type: "phone_number", entity_value: "0909000111", credit_score: 100, risk_level: "SAFE" }), row(2)];
    render(<HistoryList history={ready(items)} onRetry={() => {}} />);
    await user.type(screen.getByRole("searchbox"), "chua ro");
    expect(rowsOf()).toHaveLength(1);
    expect(rowsOf()[0]).toHaveTextContent("Chưa rõ");
    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "an toan");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("không có kết quả thì nói rõ; nút xoá và phím Esc đưa danh sách về như cũ", async () => {
    const user = userEvent.setup();
    render(<HistoryList history={ready([row(1), row(2)])} onRetry={() => {}} />);
    const box = screen.getByRole("searchbox");
    await user.type(box, "không có đâu");
    expect(screen.getByRole("status")).toHaveTextContent("Không có lượt nào khớp “không có đâu”.");
    expect(screen.queryByRole("list")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Xoá từ khóa tìm kiếm" }));
    expect(box).toHaveValue("");
    expect(rowsOf()).toHaveLength(2);
    await user.type(box, "xyz{Escape}");
    expect(box).toHaveValue("");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("loại “text” của backend hiện là Nội dung, không hiện chữ thô", () => {
    render(<HistoryList history={ready([row(1)])} onRetry={() => {}} />);
    expect(rowsOf()[0]).toHaveTextContent("Nội dung");
    expect(rowsOf()[0]).not.toHaveTextContent(/\btext\b/);
  });

  it("chưa có lịch sử hoặc đang tải thì không hiện ô tìm kiếm", () => {
    const { rerender } = render(<HistoryList history={{ state: "loading" }} onRetry={() => {}} />);
    expect(screen.queryByRole("searchbox")).toBeNull();
    rerender(<HistoryList history={ready([])} onRetry={() => {}} />);
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByText("Chưa có lượt kiểm tra nào.")).toBeInTheDocument();
  });

  it("lỗi tải thì cho thử lại", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<HistoryList history={{ state: "error" }} onRetry={onRetry} />);
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
