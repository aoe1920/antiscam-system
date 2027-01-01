import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ReportsTable from "./ReportsTable";
import { smartGuardApi } from "@/lib/api";
import type { ReportRow } from "@/lib/admin";

vi.mock("@/lib/api", () => ({
  smartGuardApi: {
    admin: {
      moderate: vi.fn(),
    },
  },
}));

describe("ReportsTable multi-entity confirmation", () => {
  it("chỉ gửi các đối tượng quản trị đánh dấu khi duyệt báo cáo có gợi ý", async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    vi.mocked(smartGuardApi.admin.moderate).mockResolvedValue({
      status: "APPROVED",
      sync_status: "SYNCED",
      confirmed_entities: [
        { entity_type: "phone_number", entity_value: "0900000511" },
        { entity_type: "bank_account", entity_value: "190000000511" },
      ],
    });

    const rows: ReportRow[] = [
      {
        report_id: "RPT-MULTI-1",
        entity_type: "phone_number",
        entity_value: "0900000511",
        incident_type: "DEPOSIT_SCAM",
        description: "Gọi bằng 0900000511 và nhận tiền qua STK 190000000511, gửi trang trang-gia.xyz",
        status: "PENDING_VERIFICATION",
        suggested_entities: [
          { entity_type: "bank_account", entity_value: "190000000511" },
          { entity_type: "domain", entity_value: "trang-gia.xyz" },
        ],
        related_entities: [],
        created_at: "2026-12-30T10:00:00Z",
      },
    ];

    render(<ReportsTable rows={rows} onChanged={onChanged} />);
    await user.click(screen.getByRole("button", { name: /RPT-MULTI-1/ }));

    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(3);
    expect(boxes[0]).toBeChecked();
    expect(boxes[0]).toBeDisabled();
    expect(boxes[1]).not.toBeChecked();
    expect(boxes[2]).not.toBeChecked();

    await user.click(boxes[1]);
    await user.click(screen.getByRole("button", { name: "Duyệt, gắn nhãn" }));

    await waitFor(() => {
      expect(smartGuardApi.admin.moderate).toHaveBeenCalledWith(
        "RPT-MULTI-1",
        "APPROVED",
        "",
        [
          { entity_type: "phone_number", entity_value: "0900000511" },
          { entity_type: "bank_account", entity_value: "190000000511" },
        ],
      );
    });
    expect(onChanged).toHaveBeenCalledWith(
      "RPT-MULTI-1",
      "APPROVED",
      "RPT-MULTI-1: đã duyệt. Đã xác nhận 2 đối tượng.",
    );
  });
});
