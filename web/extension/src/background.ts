import { badgeLook } from "./badge.js";
import { createCache, createHostSet } from "./cache.js";
import { createChecker } from "./checker.js";
import { chromeStore } from "./chromeStore.js";
import { API_BASE, TIMEOUT_MS } from "./config.js";
import { createController } from "./controller.js";
import { isMessage } from "./messages.js";
import { buildWarningUrl } from "./warningUrl.js";

const now = () => Date.now();
const allowed = createHostSet(chromeStore(chrome.storage.session));

const controller = createController({
  checker: createChecker({
    fetch: (url, init) => fetch(url, init),
    api: API_BASE,
    cache: createCache(chromeStore(chrome.storage.local), now),
    now,
    timeout: TIMEOUT_MS,
  }),
  allowed,
  badge(tabId, level) {
    const look = badgeLook(level);
    void chrome.action.setBadgeText({ tabId, text: look.text }).catch(() => undefined);
    void chrome.action.setBadgeBackgroundColor({ tabId, color: look.color }).catch(() => undefined);
    void chrome.action.setTitle({ tabId, title: look.title }).catch(() => undefined);
  },
  block(tabId, url) {
    void chrome.tabs.update(tabId, { url }).catch(() => undefined);
  },
  warningUrl: (from, v) => buildWarningUrl(chrome.runtime.getURL("warning.html"), from, v),
});

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  const url = info.url || (info.status === "loading" ? tab.url : undefined);
  if (url) void controller.navigated(tabId, url);
});

chrome.tabs.onRemoved.addListener((tabId) => controller.closed(tabId));

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !isMessage(message)) return false;
  if (message.type === "inspect") {
    controller.inspect(message.url).then(sendResponse, () => sendResponse(null));
    return true;
  }
  allowed.add(message.host).then(() => sendResponse(true), () => sendResponse(false));
  return true;
});
