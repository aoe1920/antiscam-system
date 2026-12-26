import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ resolve: vi.fn() }));
vi.mock("@/lib/api", () => ({ smartGuardApi: { admin: { resolve: h.resolve } } }));

import DisputesTable from "./DisputesTable";
import type { DisputeRow, ReportRow } from "@/lib/admin";

const NOW = new Date("2026-12-26T08:00:00Z");
const SUPA = "https://x.supabase.co/storage/v1/object/public/kyc";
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

  it("chỉ đưa link giấy tờ thật, link mặc định thì báo chưa có ảnh", async () => {
    const { sheet } = await open([
      { ...base, citizen_id_front_url: `${SUPA}/front.jpg`, citizen_id_back_url: "https://storage.smartguard.vn/kyc/back.jpg" },
    ]);
    const docs = within(sheet).getByRole("list", { name: "Giấy tờ chính chủ" });
    expect(within(docs).getByRole("link", { name: "CCCD mặt trước" })).toHaveAttribute("href", `${SUPA}/front.jpg`);
    expect(within(docs).getAllByRole("link")).toHaveLength(1);
  });

  it("không có giấy tờ thật nào", async () => {
    const { sheet } = await open([{ ...base, citizen_id_front_url: "https://storage.smartguard.vn/kyc/front.jpg" }]);
    expect(within(sheet).queryByRole("list", { name: "Giấy tờ chính chủ" })).toBeNull();
    expect(within(sheet).getByText(/Chưa có ảnh giấy tờ/)).toBeInTheDocument();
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

  it("link CCCD là link mặc định thì không tính là đã có ảnh", async () => {
    const av = { verification_tier: "STANDARD_MANUAL_REVIEW", checks_passed: ["VALID_12_DIGIT_CCCD", "KYC_ID_IMAGES_ATTACHED"], checks_failed: [] };
    const fake = "https://storage.smartguard.vn/kyc/front.jpg";
    const { sheet } = await open([{ ...base, citizen_id_front_url: `${SUPA}/front.jpg`, citizen_id_back_url: fake, auto_verification: av }]);
    const box = within(sheet).getByRole("region", { name: "Hệ thống tự xác minh" });
    expect(within(box).getByRole("list", { name: "Điều kiện chưa đạt" })).toHaveTextContent("Chưa có ảnh CCCD thật");
    expect(within(box).getByText("Đạt 1/2 điều kiện")).toBeInTheDocument();
  });

  it("đủ ảnh CCCD hai mặt thật thì giữ là đạt", async () => {
    const av = { verification_tier: "FAST_TRACK_REVIEW", checks_passed: ["KYC_ID_IMAGES_ATTACHED"], checks_failed: [] };
    const { sheet } = await open([{ ...base, citizen_id_front_url: `${SUPA}/f.jpg`, citizen_id_back_url: `${SUPA}/b.jpg`, auto_verification: av }]);
    const box = within(sheet).getByRole("region", { name: "Hệ thống tự xác minh" });
    expect(within(box).getByRole("list", { name: "Điều kiện đạt" })).toHaveTextContent("Có ảnh CCCD hai mặt");
    expect(within(box).queryByRole("list", { name: "Điều kiện chưa đạt" })).toBeNull();
  });

  it("không có dữ liệu tự xác minh thì không hiện mục đó", async () => {
    const { sheet } = await open([base]);
    expect(within(sheet).queryByRole("region", { name: "Hệ thống tự xác minh" })).toBeNull();
  });

  it("nút giữ nguyên nhãn gửi REJECTED", async () => {
    h.resolve.mockResolvedValue({ status: "REJECTED" });
    const { user, onChanged, sheet } = await open([base]);
    await user.click(within(sheet).getByRole("button", { name: "Giữ nguyên nhãn" }));
    expect(h.resolve).toHaveBeenCalledWith("dsp_1", "REJECTED", "");
    expect(onChanged).toHaveBeenCalledWith("dsp_1", "REJECTED", "dsp_1: giữ nguyên nhãn.");
  });
});
