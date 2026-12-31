import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HistoryList from "./HistoryList";
import { HISTORY_PAGE, type HistoryPage } from "@/lib/historyApi";
import { SEARCH_DELAY_MS } from "@/hooks/useHistorySearch";

const row = (i: number, value = `Bài đăng số ${i}`) => ({
  id: `r${i}`,
  entity_type: "text",
  entity_value: value,
  credit_score: 70,
  risk_level: "CAUTION",
  created_at: new Date(Date.UTC(2026, 11, 1) + i * 60_000).toISOString(),
});
const range = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, k) => row(from - k));
const values = () => within(screen.getByRole("list")).getAllByRole("listitem").map((li) => li.querySelector(".vf-val")!.textContent);
const type = (text: string) => fireEvent.change(screen.getByRole("searchbox"), { target: { value: text } });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const moreButton = () => screen.queryByRole("button", { name: "Xem thêm lượt cũ hơn" });

const onSearch = vi.fn<[string, string | null], Promise<HistoryPage>>();
const show = (items: unknown[] = range(3, 1)) => render(<HistoryList history={{ state: "ready", items }} onRetry={() => {}} onSearch={onSearch} />);

describe("tìm trong toàn bộ lịch sử trên máy chủ", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    onSearch.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("tìm được lượt cũ không có trong phần đã tải", async () => {
    onSearch.mockResolvedValue({ items: [row(-500, "Tuyển cộng tác viên chốt đơn")], next: null });
    show();
    type("chot don");
    expect(screen.getByRole("status")).toHaveTextContent("Đang tìm “chot don”…");
    await wait(SEARCH_DELAY_MS);
    expect(onSearch.mock.calls).toEqual([["chot don", null]]);
    expect(values()).toEqual(["Tuyển cộng tác viên chốt đơn"]);
    expect(screen.getByRole("status")).toHaveTextContent("Tìm thấy 1 lượt khớp “chot don”");
  });

  it("gõ liên tục chỉ hỏi máy chủ một lần, câu trả lời đến muộn của từ khóa cũ bị bỏ", async () => {
    const answers: Record<string, (page: HistoryPage) => void> = {};
    onSearch.mockImplementation((query) => new Promise((done) => (answers[query] = done)));
    show();
    for (const text of ["c", "co", "coc"]) {
      type(text);
      await wait(SEARCH_DELAY_MS / 3);
    }
    await wait(SEARCH_DELAY_MS);
    expect(onSearch.mock.calls.map(([query]) => query)).toEqual(["coc"]);
    type("viện phí");
    await wait(SEARCH_DELAY_MS);
    await act(async () => answers["viện phí"]({ items: [row(-2, "Chuyển viện phí")], next: null }));
    await act(async () => answers.coc({ items: [row(-1, "Chuyển cọc")], next: null }));
    expect(values()).toEqual(["Chuyển viện phí"]);
  });

  it("xóa từ khóa thì về danh sách gần nhất, không giữ kết quả tìm", async () => {
    onSearch.mockResolvedValue({ items: [row(-500, "Lượt rất cũ")], next: null });
    show();
    type("cũ");
    await wait(SEARCH_DELAY_MS);
    type("");
    expect(values()).toEqual(["Bài đăng số 3", "Bài đăng số 2", "Bài đăng số 1"]);
  });

  it("lật hết các trang kết quả, không trùng và không sót", async () => {
    const pages: Record<string, HistoryPage> = {
      start: { items: range(9, 7), next: "a" },
      a: { items: range(6, 4), next: "b" },
      b: { items: range(3, 1), next: null },
    };
    onSearch.mockImplementation(async (_, cursor) => pages[cursor ?? "start"]);
    show(range(9, 8));
    type("bài");
    await wait(SEARCH_DELAY_MS);
    expect(screen.getByRole("status")).toHaveTextContent("Đang hiện 3 lượt gần nhất khớp “bài”");
    while (moreButton()) {
      fireEvent.click(moreButton()!);
      await wait(0);
    }
    expect(values()).toEqual(range(9, 1).map((r) => r.entity_value));
    expect(screen.getByRole("status")).toHaveTextContent("Tìm thấy 9 lượt khớp “bài”");
  });

  it("không gõ từ khóa vẫn xem được các lượt cũ hơn phần đã tải", async () => {
    const newest = range(250, 151);
    expect(newest).toHaveLength(HISTORY_PAGE);
    const pages: Record<string, HistoryPage> = {
      start: { items: newest, next: "a" },
      a: { items: range(150, 51), next: "b" },
      b: { items: range(50, 1), next: null },
    };
    onSearch.mockImplementation(async (_, cursor) => pages[cursor ?? "start"]);
    show(newest);
    expect(values()).toHaveLength(10);
    fireEvent.click(moreButton()!);
    expect(values()).toHaveLength(30);
    expect(onSearch).not.toHaveBeenCalled();
    while (moreButton()) {
      fireEvent.click(moreButton()!);
      await wait(0);
    }
    expect(values()).toEqual(range(250, 1).map((r) => r.entity_value));
  });

  it("máy chủ chưa trả lời được thì giữ kết quả đang có và cho thử lại", async () => {
    onSearch.mockRejectedValueOnce(new Error("Network Error")).mockResolvedValueOnce({ items: [row(-5, "Bài đăng rất cũ")], next: null });
    show();
    type("bài");
    await wait(SEARCH_DELAY_MS);
    expect(screen.getByRole("alert")).toHaveTextContent("Chưa xem được các lượt cũ hơn.");
    expect(values()).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await wait(0);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(values()).toHaveLength(4);
  });

  it("đổi tài khoản thì bỏ kết quả của tài khoản trước", async () => {
    onSearch.mockResolvedValue({ items: [row(-5, "Bài đăng của người trước")], next: null });
    const { rerender } = show();
    type("bài");
    await wait(SEARCH_DELAY_MS);
    expect(values()).toContain("Bài đăng của người trước");
    rerender(<HistoryList history={{ state: "ready", items: [row(1)] }} onRetry={() => {}} onSearch={async () => ({ items: [], next: null })} />);
    await wait(SEARCH_DELAY_MS);
    expect(values()).toEqual(["Bài đăng số 1"]);
  });
});
