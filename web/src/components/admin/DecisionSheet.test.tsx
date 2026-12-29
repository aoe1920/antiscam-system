import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DecisionSheet from "./DecisionSheet";

function renderSheet() {
  return render(
    <DecisionSheet
      open
      title="RPT-001"
      subtitle="STK 0123456789"
      readOnly={false}
      warning="Cảnh báo"
      choices={[
        {
          decision: "APPROVED",
          label: "Duyệt, gắn nhãn",
          tone: "ok",
        },
        {
          decision: "REJECTED",
          label: "Từ chối",
          tone: "no",
        },
      ]}
      onDecide={vi.fn()}
      onClose={vi.fn()}
    >
      <p>Nội dung báo cáo</p>
    </DecisionSheet>,
  );
}

describe("DecisionSheet", () => {
  describe("khi mở sheet", () => {
    it("hiển thị thông tin và các nút quyết định", () => {
      renderSheet();

      expect(
        screen.getByRole("dialog", {
          name: "RPT-001",
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByText("STK 0123456789"),
      ).toBeInTheDocument();

      expect(
        screen.getByText("Nội dung báo cáo"),
      ).toBeInTheDocument();

      expect(
        screen.getByText("Cảnh báo"),
      ).toBeInTheDocument();

      expect(
        screen.getByText("0/500"),
      ).toBeInTheDocument();

      expect(
        screen.getByRole("button", {
          name: "Duyệt, gắn nhãn",
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByRole("button", {
          name: "Từ chối",
        }),
      ).toBeInTheDocument();
    });
  });
});