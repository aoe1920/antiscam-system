import { describe, expect, it } from "vitest";
import { levelFromScore, rangeText, RISK, verifiedRiskOf } from "./risk";
import { DEFAULT_SCORING_CONFIG, parseScoringConfig, rangeForLevel } from "./scoringConfig";
import { fromVerification, fromVietQR } from "./verifyResult";
import { toLinkVerdict } from "./linkCheck";
import type { VerificationResponseData } from "./api";

const base: VerificationResponseData = {
  entity_type: "phone_number",
  entity_value: "0900000511",
  credit_score: 60,
  risk_level: "CAUTION",
  penalties: { graph_penalty: 50, psychology_penalty: 0, community_penalty: 0, image_penalty: 0 },
  detected_patterns: [],
  what_if_scenarios: [],
  trigger_sos: false,
  graph_depth: 0,
  message: "ok",
};

describe("parseScoringConfig", () => {
  it("nhận trọng số và ngưỡng hợp lệ từ máy chủ, bỏ trường lạ", () => {
    const cfg = parseScoringConfig({
      weights: { graph: 0.5, psychology: 0.2, community: 0.2, image: 0.1 },
      thresholds: { safe: 85, caution: 65, high_risk: 35 },
      secret_internal_flag: true,
    });
    expect(cfg).toEqual({
      weights: { graph: 0.5, psychology: 0.2, community: 0.2, image: 0.1 },
      thresholds: { safe: 85, caution: 65, high_risk: 35 },
    });
    expect("secret_internal_flag" in cfg).toBe(false);
  });

  it("rơi về số mặc định khi dữ liệu thiếu, hỏng hoặc tổng trọng số lệch", () => {
    expect(parseScoringConfig(null)).toEqual(DEFAULT_SCORING_CONFIG);
    expect(parseScoringConfig({})).toEqual(DEFAULT_SCORING_CONFIG);
    expect(
      parseScoringConfig({
        weights: { graph: 0.9, psychology: 0.2, community: 0.2, image: 0.1 },
        thresholds: { safe: 80, caution: 50, high_risk: 25 },
      }).weights,
    ).toEqual(DEFAULT_SCORING_CONFIG.weights);
    expect(
      parseScoringConfig({
        weights: DEFAULT_SCORING_CONFIG.weights,
        thresholds: { safe: 50, caution: 60, high_risk: 25 },
      }).thresholds,
    ).toEqual(DEFAULT_SCORING_CONFIG.thresholds);
  });
});

describe("ngưỡng điểm động", () => {
  const custom = { safe: 85, caution: 65, high_risk: 35 };

  it("levelFromScore và rangeText khớp với ngưỡng mới của máy chủ", () => {
    expect(levelFromScore(84, custom)).toBe("CAUTION");
    expect(levelFromScore(85, custom)).toBe("SAFE");
    expect(levelFromScore(64, custom)).toBe("HIGH_RISK");
    expect(levelFromScore(34, custom)).toBe("CRITICAL");
    expect(rangeForLevel("CAUTION", custom)).toBe("65–84");
    expect(rangeForLevel("HIGH_RISK", custom)).toBe("35–64");
    expect(rangeForLevel("CRITICAL", custom)).toBe("0–34");
    expect(rangeText(RISK.HIGH_RISK, 60, custom)).toBe("35–64");
    expect(verifiedRiskOf(undefined, 60, false, custom).level).toBe("HIGH_RISK");
  });

  it("fromVerification, fromVietQR và toLinkVerdict giữ đúng cây giải thích, đường đi và ẩn What-If khi An toàn", () => {
    const explanation = {
      base_score: 100,
      components: [
        { key: "graph", label: "Liên kết đồ thị", penalty: 80, weight: 0.5, deduction: 40, evidence: ["Cách tố cáo 2 bước"] },
      ],
      adjustments: [{ code: "LINKED_TO_REPORT", label: "Liên kết tố cáo đã duyệt", deduction: 0, risk_level: "CRITICAL" }],
      final_score: 60,
      risk_level: "CRITICAL",
    };
    const path = {
      steps: 2,
      nodes: [
        { id: "n0", type: "phone_number", label: "0900000511", incident_type: null, incident_label: null },
        { id: "n1", type: "report", label: "Tố cáo đã duyệt", incident_type: "DEPOSIT_SCAM", incident_label: "Lừa cọc" },
      ],
      edges: [{ source: "n0", target: "n1", label: "Bị nêu trong tố cáo" }],
    };

    const view = fromVerification({
      ...base,
      risk_level: "CRITICAL",
      score_explanation: explanation,
      graph_path: path,
      graph_note: null,
      what_if_scenarios: ["Bước 1: a", "Bước 2: b", "Bước 3: c"],
    });
    expect(view.scoreExplanation).toEqual(explanation);
    expect(view.graphPath).toEqual(path);
    expect(view.whatIf).toHaveLength(3);

    const safeView = fromVerification({
      ...base,
      credit_score: 95,
      risk_level: "SAFE",
      what_if_scenarios: ["Bước 1: không nên hiện"],
    });
    expect(safeView.whatIf).toEqual([]);

    const qr = fromVietQR({
      bank_name: "MBBank",
      account_number: "190000000511",
      account_verification: {
        credit_score: 15,
        risk_level: "CRITICAL",
        trigger_sos: true,
        score_explanation: explanation,
        graph_path: path,
        what_if_scenarios: ["Bước 1: x", "Bước 2: y", "Bước 3: z"],
      },
    });
    expect(qr.scoreExplanation).toEqual(explanation);
    expect(qr.graphPath).toEqual(path);
    expect(qr.whatIf).toHaveLength(3);

    const link = toLinkVerdict(
      "https://trang-gia.xyz",
      {
        normalized_url: "https://trang-gia.xyz/",
        is_malicious: false,
        url_penalty: 0,
        credit_score: 15,
        risk_level: "CRITICAL",
        score_explanation: explanation,
        graph_path: path,
        graph_note: "Tạm chưa xem được liên kết",
      },
      custom,
    );
    expect(link?.level).toBe("CRITICAL");
    expect(link?.score).toBe(15);
    expect(link?.graphNote).toBe("Tạm chưa xem được liên kết");
    expect(link?.graphPath).toEqual(path);
  });
});
