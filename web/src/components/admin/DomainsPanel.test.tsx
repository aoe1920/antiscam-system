import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const api = vi.hoisted(() => ({
  listOfficialDomains: vi.fn(),
  addOfficialDomain: vi.fn(),
  updateOfficialDomain: vi.fn(),
  listMaliciousDomains: vi.fn(),
  checkMaliciousDomains: vi.fn(),
}));

vi.mock("@/lib/domains", async () => {
  const actual = await vi.importActual<typeof import("@/lib/domains")>("@/lib/domains");
  return { ...actual, ...api };
});

import DomainsPanel from "./DomainsPanel";
import type { MaliciousDomainRow, OfficialDomainRow } from "@/lib/domains";

const OFFICIAL: OfficialDomainRow[] = [
  { domain: "bidv.com.vn", note: "", is_active: true, built_in: true, updated_at: null },
  { domain: "nganhang-moi.vn", note: "Ngân hàng đối tác", is_active: true, built_in: false, updated_at: "2026-12-31T08:00:00Z" },
  { domain: "cu.example.vn", note: "Đã tạm gỡ", is_active: false, built_in: false, updated_at: "2026-12-30T09:15:00Z" },
];

const MALICIOUS: MaliciousDomainRow[] = [
  { domain: "gia-vcb.top", threat_type: "PHISHING", target_brand: "VIETCOMBANK", live_status: "ALIVE", last_checked_at: "2026-12-31T07:30:00Z", created_at: "2026-12-20T01:00:00Z" },
  { domain: "chet-roi.example", threat_type: "SCAM", target_brand: null, live_status: "DEAD", last_checked_at: "2026-12-31T06:00:00Z", created_at: "2026-12-19T01:00:00Z" },
  { domain: "moi-bao.example", threat_type: null, target_brand: null, live_status: "UNKNOWN", last_checked_at: null, created_at: "2026-12-31T08:00:00Z" },
];

