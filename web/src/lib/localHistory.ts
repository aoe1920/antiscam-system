import { hideNumbers } from "@/lib/privateText";
import type { VerifyMode } from "@/lib/verifyInput";
import type { ResultView } from "@/lib/verifyResult";

export const LOCAL_HISTORY_KEY = "sg.history.local";
export const LOCAL_HISTORY_MAX = 100;
const VALUE_MAX = 160;

export interface LocalEntry {
  id: string;
  entity_type: string;
  entity_value: string;
  credit_score: number | null;
  risk_level: string;
  is_whitelisted: boolean;
  created_at: string;
}

const TYPE_OF: Record<VerifyMode, string> = {
  post: "content_text",
  phone: "phone_number",
  bank: "bank_account",
  qr: "qr_code",
};

function valid(x: unknown): x is LocalEntry {
  if (!x || typeof x !== "object") return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.entity_type === "string" &&
    typeof r.entity_value === "string" &&
    typeof r.risk_level === "string" &&
    typeof r.created_at === "string" &&
    (r.credit_score === null || (typeof r.credit_score === "number" && Number.isFinite(r.credit_score)))
  );
}

export function readLocalHistory(): LocalEntry[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(LOCAL_HISTORY_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(valid).slice(0, LOCAL_HISTORY_MAX) : [];
  } catch {
    return [];
  }
}

export function entryFromResult(mode: VerifyMode, input: string, view: ResultView): Omit<LocalEntry, "id" | "created_at"> {
  const raw = mode === "qr" ? view.qr?.account ?? input : input;
  const text = raw.replace(/\s+/g, " ").trim();
  const value = mode === "phone" || mode === "bank" ? raw.replace(/[\s.\-]/g, "") : mode === "post" ? hideNumbers(text) : text;
  return {
    entity_type: TYPE_OF[mode],
    entity_value: value.length > VALUE_MAX ? `${value.slice(0, VALUE_MAX - 1)}…` : value,
    credit_score: view.score,
    risk_level: view.risk.level,
    is_whitelisted: view.isWhitelisted,
  };
}

export function addLocalHistory(entry: Omit<LocalEntry, "id" | "created_at">, now = new Date()): LocalEntry[] {
  const item: LocalEntry = { ...entry, id: `local-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`, created_at: now.toISOString() };
  const next = [item, ...readLocalHistory()].slice(0, LOCAL_HISTORY_MAX);
  try {
    window.localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
  } catch {
    return readLocalHistory();
  }
  return next;
}

export function clearLocalHistory() {
  try {
    window.localStorage.removeItem(LOCAL_HISTORY_KEY);
  } catch {
    return;
  }
}
