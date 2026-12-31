import { describe, expect, it } from "vitest";
import { checkScoring, deadlineText, outboxNotice, rowsOf, sortDisputes, sortReports, toForm, toPayload, type DisputeRow, type ReportRow } from "./admin";

const rep = (id: string, status: string, created_at?: string) => ({ report_id: id, status, created_at }) as ReportRow;
const dsp = (id: string, status: string, deadline_at?: string) => ({ dispute_id: id, status, deadline_at }) as DisputeRow;

describe("sắp xếp hàng đợi", () => {
  it("báo cáo chờ duyệt lên trước, mới nhất trước", () => {
    const out = sortReports([
      rep("a", "APPROVED", "2026-12-12T09:00:00Z"),
      rep("b", "PENDING_VERIFICATION", "2026-12-10T09:00:00Z"),
      rep("c", "PENDING_VERIFICATION", "2026-12-11T09:00:00Z"),
      rep("d", "REJECTED", "2026-12-12T10:00:00Z"),
    ]);
    expect(out.map((r) => r.report_id)).toEqual(["c", "b", "d", "a"]);
  });

  it("khiếu nại đang xử lý lên trước, hạn gần nhất lên đầu, hạn hỏng xếp cuối nhóm", () => {
    const out = sortDisputes([
      dsp("x", "ACCEPTED", "2026-12-12T00:00:00Z"),
      dsp("y", "PROCESSING", "2026-12-15T00:00:00Z"),
      dsp("z", "PROCESSING", "hỏng"),
      dsp("w", "PROCESSING", "2026-12-13T00:00:00Z"),
    ]);
    expect(out.map((d) => d.dispute_id)).toEqual(["w", "y", "z", "x"]);
  });

  it("không đổi mảng gốc", () => {
    const rows = [rep("a", "APPROVED"), rep("b", "PENDING_VERIFICATION")];
    sortReports(rows);
    expect(rows[0].report_id).toBe("a");
  });
});

describe("deadlineText", () => {
  const now = new Date("2026-12-12T08:00:00Z");
  it("còn hạn, gấp và quá hạn", () => {
    expect(deadlineText("2026-12-14T11:00:00Z", now)).toEqual({ text: "Còn 2 ngày 3 giờ", overdue: false, urgent: false });
    expect(deadlineText("2026-12-13T08:00:00Z", now)).toEqual({ text: "Còn 1 ngày", overdue: false, urgent: false });
    expect(deadlineText("2026-12-12T13:30:00Z", now)).toEqual({ text: "Còn 5 giờ", overdue: false, urgent: true });
    expect(deadlineText("2026-12-12T08:20:00Z", now)?.text).toBe("Còn dưới 1 giờ");
    expect(deadlineText("2026-12-12T04:00:00Z", now)).toEqual({ text: "Quá hạn 4 giờ", overdue: true, urgent: false });
    expect(deadlineText("2026-12-11T02:00:00Z", now)?.text).toBe("Quá hạn 30 giờ");
    expect(deadlineText(undefined, now)).toBeNull();
  });
});

describe("trọng số", () => {
  const cfg = { w_graph: 0.4, w_payment: 0.25, w_script: 0.2, w_image: 0.15, threshold_safe: 80.0, threshold_caution: 50.0, threshold_high_risk: 25.0 };

  it("đổi qua lại giữa cấu hình backend và phần trăm", () => {
    const f = toForm(cfg);
    expect(f).toMatchObject({ w_graph: "40", w_payment: "25", w_script: "20", w_image: "15", threshold_safe: "80" });
    expect(toPayload(f)).toEqual(cfg);
  });

  it("0,07 làm tròn đúng thành 7%, không thành 7,000000000000001", () => {
    expect(toForm({ ...cfg, w_image: 0.07 }).w_image).toBe("7");
  });

  it("cấu hình hợp lệ thì không lỗi", () => {
    expect(checkScoring(toForm(cfg))).toEqual({ errors: {}, sum: 100 });
  });

  it("tổng khác 100 thì báo, kể cả lệch 1%", () => {
    const r = checkScoring({ ...toForm(cfg), w_image: "14" });
    expect(r.sum).toBe(99);
    expect(r.errors.sum).toMatch(/99%/);
  });

  it("ô sai định dạng thì báo ở ô, không báo tổng", () => {
    for (const bad of ["-5", "4.5", "", "abc", "101"]) {
      const r = checkScoring({ ...toForm(cfg), w_graph: bad });
      expect(r.errors.w_graph).toBeDefined();
      expect(r.errors.sum).toBeUndefined();
    }
  });

  it("ngưỡng phải giảm dần nghiêm ngặt và trong 1–100", () => {
    expect(checkScoring({ ...toForm(cfg), threshold_caution: "80" }).errors.order).toBeDefined();
    expect(checkScoring({ ...toForm(cfg), threshold_high_risk: "60" }).errors.order).toBeDefined();
    expect(checkScoring({ ...toForm(cfg), threshold_high_risk: "0" }).errors.threshold_high_risk).toBeDefined();
    expect(checkScoring({ ...toForm(cfg), threshold_safe: "100" }).errors).toEqual({});
  });
});

describe("rowsOf", () => {
  it("bỏ bản ghi hỏng và dữ liệu không phải mảng", () => {
    expect(rowsOf<ReportRow>([{ report_id: "a" }, null, { report_id: 3 }, "x"], "report_id")).toEqual([{ report_id: "a" }]);
    expect(rowsOf<ReportRow>(null, "report_id")).toEqual([]);
  });
});

describe("kết quả đồng bộ lại đồ thị", () => {
  it.each([
    ["hỏng hết", { retried_count: 3, failed_count: 3 }, "Còn 3 bản ghi chưa đồng bộ được. Thử lại sau ít phút.", true],
    ["hỏng một phần", { retried_count: 5, failed_count: 2 }, "Đã đồng bộ lại 3 bản ghi, còn 2 bản ghi chưa đồng bộ được. Thử lại sau ít phút.", true],
    ["xong hết", { retried_count: 4, failed_count: 0 }, "Đã đồng bộ lại 4 bản ghi sang đồ thị.", undefined],
    ["không có gì để làm", { retried_count: 0, failed_count: 0 }, "Không có bản ghi nào cần đồng bộ lại.", undefined],
    ["máy chủ cũ không trả failed_count", { retried_count: 2 }, "Đã đồng bộ lại 2 bản ghi sang đồ thị.", undefined],
  ])("%s", (_, result, text, bad) => {
    const notice = outboxNotice(result);
    expect(notice.text).toBe(text);
    expect(notice.bad).toBe(bad);
  });
});
