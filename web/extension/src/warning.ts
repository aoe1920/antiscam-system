import { WEB_BASE } from "./config.js";
import { mountWarning } from "./warningView.js";

const root = document.getElementById("app");
if (root) {
  mountWarning(
    root,
    location.search,
    {
      allow: (host) => chrome.runtime.sendMessage<boolean>({ type: "allow", host }).then((r) => r === true),
      open: (url) => location.replace(url),
      leave: () => {
        void chrome.tabs.update({ url: "chrome://newtab/" });
      },
    },
    WEB_BASE,
  );
}
