import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mountWarning, TIPS, type WarningActions } from "./warningView";

const WEB = "https://web.test";

function setup(search: string, allow: WarningActions["allow"] = async () => true) {
  const root = document.createElement("div");
  document.body.append(root);
  const act = { allow: vi.fn(allow), open: vi.fn(), leave: vi.fn() };
  mountWarning(root, search, act, WEB);
  return { root, act };
}

const q = (from: string, host: string, extra = "") =>
  "?from=" + encodeURIComponent(from) + "&host=" + host + extra;

afterEach(() => {
  document.body.innerHTML = "";
});

describe("warning page", () => {
  it("names the page, the threat and the brand it copies", () => {
    setup(q("https://vcb-xacthuc.top/login", "vcb-xacthuc.top", "&threat=FAKE_BANK&brand=VIETCOMBANK"));
    expect(screen.getByRole("heading", { name: "Trang này có thể là lừa đảo" })).toBeTruthy();
    expect(screen.getByText("vcb-xacthuc.top")).toBeTruthy();
    expect(screen.getByText("Giả mạo ngân hàng · đang giả danh VIETCOMBANK")).toBeTruthy();
    TIPS.forEach((t) => expect(screen.getByText(t)).toBeTruthy());
  });

  it("puts focus on leaving and leaves when asked", async () => {
    const { act } = setup(q("https://evil.top/", "evil.top"));
    const leave = screen.getByRole("button", { name: "Rời khỏi trang" });
    expect(document.activeElement).toBe(leave);
    await userEvent.click(leave);
    expect(act.leave).toHaveBeenCalledTimes(1);
    expect(act.allow).not.toHaveBeenCalled();
  });

  it("remembers the choice and then opens the page", async () => {
    const { act } = setup(q("https://evil.top/a?b=1", "evil.top"));
    await userEvent.click(screen.getByRole("button", { name: "Tôi hiểu rủi ro, vẫn mở trang" }));
    expect(act.allow).toHaveBeenCalledWith("evil.top");
    await waitFor(() => expect(act.open).toHaveBeenCalledWith("https://evil.top/a?b=1"));
  });

  it("does not open the page before the choice is saved", async () => {
    let done: (v: boolean) => void = () => undefined;
    const { act } = setup(q("https://evil.top/", "evil.top"), () => new Promise((r) => (done = r)));
    const go = screen.getByRole("button", { name: "Tôi hiểu rủi ro, vẫn mở trang" }) as HTMLButtonElement;
    await userEvent.click(go);
    expect(go.disabled).toBe(true);
    expect(act.open).not.toHaveBeenCalled();
    done(true);
    await waitFor(() => expect(act.open).toHaveBeenCalled());
  });

  it("stays put and says so when saving fails", async () => {
    const { act } = setup(q("https://evil.top/", "evil.top"), async () => false);
    const go = screen.getByRole("button", { name: "Tôi hiểu rủi ro, vẫn mở trang" }) as HTMLButtonElement;
    await userEvent.click(go);
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Chưa lưu được lựa chọn, vui lòng thử lại."));
    expect(go.disabled).toBe(false);
    expect(act.open).not.toHaveBeenCalled();
  });

  it("also recovers when the background throws", async () => {
    const { act } = setup(q("https://evil.top/", "evil.top"), () => Promise.reject(new Error("gone")));
    const go = screen.getByRole("button", { name: "Tôi hiểu rủi ro, vẫn mở trang" }) as HTMLButtonElement;
    await userEvent.click(go);
    await waitFor(() => expect(go.disabled).toBe(false));
    expect(screen.getByRole("status").textContent).toBe("Chưa lưu được lựa chọn, vui lòng thử lại.");
    expect(act.open).not.toHaveBeenCalled();
  });

  it("clears an old error when trying again", async () => {
    let calls = 0;
    setup(q("https://evil.top/", "evil.top"), async () => ++calls > 1);
    const go = screen.getByRole("button", { name: "Tôi hiểu rủi ro, vẫn mở trang" });
    await userEvent.click(go);
    await waitFor(() => expect(screen.getByRole("status").textContent).not.toBe(""));
    await userEvent.click(go);
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(""));
  });

  it("offers no way through for a tampered link", () => {
    setup(q("https://bank.vn/", "evil.top"));
    expect(screen.getByRole("heading", { name: "SmartGuard đã chặn một trang" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Tôi hiểu rủi ro, vẫn mở trang" })).toBeNull();
    expect(screen.getByRole("button", { name: "Rời khỏi trang" })).toBeTruthy();
    expect(screen.queryByText("evil.top")).toBeNull();
  });

  it("shows hostile text as text", () => {
    const { root } = setup(q("https://evil.top/", "evil.top", "&brand=" + encodeURIComponent("<img src=x onerror=alert(1)>")));
    expect(root.querySelector("img[src=x]")).toBeNull();
    expect(screen.getByText(/đang giả danh <img src=x onerror=alert\(1\)>/)).toBeTruthy();
  });

  it("links to the SmartGuard check page in a new tab", () => {
    setup(q("https://evil.top/", "evil.top"));
    const a = screen.getByRole("link", { name: "Tìm hiểu thêm trên SmartGuard" });
    expect(a.getAttribute("href")).toBe(WEB + "/verify");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener");
  });
});
