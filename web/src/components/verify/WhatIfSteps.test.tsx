import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import WhatIfSteps from "./WhatIfSteps";

describe("WhatIfSteps", () => {
  it("hiện đủ 3 bước theo thứ tự mà không lặp chữ Bước", () => {
    render(
      <WhatIfSteps
        riskLevel="CRITICAL"
        steps={[
          "Bước 1: Người gọi tự xưng nhân viên ngân hàng.",
          "Bước 2: Hối thúc bạn không kịp hỏi người nhà.",
          "Bước 3: Bảo đọc mã OTP rồi chặn số.",
        ]}
      />,
    );

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Người gọi tự xưng nhân viên ngân hàng.");
    expect(items[1]).toHaveTextContent("Hối thúc bạn không kịp hỏi người nhà.");
    expect(items[2]).toHaveTextContent("Bảo đọc mã OTP rồi chặn số.");
  });

  it("ẩn hoàn toàn khi mức An toàn", () => {
    const { container } = render(
      <WhatIfSteps riskLevel="SAFE" steps={["Bước 1: a", "Bước 2: b", "Bước 3: c"]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