describe("DomainsPanel", () => {
  beforeEach(() => {
    api.listOfficialDomains.mockResolvedValue(OFFICIAL.map((r) => ({ ...r })));
    api.listMaliciousDomains.mockResolvedValue({ items: MALICIOUS.map((r) => ({ ...r })), total: MALICIOUS.length });
    api.addOfficialDomain.mockReset();
    api.updateOfficialDomain.mockReset();
    api.checkMaliciousDomains.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.values(api).forEach((fn) => fn.mockReset());
  });

  it("hiển thị cả trang chính thức và tên miền lừa đảo kèm ghi chú giữ cảnh báo", async () => {
    render(<DomainsPanel onDone={vi.fn()} />);

    const officialSection = screen.getByRole("region", { name: "Trang chính thức" });
    expect(await within(officialSection).findByRole("button", { name: /^bidv\.com\.vn/ })).toBeInTheDocument();
    expect(within(officialSection).getByText("Có sẵn")).toBeInTheDocument();
    expect(within(officialSection).getByText("Ngân hàng đối tác")).toBeInTheDocument();
    expect(within(officialSection).getByText("Đã gỡ")).toBeInTheDocument();

    const maliciousSection = screen.getByRole("region", { name: "Tên miền lừa đảo" });
    expect(await within(maliciousSection).findByText("gia-vcb.top")).toBeInTheDocument();
    expect(within(maliciousSection).getByText("Giả mạo đánh cắp thông tin · VIETCOMBANK")).toBeInTheDocument();
    expect(within(maliciousSection).getByText("chet-roi.example")).toBeInTheDocument();
    expect(within(maliciousSection).getByText("moi-bao.example")).toBeInTheDocument();
    expect(within(maliciousSection).getByText(/ngừng hoạt động vẫn được giữ trong danh sách cảnh báo/i)).toBeInTheDocument();
    expect(within(maliciousSection).getByRole("cell", { name: "Chưa kiểm" })).toBeInTheDocument();
    expect(within(maliciousSection).getByRole("cell", { name: "Chưa có" })).toBeInTheDocument();
  });

  it("lọc trang chính thức không dấu và thêm mới có thông báo rõ", async () => {
    const onDone = vi.fn();
    api.addOfficialDomain.mockResolvedValue({
      domain: "acb.com.vn",
      note: "Ngân hàng Á Châu",
      is_active: true,
      built_in: false,
      updated_at: "2026-12-31T08:10:00Z",
    });
    const user = userEvent.setup();
    render(<DomainsPanel onDone={onDone} />);

    const officialSection = screen.getByRole("region", { name: "Trang chính thức" });
    await within(officialSection).findByRole("button", { name: /^bidv\.com\.vn/ });
    await user.type(within(officialSection).getByLabelText("Tìm trang chính thức"), "doi tac");
    expect(within(officialSection).getAllByRole("row")).toHaveLength(2);
    expect(within(officialSection).getByRole("button", { name: /^nganhang-moi\.vn/ })).toBeInTheDocument();

    await user.click(within(officialSection).getByRole("button", { name: "Thêm trang chính thức" }));
    const dialog = screen.getByRole("dialog", { name: "Thêm trang chính thức" });
    await user.click(within(dialog).getByRole("button", { name: "Thêm trang chính thức" }));
    expect(within(dialog).getByLabelText("Tên miền hoặc đường dẫn")).toHaveFocus();
    expect(api.addOfficialDomain).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText("Tên miền hoặc đường dẫn"), "https://www.acb.com.vn");
    await user.type(within(dialog).getByLabelText("Ghi chú (không bắt buộc)"), "Ngân hàng Á Châu");
    await user.click(within(dialog).getByRole("button", { name: "Thêm trang chính thức" }));

    expect(api.addOfficialDomain).toHaveBeenCalledWith("https://www.acb.com.vn", "Ngân hàng Á Châu");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onDone).toHaveBeenCalledWith("Đã thêm acb.com.vn vào danh sách trang chính thức.");
  });

  it("giữ ô nhập khi máy chủ từ chối thêm tên miền", async () => {
    api.addOfficialDomain.mockRejectedValue({
      response: { status: 400, data: { detail: { code: "SHARED_DOMAIN", message: "Không thể coi là trang chính thức." } } },
    });
    const user = userEvent.setup();
    render(<DomainsPanel onDone={vi.fn()} />);

    await screen.findByRole("button", { name: /^bidv\.com\.vn/ });
    await user.click(screen.getByRole("button", { name: "Thêm trang chính thức" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Tên miền hoặc đường dẫn"), "bit.ly");
    await user.click(within(dialog).getByRole("button", { name: "Thêm trang chính thức" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Không thể coi là trang chính thức.");
    expect(within(dialog).getByLabelText("Tên miền hoặc đường dẫn")).toHaveValue("bit.ly");
  });

  it("gỡ và bật lại trang chính thức bằng công tắc, sửa ghi chú trong hộp chi tiết", async () => {
    const onDone = vi.fn();
    api.updateOfficialDomain
      .mockResolvedValueOnce({ ...OFFICIAL[1], is_active: false })
      .mockResolvedValueOnce({ ...OFFICIAL[1], is_active: true, note: "Ghi chú mới" });
    const user = userEvent.setup();
    render(<DomainsPanel onDone={onDone} />);

    const sw = await screen.findByRole("switch", { name: "Áp dụng trang chính thức nganhang-moi.vn" });
    expect(sw).toHaveAttribute("aria-checked", "true");
    await user.click(sw);
    expect(api.updateOfficialDomain).toHaveBeenCalledWith("nganhang-moi.vn", { is_active: false });
    expect(onDone).toHaveBeenCalledWith("Đã gỡ nganhang-moi.vn khỏi danh sách trang chính thức.");
    expect(await screen.findByRole("switch", { name: "Áp dụng trang chính thức nganhang-moi.vn" })).toHaveAttribute("aria-checked", "false");

    await user.click(screen.getByRole("button", { name: /^nganhang-moi\.vn/ }));
    const dialog = screen.getByRole("dialog", { name: "Sửa nganhang-moi.vn" });
    const note = within(dialog).getByLabelText("Ghi chú");
    await user.clear(note);
    await user.type(note, "Ghi chú mới");
    await user.click(within(dialog).getByRole("checkbox", { name: "Đang áp dụng là trang chính thức" }));
    await user.click(within(dialog).getByRole("button", { name: "Lưu thay đổi" }));

    expect(api.updateOfficialDomain).toHaveBeenCalledWith("nganhang-moi.vn", { is_active: true, note: "Ghi chú mới" });
    expect(onDone).toHaveBeenCalledWith("Đã lưu thay đổi cho nganhang-moi.vn.");
  });

  it("lọc tên miền lừa đảo theo tình trạng, xem thêm và kiểm tra hoạt động thủ công", async () => {
    const onDone = vi.fn();
    api.listMaliciousDomains
      .mockResolvedValueOnce({ items: [MALICIOUS[0]], total: 2 })
      .mockResolvedValueOnce({ items: [MALICIOUS[1]], total: 2 })
      .mockResolvedValueOnce({ items: [MALICIOUS[1]], total: 1 })
      .mockResolvedValueOnce({ items: [MALICIOUS[1]], total: 1 });
    api.checkMaliciousDomains.mockResolvedValue([
      { domain: "gia-vcb.top", live_status: "ALIVE" },
      { domain: "chet-roi.example", live_status: "DEAD" },
      { domain: "moi-bao.example", live_status: "UNKNOWN" },
    ]);
    const user = userEvent.setup();
    render(<DomainsPanel onDone={onDone} />);

    const maliciousSection = screen.getByRole("region", { name: "Tên miền lừa đảo" });
    expect(await within(maliciousSection).findByText("gia-vcb.top")).toBeInTheDocument();
    await user.click(within(maliciousSection).getByRole("button", { name: "Xem thêm tên miền" }));
    expect(await within(maliciousSection).findByText("chet-roi.example")).toBeInTheDocument();

    await user.click(within(maliciousSection).getByRole("radio", { name: "Ngừng hoạt động" }));
    await waitFor(() =>
      expect(api.listMaliciousDomains).toHaveBeenLastCalledWith({ keyword: "", liveStatus: "DEAD", limit: 50, offset: 0 }),
    );

    await user.click(within(maliciousSection).getByRole("button", { name: "Kiểm tra hoạt động" }));
    expect(api.checkMaliciousDomains).toHaveBeenCalledWith(20);
    await waitFor(() =>
      expect(onDone).toHaveBeenCalledWith(
        "Đã kiểm tra 3 tên miền (1 còn hoạt động, 1 ngừng hoạt động, 1 chưa rõ). Tên miền ngừng hoạt động vẫn tiếp tục bị cảnh báo.",
      ),
    );
  });

  it("chỉ hiển thị kết quả mới nhất khi lọc tên miền lừa đảo trả về lệch thứ tự", async () => {
    let resolveFirst!: (value: { items: MaliciousDomainRow[]; total: number }) => void;
    let resolveSecond!: (value: { items: MaliciousDomainRow[]; total: number }) => void;
    api.listMaliciousDomains
      .mockResolvedValueOnce({ items: MALICIOUS, total: 3 })
      .mockImplementationOnce(() => new Promise((r) => (resolveFirst = r)))
      .mockImplementationOnce(() => new Promise((r) => (resolveSecond = r)));
    const user = userEvent.setup();
    render(<DomainsPanel onDone={vi.fn()} />);

    const maliciousSection = screen.getByRole("region", { name: "Tên miền lừa đảo" });
    await within(maliciousSection).findByText("gia-vcb.top");
    await user.click(within(maliciousSection).getByRole("radio", { name: "Còn hoạt động" }));
    await user.click(within(maliciousSection).getByRole("radio", { name: "Ngừng hoạt động" }));

    await act(async () => resolveSecond({ items: [MALICIOUS[1]], total: 1 }));
    await act(async () => resolveFirst({ items: [MALICIOUS[0]], total: 1 }));

    expect(within(maliciousSection).getByText("chet-roi.example")).toBeInTheDocument();
    expect(within(maliciousSection).queryByText("gia-vcb.top")).toBeNull();
  });

  it("báo lỗi rõ và có nút thử lại khi cơ sở dữ liệu chưa cập nhật bảng tên miền", async () => {
    const err = {
      response: {
        status: 503,
        data: { detail: { code: "DATABASE_NEEDS_UPDATE", message: "Cơ sở dữ liệu chưa chạy backend/init-db/07-domains.sql." } },
      },
    };
    api.listOfficialDomains.mockRejectedValueOnce(err);
    api.listMaliciousDomains.mockRejectedValueOnce(err);
    const user = userEvent.setup();
    render(<DomainsPanel onDone={vi.fn()} />);

    const alerts = await screen.findAllByRole("alert");
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toHaveTextContent("07-domains.sql");
    await user.click(within(alerts[0]).getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByRole("button", { name: /^bidv\.com\.vn/ })).toBeInTheDocument();
  });
});
