import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ResultDetail, { type GraphState } from "./ResultDetail";
import { RISK } from "@/lib/risk";
import type { ResultView } from "@/lib/verifyResult";
import type { GraphEdgeItem, GraphNodeItem } from "@/lib/api";

vi.mock("@/components/EntityGraphCanvas", () => ({
  EntityGraphCanvas: ({ nodes, edges }: { nodes: GraphNodeItem[]; edges: GraphEdgeItem[] }) => (
    <div data-testid="graph">
      {nodes.map((n) => n.value).join("|")} / {edges.map((e) => e.relationship).join("|")}
    </div>
  ),
}));

const viewOf = (over: Partial<ResultView> = {}): ResultView => ({
  risk: RISK.CRITICAL,
  score: 18,
  isWhitelisted: false,
  subject: "0365 862 273",
  message: "",
  tactics: [],
  penalties: null,
  whatIf: [],
  entities: [],
  phoneMeta: null,
  qr: null,
  graphKey: null,
  sos: false,
  reportHref: null,
  ...over,
});

const show = (over: Partial<ResultView> = {}, graph: GraphState = { state: "none" }) => render(<ResultDetail view={viewOf(over)} graph={graph} />);
const block = (title: string) => within(screen.getByRole("heading", { level: 3, name: title }).closest("section") as HTMLElement);
const valueOf = (title: string, term: string) => block(title).getByText(term).nextElementSibling;

const PENALTY = "Điểm trừ theo từng nguồn";
const QR = "Thông tin trong mã QR";
const PHONE = "Nhận diện đầu số & vùng";
const GRAPH = "Liên kết với thực thể khác";

