import type { PenaltyBreakdown, VerificationResponseData } from "./api";
import { describePhone, formatPhone, type PhoneMeta } from "./phone";
import { riskOf, verifiedRiskOf, type RiskInfo } from "./risk";
import { DEFAULT_SCORING_CONFIG, type ScoringConfig, type ScoringWeights } from "./scoringConfig";

export const TACTICS: Record<string, string> = {
  URGENCY: "Hối thúc, tạo khan hiếm giả",
  DEPOSIT: "Đòi chuyển cọc hoặc phí trước",
  COMMISSION: "Mồi việc nhẹ lương cao, hoa hồng",
  AUTHORITY: "Mạo danh công an, tòa án",
};

export interface PenaltyRowDef {
  key: keyof PenaltyBreakdown;
  label: string;
  weight: number;
}

export function penaltyRowsFor(weights: ScoringWeights = DEFAULT_SCORING_CONFIG.weights): PenaltyRowDef[] {
  return [
    { key: "graph_penalty", label: "Liên kết đồ thị", weight: weights.graph },
    { key: "psychology_penalty", label: "Kịch bản thao túng", weight: weights.psychology },
    { key: "community_penalty", label: "Báo cáo cộng đồng", weight: weights.community },
    { key: "image_penalty", label: "Ảnh trùng lặp", weight: weights.image },
  ];
}

export const PENALTY_ROWS: PenaltyRowDef[] = penaltyRowsFor();

const ENTITY_LABELS: Record<string, string> = {
  phone_numbers: "Số điện thoại",
  bank_accounts: "Số tài khoản",
  urls: "Đường dẫn",
  social_profiles: "Mạng xã hội",
};

export interface ExplanationComponent {
  key: string;
  label: string;
  penalty: number;
  weight: number;
  deduction: number;
  evidence: string[];
}

export interface ExplanationAdjustment {
  code: string;
  label: string;
  deduction: number;
  risk_level: string;
}

export interface ScoreExplanationData {
  base_score: number;
  components: ExplanationComponent[];
  adjustments: ExplanationAdjustment[];
  final_score: number;
  risk_level: string;
}

export interface GraphPathNode {
  id: string;
  type: string;
  label: string;
  incident_type: string | null;
  incident_label: string | null;
}

export interface GraphPathEdge {
  source: string;
  target: string;
  label: string;
}

export interface GraphPathData {
  steps: number;
  nodes: GraphPathNode[];
  edges: GraphPathEdge[];
}

export interface QrInfo {
  bankName: string | null;
  account: string | null;
  amount: number | null;
  purpose: string | null;
}

export interface ResultView {
  risk: RiskInfo;
  score: number | null;
  isWhitelisted: boolean;
  subject: string;
  linkNote?: string;
  message: string;
  tactics: { code: string; label: string }[];
  penalties: PenaltyBreakdown | null;
  scoreExplanation?: ScoreExplanationData | null;
  whatIf: string[];
  entities: { label: string; values: string[] }[];
  phoneMeta: PhoneMeta | null;
  qr: QrInfo | null;

  graphKey: string | null;
  graphPath?: GraphPathData | null;
  graphNote?: string | null;
  graphDepth?: number;
  sos: boolean;

  reportHref: string | null;
}

const POST_PLACEHOLDER = "post_analysis";

const reportLink = (type: "phone_number" | "bank_account", value: string | null) =>
  value ? `/report?${new URLSearchParams({ type, value }).toString()}` : null;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : [];

export function parseScoreExplanation(raw: unknown): ScoreExplanationData | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const base_score = num(obj.base_score);
  const final_score = num(obj.final_score);
  if (base_score === null || final_score === null || !Array.isArray(obj.components)) return null;

  const components: ExplanationComponent[] = [];
  for (const item of obj.components) {
    if (!item || typeof item !== "object") continue;
    const c = item as Record<string, unknown>;
    const key = str(c.key);
    const label = str(c.label);
    const penalty = num(c.penalty);
    const weight = num(c.weight);
    const deduction = num(c.deduction);
    if (!key || !label || penalty === null || weight === null || deduction === null) return null;
    components.push({ key, label, penalty, weight, deduction, evidence: strList(c.evidence) });
  }
  if (components.length === 0) return null;

  const adjustments: ExplanationAdjustment[] = Array.isArray(obj.adjustments)
    ? obj.adjustments
        .map((item) => {
          if (!item || typeof item !== "object") return null;
          const a = item as Record<string, unknown>;
          const label = str(a.label);
          if (!label) return null;
          return {
            code: str(a.code) ?? "ADJUSTMENT",
            label,
            deduction: num(a.deduction) ?? 0,
            risk_level: str(a.risk_level) ?? "",
          };
        })
        .filter((x): x is ExplanationAdjustment => x !== null)
    : [];

  return { base_score, components, adjustments, final_score, risk_level: str(obj.risk_level) ?? "" };
}

