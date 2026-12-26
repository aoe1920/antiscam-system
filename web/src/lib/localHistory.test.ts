import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCAL_HISTORY_KEY, LOCAL_HISTORY_MAX, addLocalHistory, clearLocalHistory, entryFromResult, readLocalHistory } from "./localHistory";
import type { ResultView } from "./verifyResult";
import { RISK } from "./risk";

const view = (over: Partial<ResultView> = {}): ResultView => ({
  risk: RISK.CRITICAL,
  score: 12,
  isWhitelisted: false,
  subject: "",
  message: "",
  tactics: [],
  penalties: null,
  whatIf: [],
  entities: [],
  phoneMeta: null,
  qr: null,
  graphKey: null,
  sos: false,
  reportHref: null,
  ...over,
});

const base = { entity_type: "phone_number", entity_value: "0987654321", credit_score: 12, risk_level: "CRITICAL", is_whitelisted: false };

describe("lịch sử trên máy của khách", () => {
  afterEach(() => {
    localStorage.removeItem(LOCAL_HISTORY_KEY);
    vi.restoreAllMocks();
  });

  it("chưa có gì hoặc dữ liệu hỏng thì trả danh sách rỗng", () => {
    expect(readLocalHistory()).toEqual([]);
    localStorage.setItem(LOCAL_HISTORY_KEY, "{hỏng");
    expect(readLocalHistory()).toEqual([]);
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify({ a: 1 }));
    expect(readLocalHistory()).toEqual([]);
  });

  it("bỏ qua bản ghi sai kiểu, giữ bản ghi đúng", () => {
    const good = { ...base, id: "a", created_at: "2026-12-26T01:00:00.000Z" };
    localStorage.setItem(
      LOCAL_HISTORY_KEY,
      JSON.stringify([
        good,
        { ...good, id: 1 },
        { ...good, credit_score: "12" },
        { ...good, credit_score: null, id: "b" },
        { ...good, entity_value: undefined },
        { ...good, risk_level: 3 },
        { ...good, created_at: null },
        { ...good, entity_type: null },
        null,
      ]),
    );
    expect(readLocalHistory().map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("thêm lượt mới lên đầu, có id và thời điểm", () => {
    addLocalHistory(base, new Date("2026-12-26T01:00:00.000Z"));
    const list = addLocalHistory({ ...base, entity_value: "0911222333" }, new Date("2026-12-26T02:00:00.000Z"));
    expect(list.map((e) => e.entity_value)).toEqual(["0911222333", "0987654321"]);
    expect(list[0].created_at).toBe("2026-12-26T02:00:00.000Z");
    expect(list[0].id).toMatch(/^local-\d+-/);
    expect(list[0].id).not.toBe(list[1].id);
    expect(readLocalHistory()).toEqual(list);
  });

  it(`chỉ giữ ${LOCAL_HISTORY_MAX} lượt gần nhất`, () => {
    let list = readLocalHistory();
    for (let i = 0; i < LOCAL_HISTORY_MAX + 3; i++) list = addLocalHistory({ ...base, entity_value: String(i) }, new Date(1_000 + i));
    expect(list).toHaveLength(LOCAL_HISTORY_MAX);
    expect(list[0].entity_value).toBe(String(LOCAL_HISTORY_MAX + 2));
    expect(readLocalHistory()).toHaveLength(LOCAL_HISTORY_MAX);
  });

  it("bộ nhớ đầy thì không vỡ trang, giữ danh sách cũ", () => {
    addLocalHistory(base, new Date(1));
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(addLocalHistory({ ...base, entity_value: "x" })).toHaveLength(1);
  });

  it("xoá lịch sử trên máy", () => {
    addLocalHistory(base);
    clearLocalHistory();
    expect(localStorage.getItem(LOCAL_HISTORY_KEY)).toBeNull();
  });

  it("chuyển kết quả kiểm tra thành bản ghi theo từng chế độ", () => {
    expect(entryFromResult("phone", "0987 654.321", view())).toEqual(base);
    expect(entryFromResult("bank", "1029 3847-56", view({ score: 80, risk: RISK.SAFE, isWhitelisted: true }))).toEqual({
      entity_type: "bank_account",
      entity_value: "1029384756",
      credit_score: 80,
      risk_level: "SAFE",
      is_whitelisted: true,
    });
    expect(entryFromResult("post", "  Chuyển   cọc\n giữ phòng ", view({ score: null })).entity_value).toBe("Chuyển cọc giữ phòng");
    expect(entryFromResult("post", "x", view({ score: null })).credit_score).toBeNull();
    const qr = view({ qr: { bankName: "MB", account: "1029384756", amount: null, purpose: null } });
    expect(entryFromResult("qr", "000201...", qr)).toMatchObject({ entity_type: "qr_code", entity_value: "1029384756" });
    expect(entryFromResult("qr", "000201abc", view()).entity_value).toBe("000201abc");
  });

  it("nội dung dài thì cắt gọn", () => {
    const long = "a".repeat(400);
    const v = entryFromResult("post", long, view()).entity_value;
    expect(v).toHaveLength(160);
    expect(v.endsWith("…")).toBe(true);
    expect(entryFromResult("post", "b".repeat(160), view()).entity_value).toBe("b".repeat(160));
  });
});
