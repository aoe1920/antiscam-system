import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  api: {
    fetchScoringConfig: vi.fn(),
    fetchHistory: vi.fn(),
    verifyEntity: vi.fn(),
    verifyPost: vi.fn(),
    verifyUrl: vi.fn(),
    verifyVietQR: vi.fn(),
    decodeQrImage: vi.fn(),
    verifyImagePhash: vi.fn(),
    fetchEntityGraph: vi.fn(),
    sos: { trigger: vi.fn() },
  },
  search: { current: new URLSearchParams("type=phone") },
}));

vi.mock("@/lib/api", async () => ({
  HISTORY_MAX: 100,
  smartGuardApi: h.api,
  currentUserKey: (await vi.importActual<typeof import("@/lib/api")>("@/lib/api")).currentUserKey,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => h.search.current,
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/verify",
}));
vi.mock("next/dynamic", () => ({
  default: () => () => <div data-testid="graph">Đồ thị</div>,
}));

import VerifyPage from "./page";
import { clearSession } from "@/lib/auth";
import { LOCAL_HISTORY_KEY } from "@/lib/localHistory";

describe("VerifyPage với trọng số động, cây giải thích, What-If và đường đi", () => {
  beforeEach(() => {
    clearSession();
    localStorage.removeItem(LOCAL_HISTORY_KEY);
    h.api.fetchHistory.mockResolvedValue([]);
    h.api.fetchEntityGraph.mockResolvedValue({ nodes: [], edges: [] });
  });
  afterEach(() => {
    Object.values(h.api).forEach((f) => "mockReset" in f && f.mockReset());
    h.api.sos.trigger.mockReset();
  });

  it("hiển thị ngưỡng, trọng số mới, cây giải thích, 3 bước What-If và đường đi từ máy chủ", async () => {
    h.api.fetchScoringConfig.mockResolvedValue({
      weights: { graph: 0.5, psychology: 0.2, community: 0.2, image: 0.1 },
      thresholds: { safe: 85, caution: 60, high_risk: 30 },
    });
    h.api.verifyEntity.mockResolvedValue({
      entity_type: "phone_number",
      entity_value: "0900000701",
      credit_score: 15,
      risk_level: "CRITICAL",
      penalties: { graph_penalty: 80, psychology_penalty: 0, community_penalty: 60, image_penalty: 0 },
      detected_patterns: [],
      detected_tactics: [],
      what_if_scenarios: [
        "Bước 1: Người gọi tự xưng công an.",
        "Bước 2: Hối thúc không kể cho ai.",
        "Bước 3: Bảo chuyển tiền rồi chặn số.",
      ],
      trigger_sos: true,
      graph_depth: 2,
      message: "Thẩm định nhanh hoàn tất",
      score_explanation: {
        base_score: 100,
        components: [
          {
            key: "graph",
            label: "Liên kết đồ thị",
            penalty: 80,
            weight: 0.5,
            deduction: 40,
            evidence: ["Cách tố cáo đã duyệt 2 bước: 0900000701 → 190000000702 → Tố cáo đã duyệt"],
          },
          { key: "psychology", label: "Kịch bản thao túng", penalty: 0, weight: 0.2, deduction: 0, evidence: [] },
          {
            key: "community",
            label: "Báo cáo cộng đồng",
            penalty: 60,
            weight: 0.2,
            deduction: 12,
            evidence: ["0900000701 có liên hệ với tố cáo của cộng đồng"],
          },
          { key: "image", label: "Ảnh trùng lặp", penalty: 0, weight: 0.1, deduction: 0, evidence: [] },
        ],
        adjustments: [
          {
            code: "LINKED_TO_REPORT",
            label: "Chỉ cách tố cáo đã duyệt 2 bước nên luôn xếp mức Nguy hiểm",
            deduction: 33,
            risk_level: "CRITICAL",
          },
        ],
        final_score: 15,
        risk_level: "CRITICAL",
      },
      graph_path: {
        steps: 2,
        nodes: [
          { id: "n0", type: "phone_number", label: "0900000701", incident_type: null, incident_label: null },
          { id: "n1", type: "bank_account", label: "190000000702", incident_type: null, incident_label: null },
          { id: "n2", type: "report", label: "Tố cáo đã duyệt", incident_type: "DEPOSIT_SCAM", incident_label: "Lừa cọc" },
        ],
        edges: [
          { source: "n0", target: "n1", label: "Chung thông tin liên hệ" },
          { source: "n1", target: "n2", label: "Bị nêu trong tố cáo" },
        ],
      },
      graph_note: null,
    });

    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0900000701");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));

    expect(await screen.findByText("Nguy hiểm · 0–29")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Xem chi tiết" }));
    const sheet = screen.getByRole("dialog");

    expect(within(sheet).getByText("Điểm phạt 80 · trọng số 50%")).toBeInTheDocument();
    expect(within(sheet).getByText("−40")).toBeInTheDocument();
    expect(within(sheet).getByText("Người gọi tự xưng công an.")).toBeInTheDocument();
    expect(within(sheet).getByText("Bảo chuyển tiền rồi chặn số.")).toBeInTheDocument();
    expect(within(sheet).getByText("Chung thông tin liên hệ")).toBeInTheDocument();
    expect(within(sheet).getByText("Tố cáo đã duyệt (Lừa cọc)")).toBeInTheDocument();
  });

  it("không lấy được cấu hình vẫn chạy với số mặc định và hiện ghi chú khi Neo4j ngắt", async () => {
    h.api.fetchScoringConfig.mockRejectedValue(new Error("down"));
    h.api.verifyEntity.mockResolvedValue({
      entity_type: "phone_number",
      entity_value: "0900000709",
      credit_score: 15,
      risk_level: "CRITICAL",
      penalties: { graph_penalty: 100, psychology_penalty: 0, community_penalty: 60, image_penalty: 0 },
      detected_patterns: [],
      what_if_scenarios: [],
      trigger_sos: true,
      graph_depth: 1,
      message: "Thẩm định nhanh hoàn tất",
      graph_path: null,
      graph_note: "Hiện chưa xem được các mối liên kết với tố cáo khác. Kết quả này chỉ dựa trên danh sách đã bị tố cáo.",
    });

    const user = userEvent.setup();
    render(<VerifyPage />);
    await user.type(screen.getByLabelText(/Số điện thoại cần kiểm tra/), "0900000709");
    await user.click(screen.getByRole("button", { name: "Kiểm tra" }));

    expect(await screen.findByText("Nguy hiểm · 0–24")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Xem chi tiết" }));
    const sheet = screen.getByRole("dialog");

    expect(within(sheet).getByText(/trọng số 40%/)).toBeInTheDocument();
    expect(within(sheet).getByText(/chưa xem được các mối liên kết với tố cáo khác/)).toBeInTheDocument();
  });
});
