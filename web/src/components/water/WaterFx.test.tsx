import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WaterFx from "./WaterFx";

function setReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: reduce && q.includes("reduce"),
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function Page() {
  return (
    <>
      <WaterFx />
      <button data-drop>Phân tích</button>
      <button data-drop disabled>
        Vô hiệu
      </button>
      <div data-trail data-testid="card">
        Thẻ
      </div>
      <div data-trail="layer" data-testid="dock">
        <span className="trail-layer" data-testid="layer" />
        <a href="#x">Thẻ tab</a>
      </div>
    </>
  );
}

describe("WaterFx", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("bấm nút: giọt rơi ngay, sau đó loé sáng và 3 vòng sóng", () => {
    render(<Page />);
    const btn = screen.getByText("Phân tích");
    fireEvent.pointerDown(btn, { clientX: 10, clientY: 14 });
    const drop = btn.querySelector<HTMLElement>(".wfx-drop");
    expect(drop).not.toBeNull();
    // jsdom đặt khung phần tử tại (0,0) nên toạ độ trong phần tử bằng clientX/clientY
    expect(drop!.style.left).toBe("10px");
    expect(drop!.style.top).toBe("14px");
    expect(btn.querySelectorAll(".wfx-ring")).toHaveLength(0);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(btn.querySelectorAll(".wfx-splash")).toHaveLength(1);
    expect(btn.querySelectorAll(".wfx-ring")).toHaveLength(3);
  });

  it("không tạo hiệu ứng trên nút bị vô hiệu", () => {
    render(<Page />);
    const btn = screen.getByText("Vô hiệu");
    fireEvent.pointerDown(btn, { clientX: 5, clientY: 5 });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(btn.querySelector("[class^='wfx-']")).toBeNull();
  });

  it("không tạo hiệu ứng khi người dùng bật giảm chuyển động", () => {
    setReducedMotion(true);
    render(<Page />);
    const btn = screen.getByText("Phân tích");
    fireEvent.pointerDown(btn, { clientX: 5, clientY: 5 });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(btn.querySelector("[class^='wfx-']")).toBeNull();
  });

  it("bấm bằng bàn phím: giọt rơi vào giữa nút", () => {
    render(<Page />);
    const btn = screen.getByText("Phân tích");
    fireEvent.click(btn, { detail: 0 });
    expect(btn.querySelectorAll(".wfx-drop")).toHaveLength(1);
  });

  it("rê chuột: sinh vệt nước và cập nhật vị trí ánh sáng", () => {
    render(<Page />);
    const card = screen.getByTestId("card");
    fireEvent.pointerMove(card, { clientX: 20, clientY: 10, pointerType: "mouse" });
    expect(card.querySelectorAll(".wfx-wake")).toHaveLength(1);
    expect(card.style.getPropertyValue("--mx")).not.toBe("");
  });

  it("phần tử cần cuộn: vệt nước vẽ vào lớp phủ riêng, kể cả khi rê trên con của nó", () => {
    render(<Page />);
    const dock = screen.getByTestId("dock");
    const layer = screen.getByTestId("layer");
    fireEvent.pointerMove(screen.getByText("Thẻ tab"), { clientX: 30, clientY: 12, pointerType: "mouse" });
    expect(layer.querySelectorAll(".wfx-wake")).toHaveLength(1);
    expect(dock.querySelectorAll(":scope > .wfx-wake")).toHaveLength(0);
    expect(dock.style.getPropertyValue("--mx")).not.toBe("");
  });

  it("chạm trên màn cảm ứng không để lại vệt nước", () => {
    render(<Page />);
    const card = screen.getByTestId("card");
    fireEvent.pointerMove(card, { clientX: 20, clientY: 10, pointerType: "touch" });
    expect(card.querySelectorAll(".wfx-wake")).toHaveLength(0);
  });

  it("gỡ sự kiện khi unmount", () => {
    const { unmount } = render(<Page />);
    const btn = screen.getByText("Phân tích");
    unmount();
    document.body.appendChild(btn);
    fireEvent.pointerDown(btn, { clientX: 5, clientY: 5 });
    expect(btn.querySelectorAll(".wfx-drop")).toHaveLength(0);
    btn.remove();
  });
});
