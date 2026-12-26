import { vi } from "vitest";

export function installPush(opts: { permission?: NotificationPermission; ask?: NotificationPermission; existing?: boolean } = {}) {
  const sub = {
    endpoint: "https://push.example/sub-1",
    toJSON: () => ({ endpoint: "https://push.example/sub-1", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }),
    unsubscribe: vi.fn().mockResolvedValue(true),
  };
  let current: typeof sub | null = opts.existing ? sub : null;
  const pushManager = {
    getSubscription: vi.fn(async () => current),
    subscribe: vi.fn(async () => {
      current = sub;
      return sub;
    }),
  };
  const reg = { pushManager };
  let registered = !!opts.existing;
  const bus = new EventTarget();
  const sw = {
    addEventListener: vi.fn((type: string, fn: EventListener) => bus.addEventListener(type, fn)),
    removeEventListener: vi.fn((type: string, fn: EventListener) => bus.removeEventListener(type, fn)),
    register: vi.fn(async () => {
      registered = true;
      return reg;
    }),
    getRegistration: vi.fn(async () => (registered ? reg : undefined)),
    ready: Promise.resolve(reg),
  };
  const N: { permission: NotificationPermission; requestPermission: () => Promise<NotificationPermission> } = {
    permission: opts.permission ?? "default",
    requestPermission: vi.fn(async (): Promise<NotificationPermission> => (N.permission = opts.ask ?? "granted")),
  };
  Object.defineProperty(navigator, "serviceWorker", { value: sw, configurable: true });
  vi.stubGlobal("PushManager", function PushManager() {});
  vi.stubGlobal("Notification", N);
  const message = (data: unknown) => bus.dispatchEvent(new MessageEvent("message", { data }));
  return { sub, pushManager, sw, N, message };
}

export function uninstallPush() {
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  vi.unstubAllGlobals();
}
