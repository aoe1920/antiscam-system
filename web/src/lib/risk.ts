import { DEFAULT_SCORING_CONFIG, rangeForLevel, type ScoringThresholds } from "./scoringConfig";

export type RiskLevel = "SAFE" | "CAUTION" | "HIGH_RISK" | "CRITICAL";

export interface RiskInfo {
  level: RiskLevel;
  label: string;
  range: string;

  color: string;

  drop: [string, string, string];
  glow: string;
}

export const RISK: Record<RiskLevel, RiskInfo> = {
  SAFE: {
    level: "SAFE",
    label: "An toàn",
    range: "80–100",
    color: "#7ee0b0",
    drop: ["#3cc08a", "#1d8a5e", "#0c4f35"],
    glow: "rgba(95,211,160,.6)",
  },
  CAUTION: {
    level: "CAUTION",
    label: "Thận trọng",
    range: "50–79",
    color: "#ffd166",
    drop: ["#e8b23a", "#b07a0c", "#6a4705"],
    glow: "rgba(242,193,78,.6)",
  },
  HIGH_RISK: {
    level: "HIGH_RISK",
    label: "Nguy cơ cao",
    range: "25–49",
    color: "#ffa774",
    drop: ["#ec8a55", "#b4521f", "#6b2c0c"],
    glow: "rgba(243,154,107,.65)",
  },
  CRITICAL: {
    level: "CRITICAL",
    label: "Nguy hiểm",
    range: "0–24",
    color: "#ff7b7b",
    drop: ["#e0565c", "#a3202b", "#5e0e17"],
    glow: "rgba(255,110,110,.65)",
  },
};

export const UNVERIFIED_RISK: RiskInfo = {
  level: "SAFE",
  label: "Chưa có dữ liệu ghi nhận",
  range: "Cần cảnh giác",
  color: "#9ec5e8",
  drop: ["#647c9c", "#3b506e", "#1e2d42"],
  glow: "rgba(130,175,220,.45)",
};

export const UNREADABLE_RISK: RiskInfo = {
  level: "CAUTION",
  label: "Chưa đọc được ảnh",
  range: "Cần tự kiểm tra",
  color: "#9ec5e8",
  drop: ["#647c9c", "#3b506e", "#1e2d42"],
  glow: "rgba(130,175,220,.45)",
};

export const VERIFIED_SAFE_RISK: RiskInfo = {
  ...RISK.SAFE,
  range: "Đã xác minh chính thức",
};

export const GROUP_INVITE_RISK: RiskInfo = {
  ...RISK.CAUTION,
  label: "Thận trọng với nhóm lạ",
  range: "Cần xác minh người mời",
};

export const RISK_ORDER: RiskLevel[] = ["SAFE", "CAUTION", "HIGH_RISK", "CRITICAL"];

const isLevel = (v: unknown): v is RiskLevel =>
  typeof v === "string" && (RISK_ORDER as string[]).includes(v);

export function levelFromScore(score: number, thresholds: ScoringThresholds = DEFAULT_SCORING_CONFIG.thresholds): RiskLevel {
  if (typeof score !== "number" || !Number.isFinite(score)) return "CAUTION";
  if (score >= thresholds.safe) return "SAFE";
  if (score >= thresholds.caution) return "CAUTION";
  if (score >= thresholds.high_risk) return "HIGH_RISK";
  return "CRITICAL";
}

export function rangeText(risk: RiskInfo, score: number | null, thresholds?: ScoringThresholds): string {
  const t = thresholds ?? DEFAULT_SCORING_CONFIG.thresholds;
  const raised = score !== null && RISK_ORDER.indexOf(risk.level) > RISK_ORDER.indexOf(levelFromScore(score, t));
  if (raised) return "Nâng mức do có dấu hiệu lừa đảo";
  if (
    risk === UNVERIFIED_RISK ||
    risk === VERIFIED_SAFE_RISK ||
    risk === UNREADABLE_RISK ||
    risk === GROUP_INVITE_RISK
  ) return risk.range;
  return thresholds ? rangeForLevel(risk.level, t) : risk.range;
}

export function riskOf(level?: string | null, score?: number, thresholds?: ScoringThresholds): RiskInfo {
  if (isLevel(level)) return RISK[level];
  if (typeof score === "number") return RISK[levelFromScore(score, thresholds)];
  return RISK.CAUTION;
}

export function verifiedRiskOf(
  level?: string | null,
  score?: number,
  isWhitelisted?: boolean,
  thresholds?: ScoringThresholds,
): RiskInfo {
  const base = riskOf(level, score, thresholds);
  if (base.level === "SAFE") {
    return isWhitelisted ? VERIFIED_SAFE_RISK : UNVERIFIED_RISK;
  }
  return base;
}

export function formatScore(score: number): string {
  if (!Number.isFinite(score)) return "–";
  const clamped = Math.min(100, Math.max(0, score));
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(clamped);
}
