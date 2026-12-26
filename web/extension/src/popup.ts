import { WEB_BASE } from "./config.js";
import type { Inspection } from "./controller.js";
import { renderPopup } from "./popupView.js";

const root = document.getElementById("app");

async function run(el: HTMLElement) {
  renderPopup(el, { state: "loading" }, WEB_BASE);
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) return renderPopup(el, { state: "done", result: { host: null, verdict: null } }, WEB_BASE);
    const result = await chrome.runtime.sendMessage<Inspection | null>({ type: "inspect", url: tab.url });
    renderPopup(el, result ? { state: "done", result } : { state: "error" }, WEB_BASE);
  } catch {
    renderPopup(el, { state: "error" }, WEB_BASE);
  }
}

if (root) void run(root);
