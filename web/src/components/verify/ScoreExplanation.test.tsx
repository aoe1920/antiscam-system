import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ScoreExplanation from "./ScoreExplanation";

describe("ScoreExplanation", () => {
  it("hiển thị nguyên điểm phạt, trọng số, điểm trừ, bằng chứng và dòng điều chỉnh từ máy chủ", () => {
    render(
      <ScoreExplanation
        explanation={{
          base_score: 100,
          components: [
            {
              key: "graph",
              label: "Liên kết đồ thị",
              penalty: 80,
              weight: 0.5,
              deduction: 40,
              evidence: ["Cách tố cáo đã duyệt 2 bước: 0900000511 → Tố cáo đã duyệt"],
            },
            {
              key: "community",
              label: "Báo cáo cộng đồng",
              penalty: 60,
              weight: 0.25,
              deduction: 15,
              evidence: ["2 tố cáo đã duyệt nêu 0900000511"],
            },
          ],
          adjustments: [
            {
              code: "REPORTED",
              label: "Bị nêu trực tiếp trong tố cáo đã duyệt nên luôn xếp mức Nguy hiểm",
              deduction: 30,
              risk_level: "CRITICAL",
            },
          ],
          final_score: 15,
          risk_level: "CRITICAL",
        }}
        penalties={null}
        accentColor="#ff7b7b"
      />,
    );

    expect(screen.getByText("Liên kết đồ thị")).toBeInTheDocument();
    expect(screen.getByText("Điểm phạt 80 · trọng số 50%")).toBeInTheDocument();
    expect(screen.getByText("−40")).toBeInTheDocument();
    expect(screen.getByText("Cách tố cáo đã duyệt 2 bước: 0900000511 → Tố cáo đã duyệt")).toBeInTheDocument();
    expect(screen.getByText("2 tố cáo đã duyệt nêu 0900000511")).toBeInTheDocument();
    expect(screen.getByText("Bị nêu trực tiếp trong tố cáo đã duyệt nên luôn xếp mức Nguy hiểm")).toBeInTheDocument();
    expect(screen.getByText("−30")).toBeInTheDocument();
    expect(screen.getByText("15")).toBeInTheDocument();
  });

  it("khi không có cây giải thích chi tiết thì dùng trọng số cấu hình mới thay vì số cứng", () => {
    render(
      <ScoreExplanation
        explanation={null}
        penalties={{ graph_penalty: 50, psychology_penalty: 0, community_penalty: 0, image_penalty: 0 }}
        config={{
          weights: { graph: 0.55, psychology: 0.15, community: 0.2, image: 0.1 },
          thresholds: { safe: 85, caution: 60, high_risk: 30 },
        }}
        accentColor="#ffa774"
      />,
    );

    expect(screen.getByText(/trọng số 55%/)).toBeInTheDocument();
    expect(screen.getByText(/trọng số 15%/)).toBeInTheDocument();
    expect(screen.queryByText(/trọng số 40%/)).not.toBeInTheDocument();
  });
});
