import type { Inspection } from "./controller.js";
import { el } from "./dom.js";
import { LEVEL_TEXT, threatLabel } from "./verdict.js";

export type PopupState = { state: "loading" } | { state: "error" } | { state: "done"; result: Inspection };

function body(s: PopupState): (Node | null)[] {
  if (s.state === "loading") return [el("p", { class: "note", role: "status" }, ["Đang kiểm tra trang này…"])];
  if (s.state === "error") return [el("p", { class: "note", role: "status" }, ["Chưa kiểm tra được trang này. Thử mở lại sau ít giây."])];
  const { host, verdict } = s.result;
  if (!host) return [el("p", { class: "note" }, ["Trang này không cần kiểm tra."])];
  const hostLine = el("p", { class: "host" }, [host]);
  if (!verdict) return [hostLine, el("p", { class: "note" }, ["Trang quen thuộc, SmartGuard bỏ qua để giữ riêng tư cho bạn."])];
  return [
    hostLine,
    el("p", { class: "pill " + verdict.level }, [LEVEL_TEXT[verdict.level]]),
    verdict.level === "danger" || verdict.level === "warn"
      ? el("p", { class: "reason" }, [threatLabel(verdict.threat) + (verdict.brand ? " · đang giả danh " + verdict.brand : "")])
      : null,
    verdict.level === "unknown"
      ? el("p", { class: "note" }, ["Máy chủ chưa phản hồi. SmartGuard sẽ thử lại ở lần mở trang sau."])
      : verdict.partial
        ? el("p", { class: "note" }, ["Kết quả chưa đầy đủ: mới đối chiếu với danh sách của SmartGuard."])
        : null,
  ];
}

export function renderPopup(root: HTMLElement, s: PopupState, webBase: string) {
  root.replaceChildren(
    el("main", { class: "popup" }, [
      el("div", { class: "brand" }, [el("img", { src: "icons/icon48.png", alt: "", width: "22", height: "22" }), "SmartGuard"]),
      ...body(s),
      el("a", { class: "btn primary", href: webBase + "/verify", target: "_blank", rel: "noopener" }, [
        "Kiểm tra kỹ trên SmartGuard",
      ]),
    ]),
  );
}
