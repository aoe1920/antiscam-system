export type RiskLevel = "SAFE" | "CAUTION" | "HIGH_RISK" | "CRITICAL";

export interface RiskInfo {
  level: RiskLevel;
  label: string;
  range: string;
  /** Màu cung, chấm trên nền kính tối */
  color: string;
  /** Ba sắc lòng giọt nước (sáng, giữa, đáy) */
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

export const RISK_ORDER: RiskLevel[] = ["SAFE", "CAUTION", "HIGH_RISK", "CRITICAL"];

const isLevel = (v: unknown): v is RiskLevel =>
  typeof v === "string" && (RISK_ORDER as string[]).includes(v);

/**
 * Suy mức rủi ro từ điểm tín nhiệm theo ngưỡng của ScoringService.
 * Chỉ dùng khi backend không trả mức, vì backend còn nâng mức theo
 * số đòn tâm lý và liên kết đồ thị. Điểm không hợp lệ không bao giờ
 * được coi là an toàn.
 */
export function levelFromScore(score: number): RiskLevel {
  if (typeof score !== "number" || !Number.isFinite(score)) return "CAUTION";
  if (score >= 80) return "SAFE";
  if (score >= 50) return "CAUTION";
  if (score >= 25) return "HIGH_RISK";
  return "CRITICAL";
}

/** Lấy thông tin hiển thị, ưu tiên mức do backend trả về. */
export function riskOf(level?: string | null, score?: number): RiskInfo {
  if (isLevel(level)) return RISK[level];
  if (typeof score === "number") return RISK[levelFromScore(score)];
  return RISK.CAUTION;
}

/** Định dạng điểm kiểu Việt Nam: 18,5 và 92 */
export function formatScore(score: number): string {
  if (!Number.isFinite(score)) return "–";
  const clamped = Math.min(100, Math.max(0, score));
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(clamped);
}
