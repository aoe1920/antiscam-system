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
      <p data-testid="bg">Nền</p>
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

  it("rê trên nền: vân nước lan ở lớp mặt hồ, không chen vào nội dung", () => {
    const { container } = render(<Page />);
    const bg = screen.getByTestId("bg");
    const sea = container.querySelector<HTMLElement>(".sea-fx")!;
    expect(sea).toHaveAttribute("aria-hidden", "true");
    fireEvent.pointerMove(bg, { clientX: 120, clientY: 80, pointerType: "mouse" });
    const ripple = sea.querySelector<HTMLElement>(".wfx-ripple");
    expect(ripple).not.toBeNull();
    expect(ripple!.style.left).toBe("120px");
    expect(ripple!.style.top).toBe("80px");
    expect(bg.querySelector("[class^='wfx-']")).toBeNull();
  });

  it("vân trên nền thưa hơn vệt trên kính: dịch chuyển ngắn không sinh thêm", () => {
    const { container } = render(<Page />);
    const bg = screen.getByTestId("bg");
    const sea = container.querySelector<HTMLElement>(".sea-fx")!;
    const now = vi.spyOn(performance, "now");
    now.mockReturnValue(1000);
    fireEvent.pointerMove(bg, { clientX: 100, clientY: 100, pointerType: "mouse" });
    now.mockReturnValue(1200);
    fireEvent.pointerMove(bg, { clientX: 115, clientY: 100, pointerType: "mouse" });
    expect(sea.querySelectorAll(".wfx-ripple")).toHaveLength(1);
    now.mockReturnValue(1400);
    fireEvent.pointerMove(bg, { clientX: 160, clientY: 100, pointerType: "mouse" });
    expect(sea.querySelectorAll(".wfx-ripple")).toHaveLength(2);
    now.mockRestore();
  });

  it("giảm chuyển động hoặc màn cảm ứng: không có vân trên nền", () => {
    const { container } = render(<Page />);
    const bg = screen.getByTestId("bg");
    const sea = container.querySelector<HTMLElement>(".sea-fx")!;
    fireEvent.pointerMove(bg, { clientX: 10, clientY: 10, pointerType: "touch" });
    setReducedMotion(true);
    fireEvent.pointerMove(bg, { clientX: 90, clientY: 90, pointerType: "mouse" });
    expect(sea.childElementCount).toBe(0);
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
