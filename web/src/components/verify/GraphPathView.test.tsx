import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import GraphPathView from "./GraphPathView";

describe("GraphPathView", () => {
  it("hiển thị rõ đường đi ngắn nhất gồm nút, cạnh và loại lừa đảo", () => {
    render(
      <GraphPathView
        path={{
          steps: 2,
          nodes: [
            { id: "n0", type: "bank_account", label: "190000000702", incident_type: null, incident_label: null },
            { id: "n1", type: "phone_number", label: "0900000701", incident_type: null, incident_label: null },
            { id: "n2", type: "report", label: "Tố cáo đã duyệt", incident_type: "DEPOSIT_SCAM", incident_label: "Lừa cọc" },
          ],
          edges: [
            { source: "n0", target: "n1", label: "Chung thông tin liên hệ" },
            { source: "n1", target: "n2", label: "Bị nêu trong tố cáo" },
          ],
        }}
        note={null}
      />,
    );

    expect(screen.getByText(/2 bước/)).toBeInTheDocument();
    expect(screen.getByText("190000000702")).toBeInTheDocument();
    expect(screen.getByText("0900 000 701")).toBeInTheDocument();
    expect(screen.getByText("Tố cáo đã duyệt (Lừa cọc)")).toBeInTheDocument();
    expect(screen.getByText("Chung thông tin liên hệ")).toBeInTheDocument();
    expect(screen.getByText("Bị nêu trong tố cáo")).toBeInTheDocument();
  });

  it("hiện rõ thông báo khi máy chủ tạm chưa xem được liên kết", () => {
    render(
      <GraphPathView
        path={null}
        note="Hiện chưa xem được các mối liên kết với tố cáo khác. Kết quả này chỉ dựa trên danh sách đã bị tố cáo."
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("chưa xem được các mối liên kết");
  });
});
