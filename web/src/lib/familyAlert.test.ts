import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ trigger: vi.fn() }));
vi.mock("./api", () => ({ smartGuardApi: { sos: { trigger: h.trigger } } }));

import { alertFamily, suspiciousEntity } from "./familyAlert";
import type { ResultView } from "./verifyResult";
import { RISK } from "./risk";

const view = (over: Partial<ResultView> = {}): ResultView => ({
  risk: RISK.CRITICAL,
  score: 8,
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
  sos: true,
  reportHref: null,
  ...over,
});

describe("báo cả nhà khi kết quả nguy hiểm", () => {
  afterEach(() => {
    h.trigger.mockReset();
  });

  it("chọn đúng đối tượng nguy hiểm theo từng chế độ", () => {
    expect(suspiciousEntity("phone", "0909 111.222", view())).toBe("0909111222");
    expect(suspiciousEntity("bank", "1029-3847 56", view())).toBe("1029384756");
    expect(suspiciousEntity("qr", "000201...", view({ qr: { bankName: "MB", account: "1029384756", amount: null, purpose: null } }))).toBe("1029384756");
    expect(suspiciousEntity("qr", "000201abc", view({ qr: { bankName: "MB", account: null, amount: null, purpose: null } }))).toBe("000201abc");
    const found = view({ entities: [{ label: "Số điện thoại", values: ["0909 111 222"] }, { label: "STK", values: ["1029"] }] });
    expect(suspiciousEntity("post", "Chuyển cọc gấp", found)).toBe("0909 111 222");
    expect(suspiciousEntity("post", "  Chuyển   cọc\n gấp ", view())).toBe("Chuyển cọc gấp");
    const long = suspiciousEntity("post", "a".repeat(300), view());
    expect(long).toHaveLength(120);
    expect(long.endsWith("…")).toBe(true);
    expect(suspiciousEntity("post", "b".repeat(120), view())).toBe("b".repeat(120));
  });

  it("gửi SOS theo số của mình và đếm số người thân được báo", async () => {
    h.trigger.mockResolvedValue({
      deliveries: [
        { guardian_phone: "0911000111", delivery_status: "SENT" },
        { guardian_phone: "0911000111", delivery_status: "SENT" },
        { guardian_phone: "0922000222", delivery_status: "FAILED" },
        { delivery_status: "FAILED" },
      ],
    });
    const msg = await alertFamily("0912345678", "bank", "1029 384 756", view({ score: 12 }));
    expect(h.trigger).toHaveBeenCalledWith({ user_id: "0912345678", suspicious_entity: "1029384756", credit_score: 12, incident_type: "RISKY_BANK_TRANSFER" });
    expect(msg).toBe("Kết quả nguy hiểm nên SmartGuard đã báo cho 2 người thân trong gia đình.");
  });

  it("loại sự cố theo chế độ kiểm tra", async () => {
    h.trigger.mockResolvedValue({});
    await alertFamily("0912345678", "phone", "0909111222", view());
    await alertFamily("0912345678", "qr", "x", view());
    await alertFamily("0912345678", "post", "x", view({ score: null }));
    expect(h.trigger.mock.calls.map((c) => c[0].incident_type)).toEqual(["HIGH_RISK_CALL", "RISKY_QR_TRANSFER", "HIGH_RISK_CONTENT"]);
    expect(h.trigger.mock.calls[2][0].credit_score).toBeNull();
  });

  it("chưa có gia đình thì gợi ý mời người thân; lỗi mạng thì khuyên gọi điện", async () => {
    h.trigger.mockResolvedValue({ deliveries: [] });
    expect(await alertFamily("0912345678", "phone", "0909111222", view())).toMatch(/chưa có gia đình trên SmartGuard/);
    h.trigger.mockResolvedValue({});
    expect(await alertFamily("0912345678", "phone", "0909111222", view())).toMatch(/chưa có gia đình trên SmartGuard/);
    h.trigger.mockRejectedValue(new Error("offline"));
    expect(await alertFamily("0912345678", "phone", "0909111222", view())).toBe("Kết quả nguy hiểm nhưng chưa báo được cho gia đình. Hãy gọi người thân để hỏi ý kiến.");
  });
});
