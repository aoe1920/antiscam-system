import { el } from "./dom.js";
import { threatLabel } from "./verdict.js";
import { readWarning } from "./warningUrl.js";

export type WarningActions = {
  allow(host: string): Promise<boolean>;
  open(url: string): void;
  leave(): void;
};

export const TIPS = [
  "Đừng nhập mật khẩu, mã OTP hay số thẻ ngân hàng.",
  "Không tải ứng dụng hoặc tệp nào từ trang này.",
  "Nếu đã lỡ nhập thông tin, hãy gọi ngay cho ngân hàng để khoá tài khoản.",
];

export function mountWarning(root: HTMLElement, search: string, act: WarningActions, webBase: string) {
  const info = readWarning(search);
  const leave = el("button", { type: "button", class: "btn primary" }, ["Rời khỏi trang"]);
  leave.addEventListener("click", () => act.leave());

  const status = el("p", { class: "status", role: "status" });
  let go: HTMLElement | null = null;

  if (info) {
    go = el("button", { type: "button", class: "btn ghost" }, ["Tôi hiểu rủi ro, vẫn mở trang"]);
    const button = go as HTMLButtonElement;
    button.addEventListener("click", () => {
      button.disabled = true;
      status.textContent = "";
      act.allow(info.host).then(
        (ok) => {
          if (ok) return act.open(info.from);
          button.disabled = false;
          status.textContent = "Chưa lưu được lựa chọn, vui lòng thử lại.";
        },
        () => {
          button.disabled = false;
          status.textContent = "Chưa lưu được lựa chọn, vui lòng thử lại.";
        },
      );
    });
  }

  const reason = info
    ? threatLabel(info.threat) + (info.brand ? " · đang giả danh " + info.brand : "")
    : null;

  root.replaceChildren(
    el("main", { class: "card danger" }, [
      el("div", { class: "brand" }, [el("img", { src: "icons/icon48.png", alt: "", width: "24", height: "24" }), "SmartGuard"]),
      el("h1", {}, [info ? "Trang này có thể là lừa đảo" : "SmartGuard đã chặn một trang"]),
      info ? el("p", { class: "host" }, [info.host]) : null,
      reason ? el("p", { class: "reason" }, [reason]) : null,
      el("ul", { class: "tips" }, TIPS.map((t) => el("li", {}, [t]))),
      el("div", { class: "actions" }, [leave, go]),
      status,
      el("a", { class: "more", href: webBase + "/verify", target: "_blank", rel: "noopener" }, [
        "Tìm hiểu thêm trên SmartGuard",
      ]),
    ]),
  );
  leave.focus();
}
