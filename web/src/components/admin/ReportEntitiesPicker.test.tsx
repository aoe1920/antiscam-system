import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ReportEntitiesPicker from "./ReportEntitiesPicker";

describe("ReportEntitiesPicker", () => {
  const main = { entity_type: "phone_number", entity_value: "0900000511" };
  const suggested = [
    { entity_type: "bank_account", entity_value: "190000000511" },
    { entity_type: "domain", entity_value: "trang-gia.xyz" },
  ];

  it("giữ khóa đối tượng chính và cho quản trị chọn hoặc bỏ đối tượng gợi ý", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { rerender } = render(
      <ReportEntitiesPicker
        main={main}
        suggested={suggested}
        selected={[main]}
        readOnly={false}
        onChange={onChange}
      />,
    );

    const boxes = screen.getAllByRole("checkbox");
    expect(boxes[0]).toBeChecked();
    expect(boxes[0]).toBeDisabled();
    expect(boxes[1]).not.toBeChecked();
    expect(boxes[2]).not.toBeChecked();

    await user.click(boxes[1]);
    expect(onChange).toHaveBeenCalledWith([main, suggested[0]]);

    rerender(
      <ReportEntitiesPicker
        main={main}
        suggested={suggested}
        selected={[main, suggested[0]]}
        readOnly={false}
        onChange={onChange}
      />,
    );
    await user.click(screen.getAllByRole("checkbox")[1]);
    expect(onChange).toHaveBeenLastCalledWith([main]);
  });

  it("chế độ chỉ đọc chỉ hiện đối tượng khác đã xác nhận, không có gợi ý", () => {
    render(
      <ReportEntitiesPicker
        main={main}
        suggested={[suggested[1]]}
        related={[suggested[0]]}
        selected={[main, suggested[0]]}
        readOnly={true}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByText("STK 190000000511")).toBeInTheDocument();
    expect(screen.queryByText("Website trang-gia.xyz")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("ẩn hoàn toàn khi không có gợi ý và không có đối tượng phụ", () => {
    const { container } = render(
      <ReportEntitiesPicker main={main} selected={[main]} readOnly={false} onChange={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
