import { describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ resolve: vi.fn(), disputeDocuments: vi.fn() }));
vi.mock("@/lib/api", () => ({ smartGuardApi: { admin: h } }));

import DisputesTable from "./DisputesTable";
import type { DisputeRow, ReportRow } from "@/lib/admin";

const NOW = new Date("2026-12-26T08:00:00Z");
const report: ReportRow = {
  report_id: "rep_1",
  entity_type: "phone_number",
  entity_value: "0912345678",
  incident_type: "DEPOSIT_SCAM",
  description: "Nhận cọc rồi chặn liên lạc",
  status: "APPROVED",
};
const base: DisputeRow = {
  dispute_id: "dsp_1",
  report_id: "rep_1",
  applicant_name: "Trần B",
  applicant_phone: "0912345678",
  reason: "Số của tôi bị gắn nhãn nhầm",
  status: "PROCESSING",
  deadline_at: "2026-12-27T08:00:00Z",
};

const open = async (rows: DisputeRow[], reports: ReportRow[] = [report]) => {
  const user = userEvent.setup();
  const onChanged = vi.fn();
  render(<DisputesTable rows={rows} reports={reports} now={NOW} onChanged={onChanged} />);
  await user.click(screen.getByRole("button", { name: /dsp_1/ }));
  return { user, onChanged, sheet: screen.getByRole("dialog") };
};

