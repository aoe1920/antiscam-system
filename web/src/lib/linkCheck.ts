import { RISK_ORDER, levelFromScore, verifiedRiskOf, type RiskLevel } from "./risk";
import type { ScoringThresholds } from "./scoringConfig";
import { parseGraphPath, parseScoreExplanation, type GraphPathData, type ResultView, type ScoreExplanationData } from "./verifyResult";

const WITH_SCHEME = /^https?:\/\/[^\s/]+\S*$/i;
const BARE_DOMAIN = new RegExp(
  "^[\\p{L}\\p{N}-]+(\\.[\\p{L}\\p{N}-]+)*\\.(\\p{L}{2,}|xn--[a-z0-9-]+)(:\\d+)?([/?#]\\S*)?$",
  "iu",
);
const MAX_CRITICAL_SCORE = 24.9;

const THREATS: Record<string, string> = {
  FAKE_BANK: "Giả mạo ngân hàng hoặc ví điện tử.",
  PHISHING: "Trang dụ nhập thông tin cá nhân.",
  SOCIAL_ENGINEERING: "Trang dụ nhập thông tin cá nhân.",
  MALWARE: "Phát tán phần mềm độc hại.",
  UNWANTED_SOFTWARE: "Phát tán phần mềm độc hại.",
  MALWARE_APK_DROP: "Dụ cài ứng dụng ngoài cửa hàng.",
  SUSPICIOUS_TLD: "Đuôi tên miền thường gặp ở trang lừa đảo.",
  REPORTED_LINK: "Đường dẫn có liên hệ với tố cáo đã duyệt.",
};
const UNSEEN = "Chưa xem được trang mà link rút gọn này dẫn tới. Đừng mở link nếu chưa chắc người gửi là ai.";
const NOTHING_FOUND = "Chưa ghi nhận dấu hiệu lừa đảo rõ ràng, nhưng vẫn cần cảnh giác trước khi chuyển tiền hoặc cung cấp mã OTP.";

export function asLink(text: string): string | null {
  const value = text.trim().replace(/[.,;!…]+$/, "");
  if (WITH_SCHEME.test(value)) return value.replace(/^https?/i, (scheme) => scheme.toLowerCase());
  return BARE_DOMAIN.test(value) ? `https://${value}` : null;
}

export interface LinkVerdict {
  url: string;
  level: RiskLevel;
  score: number;
  malicious: boolean;
  whitelisted: boolean;
  reason: string | null;
  scoreExplanation?: ScoreExplanationData | null;
  whatIf?: string[];
  graphPath?: GraphPathData | null;
  graphNote?: string | null;
  graphDepth?: number;
  destination: string | null;
  note?: string;
}

export function toLinkVerdict(link: string, data: unknown, thresholds?: ScoringThresholds): LinkVerdict | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (typeof d.is_malicious !== "boolean" || typeof d.url_penalty !== "number" || !Number.isFinite(d.url_penalty)) return null;
  const malicious = d.is_malicious;
  const raw = 100 - Math.min(100, Math.max(0, d.url_penalty));
  const fallbackScore = malicious ? Math.min(raw, MAX_CRITICAL_SCORE) : raw;
  const score = typeof d.credit_score === "number" && Number.isFinite(d.credit_score) ? d.credit_score : fallbackScore;
  const backendLevel =
    typeof d.risk_level === "string" && (RISK_ORDER as string[]).includes(d.risk_level)
      ? (d.risk_level as RiskLevel)
      : null;
  const level = backendLevel ?? levelFromScore(score, thresholds);
  const threat = typeof d.threat_type === "string" ? d.threat_type.trim() : "";
  const brand = typeof d.target_brand === "string" ? d.target_brand.trim() : "";
  let reason: string | null = null;
  if (malicious && brand) reason = `Giả mạo trang chính thức của ${brand}.`;
  else if (Object.hasOwn(THREATS, threat)) reason = THREATS[threat];
  else if (malicious || threat) reason = "Có dấu hiệu lừa đảo.";
  const whatIf = Array.isArray(d.what_if_scenarios)
    ? d.what_if_scenarios.filter((x): x is string => typeof x === "string" && !!x.trim())
    : [];
  const short = d.is_short_link === true;
  const site = typeof d.destination_domain === "string" ? d.destination_domain : "";
  if (short && !site) reason = reason ? `${reason} ${UNSEEN}` : UNSEEN;
  else if (short) reason = `Link rút gọn này dẫn tới ${site}. ${reason ?? ""}`.trim();
  return {
    url: typeof d.normalized_url === "string" && d.normalized_url ? d.normalized_url : link,
    level,
    score,
    malicious,
    whitelisted: d.is_whitelisted === true,
    reason,
    scoreExplanation: parseScoreExplanation(d.score_explanation),
    whatIf,
    graphPath: parseGraphPath(d.graph_path),
    graphNote: typeof d.graph_note === "string" && d.graph_note.trim() ? d.graph_note.trim() : null,
    graphDepth: typeof d.graph_depth === "number" && Number.isFinite(d.graph_depth) ? d.graph_depth : 0,
    destination: short && site ? (typeof d.destination_url === "string" && d.destination_url ? d.destination_url : site) : null,
    note: short ? (site ? `Dẫn tới ${site}` : "Chưa xem được trang đích") : undefined,
  };
}

function postIsWorse(post: ResultView, verdict: LinkVerdict): boolean {
  const gap = RISK_ORDER.indexOf(post.risk.level) - RISK_ORDER.indexOf(verdict.level);
  if (gap !== 0) return gap > 0;
  return !verdict.malicious && post.score !== null && post.score < verdict.score;
}

export function withLinkVerdict(
  link: string,
  verdict: LinkVerdict,
  post: ResultView | null,
  thresholds?: ScoringThresholds,
): ResultView {
  const trail = verdict.destination ? [{ label: "Trang đích", values: [verdict.destination] }] : [];
  if (post && postIsWorse(post, verdict)) return { ...post, subject: link, linkNote: verdict.note, entities: [...post.entities, ...trail] };
  const isWhitelisted = verdict.level === "SAFE" && (verdict.whitelisted || post?.isWhitelisted === true);
  const whatIf = verdict.level === "SAFE" ? [] : (verdict.whatIf && verdict.whatIf.length > 0 ? verdict.whatIf : (post?.whatIf ?? []));
  return {
    risk: verifiedRiskOf(verdict.level, verdict.score, isWhitelisted, thresholds),
    score: verdict.score,
    isWhitelisted,
    subject: link,
    linkNote: verdict.note,
    message: verdict.reason ?? (post?.message || NOTHING_FOUND),
    tactics: post?.tactics ?? [],
    penalties: null,
    scoreExplanation: verdict.scoreExplanation ?? null,
    whatIf,
    entities: [{ label: "Đường dẫn", values: [verdict.url] }, ...trail],
    phoneMeta: null,
    qr: null,
    graphKey: null,
    graphPath: verdict.graphPath ?? null,
    graphNote: verdict.graphNote ?? null,
    graphDepth: verdict.graphDepth ?? 0,
    sos: verdict.malicious || post?.sos === true,
    reportHref: null,
  };
}
