import { RISK_ORDER, levelFromScore, verifiedRiskOf, type RiskLevel } from "./risk";
import type { ResultView } from "./verifyResult";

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
};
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
}

export function toLinkVerdict(link: string, data: unknown): LinkVerdict | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (typeof d.is_malicious !== "boolean" || typeof d.url_penalty !== "number" || !Number.isFinite(d.url_penalty)) return null;
  const malicious = d.is_malicious;
  const raw = 100 - Math.min(100, Math.max(0, d.url_penalty));
  const score = malicious ? Math.min(raw, MAX_CRITICAL_SCORE) : raw;
  const threat = typeof d.threat_type === "string" ? d.threat_type.trim() : "";
  const brand = typeof d.target_brand === "string" ? d.target_brand.trim() : "";
  let reason: string | null = null;
  if (malicious && brand) reason = `Giả mạo trang chính thức của ${brand}.`;
  else if (Object.hasOwn(THREATS, threat)) reason = THREATS[threat];
  else if (malicious || threat) reason = "Có dấu hiệu lừa đảo.";
  return {
    url: typeof d.normalized_url === "string" && d.normalized_url ? d.normalized_url : link,
    level: levelFromScore(score),
    score,
    malicious,
    whitelisted: d.is_whitelisted === true,
    reason,
  };
}

function postIsWorse(post: ResultView, verdict: LinkVerdict): boolean {
  const gap = RISK_ORDER.indexOf(post.risk.level) - RISK_ORDER.indexOf(verdict.level);
  if (gap !== 0) return gap > 0;
  return !verdict.malicious && post.score !== null && post.score < verdict.score;
}

export function withLinkVerdict(link: string, verdict: LinkVerdict, post: ResultView | null): ResultView {
  if (post && postIsWorse(post, verdict)) return { ...post, subject: link };
  const isWhitelisted = verdict.level === "SAFE" && (verdict.whitelisted || post?.isWhitelisted === true);
  return {
    risk: verifiedRiskOf(verdict.level, verdict.score, isWhitelisted),
    score: verdict.score,
    isWhitelisted,
    subject: link,
    message: verdict.reason ?? (post?.message || NOTHING_FOUND),
    tactics: post?.tactics ?? [],
    penalties: null,
    whatIf: post?.whatIf ?? [],
    entities: [{ label: "Đường dẫn", values: [verdict.url] }],
    phoneMeta: null,
    qr: null,
    graphKey: null,
    sos: verdict.malicious || post?.sos === true,
    reportHref: null,
  };
}