describe("DisputesTable", () => {
  it("bảng hiện đối tượng bị tố cáo thay cho mã báo cáo", () => {
    render(<DisputesTable rows={[base, { ...base, dispute_id: "dsp_2", report_id: "rep_x" }]} reports={[report]} now={NOW} onChanged={vi.fn()} />);
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(screen.getByRole("columnheader", { name: "Đối tượng" })).toBeInTheDocument();
    expect(rows.find((r) => r.textContent?.includes("dsp_1"))).toHaveTextContent("SĐT 0912345678");
    expect(rows.find((r) => r.textContent?.includes("dsp_2"))).toHaveTextContent("rep_x");
  });

  it("chi tiết có đối tượng, nhãn hiện tại và nội dung tố cáo gốc", async () => {
    const { sheet } = await open([base]);
    expect(within(sheet).getByText(/SĐT 0912345678/)).toBeInTheDocument();
    expect(within(sheet).getByText("Đã duyệt")).toBeInTheDocument();
    expect(within(sheet).getByText("Lừa cọc")).toBeInTheDocument();
    expect(within(sheet).getByText("Nhận cọc rồi chặn liên lạc")).toBeInTheDocument();
  });

  it("không tìm thấy báo cáo gốc thì nói rõ", async () => {
    const { sheet } = await open([base], []);
    expect(within(sheet).getByText("Không có trong danh sách báo cáo")).toBeInTheDocument();
    expect(within(sheet).queryByText("Bị tố cáo vì")).toBeNull();
  });

  it("ảnh giấy tờ chỉ mở khi bấm, bằng link tạm, hết giờ thì link biến mất", async () => {
    h.disputeDocuments.mockResolvedValue({
      documents: [
        { kind: "front", url: "https://kho.test/f?token=1" },
        { kind: "back", url: "https://kho.test/b?token=2" },
      ],
      expires_in: 600,
    });
    const { user, sheet } = await open([{ ...base, documents: ["front", "back"] }]);
    expect(within(sheet).getByText("CCCD mặt trước, CCCD mặt sau")).toBeInTheDocument();
    expect(within(sheet).queryByRole("link")).toBeNull();
    expect(h.disputeDocuments).not.toHaveBeenCalled();
    const timers = vi.spyOn(globalThis, "setTimeout");
    await user.click(within(sheet).getByRole("button", { name: "Mở ảnh giấy tờ" }));
    expect(h.disputeDocuments).toHaveBeenCalledWith("dsp_1");
    const docs = await within(sheet).findByRole("list", { name: "Giấy tờ chính chủ" });
    expect(within(docs).getByRole("link", { name: "CCCD mặt trước" })).toHaveAttribute("href", "https://kho.test/f?token=1");
    expect(within(sheet).getByText(/Xem được trong 10 phút/)).toBeInTheDocument();
    const expire = timers.mock.calls.find((c) => c[1] === 600_000)?.[0] as () => void;
    timers.mockRestore();
    act(() => expire());
    expect(within(sheet).queryByRole("link")).toBeNull();
    expect(within(sheet).getByRole("button", { name: "Mở lại ảnh giấy tờ" })).toBeInTheDocument();
  });

  it("chưa mở được ảnh giấy tờ thì báo lý do", async () => {
    h.disputeDocuments.mockRejectedValue({ response: { status: 503, data: { detail: { code: "DOCUMENT_UNAVAILABLE", message: "Kho ảnh đang bận" } } } });
    const { user, sheet } = await open([{ ...base, documents: ["front", "back"] }]);
    await user.click(within(sheet).getByRole("button", { name: "Mở ảnh giấy tờ" }));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Kho ảnh đang bận");
  });

  it("hồ sơ không có ảnh giấy tờ thì nói rõ", async () => {
    const { sheet } = await open([base]);
    expect(within(sheet).getByText(/không có ảnh giấy tờ/)).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: "Mở ảnh giấy tờ" })).toBeNull();
  });

  it("hồ sơ quá hạn lên đầu bảng, có số giờ trễ và tổng số hồ sơ trễ", () => {
    render(
      <DisputesTable
        rows={[
          { ...base, dispute_id: "dsp_ok" },
          { ...base, dispute_id: "dsp_xong", status: "REJECTED", deadline_at: "2026-12-01T08:00:00Z" },
          { ...base, dispute_id: "dsp_tre", deadline_at: "2026-12-25T05:00:00Z" },
        ]}
        reports={[report]}
        now={NOW}
        onChanged={vi.fn()}
      />,
    );
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("dsp_tre");
    expect(rows[0]).toHaveTextContent("Quá hạn 27 giờ");
    expect(screen.getByText(/^1 hồ sơ đã quá hạn/)).toBeInTheDocument();
  });

  it("hiện kết quả tự xác minh khi backend có trả", async () => {
    const { sheet } = await open([
      {
        ...base,
        auto_verification: {
          verification_tier: "FAST_TRACK_REVIEW",
          confidence: 0.75,
          checks_passed: ["VALID_12_DIGIT_CCCD", "AUTHENTICATED_PHONE_OWNER_MATCH"],
          checks_failed: ["MULTIPLE_APPROVED_REPORTS_EXIST"],
          corroborating_approved_reports: 3,
        },
      },
    ]);
    const box = within(sheet).getByRole("region", { name: "Hệ thống tự xác minh" });
    expect(within(box).getByText("Có giấy tờ và khớp chủ sở hữu, nên xét nhanh")).toBeInTheDocument();
    expect(within(box).getByText("Đạt 2/3 điều kiện")).toBeInTheDocument();
    expect(within(box).getByText("Có 3 báo cáo đã duyệt với đối tượng này.")).toBeInTheDocument();
    expect(within(within(box).getByRole("list", { name: "Điều kiện đạt" })).getAllByRole("listitem")).toHaveLength(2);
    expect(within(box).getByRole("list", { name: "Điều kiện chưa đạt" })).toHaveTextContent("Đối tượng đã có nhiều báo cáo được duyệt");
  });

  it("chưa có báo cáo đã duyệt nào thì nói rõ", async () => {
    const { sheet } = await open([{ ...base, auto_verification: { verification_tier: "STANDARD_MANUAL_REVIEW", corroborating_approved_reports: 0 } }]);
    expect(within(sheet).getByText("Chưa có báo cáo nào được duyệt với đối tượng này.")).toBeInTheDocument();
  });

  it("backend không trả số báo cáo thì không hiện dòng đó", async () => {
    const { sheet } = await open([{ ...base, auto_verification: { verification_tier: "STANDARD_MANUAL_REVIEW", confidence: 0.2 } }]);
    const box = within(sheet).getByRole("region", { name: "Hệ thống tự xác minh" });
    expect(within(box).queryByText(/đối tượng này/)).toBeNull();
  });

  it("thiếu một mặt CCCD thì không tính là đã có ảnh, đủ hai mặt thì đạt", async () => {
    const av = { verification_tier: "STANDARD_MANUAL_REVIEW", checks_passed: ["VALID_12_DIGIT_CCCD", "KYC_ID_IMAGES_ATTACHED"], checks_failed: [] };
    const { sheet } = await open([{ ...base, documents: ["front"], auto_verification: av }]);
    const box = within(sheet).getByRole("region", { name: "Hệ thống tự xác minh" });
    expect(within(box).getByRole("list", { name: "Điều kiện chưa đạt" })).toHaveTextContent("Thiếu ảnh CCCD hai mặt");
    expect(within(box).getByText("Đạt 1/2 điều kiện")).toBeInTheDocument();
    cleanup();
    const full = await open([{ ...base, documents: ["front", "back"], auto_verification: av }]);
    expect(within(full.sheet).getByRole("list", { name: "Điều kiện đạt" })).toHaveTextContent("Có ảnh CCCD hai mặt");
  });

  it("không có dữ liệu tự xác minh thì không hiện mục đó", async () => {
    const { sheet } = await open([base]);
    expect(within(sheet).queryByRole("region", { name: "Hệ thống tự xác minh" })).toBeNull();
  });

  it("nút giữ nguyên nhãn gửi REJECTED", async () => {
    h.resolve.mockResolvedValue({ status: "REJECTED" });
    const { user, onChanged, sheet } = await open([base]);
    await user.click(within(sheet).getByRole("button", { name: "Giữ nguyên nhãn" }));
    expect(h.resolve).not.toHaveBeenCalled();
    expect(within(sheet).getByRole("alert")).toHaveTextContent("Ghi lý do kết luận");
    const reason = within(sheet).getByLabelText(/người khiếu nại sẽ đọc được/);
    expect(reason).toHaveFocus();
    await user.type(reason, "Giấy tờ không khớp");
    await user.click(within(sheet).getByRole("button", { name: "Giữ nguyên nhãn" }));
    expect(h.resolve).toHaveBeenCalledWith("dsp_1", "REJECTED", "Giấy tờ không khớp");
    expect(onChanged).toHaveBeenCalledWith("dsp_1", "REJECTED", "dsp_1: giữ nguyên nhãn.", "Giấy tờ không khớp");
  });

  it("hồ sơ đã kết luận hiện lại lý do", async () => {
    const user = userEvent.setup();
    render(<DisputesTable rows={[{ ...base, status: "REJECTED", resolution_note: "Giấy tờ không khớp" }]} reports={[report]} now={NOW} onChanged={vi.fn()} />);
    await user.click(screen.getByRole("radio", { name: "Tất cả (1)" }));
    await user.click(screen.getByRole("button", { name: /dsp_1/ }));
    expect(within(screen.getByRole("dialog")).getByText("Giấy tờ không khớp")).toBeInTheDocument();
  });
});
