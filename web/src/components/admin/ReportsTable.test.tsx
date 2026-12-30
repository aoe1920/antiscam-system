import {beforeEach, describe, expect, it, vi,} from "vitest";
import {render, screen, waitFor, within,} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

const rows: ReportRow[] = [
  {
    report_id: "RPT-001",
    entity_type: "bank_account",
    entity_value: "0123456789",
    incident_type: "DEPOSIT_SCAM",
    description: "Mô tả báo cáo 1",
    status: "PENDING_VERIFICATION",
    evidence_url:
      "https://example.com/receipt.jpg",
    created_at: "2026-12-28T10:00:00Z",
  },
  {
    report_id: "RPT-002",
    entity_type: "phone_number",
    entity_value: "0900000000",
    incident_type: "PHISHING",
    description: "Mô tả báo cáo 2",
    status: "APPROVED",
    created_at: "2026-12-27T10:00:00Z",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ReportsTable", () => {
  describe("khi bảng được mở", () => {
    it("hiển thị tiêu đề và số lượng báo cáo", () => {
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
    });

    it("mặc định chỉ hiển thị báo cáo chờ duyệt", () => {
      render(
        <ReportsTable
          rows={rows}
          onChanged={vi.fn()}
        />,
      );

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

  describe("khi đổi bộ lọc", () => {
    it("hiển thị toàn bộ báo cáo", async () => {
      const user = userEvent.setup();

      render(
        <ReportsTable
          rows={rows}
          onChanged={vi.fn()}
        />,
      );

      await user.click(
        screen.getByRole("radio", {
          name: "Tất cả (2)",
        }),
      );

      expect(
        screen.getByRole("button", {
          name: /RPT-001/,
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByRole("button", {
          name: /RPT-002/,
        }),
      ).toBeInTheDocument();
    });
  });

  describe("khi mở chi tiết báo cáo", () => {
    it("hiển thị đúng thông tin báo cáo", async () => {
      const user = userEvent.setup();

      render(
        <ReportsTable
          rows={rows}
          onChanged={vi.fn()}
        />,
      );

      await user.click(
        screen.getByRole("button", {
          name: /RPT-001/,
        }),
      );

      const dialog = screen.getByRole("dialog", {
        name: "RPT-001",
      });

      expect(dialog).toBeInTheDocument();

      expect(
        within(dialog).getByText(
          "Mô tả báo cáo 1",
        ),
      ).toBeInTheDocument();

      expect(
        within(dialog).getByText("Lừa cọc"),
      ).toBeInTheDocument();

      expect(
        within(dialog).getByRole("link", {
          name: "Mở ảnh biên lai",
        }),
      ).toHaveAttribute(
        "href",
        "https://example.com/receipt.jpg",
      );

      expect(
        within(dialog).getByRole("link", {
          name: "Mở ảnh biên lai",
        }),
      ).toHaveAttribute("target", "_blank");
    });
  });

  describe("khi duyệt báo cáo", () => {
    it("gọi API với đúng dữ liệu", async () => {
      const user = userEvent.setup();
      const onChanged = vi.fn();

      vi.mocked(smartGuardApi.admin.moderate)
        .mockResolvedValue({
          status: "APPROVED",
          sync_status: "OK",
        } as never);

      render(
        <ReportsTable
          rows={rows}
          onChanged={onChanged}
        />,
      );

      await user.click(
        screen.getByRole("button", {
          name: /RPT-001/,
        }),
      );

      await user.type(
        screen.getByLabelText(
          /Ghi chú cho quyết định/,
        ),
        "  hợp lệ  ",
      );

      await user.click(
        screen.getByRole("button", {
          name: "Duyệt, gắn nhãn",
        }),
      );

      await waitFor(() => {
        expect(
          smartGuardApi.admin.moderate,
        ).toHaveBeenCalledWith(
          "RPT-001",
          "APPROVED",
          "hợp lệ",
        );
      });

      expect(onChanged).toHaveBeenCalledWith(
        "RPT-001",
        "APPROVED",
        "RPT-001: đã duyệt.",
      );

      await waitFor(() => {
        expect(
          screen.queryByRole("dialog"),
        ).not.toBeInTheDocument();
      });
    });
  });

  describe("khi không có dữ liệu", () => {
    it("hiển thị thông báo khi không còn báo cáo chờ duyệt", () => {
      const approvedRows: ReportRow[] = [
        {
          report_id: "RPT-002",
          entity_type: "phone_number",
          entity_value: "0900000000",
          incident_type: "PHISHING",
          description: "Mô tả báo cáo 2",
          status: "APPROVED",
          created_at: "2026-12-27T10:00:00Z",
        },
      ];

      render(
        <ReportsTable
          rows={approvedRows}
          onChanged={vi.fn()}
        />,
      );

      expect(
        screen.getByText(
          "Không còn báo cáo nào chờ duyệt.",
        ),
      ).toBeInTheDocument();
    });

    it("hiển thị thông báo khi không có báo cáo nào", async () => {
      const user = userEvent.setup();

      render(
        <ReportsTable
          rows={[]}
          onChanged={vi.fn()}
        />,
      );

      expect(
        screen.getByText(
          "Không còn báo cáo nào chờ duyệt.",
        ),
      ).toBeInTheDocument();

      await user.click(
        screen.getByRole("radio", {
          name: "Tất cả (0)",
        }),
      );

      expect(
        screen.getByText("Chưa có báo cáo nào."),
      ).toBeInTheDocument();
    });
  });

  describe("khi đồng bộ đồ thị thất bại", () => {
    it("thông báo lỗi đồng bộ sau khi duyệt", async () => {
      const user = userEvent.setup();
      const onChanged = vi.fn();

      vi.mocked(smartGuardApi.admin.moderate)
        .mockResolvedValue({
          status: "APPROVED",
          sync_status: "FAILED",
        } as never);

      render(
        <ReportsTable
          rows={rows}
          onChanged={onChanged}
        />,
      );

      await user.click(
        screen.getByRole("button", {
          name: /RPT-001/,
        }),
      );

      await user.click(
        screen.getByRole("button", {
          name: "Duyệt, gắn nhãn",
        }),
      );

      await waitFor(() => {
        expect(onChanged).toHaveBeenCalledWith(
          "RPT-001",
          "APPROVED",
          "RPT-001: đã duyệt. Đồng bộ đồ thị lỗi, bấm Đồng bộ lại.",
        );
      });
    });
  });
});