import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ReportsTable from "./ReportsTable";
import type { ReportRow } from "@/lib/admin";

const rows: ReportRow[] = [
  {
    report_id: "RPT-001",
    entity_type: "bank_account",
    entity_value: "0123456789",
    incident_type: "DEPOSIT_SCAM",
    description: "Mô tả 1",
    status: "PENDING_VERIFICATION",
    created_at: "2026-12-28T10:00:00Z",
  },
  {
    report_id: "RPT-002",
    entity_type: "phone_number",
    entity_value: "0900000000",
    incident_type: "PHISHING",
    description: "",
    status: "APPROVED",
    created_at: "2026-12-27T10:00:00Z",
  },
];

describe("ReportsTable", () => {
  describe("khi bảng được mở", () => {
    it("chỉ hiển thị báo cáo đang chờ duyệt", () => {
      render(
        <ReportsTable
          rows={rows}
          onChanged={vi.fn()}
        />,
      );

      expect(
        screen.getByRole("heading", {
          name: "Báo cáo tố cáo",
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByText("Chờ duyệt (1)"),
      ).toBeInTheDocument();

      expect(
        screen.getByText("Tất cả (2)"),
      ).toBeInTheDocument();

      expect(
        screen.getByRole("button", {
          name: /RPT-001/,
        }),
      ).toBeInTheDocument();

      expect(
        screen.queryByRole("button", {
          name: /RPT-002/,
        }),
      ).not.toBeInTheDocument();
    });
  });
});