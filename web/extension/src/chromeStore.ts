import type { Store } from "./cache.js";

export function chromeStore(area: chrome.storage.Area): Store {
  return {
    async get(key) {
      return (await area.get(key))[key];
    },
    async set(key, value) {
      await area.set({ [key]: value });
    },
  };
}