describe("ResultDetail", () => {
  it("không có dữ liệu thì không hiện khối nào", () => {
    const { container } = show();
    expect(screen.queryAllByRole("heading")).toHaveLength(0);
    expect(container.firstElementChild).toBeEmptyDOMElement();
  });

  it("hiện lời giải thích của máy chủ", () => {
    show({ message: "Số này đã bị 12 người tố cáo." });
    expect(screen.getByText("Số này đã bị 12 người tố cáo.")).toBeInTheDocument();
  });

  describe("đầu số điện thoại", () => {
    const phoneMeta = { formatted: "0365 862 273", kind: "Di động", origin: "Viettel", advisory: "Đầu số này hay bị giả mạo." };

    it("hiện đủ định dạng, loại thuê bao, khu vực và lời khuyên", () => {
      show({ phoneMeta });
      expect(valueOf(PHONE, "Định dạng")).toHaveTextContent("0365 862 273");
      expect(valueOf(PHONE, "Loại thuê bao")).toHaveTextContent("Di động");
      expect(valueOf(PHONE, "Khu vực / Đầu số")).toHaveTextContent("Viettel");
      expect(block(PHONE).getByText("Đầu số này hay bị giả mạo.")).toBeInTheDocument();
    });

    it("không có lời khuyên thì không để lại đoạn trống", () => {
      show({ phoneMeta: { ...phoneMeta, advisory: null } });
      expect(screen.getByRole("heading", { name: PHONE }).closest("section")?.querySelector("p")).toBeNull();
    });
  });

  describe("mã QR", () => {
    it("hiện ngân hàng, số tài khoản, số tiền kiểu Việt Nam và nội dung", () => {
      show({ qr: { bankName: "Techcombank", account: "1903812940", amount: 1500000, purpose: "Dat coc phong" } });
      expect(valueOf(QR, "Ngân hàng")).toHaveTextContent("Techcombank");
      expect(valueOf(QR, "Số tài khoản")).toHaveTextContent("1903812940");
      expect(valueOf(QR, "Số tiền")).toHaveTextContent("1.500.000 đ");
      expect(valueOf(QR, "Nội dung")).toHaveTextContent("Dat coc phong");
    });

    it("thiếu thông tin thì nói rõ, không hiện dòng số tiền và nội dung", () => {
      show({ qr: { bankName: null, account: null, amount: null, purpose: null } });
      expect(valueOf(QR, "Ngân hàng")).toHaveTextContent("Không rõ");
      expect(valueOf(QR, "Số tài khoản")).toHaveTextContent("Không có");
      expect(block(QR).queryByText("Số tiền")).toBeNull();
      expect(block(QR).queryByText("Nội dung")).toBeNull();
    });

    it("số tiền bằng 0 vẫn hiện", () => {
      show({ qr: { bankName: "Techcombank", account: "1903812940", amount: 0, purpose: null } });
      expect(valueOf(QR, "Số tiền")).toHaveTextContent("0 đ");
    });
  });

  describe("điểm trừ", () => {
    const rows = () => block(PENALTY).getAllByRole("listitem");
    const bar = (row: HTMLElement) => row.querySelector<HTMLElement>("[aria-hidden='true'] > div") as HTMLElement;

    it("hiện bốn nguồn đúng thứ tự, kèm trọng số và điểm làm tròn", () => {
      show({ penalties: { graph_penalty: 80, psychology_penalty: 42.4, community_penalty: 42.5, image_penalty: 0 } });
      expect(rows().map((r) => r.textContent)).toEqual([
        "Liên kết đồ thị · trọng số 0,480",
        "Kịch bản thao túng · trọng số 0,2542",
        "Báo cáo cộng đồng · trọng số 0,243",
        "Ảnh trùng lặp · trọng số 0,150",
      ]);
    });

    it("thanh điểm dài theo điểm và dùng màu của mức rủi ro", () => {
      show({
        risk: { ...RISK.CRITICAL, color: "rgb(1, 2, 3)" },
        penalties: { graph_penalty: 80, psychology_penalty: 42.4, community_penalty: 0, image_penalty: 0 },
      });
      expect(bar(rows()[0]).style.width).toBe("80%");
      expect(bar(rows()[1]).style.width).toBe("42.4%");
      expect(bar(rows()[0]).style.background).toBe("rgb(1, 2, 3)");
    });

    it("điểm ngoài khoảng 0 đến 100 hoặc sai kiểu thì được chặn lại", () => {
      show({ penalties: { graph_penalty: 150, psychology_penalty: -20, community_penalty: Number.NaN, image_penalty: "hỏng" as unknown as number } });
      expect(rows().map((r) => within(r).getByText(/^\d+$/).textContent)).toEqual(["100", "0", "0", "0"]);
      expect(rows().map((r) => bar(r).style.width)).toEqual(["100%", "0%", "0%", "0%"]);
    });
  });

  it("vẫn hiện cảnh báo khi chỉ có một dấu hiệu thao túng", () => {
    show({ tactics: [{ code: "URGENCY", label: "Hối thúc, tạo khan hiếm giả" }] });
    const item = block("Dấu hiệu thao túng tâm lý").getByRole("listitem");
    expect(item).toHaveTextContent("Hối thúc, tạo khan hiếm giả");
  });

  it("liệt kê dấu hiệu thao túng theo đúng thứ tự", () => {
    show({
      tactics: [
        { code: "URGENCY", label: "Hối thúc, tạo khan hiếm giả" },
        { code: "DEPOSIT", label: "Đòi chuyển cọc hoặc phí trước" },
      ],
    });
    const items = block("Dấu hiệu thao túng tâm lý").getAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual(["Hối thúc, tạo khan hiếm giả", "Đòi chuyển cọc hoặc phí trước"]);
  });

  it("kịch bản có thể xảy ra là danh sách đánh số, giữ nguyên thứ tự", () => {
    show({ whatIf: ["Mất tiền cọc", "Bị đòi thêm phí", "Mất tiền cọc"] });
    const list = block("Nếu bạn làm theo, chuyện có thể diễn ra").getByRole("list");
    expect(list.tagName).toBe("OL");
    expect(within(list).getAllByRole("listitem").map((i) => i.textContent)).toEqual(["Mất tiền cọc", "Bị đòi thêm phí", "Mất tiền cọc"]);
  });

  it("gộp nhiều giá trị cùng loại trên một dòng", () => {
    show({
      entities: [
        { label: "Số điện thoại", values: ["0365 862 273", "0900 000 000"] },
        { label: "Đường dẫn", values: ["https://vi-du.test"] },
      ],
    });
    const title = "Thông tin tìm thấy trong nội dung";
    expect(valueOf(title, "Số điện thoại:")).toHaveTextContent("0365 862 273, 0900 000 000");
    expect(valueOf(title, "Đường dẫn:")).toHaveTextContent("https://vi-du.test");
  });

  describe("đồ thị liên kết", () => {
    it("đang tải thì báo đang tải", () => {
      show({}, { state: "loading" });
      expect(block(GRAPH).getByText("Đang tải đồ thị…")).toBeInTheDocument();
      expect(screen.queryByTestId("graph")).toBeNull();
    });

    it("tải lỗi thì báo chưa tải được", () => {
      show({}, { state: "error" });
      expect(block(GRAPH).getByText("Chưa tải được đồ thị liên kết.")).toBeInTheDocument();
      expect(screen.queryByText("Đang tải đồ thị…")).toBeNull();
    });

    it("có dữ liệu nhưng phần vẽ chưa nạp xong thì báo đang vẽ, nạp xong thì thay bằng đồ thị", async () => {
      vi.resetModules();
      const { default: FreshResultDetail } = await import("./ResultDetail");
      render(<FreshResultDetail view={viewOf()} graph={{ state: "ready", nodes: [], edges: [] }} />);
      expect(block(GRAPH).getByText("Đang vẽ đồ thị…")).toBeInTheDocument();
      expect(screen.queryByText("Đang tải đồ thị…")).toBeNull();
      expect(screen.queryByTestId("graph")).toBeNull();
      expect(await block(GRAPH).findByTestId("graph")).toBeInTheDocument();
      expect(screen.queryByText("Đang vẽ đồ thị…")).toBeNull();
    });

    it("tải xong thì vẽ đúng thực thể và liên kết", async () => {
      show(
        {},
        {
          state: "ready",
          nodes: [
            { id: "p1", label: "SĐT", value: "0365862273", is_violation: true },
            { id: "b1", label: "STK", value: "1903812940", is_violation: false },
          ],
          edges: [{ source: "p1", target: "b1", relationship: "DÙNG CHUNG" }],
        },
      );
      expect(await block(GRAPH).findByTestId("graph")).toHaveTextContent("0365862273|1903812940 / DÙNG CHUNG");
      expect(screen.queryByText("Chưa tải được đồ thị liên kết.")).toBeNull();
    });
  });
});
