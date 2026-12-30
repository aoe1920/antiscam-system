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

  describe("khi API thất bại", () => {
    it("hiển thị lỗi API", async () => {
      const user = userEvent.setup();

      const onDecide = vi.fn()
        .mockRejectedValueOnce(
          new Error("API hỏng"),
        );

      renderSheet(onDecide);

      await user.click(
        screen.getByRole("button", {
          name: "Từ chối",
        }),
      );

      expect(
        await screen.findByRole("alert"),
      ).toHaveTextContent(
        "Không kết nối được máy chủ kiểm chứng",
      );
    });

    it("hiển thị lỗi dự phòng", async () => {
      const user = userEvent.setup();

      const onDecide = vi.fn()
        .mockRejectedValueOnce(null);

      renderSheet(onDecide);

      await user.click(
        screen.getByRole("button", {
          name: "Từ chối",
        }),
      );

      expect(
        await screen.findByRole("alert"),
      ).toHaveTextContent(
        "Chưa lưu được quyết định. Thử lại sau ít phút.",
      );
    });
  });

  describe("khi ở chế độ chỉ đọc", () => {
    it("ẩn ô ghi chú và nút quyết định", () => {
      render(
        <DecisionSheet
          open
          title="RPT-002"
          readOnly
          choices={[
            {
              decision: "A",
              label: "A",
              tone: "ok",
            },
            {
              decision: "B",
              label: "B",
              tone: "no",
            },
          ]}
          onDecide={vi.fn()}
          onClose={vi.fn()}
        >
          <p>Đã xử lý</p>
        </DecisionSheet>,
      );

      expect(
        screen.queryByLabelText(
          /Ghi chú cho quyết định/,
        ),
      ).not.toBeInTheDocument();

      expect(
        screen.queryByRole("button", {
          name: "A",
        }),
      ).not.toBeInTheDocument();

      expect(
        screen.queryByRole("button", {
          name: "B",
        }),
      ).not.toBeInTheDocument();
    });
  });
});