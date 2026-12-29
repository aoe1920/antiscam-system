import {render, screen, waitFor,} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {describe, expect, it, vi,} from "vitest";
import DecisionSheet from "./DecisionSheet";

function renderSheet(
  onDecide = vi.fn(() => Promise.resolve()),
  onClose = vi.fn(),
) {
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
      onDecide={onDecide}
      onClose={onClose}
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

  describe("khi người dùng nhập ghi chú", () => {
    it("trim ghi chú trước khi gửi", async () => {
      const user = userEvent.setup();
      const onDecide = vi.fn(() => Promise.resolve());

      renderSheet(onDecide);

      await user.type(
        screen.getByLabelText(
          /Ghi chú cho quyết định/,
        ),
        "  cần kiểm tra thêm  ",
      );

      await user.click(
        screen.getByRole("button", {
          name: "Duyệt, gắn nhãn",
        }),
      );

      expect(onDecide).toHaveBeenCalledWith(
        "APPROVED",
        "cần kiểm tra thêm",
      );
    });
  });

  describe("khi đang lưu quyết định", () => {
    it("khóa hai nút trong lúc chờ API", async () => {
      const user = userEvent.setup();

      let finishRequest!: () => void;

      const onDecide = vi.fn(
        () =>
          new Promise<void>((resolve) => {
            finishRequest = resolve;
          }),
      );

      renderSheet(onDecide);

      await user.click(
        screen.getByRole("button", {
          name: "Duyệt, gắn nhãn",
        }),
      );

      expect(
        screen.getByRole("button", {
          name: "Đang lưu…",
        }),
      ).toBeDisabled();

      expect(
        screen.getByRole("button", {
          name: "Từ chối",
        }),
      ).toBeDisabled();

      finishRequest();

      await waitFor(() => {
        expect(onDecide).toHaveBeenCalledTimes(1);
      });
    });
  });
});