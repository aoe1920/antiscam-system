import { smartGuardApi } from "./api";

export const PUSH_OWNER_KEY = "sg.push.owner";
export const SW_URL = "/sw.js";

export type PushState = "unsupported" | "off" | "on" | "denied";

export class PushSetupError extends Error {
  constructor(public reason: "server-off" | "denied" | "failed", message: string) {
    super(message);
  }
}

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration(SW_URL);
  return reg ? reg.pushManager.getSubscription() : null;
}

function owner(): string | null {
  try {
    return window.localStorage.getItem(PUSH_OWNER_KEY);
  } catch {
    return null;
  }
}

export async function pushState(phone: string): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const sub = await currentSubscription().catch(() => null);
  return sub && Notification.permission === "granted" && owner() === phone ? "on" : "off";
}

export async function enablePush(phone: string): Promise<void> {
  if (!pushSupported()) throw new PushSetupError("failed", "Trình duyệt này chưa hỗ trợ thông báo.");
  const { enabled, public_key } = await smartGuardApi.push.publicKey();
  if (!enabled || !public_key) throw new PushSetupError("server-off", "Máy chủ chưa bật thông báo trên máy tính. Hãy thử lại sau.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new PushSetupError("denied", "Bạn chưa cho phép thông báo. Mở cài đặt trang trong trình duyệt để cho phép rồi bật lại.");
  }
  const reg = await navigator.serviceWorker.register(SW_URL);
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(public_key) });
  await smartGuardApi.push.subscribe(phone, sub.toJSON(), navigator.userAgent.slice(0, 255));
  try {
    window.localStorage.setItem(PUSH_OWNER_KEY, phone);
  } catch {
    return;
  }
}

function forgetOwner() {
  try {
    window.localStorage.removeItem(PUSH_OWNER_KEY);
  } catch {
    return;
  }
}

export async function disablePush(phone: string): Promise<void> {
  if (!pushSupported()) return;
  forgetOwner();
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return;
  await smartGuardApi.push.unsubscribe(phone, sub.endpoint).catch(() => undefined);
  await sub.unsubscribe().catch(() => false);
}
