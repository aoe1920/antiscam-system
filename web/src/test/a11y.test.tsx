import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";

const h = vi.hoisted(() => ({ search: { current: new URLSearchParams() } }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => h.search.current,
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/",
}));
vi.mock("next/dynamic", () => ({ default: () => () => <div>đồ thị</div> }));
vi.mock("@/lib/api", () => ({
  HISTORY_MAX: 100,
  currentUserKey: () => undefined,
  authApi: { login: async () => Promise.reject(new Error("x")), register: async () => Promise.reject(new Error("x")) },
  smartGuardApi: {
    fetchHistory: async () => [{ id: "1", entity_type: "bank_account", entity_value: "1029384756", credit_score: 12, risk_level: "CRITICAL", created_at: new Date().toISOString() }],
    verifyEntity: async () => ({
      entity_type: "phone_number", entity_value: "0987654321", credit_score: 18.5, risk_level: "CRITICAL",
      penalties: { graph_penalty: 80, psychology_penalty: 70, community_penalty: 60, image_penalty: 0 },
      detected_patterns: [], detected_tactics: ["URGENCY"], what_if_scenarios: ["Bước 1"], trigger_sos: true, graph_depth: 1, message: "Nguy hiểm",
    }),
    fetchEntityGraph: async () => ({ nodes: [{ id: "a" }], edges: [] }),
    fetchNearbyAlerts: async () => [{ id: "rep_1", title: "Lừa cọc phòng Q.5", distance_meters: 420, risk_level: "CRITICAL" }],
    admin: {
      reports: async () => [{ report_id: "rep_1", entity_type: "bank_account", entity_value: "1029384756", incident_type: "DEPOSIT_SCAM", description: "x", status: "PENDING_VERIFICATION" }],
      receiptCheck: async () => ({ checked: false, saved: false, result: null, reported_account: "1029384756", receipt_account: null, partial: false, checked_at: null }),
      runReceiptCheck: async () => ({ checked: false, saved: false, result: null, reported_account: "1029384756", receipt_account: null, partial: false, checked_at: null }),
      disputes: async () => [{ dispute_id: "dsp_1", report_id: "rep_1", applicant_name: "A", applicant_phone: "0987", reason: "r", status: "PROCESSING", deadline_at: new Date().toISOString() }],
      configs: async () => ({ w_graph: 0.4, w_payment: 0.25, w_script: 0.2, w_image: 0.15, threshold_safe: 80, threshold_caution: 50, threshold_high_risk: 25 }),
      banks: async () => [{ bin: "970436", code: "VCB", short_name: "Vietcombank", name: "NH Ngoại Thương", account_no_regex: "^[0-9]{10,13}$", is_napas_supported: true, is_active: true }],
      users: async () => ({
        items: [{ user_id: "u-lan", full_name: "Trần Lan", phone_masked: "090****001", role: "user", status: "active", suspended_until: null, created_at: null, is_me: false }],
        total: 1,
        page_size: 20,
      }),
      auditLogs: async () => [{ id: "l1", action: "MODERATE_REPORT", target_table: "scam_reports", target_id: "rep_1", created_at: new Date().toISOString() }],
    },
  },
}));

import TopBar from "@/components/shell/TopBar";
import OverviewPage from "@/app/page";
import VerifyPage from "@/app/verify/page";
import ReportPage from "@/app/report/page";
import AdminPage from "@/app/admin/page";
import LoginPage from "@/app/login/page";
import { clearSession, saveSession } from "@/lib/auth";

function nameMismatches() {
  const norm = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();
  return Array.from(document.querySelectorAll<HTMLElement>("button[aria-label], a[aria-label], [role=switch][aria-label]"))
    .filter((el) => {
      const visible = norm(Array.from(el.childNodes).filter((n) => !(n instanceof HTMLElement && (n.getAttribute("aria-hidden") === "true" || n.classList.contains("sr-only")))).map((n) => n.textContent ?? "").join(" "));
      return visible !== "" && !norm(el.getAttribute("aria-label") ?? "").includes(visible);
    })
    .map((el) => `label-content-name-mismatch: "${el.getAttribute("aria-label")}" thiếu "${el.textContent?.trim()}"`);
}

async function violations() {
  const r = await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  return [...r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), ...nameMismatches()];
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar />
      <main id="main">{children}</main>
    </>
  );
}