export function parseGraphPath(raw: unknown): GraphPathData | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.nodes) || !Array.isArray(obj.edges)) return null;

  const nodes: GraphPathNode[] = obj.nodes
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const n = item as Record<string, unknown>;
      const id = str(n.id);
      const label = str(n.label);
      if (!id || !label) return null;
      return {
        id,
        type: str(n.type) ?? "entity",
        label,
        incident_type: str(n.incident_type),
        incident_label: str(n.incident_label),
      };
    })
    .filter((x): x is GraphPathNode => x !== null);
  if (nodes.length === 0) return null;

  const edges: GraphPathEdge[] = obj.edges
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const e = item as Record<string, unknown>;
      const source = str(e.source);
      const target = str(e.target);
      const label = str(e.label);
      if (!source || !target || !label) return null;
      return { source, target, label };
    })
    .filter((x): x is GraphPathEdge => x !== null);

  return {
    steps: num(obj.steps) ?? edges.length,
    nodes,
    edges,
  };
}

export function fromVerification(d: VerificationResponseData, config?: ScoringConfig): ResultView {
  const score = num(d.credit_score);
  const isWhitelisted = d.is_whitelisted === true;
  const risk = verifiedRiskOf(d.risk_level, score ?? undefined, isWhitelisted, config?.thresholds);
  const entities = Object.entries(d.extracted_entities ?? {})
    .map(([k, v]) => {
      const vals = strList(v);
      return {
        label: ENTITY_LABELS[k] ?? k,
        values: k === "phone_numbers" ? vals.map(formatPhone) : vals,
      };
    })
    .filter((e) => e.values.length > 0);
  const firstPhone = d.extracted_entities?.phone_numbers?.[0] ?? null;
  const graphKey = d.extracted_entities?.bank_accounts?.[0] || firstPhone || null;
  const isPhone = d.entity_type === "phone_number";
  const isEntity = isPhone || d.entity_type === "bank_account";
  const rawEntityVal = d.entity_value === POST_PLACEHOLDER ? null : str(d.entity_value);
  return {
    risk,
    score,
    isWhitelisted,
    subject: isPhone && rawEntityVal ? formatPhone(rawEntityVal) : (rawEntityVal ?? ""),
    message: str(d.message) ?? "",
    tactics: strList(d.detected_tactics).map((code) => ({ code, label: TACTICS[code] ?? code })),
    penalties: d.penalties ?? null,
    scoreExplanation: parseScoreExplanation(d.score_explanation),
    whatIf: risk.level === "SAFE" ? [] : strList(d.what_if_scenarios),
    entities,
    phoneMeta: isPhone && rawEntityVal ? describePhone(rawEntityVal) : (firstPhone ? describePhone(firstPhone) : null),
    qr: null,
    graphKey: graphKey || (isEntity ? rawEntityVal : null),
    graphPath: parseGraphPath(d.graph_path),
    graphNote: str(d.graph_note),
    graphDepth: num(d.graph_depth) ?? 0,
    sos: d.trigger_sos === true,
    reportHref: isEntity ? reportLink(d.entity_type as "phone_number" | "bank_account", rawEntityVal) : null,
  };
}

export function fromVietQR(d: Record<string, unknown>, config?: ScoringConfig): ResultView {
  const check = (d.account_verification ?? null) as {
    credit_score?: unknown;
    risk_level?: unknown;
    trigger_sos?: unknown;
    is_whitelisted?: unknown;
    what_if_scenarios?: unknown;
    score_explanation?: unknown;
    graph_depth?: unknown;
    graph_path?: unknown;
    graph_note?: unknown;
  } | null;
  const account = str(d.account_number);
  const score = check ? num(check.credit_score) : null;
  const isWhitelisted = check?.is_whitelisted === true;
  const risk = check ? verifiedRiskOf(str(check.risk_level), score ?? undefined, isWhitelisted, config?.thresholds) : riskOf(null, undefined, config?.thresholds);
  return {
    risk,
    score,
    isWhitelisted,
    subject: account ?? "Mã VietQR",
    message: check
      ? "Đã đọc mã VietQR và kiểm tra số tài khoản nhận tiền."
      : "Mã QR không có số tài khoản nhận tiền nên chưa kiểm tra được. Hỏi lại người gửi trước khi chuyển khoản.",
    tactics: [],
    penalties: null,
    scoreExplanation: check ? parseScoreExplanation(check.score_explanation) : null,
    whatIf: risk.level === "SAFE" ? [] : strList(check?.what_if_scenarios),
    entities: [],
    phoneMeta: null,
    qr: {
      bankName: str(d.bank_name),
      account,
      amount: num(d.amount),
      purpose: str(d.purpose),
    },
    graphKey: account,
    graphPath: check ? parseGraphPath(check.graph_path) : null,
    graphNote: check ? str(check.graph_note) : null,
    graphDepth: check ? (num(check.graph_depth) ?? 0) : 0,
    sos: check?.trigger_sos === true,
    reportHref: reportLink("bank_account", account),
  };
}
