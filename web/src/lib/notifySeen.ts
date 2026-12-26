import type { FamilyAlert } from "./family";

export const SEEN_PREFIX = "sg.notify.seen.";

export function readSeen(phone: string): number {
  try {
    const v = Number(window.localStorage.getItem(SEEN_PREFIX + phone));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

export function markSeen(phone: string, alerts: FamilyAlert[]): void {
  const newest = Math.max(readSeen(phone), ...alerts.map((a) => (a.at ? a.at.getTime() : 0)));
  if (newest <= 0) return;
  try {
    window.localStorage.setItem(SEEN_PREFIX + phone, String(newest));
  } catch {
    return;
  }
}

export function countUnread(alerts: FamilyAlert[], seen: number): number {
  return alerts.filter((a) => a.at !== null && a.at.getTime() > seen).length;
}