describe("axe: không có vi phạm khả năng truy cập", () => {
  beforeEach(() => {
    h.search.current = new URLSearchParams();
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Tổng quan và chuông thông báo đang mở", async () => {
    saveSession({ token: "t", user: { user_id: "u-1", full_name: "A", phone: "0912345678", role: "user" }, expiresAt: Date.now() + 3_600_000 });
    const user = userEvent.setup();
    render(<Shell><OverviewPage /></Shell>);
    await screen.findByRole("button", { name: /Nguy hiểm 1 / });
    await user.click(screen.getByRole("button", { name: "Thông báo" }));
    await screen.findByRole("list", { name: "Danh sách cảnh báo" });
    await within(screen.getByRole("region", { name: "Bản đồ cảnh báo 3 km" })).findByText("Lừa cọc phòng Q.5");
    expect(await violations()).toEqual([]);
    clearSession();
  });

  it("Kiểm chứng: có kết quả và bảng chi tiết đang mở", async () => {
    h.search.current = new URLSearchParams("type=phone");
    const user = userEvent.setup();
    render(<Shell><VerifyPage /></Shell>);
    await user.type(screen.getByRole("textbox"), "0987654321");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));
    await screen.findByTestId("result-score");
    expect(await violations()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Xem chi tiết" }));
    expect(await violations()).toEqual([]);
  });

  it("Tố cáo: lỗi ở cả ba bước", async () => {
    const user = userEvent.setup();
    render(<Shell><ReportPage /></Shell>);
    await user.click(screen.getByRole("button", { name: "Tiếp tục" }));
    expect(await violations()).toEqual([]);
    await user.type(screen.getByRole("textbox"), "1029384756");
    await user.click(screen.getByRole("button", { name: "Tiếp tục" }));
    await user.click(screen.getByRole("button", { name: "Tiếp tục" }));
    expect(await violations()).toEqual([]);
  });

  it("Khiếu nại có lỗi", async () => {
    h.search.current = new URLSearchParams("tab=dispute");
    const user = userEvent.setup();
    render(<Shell><ReportPage /></Shell>);
    await user.click(screen.getByRole("button", { name: "Gửi khiếu nại" }));
    expect(await violations()).toEqual([]);
  });

  it("Xem kết quả khiếu nại có lỗi", async () => {
    h.search.current = new URLSearchParams("tab=track");
    const user = userEvent.setup();
    render(<Shell><ReportPage /></Shell>);
    await user.click(screen.getByRole("button", { name: "Xem kết quả" }));
    expect(await violations()).toEqual([]);
  });

  it("Đăng nhập và Đăng ký có lỗi", async () => {
    const user = userEvent.setup();
    render(<Shell><LoginPage /></Shell>);
    await user.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(await violations()).toEqual([]);
    await user.click(screen.getByRole("radio", { name: "Đăng ký" }));
    await user.click(screen.getByRole("button", { name: "Đăng ký" }));
    expect(await violations()).toEqual([]);
  });

  it("Quản trị khi chưa đăng nhập", async () => {
    render(<Shell><AdminPage /></Shell>);
    await screen.findByRole("heading", { name: "Trang dành cho quản trị viên" });
    expect(await violations()).toEqual([]);
  });

  describe("đã đăng nhập tài khoản quản trị", () => {
    beforeEach(() => {
      saveSession({ token: "t-admin", user: { user_id: "a-1", full_name: "Quản Trị", phone: "0900000000", role: "admin" }, expiresAt: Date.now() + 3_600_000 });
    });
    afterEach(() => {
      clearSession();
    });

    it("Bảng tài khoản đang mở", async () => {
      const user = userEvent.setup();
      render(<Shell><LoginPage /></Shell>);
      await user.click(screen.getByRole("button", { name: "Tài khoản" }));
      expect(await violations()).toEqual([]);
    });

    for (const tab of ["reports", "disputes", "scoring", "banks", "users", "audit"]) {
      it(`Quản trị: tab ${tab}`, async () => {
        h.search.current = new URLSearchParams(`tab=${tab}`);
        render(<Shell><AdminPage /></Shell>);
        await screen.findByRole("heading", { level: 2 });
        expect(await violations()).toEqual([]);
      });
    }

    it("Quản trị: tab Tài khoản có lỗi, đang chọn khóa vĩnh viễn", async () => {
      h.search.current = new URLSearchParams("tab=users");
      const user = userEvent.setup();
      render(<Shell><AdminPage /></Shell>);
      await user.click(await screen.findByRole("button", { name: /^Khóa Trần Lan/ }));
      await user.click(await screen.findByRole("radio", { name: "Khóa vĩnh viễn" }));
      await user.click(screen.getByRole("button", { name: "Khóa vĩnh viễn" }));
      expect(await violations()).toEqual([]);
    });

    it("Quản trị: bảng sửa ngân hàng đang mở", async () => {
      h.search.current = new URLSearchParams("tab=banks");
      const user = userEvent.setup();
      render(<Shell><AdminPage /></Shell>);
      await user.click(await screen.findByRole("button", { name: /Vietcombank/ }));
      await user.click(screen.getByRole("button", { name: "Lưu ngân hàng" }));
      expect(await violations()).toEqual([]);
    });

    it("Quản trị: bảng quyết định đang mở", async () => {
      const user = userEvent.setup();
      render(<Shell><AdminPage /></Shell>);
      await user.click(await screen.findByRole("button", { name: /rep_1/ }));
      expect(await violations()).toEqual([]);
    });
  });
});
