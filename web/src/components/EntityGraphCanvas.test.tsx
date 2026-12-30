import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import cytoscape from "cytoscape";
import { EntityGraphCanvas } from "./EntityGraphCanvas";
import type { GraphEdgeItem, GraphNodeItem } from "@/lib/api";

const destroy = vi.fn();

vi.mock("cytoscape", () => ({ default: vi.fn(() => ({ destroy })) }));

const nodes: GraphNodeItem[] = [
  { id: "p1", label: "SĐT", value: "0365862273", is_violation: true },
  { id: "b1", label: "STK", value: "1903812940", is_violation: false },
];
const edges: GraphEdgeItem[] = [{ source: "p1", target: "b1", relationship: "DÙNG CHUNG" }];

const optionsOf = (call = 0) => vi.mocked(cytoscape).mock.calls[call][0] as any;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("EntityGraphCanvas", () => {
  it("không có thực thể nào thì báo chưa thấy liên kết và không vẽ đồ thị", () => {
    render(<EntityGraphCanvas nodes={[]} edges={[]} />);
    expect(screen.getByText("Chưa thấy liên kết nào với thực thể khác.")).toBeInTheDocument();
    expect(screen.queryByRole("img")).toBeNull();
    expect(cytoscape).not.toHaveBeenCalled();
  });

  it("luôn hiện chú thích hai màu", () => {
    const { rerender } = render(<EntityGraphCanvas nodes={[]} edges={[]} />);
    expect(screen.getByText("Đã bị tố cáo")).toBeInTheDocument();
    expect(screen.getByText("Thực thể liên quan")).toBeInTheDocument();
    rerender(<EntityGraphCanvas nodes={nodes} edges={edges} />);
    expect(screen.getByText("Đã bị tố cáo")).toBeInTheDocument();
    expect(screen.getByText("Thực thể liên quan")).toBeInTheDocument();
  });

  it("đọc được số thực thể và số liên kết cho trình đọc màn hình", () => {
    render(<EntityGraphCanvas nodes={nodes} edges={edges} />);
    expect(screen.getByRole("img", { name: "Đồ thị liên kết: 2 thực thể, 1 liên kết" })).toBeInTheDocument();
    expect(screen.queryByText("Chưa thấy liên kết nào với thực thể khác.")).toBeNull();
  });

  it("vẽ vào đúng khung và chuyển đủ thực thể, liên kết sang cytoscape", () => {
    render(<EntityGraphCanvas nodes={nodes} edges={edges} />);
    expect(cytoscape).toHaveBeenCalledTimes(1);
    expect(optionsOf().container).toBe(screen.getByRole("img"));
    expect(optionsOf().elements).toEqual([
      { data: { id: "p1", label: "SĐT\n0365862273", violation: "yes" } },
      { data: { id: "b1", label: "STK\n1903812940", violation: "no" } },
      { data: { id: "e_0", source: "p1", target: "b1", label: "DÙNG CHUNG" } },
    ]);
  });

  it("hai liên kết giữa cùng một cặp vẫn có mã riêng", () => {
    render(<EntityGraphCanvas nodes={nodes} edges={[...edges, { source: "p1", target: "b1", relationship: "CÙNG TỐ CÁO" }]} />);
    const ids = optionsOf()
      .elements.map((e: any) => e.data.id)
      .filter((id: string) => id.startsWith("e_"));
    expect(ids).toEqual(["e_0", "e_1"]);
  });

  it("thực thể bị tố cáo có màu khác, trùng với màu trong chú thích", () => {
    render(<EntityGraphCanvas nodes={nodes} edges={edges} />);
    const styleOf = (selector: string) => optionsOf().style.find((s: any) => s.selector === selector).style;
    expect(styleOf('node[violation = "yes"]')["background-color"]).toBe("#ff7b7b");
    expect(styleOf("node")["background-color"]).toBe("#8eeaff");
    expect(screen.getByText("Đã bị tố cáo").firstElementChild).toHaveClass("bg-[#ff7b7b]");
    expect(screen.getByText("Thực thể liên quan").firstElementChild).toHaveClass("bg-[#8eeaff]");
  });

  describe("hướng của liên kết", () => {
    it("đường liên kết có mũi tên ở phía đích", () => {
      render(<EntityGraphCanvas nodes={nodes} edges={edges} />);
      const edgeStyle = optionsOf().style.find((s: any) => s.selector === "edge").style;
      expect(edgeStyle["target-arrow-shape"]).toBe("triangle");
    });

    it("bố cục xếp tầng theo chiều của liên kết", () => {
      render(<EntityGraphCanvas nodes={nodes} edges={edges} />);
      expect(optionsOf().layout).toMatchObject({ name: "breadthfirst", directed: true });
    });
  });

  it("rời trang thì huỷ đồ thị", () => {
    const { unmount } = render(<EntityGraphCanvas nodes={nodes} edges={edges} />);
    expect(destroy).not.toHaveBeenCalled();
    unmount();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("dữ liệu đổi thì huỷ đồ thị cũ rồi vẽ lại, dữ liệu giữ nguyên thì không vẽ lại", () => {
    const { rerender } = render(<EntityGraphCanvas nodes={nodes} edges={edges} />);
    rerender(<EntityGraphCanvas nodes={nodes} edges={edges} />);
    expect(cytoscape).toHaveBeenCalledTimes(1);
    rerender(<EntityGraphCanvas nodes={[nodes[0]]} edges={[]} />);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(cytoscape).toHaveBeenCalledTimes(2);
    expect(optionsOf(1).elements).toHaveLength(1);
  });

  it("vẽ lại khi chỉ trạng thái tố cáo của thực thể thay đổi", () => {
    const { rerender } = render(<EntityGraphCanvas nodes={nodes} edges={edges} />);
    const updatedNodes = [nodes[0], { ...nodes[1], is_violation: true }];

    rerender(<EntityGraphCanvas nodes={updatedNodes} edges={edges} />);

    expect(destroy).toHaveBeenCalledTimes(1);
    expect(cytoscape).toHaveBeenCalledTimes(2);
    expect(optionsOf(1).elements).toContainEqual({
      data: { id: "b1", label: "STK\n1903812940", violation: "yes" },
    });
  });

  it("chỉ liên kết đổi, thực thể giữ nguyên thì vẫn huỷ đồ thị cũ và vẽ lại theo liên kết mới", () => {
    const { rerender } = render(<EntityGraphCanvas nodes={nodes} edges={edges} />);
    rerender(<EntityGraphCanvas nodes={nodes} edges={[{ source: "b1", target: "p1", relationship: "CHUYỂN TIỀN" }]} />);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(cytoscape).toHaveBeenCalledTimes(2);
    expect(destroy.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(cytoscape).mock.invocationCallOrder[1]);
    expect(optionsOf(1).elements).toEqual([
      { data: { id: "p1", label: "SĐT\n0365862273", violation: "yes" } },
      { data: { id: "b1", label: "STK\n1903812940", violation: "no" } },
      { data: { id: "e_0", source: "b1", target: "p1", label: "CHUYỂN TIỀN" } },
    ]);
  });

  it("dữ liệu về rỗng thì huỷ đồ thị và hiện lại câu thông báo", () => {
    const { rerender } = render(<EntityGraphCanvas nodes={nodes} edges={edges} />);
    rerender(<EntityGraphCanvas nodes={[]} edges={[]} />);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(cytoscape).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Chưa thấy liên kết nào với thực thể khác.")).toBeInTheDocument();
  });
});
