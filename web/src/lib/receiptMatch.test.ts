import { describe, expect, it } from "vitest";
import { RECEIPT_MATCH_META, toReceiptMatch } from "./receiptMatch";

describe("toReceiptMatch", () => {
  it("đọc đủ kết quả khớp một phần từ máy chủ", () => {
    expect(
      toReceiptMatch({
        checked: true,
        saved: true,
        result: "match",
        reported_account: "190000000041",
        receipt_account: "1900****0041",
        partial: true,
        checked_at: "2026-12-31T01:00:00Z",
      }),
    ).toEqual({
      checked: true,
      saved: true,
      result: "match",
      reportedAccount: "190000000041",
      receiptAccount: "1900****0041",
      partial: true,
      checkedAt: "2026-12-31T01:00:00Z",
    });
  });

  it("nhận diện đủ bốn trạng thái tiếng Việt", () => {
    expect(RECEIPT_MATCH_META.match).toEqual({ label: "Khớp", tone: "ok" });
    expect(RECEIPT_MATCH_META.mismatch).toEqual({ label: "Không khớp", tone: "no" });
    expect(RECEIPT_MATCH_META.unreadable).toEqual({ label: "Chưa đọc được", tone: "wait" });
    expect(RECEIPT_MATCH_META.not_applicable).toEqual({ label: "Không áp dụng", tone: "info" });
  });

  it("bỏ qua kết quả lạ hoặc dữ liệu hỏng", () => {
    expect(toReceiptMatch({ checked: false, result: "unknown", receipt_account: "  " })).toEqual({
      checked: false,
      saved: false,
      result: null,
      reportedAccount: null,
      receiptAccount: null,
      partial: false,
      checkedAt: null,
    });
    expect(toReceiptMatch(null)).toEqual({
      checked: false,
      saved: false,
      result: null,
      reportedAccount: null,
      receiptAccount: null,
      partial: false,
      checkedAt: null,
    });
  });
});
