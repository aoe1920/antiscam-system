export type Level = "safe" | "warn" | "danger" | "unknown";

export type Verdict = {
  host: string;
  level: Level;
  threat: string | null;
  brand: string | null;
  partial: boolean;
  at: number;
};

export const WARN_AT = 40;

const text = (v: unknown) => (typeof v === "string" && v ? v : null);

export function unknownVerdict(host: string, at: number): Verdict {
  return { host, level: "unknown", threat: null, brand: null, partial: true, at };
}

export function toVerdict(host: string, data: unknown, at: number): Verdict {
  if (!data || typeof data !== "object") return unknownVerdict(host, at);
  const d = data as Record<string, unknown>;
  const score = typeof d.url_penalty === "number" ? d.url_penalty : 0;
  const level: Level = d.is_malicious === true ? "danger" : score >= WARN_AT ? "warn" : "safe";
  return {
    host,
    level,
    threat: level === "safe" ? null : text(d.threat_type),
    brand: level === "safe" ? null : text(d.target_brand),
    partial: d.is_partial_result === true,
    at,
  };
}

export function isVerdict(v: unknown): v is Verdict {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.host === "string" &&
    typeof o.at === "number" &&
    (o.level === "safe" || o.level === "warn" || o.level === "danger" || o.level === "unknown")
  );
}

export function threatLabel(threat: string | null): string {
  if (!threat) return "Có dấu hiệu lừa đảo";
  if (threat === "PHISHING") return "Trang lừa đảo đánh cắp thông tin";
  if (threat === "FAKE_BANK") return "Giả mạo ngân hàng";
  if (threat === "SCAM_ECOMMERCE") return "Giả mạo sàn thương mại điện tử";
  if (threat.indexOf("MALWARE") === 0) return "Phát tán phần mềm độc hại";
  if (threat === "SUSPICIOUS_TLD") return "Tên miền có đuôi thường bị dùng để lừa đảo";
  if (threat.indexOf("FAKE_") === 0) return "Giả mạo thương hiệu";
  return "Có dấu hiệu lừa đảo";
}

export const LEVEL_TEXT: Record<Level, string> = {
  safe: "Chưa thấy dấu hiệu lừa đảo",
  warn: "Cần cẩn trọng",
  danger: "Trang nguy hiểm",
  unknown: "Chưa kiểm tra được",
};
