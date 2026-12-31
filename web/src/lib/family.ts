import { normalizePhone } from "./verifyInput";

export const FAMILY_MAX = 20;

export interface FamilyMember {
  phone: string;
  name: string | null;
  status: "active" | "pending";
  isOwner: boolean;
  isMe: boolean;
  muted: boolean;
  joinedAt: string | null;
  /** This person can see my dangerous results. Only I can change it. */
  seesMine: boolean;
  /** I can see the dangerous results of this person. */
  sharesWithMe: boolean;
}

export interface Family {
  id: string;
  ownerPhone: string;
  isOwner: boolean;
  members: FamilyMember[];
}

export interface FamilyInvite {
  familyId: string;
  ownerPhone: string;
  ownerName: string | null;
  invitedByPhone: string | null;
  invitedByName: string | null;
  memberCount: number;
}

export interface FamilyView {
  family: Family | null;
  invites: FamilyInvite[];
}

export interface SharedResult {
  label: string;
  level: string | null;
  at: Date | null;
}

export interface FamilyAlert {
  id: string;
  phone: string;
  name: string | null;
  entity: string;
  score: number | null;
  at: Date | null;
}

const PLACEHOLDER_NAME = /^SmartGuard \d{4}$/;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const personName = (v: unknown): string | null => {
  const n = text(v);
  return n && !PLACEHOLDER_NAME.test(n) ? n : null;
};

function toMember(v: unknown): FamilyMember | null {
  const r = obj(v);
  const phone = text(r?.phone);
  if (!r || !phone) return null;
  return {
    phone,
    name: personName(r.full_name),
    status: r.status === "active" ? "active" : "pending",
    isOwner: r.is_owner === true,
    isMe: r.is_me === true,
    muted: r.muted === true,
    joinedAt: text(r.joined_at),
    seesMine: r.can_view_my_history === true,
    sharesWithMe: r.shares_history_with_me === true,
  };
}

function toInvite(v: unknown): FamilyInvite | null {
  const r = obj(v);
  const familyId = text(r?.family_id);
  const ownerPhone = text(r?.owner_phone);
  if (!r || !familyId || !ownerPhone) return null;
  return {
    familyId,
    ownerPhone,
    ownerName: personName(r.owner_name),
    invitedByPhone: text(r.invited_by_phone),
    invitedByName: personName(r.invited_by_name),
    memberCount: typeof r.member_count === "number" && Number.isFinite(r.member_count) ? r.member_count : 0,
  };
}

const rank = (m: FamilyMember) => (m.isMe ? 0 : m.status === "active" ? 1 : 2);

export function toFamilyView(raw: unknown): FamilyView {
  const r = obj(raw) ?? {};
  const invites = Array.isArray(r.invites) ? r.invites.map(toInvite).filter((x): x is FamilyInvite => x !== null) : [];
  const f = obj(r.family);
  const id = text(f?.id);
  if (!f || !id) return { family: null, invites };
  const members = (Array.isArray(f.members) ? f.members.map(toMember).filter((m): m is FamilyMember => m !== null) : [])
    .map((m, i) => ({ m, i }))
    .sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i)
    .map(({ m }) => m);
  return { family: { id, ownerPhone: text(f.owner_phone) ?? "", isOwner: f.is_owner === true, members }, invites };
}

export function toFamilyAlerts(raw: unknown): FamilyAlert[] {
  const list = obj(raw)?.alerts;
  if (!Array.isArray(list)) return [];
  const out: FamilyAlert[] = [];
  list.forEach((v, i) => {
    const r = obj(v);
    const phone = text(r?.user_phone);
    if (!r || !phone) return;
    const at = typeof r.sent_time === "string" ? new Date(r.sent_time) : null;
    out.push({
      id: text(r.alert_id) ?? `alert-${i}`,
      phone,
      name: personName(r.full_name),
      entity: text(r.suspicious_entity) ?? "",
      score: typeof r.credit_score === "number" && Number.isFinite(r.credit_score) ? r.credit_score : null,
      at: at && !Number.isNaN(at.getTime()) ? at : null,
    });
  });
  return out;
}

export function toSharedResults(raw: unknown): SharedResult[] {
  const list = obj(raw)?.items;
  if (!Array.isArray(list)) return [];
  return list.flatMap((v) => {
    const r = obj(v);
    const label = text(r?.label);
    if (!r || !label) return [];
    const at = typeof r.created_at === "string" ? new Date(r.created_at) : null;
    return [{ label, level: text(r.risk_level), at: at && !Number.isNaN(at.getTime()) ? at : null }];
  });
}

export function validateInvite(draft: string, myPhone: string, family: Family | null): string | null {
  const phone = normalizePhone(draft.trim());
  if (!phone) return "Hãy nhập số điện thoại của người thân.";
  if (!/^0\d{9,10}$/.test(phone)) return "Số điện thoại phải có 10 hoặc 11 chữ số.";
  if (phone === normalizePhone(myPhone)) return "Không thể tự mời chính mình.";
  const existing = family?.members.find((m) => normalizePhone(m.phone) === phone);
  if (existing) return existing.status === "active" ? "Người này đã ở trong gia đình." : "Đã gửi lời mời cho số này, đang chờ đồng ý.";
  if (family && family.members.length >= FAMILY_MAX) return `Gia đình đã đủ ${FAMILY_MAX} người.`;
  return null;
}

export function memberTitle(m: { name: string | null; phone: string }): string {
  return m.name ?? m.phone;
}

export function nextOwner(family: Family): FamilyMember | null {
  return family.members.find((m) => !m.isMe && m.status === "active") ?? null;
}
