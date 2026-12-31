import {act, render, screen, waitFor, within,} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {describe, expect, it, vi,} from "vitest";
const map = vi.hoisted(() => ({ pick: (_at: { lat: number; lng: number }) => {} }));
vi.mock("next/dynamic", () => ({
  default: () => (p: { onPick: typeof map.pick }) => {
    map.pick = p.onPick;
    return <div data-testid="place-map" />;
  },
}));

import ReportsTable from "./ReportsTable";
import { smartGuardApi } from "@/lib/api";
import type { ReportRow } from "@/lib/admin";

vi.mock("@/lib/api", () => ({
  smartGuardApi: {
    admin: {
      moderate: vi.fn(),
      receiptCheck: vi.fn().mockResolvedValue({
        checked: true,
        saved: true,
        result: "match",
        reported_account: "0123456789",
        receipt_account: "0123456789",
        partial: false,
        checked_at: "2026-12-28T10:05:00Z",
      }),
      runReceiptCheck: vi.fn(),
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

describe("Nơi xảy ra trong hộp duyệt", () => {
  const placed: ReportRow = { ...rows[0], lat: 21.034, lng: 105.79 };
  const openSheet = async (row: ReportRow) => {
    vi.mocked(smartGuardApi.admin.moderate).mockReset().mockResolvedValue({ status: "APPROVED", sync_status: "OK" });
    const user = userEvent.setup();
    render(<ReportsTable rows={[row]} onChanged={vi.fn()} />);
    if (row.status !== "PENDING_VERIFICATION") await user.click(screen.getByRole("radio", { name: /Tất cả/ }));
    await user.click(screen.getByRole("button", { name: /RPT-001/ }));
    return user;
  };
  const approve = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Duyệt, gắn nhãn" }));

  it("hiện nơi người gửi đã chọn và nói rõ sẽ báo quanh đó", async () => {
    const user = await openSheet(placed);
    expect(screen.getByText(/Gần Quận Cầu Giấy, Hà Nội/)).toBeInTheDocument();
    expect(screen.getByText(/bán kính 3 km quanh nơi xảy ra/)).toBeInTheDocument();
    await approve(user);
    expect(smartGuardApi.admin.moderate).toHaveBeenCalledWith("RPT-001", "APPROVED", "");
  });

  it("không có nơi xảy ra thì nói không phát cảnh báo; thêm được từ danh sách quận, huyện", async () => {
    const user = await openSheet(rows[0]);
    expect(screen.getByText(/không phát cảnh báo khu vực/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Thêm vị trí" }));
    expect(screen.queryByRole("button", { name: "Tôi đang ở nơi đó" })).toBeNull();
    await user.selectOptions(screen.getByLabelText("Tỉnh, thành phố"), "Đà Nẵng");
    await user.selectOptions(screen.getByLabelText("Quận, huyện"), "Quận Hải Châu");
    expect(screen.getByText(/bán kính 3 km quanh nơi xảy ra/)).toBeInTheDocument();
    await approve(user);
    expect(smartGuardApi.admin.moderate).toHaveBeenCalledWith("RPT-001", "APPROVED", "", { lat: 16.06, lng: 108.22 });
  });

  it("sửa bằng cách chạm bản đồ", async () => {
    const user = await openSheet(placed);
    await user.click(screen.getByRole("button", { name: "Sửa vị trí" }));
    act(() => map.pick({ lat: 10.755, lng: 106.667 }));
    await approve(user);
    expect(smartGuardApi.admin.moderate).toHaveBeenCalledWith("RPT-001", "APPROVED", "", { lat: 10.755, lng: 106.667 });
  });

  it("bỏ vị trí thì gửi yêu cầu bỏ; đóng hộp rồi mở lại thì về như cũ", async () => {
    const user = await openSheet(placed);
    await user.click(screen.getByRole("button", { name: "Sửa vị trí" }));
    await user.click(screen.getByRole("button", { name: "Bỏ chọn" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: /RPT-001/ }));
    expect(screen.getByText(/Gần Quận Cầu Giấy, Hà Nội/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sửa vị trí" }));
    await user.click(screen.getByRole("button", { name: "Bỏ chọn" }));
    await approve(user);
    expect(smartGuardApi.admin.moderate).toHaveBeenCalledWith("RPT-001", "APPROVED", "", { remove_location: true });
  });

  it("báo cáo đã quyết thì chỉ xem", async () => {
    await openSheet({ ...placed, status: "APPROVED" });
    expect(screen.getByText(/Gần Quận Cầu Giấy, Hà Nội/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sửa vị trí" })).toBeNull();
  });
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

      expect(
        await within(dialog).findByText("Khớp"),
      ).toBeInTheDocument();
      expect(smartGuardApi.admin.receiptCheck).toHaveBeenCalledWith("RPT-001");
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
});