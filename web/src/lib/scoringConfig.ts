export interface ScoringWeights {
  graph: number;
  psychology: number;
  community: number;
  image: number;
}

export interface ScoringThresholds {
  safe: number;
  caution: number;
  high_risk: number;
}

export interface ScoringConfig {
  weights: ScoringWeights;
  thresholds: ScoringThresholds;
}

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  weights: { graph: 0.4, psychology: 0.25, community: 0.2, image: 0.15 },
  thresholds: { safe: 80, caution: 50, high_risk: 25 },
};

const finite = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function parseScoringConfig(raw: unknown): ScoringConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_SCORING_CONFIG;
  const obj = raw as Record<string, unknown>;
  const w = obj.weights && typeof obj.weights === "object" ? (obj.weights as Record<string, unknown>) : null;
  const t = obj.thresholds && typeof obj.thresholds === "object" ? (obj.thresholds as Record<string, unknown>) : null;
  if (!w || !t) return DEFAULT_SCORING_CONFIG;

  const graph = finite(w.graph);
  const psychology = finite(w.psychology);
  const community = finite(w.community);
  const image = finite(w.image);
  const safe = finite(t.safe);
  const caution = finite(t.caution);
  const high_risk = finite(t.high_risk);

  if (
    graph === null || psychology === null || community === null || image === null ||
    safe === null || caution === null || high_risk === null
  ) {
    return DEFAULT_SCORING_CONFIG;
  }

  const weightsValid =
    graph >= 0 && psychology >= 0 && community >= 0 && image >= 0 &&
    Math.abs(graph + psychology + community + image - 1) <= 0.01;
  const thresholdsValid = 100 >= safe && safe > caution && caution > high_risk && high_risk > 0;

  return {
    weights: weightsValid ? { graph, psychology, community, image } : DEFAULT_SCORING_CONFIG.weights,
    thresholds: thresholdsValid ? { safe, caution, high_risk } : DEFAULT_SCORING_CONFIG.thresholds,
  };
}

const fmt = (n: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(n);

function maxBelow(upper: number): number {
  if (Number.isInteger(upper)) return Math.max(0, upper - 1);
  return Math.max(0, Math.round((upper - 0.1) * 10) / 10);
}

export function rangeForLevel(level: "SAFE" | "CAUTION" | "HIGH_RISK" | "CRITICAL", t: ScoringThresholds): string {
  switch (level) {
    case "SAFE":
      return `${fmt(t.safe)}–100`;
    case "CAUTION":
      return `${fmt(t.caution)}–${fmt(maxBelow(t.safe))}`;
    case "HIGH_RISK":
      return `${fmt(t.high_risk)}–${fmt(maxBelow(t.caution))}`;
    case "CRITICAL":
      return `0–${fmt(maxBelow(t.high_risk))}`;
  }
}
