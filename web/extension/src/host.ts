const LOCAL = /^(localhost|0\.0\.0\.0|127(\.\d{1,3}){3}|\[::1\])$|\.(local|localhost|internal|test)$/;

export const TRUSTED = [
  "google.com",
  "google.com.vn",
  "youtube.com",
  "facebook.com",
  "messenger.com",
  "zalo.me",
  "chat.zalo.me",
  "wikipedia.org",
  "github.com",
  "microsoft.com",
  "apple.com",
  "chinhphu.vn",
  "gov.vn",
  "antiscam-system.vercel.app",
  "smartguard-hcmus-api.onrender.com",
];

export function pageHost(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!h || LOCAL.test(h)) return null;
  return h.indexOf("www.") === 0 ? h.slice(4) : h;
}

export function isTrusted(host: string, list: string[] = TRUSTED): boolean {
  return list.some((d) => host === d || host.slice(-(d.length + 1)) === "." + d);
}
