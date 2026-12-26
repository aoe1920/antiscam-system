import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderPopup, type PopupState } from "./popupView";
import { toVerdict, unknownVerdict } from "./verdict";

function show(s: PopupState) {
  const root = document.createElement("div");
  document.body.append(root);
  renderPopup(root, s, "https://web.test");
  return root;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("popup", () => {
  it("shows a loading line first", () => {
    show({ state: "loading" });
    expect(screen.getByRole("status").textContent).toBe("Đang kiểm tra trang này…");
  });

  it("explains when the check failed", () => {
    show({ state: "error" });
    expect(screen.getByRole("status").textContent).toBe("Chưa kiểm tra được trang này. Thử mở lại sau ít giây.");
  });

  it("says when a page needs no check", () => {
    show({ state: "done", result: { host: null, verdict: null } });
    expect(screen.getByText("Trang này không cần kiểm tra.")).toBeTruthy();
  });

  it("says when a familiar site is skipped", () => {
    show({ state: "done", result: { host: "google.com", verdict: null } });
    expect(screen.getByText("google.com")).toBeTruthy();
    expect(screen.getByText("Trang quen thuộc, SmartGuard bỏ qua để giữ riêng tư cho bạn.")).toBeTruthy();
  });

  it("shows danger with the reason", () => {
    const root = show({
      state: "done",
      result: { host: "evil.top", verdict: toVerdict("evil.top", { is_malicious: true, threat_type: "PHISHING", target_brand: "MOMO" }, 0) },
    });
    expect(root.querySelector(".pill.danger")?.textContent).toBe("Trang nguy hiểm");
    expect(screen.getByText("Trang lừa đảo đánh cắp thông tin · đang giả danh MOMO")).toBeTruthy();
  });

  it("shows warn with the reason", () => {
    const root = show({
      state: "done",
      result: { host: "a.xyz", verdict: toVerdict("a.xyz", { url_penalty: 45, threat_type: "SUSPICIOUS_TLD" }, 0) },
    });
    expect(root.querySelector(".pill.warn")?.textContent).toBe("Cần cẩn trọng");
    expect(screen.getByText("Tên miền có đuôi thường bị dùng để lừa đảo")).toBeTruthy();
  });

  it("shows safe without a reason and flags partial checks", () => {
    const root = show({
      state: "done",
      result: { host: "a.vn", verdict: toVerdict("a.vn", { url_penalty: 0, is_partial_result: true }, 0) },
    });
    expect(root.querySelector(".pill.safe")?.textContent).toBe("Chưa thấy dấu hiệu lừa đảo");
    expect(root.querySelector(".reason")).toBeNull();
    expect(screen.getByText("Kết quả chưa đầy đủ: mới đối chiếu với danh sách của SmartGuard.")).toBeTruthy();
  });

  it("has no partial note for a full safe check", () => {
    const root = show({ state: "done", result: { host: "a.vn", verdict: toVerdict("a.vn", { url_penalty: 0 }, 0) } });
    expect(root.querySelector(".note")).toBeNull();
  });

  it("explains an unanswered check", () => {
    const root = show({ state: "done", result: { host: "a.vn", verdict: unknownVerdict("a.vn", 0) } });
    expect(root.querySelector(".pill.unknown")?.textContent).toBe("Chưa kiểm tra được");
    expect(screen.getByText("Máy chủ chưa phản hồi. SmartGuard sẽ thử lại ở lần mở trang sau.")).toBeTruthy();
    expect(screen.queryByText(/Kết quả chưa đầy đủ/)).toBeNull();
  });

  it("always links to the full check", () => {
    show({ state: "loading" });
    expect(screen.getByRole("link", { name: "Kiểm tra kỹ trên SmartGuard" }).getAttribute("href")).toBe("https://web.test/verify");
  });
});
