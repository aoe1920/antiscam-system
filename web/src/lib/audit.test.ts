import { describe, expect, it } from "vitest";
import type { AuditRow } from "./admin";
import { auditActor, auditChanges, auditTarget } from "./audit";

const row = (p: Partial<AuditRow>): AuditRow => ({ id: "l1", action: "X", target_table: "users", target_id: "t-1", ...p });

describe("auditChanges", () => {
  it("cấu hình: chỉ hiện mục đã đổi, có giá trị trước và sau", () => {
    const changes = auditChanges(
      row({ target_table: "system_configs", old_values: { w_graph: 0.4, w_image: 0.15, threshold_safe: 80 }, new_values: { w_graph: 0.35, w_image: 0.15, threshold_safe: 85 } }),
    );
    expect(changes).toEqual([
      { label: "Liên kết đồ thị", before: "40%", after: "35%" },
      { label: "An toàn từ", before: "80", after: "85" },
    ]);
  });

  it("trạng thái được dịch theo loại hồ sơ, bỏ mục kỹ thuật", () => {
    expect(
      auditChanges(
        row({ target_table: "scam_reports", old_values: { status: "PENDING_VERIFICATION" }, new_values: { status: "APPROVED", sync_status: "SYNCED", note: "Đủ căn cứ" } }),
      ),
    ).toEqual([
      { label: "Trạng thái", before: "Chờ duyệt", after: "Đã duyệt" },
      { label: "Ghi chú", before: null, after: "Đủ căn cứ" },
    ]);
    const lock = auditChanges(
      row({
        old_values: { status: "active", suspended_until: null },
        new_values: { status: "suspended", suspended_until: new Date(2027, 0, 5, 18, 0).toISOString(), reason: "Lừa cọc", account: "090****001" },
      }),
    );
    expect(lock).toEqual([
      { label: "Trạng thái", before: "Đang hoạt động", after: "Khóa tạm" },
      { label: "Khóa đến", before: "trống", after: "18:00 05/01" },
      { label: "Lý do", before: null, after: "Lừa cọc" },
    ]);
  });

  it("ngân hàng và giấy tờ đã mở", () => {
    expect(
      auditChanges(row({ target_table: "banks", old_values: { is_active: true, logo_url: null }, new_values: { is_active: false, logo_url: "https://anh.test/a.png", bin: "970436" } })),
    ).toEqual([
      { label: "Nhận diện", before: "bật", after: "tắt" },
      { label: "Logo", before: "trống", after: "https://anh.test/a.png" },
    ]);
    expect(auditChanges(row({ target_table: "disputes", new_values: { documents: ["front", "back"] } }))[0].after).toBe("CCCD mặt trước, CCCD mặt sau");
  });

  it("dòng cũ không có giá trị thì trả danh sách rỗng", () => {
    expect(auditChanges(row({}))).toEqual([]);
    expect(auditChanges(row({ old_values: "hỏng", new_values: ["hỏng"] }))).toEqual([]);
  });
});

describe("người làm và đối tượng", () => {
  it("ưu tiên tên, việc của máy chủ ghi là hệ thống", () => {
    expect(auditActor(row({ actor_id: "a-1", actor_name: "Quản Trị" }))).toBe("Quản Trị");
    expect(auditActor(row({ actor_id: "a-1" }))).toBe("a-1");
    expect(auditActor(row({ actor_id: "system" }))).toBe("Hệ thống tự làm");
  });

  it("tài khoản hiện số đã che, ngân hàng hiện tên", () => {
    expect(auditTarget(row({ new_values: { account: "090****001" } }))).toBe("090****001");
    expect(auditTarget(row({ target_table: "banks", target_id: "970436", new_values: { short_name: "Vietcombank" } }))).toBe("Vietcombank");
    expect(auditTarget(row({ target_table: "disputes", target_id: "dsp_1" }))).toBe("dsp_1");
  });
});
