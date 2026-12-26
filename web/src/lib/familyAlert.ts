import { smartGuardApi } from "./api";
import type { VerifyMode } from "./verifyInput";
import type { ResultView } from "./verifyResult";

const INCIDENT: Record<VerifyMode, string> = {
  post: "HIGH_RISK_CONTENT",
  phone: "HIGH_RISK_CALL",
  bank: "RISKY_BANK_TRANSFER",
  qr: "RISKY_QR_TRANSFER",
};

const ENTITY_MAX = 120;

export function suspiciousEntity(mode: VerifyMode, input: string, view: ResultView): string {
  if (mode === "qr" && view.qr?.account) return view.qr.account;
  if (mode === "phone" || mode === "bank") return input.replace(/[\s.\-]/g, "");
  const found = view.entities.flatMap((e) => e.values)[0];
  const raw = (found ?? input).replace(/\s+/g, " ").trim();
  return raw.length > ENTITY_MAX ? `${raw.slice(0, ENTITY_MAX - 1)}…` : raw;
}

export async function alertFamily(sender: string, mode: VerifyMode, input: string, view: ResultView): Promise<string> {
  try {
    const res = await smartGuardApi.sos.trigger({
      user_id: sender,
      suspicious_entity: suspiciousEntity(mode, input, view),
      credit_score: view.score,
      incident_type: INCIDENT[mode],
    });
    const people = new Set((res.deliveries ?? []).map((d) => d.guardian_phone).filter(Boolean));
    if (people.size === 0) return "Kết quả nguy hiểm. Bạn chưa có gia đình trên SmartGuard để nhận cảnh báo, mở tab Gia đình để mời người thân.";
    return `Kết quả nguy hiểm nên SmartGuard đã báo cho ${people.size} người thân trong gia đình.`;
  } catch {
    return "Kết quả nguy hiểm nhưng chưa báo được cho gia đình. Hãy gọi người thân để hỏi ý kiến.";
  }
}
