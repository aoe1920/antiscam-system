import { RISK_ORDER, riskOf, type RiskLevel } from "./risk";

export interface HistoryRecord {
  credit_score?: number | null;
  risk_level?: string | null;
  created_at?: string | null;
}

export interface DaySummary {
  total: number;
  counts: Record<RiskLevel, number>;

  dangerous: number;

  safePercent: number | null;
}

function sameLocalDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const KNOWN = new Set<string>(RISK_ORDER);

export function summarizeHistory(records: unknown, now: Date = new Date()): DaySummary {
  const counts: Record<RiskLevel, number> = { SAFE: 0, CAUTION: 0, HIGH_RISK: 0, CRITICAL: 0 };
  const list = Array.isArray(records) ? (records as HistoryRecord[]) : [];
  for (const r of list) {
    if (!r || typeof r !== "object" || !r.created_at) continue;
    const at = new Date(r.created_at);
    if (Number.isNaN(at.getTime()) || !sameLocalDay(at, now)) continue;
    const level = typeof r.risk_level === "string" && KNOWN.has(r.risk_level) ? (r.risk_level as RiskLevel) : undefined;
    const score = typeof r.credit_score === "number" && Number.isFinite(r.credit_score) ? r.credit_score : undefined;
    if (!level && score === undefined) continue;
    counts[riskOf(level, score).level] += 1;
  }
  const total = counts.SAFE + counts.CAUTION + counts.HIGH_RISK + counts.CRITICAL;
  return {
    total,
    counts,
    dangerous: counts.HIGH_RISK + counts.CRITICAL,
    safePercent: total === 0 ? null : Math.round((counts.SAFE / total) * 100),
  };
}
