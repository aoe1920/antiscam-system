import { normalizePhone } from "./verifyInput";

export interface FamilyMember {
  phone: string;
  name: string | null;
  relationship: string;
  confirmed: boolean;
  receivesSos: boolean;
  since: string | null;
}

export interface FamilyLinks {
  guardians: FamilyMember[];
  wards: FamilyMember[];
}

export const RELATIONSHIPS = ["Bố", "Mẹ", "Con", "Vợ", "Chồng", "Anh", "Chị", "Em", "Ông", "Bà", "Cháu"] as const;

const RELATIONSHIP_MAX = 50;

const PLACEHOLDER_NAME = /^SmartGuard \d{4}$/;

function toMember(v: unknown): FamilyMember | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  if (typeof r.phone !== "string" || !r.phone.trim()) return null;
  const name = typeof r.full_name === "string" && r.full_name.trim() && !PLACEHOLDER_NAME.test(r.full_name.trim()) ? r.full_name.trim() : null;
  return {
    phone: r.phone.trim(),
    name,
    relationship: typeof r.relationship === "string" ? r.relationship.trim() : "",
    confirmed: r.is_confirmed === true,
    receivesSos: r.can_receive_sos !== false,
    since: typeof r.created_at === "string" && r.created_at ? r.created_at : null,
  };
}

const members = (v: unknown): FamilyMember[] =>
  Array.isArray(v) ? v.map(toMember).filter((m): m is FamilyMember => m !== null) : [];

export function toFamilyLinks(raw: unknown): FamilyLinks {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const byPending = (a: FamilyMember, b: FamilyMember) => Number(a.confirmed) - Number(b.confirmed);
  return { guardians: members(r.guardians).sort(byPending), wards: members(r.wards).sort(byPending) };
}

export interface InviteDraft {
  phone: string;
  relationship: string;
}

export type InviteErrors = Partial<Record<keyof InviteDraft, string>>;

export function validateInvite(d: InviteDraft, myPhone: string, links: FamilyLinks): InviteErrors {
  const e: InviteErrors = {};
  const phone = normalizePhone(d.phone.trim());
  if (!phone) e.phone = "Hãy nhập số điện thoại của người thân.";
  else if (!/^0\d{9,10}$/.test(phone)) e.phone = "Số điện thoại phải có 10 hoặc 11 chữ số.";
  else if (phone === normalizePhone(myPhone)) e.phone = "Không thể tự mời chính mình làm người bảo hộ.";
  else if (links.guardians.some((g) => normalizePhone(g.phone) === phone)) e.phone = "Số này đã có trong danh sách người bảo hộ của bạn.";
  const rel = d.relationship.trim();
  if (!rel) e.relationship = "Chọn hoặc nhập mối quan hệ.";
  else if (rel.length > RELATIONSHIP_MAX) e.relationship = `Mối quan hệ tối đa ${RELATIONSHIP_MAX} ký tự.`;
  return e;
}

export function memberTitle(m: FamilyMember): string {
  return m.name ?? m.phone;
}
