declare namespace chrome {
  namespace runtime {
    const id: string;
    function getURL(path: string): string;
    function sendMessage<T = unknown>(message: unknown): Promise<T>;
    const onMessage: {
      addListener(
        cb: (message: unknown, sender: { id?: string }, sendResponse: (response: unknown) => void) => boolean | void,
      ): void;
    };
  }
  namespace storage {
    type Area = {
      get(key: string): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
    const local: Area;
    const session: Area;
  }
  namespace tabs {
    type Tab = { id?: number; url?: string };
    function query(q: { active: boolean; currentWindow: boolean }): Promise<Tab[]>;
    function update(tabId: number, props: { url: string }): Promise<Tab>;
    function update(props: { url: string }): Promise<Tab>;
    const onRemoved: { addListener(cb: (tabId: number) => void): void };
    const onUpdated: {
      addListener(cb: (tabId: number, info: { url?: string; status?: string }, tab: Tab) => void): void;
    };
  }
  namespace action {
    function setBadgeText(d: { tabId: number; text: string }): Promise<void>;
    function setBadgeBackgroundColor(d: { tabId: number; color: string }): Promise<void>;
    function setTitle(d: { tabId: number; title: string }): Promise<void>;
  }
}
