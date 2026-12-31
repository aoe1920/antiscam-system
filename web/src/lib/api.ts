import axios from "axios";
import type { OutboxRetry } from "./admin";
import type { BankRow } from "./banks";
import type { LatLng } from "./area";
import { installAuth, loadSession, sessionFromLogin, type Role, type Session } from "./auth";
import { formatPhone } from "./phone";
import { DEFAULT_SCORING_CONFIG, parseScoringConfig, type ScoringConfig } from "./scoringConfig";
import { normalizePhone } from "./verifyInput";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://smartguard-hcmus-api.onrender.com/api/v1";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

installAuth(apiClient);

export function currentUserKey(): string | undefined {
  const user = loadSession()?.user;
  if (!user) return undefined;
  const phone = normalizePhone(user.phone);
  return /^0\d{9,10}$/.test(phone) ? phone : user.user_id;
}

export const HISTORY_MAX = 100;

const SLOW_TIMEOUT = 60_000;

export type RiskLevel = "SAFE" | "CAUTION" | "HIGH_RISK" | "CRITICAL";

export interface PenaltyBreakdown {
  graph_penalty: number;
  psychology_penalty: number;
  community_penalty: number;
  image_penalty: number;
}

export interface VerificationResponseData {
  entity_type: string;
  entity_value: string;
  credit_score: number;
  risk_level: RiskLevel;
  penalties: PenaltyBreakdown;
  detected_patterns: string[];
  detected_tactics?: string[];
  extracted_entities?: {
    phone_numbers?: string[];
    bank_accounts?: string[];
    urls?: string[];
    social_profiles?: string[];
  };
  what_if_scenarios: string[];
  trigger_sos: boolean;
  is_whitelisted?: boolean;
  graph_depth: number;
  message: string;
  score_explanation?: unknown;
  graph_path?: unknown;
  graph_note?: string | null;
}

export interface ImageMatchInfo {
  is_duplicate: boolean;
  similarity_percent: number;
  min_hamming_distance: number;
  matched_report_id: string | null;
  phash: string | null;
}

export interface ImageQrInfo {
  raw_payload: string;
  qr_kind: string;
  group_invite_platform: string | null;
  group_invite_warning: string | null;
  reason: string | null;
}

export interface ImageVerificationResponseData extends VerificationResponseData {
  ocr_text: string;
  edited_content: string | null;
  unreadable: boolean;
  image_match: ImageMatchInfo;
  qr: ImageQrInfo | null;
  verification: Record<string, unknown> | null;
}

export interface GraphNodeItem {
  id: string;
  label: string;
  value: string;
  is_violation: boolean;
}

export interface GraphEdgeItem {
  source: string;
  target: string;
  relationship: string;
}

export interface RegisterPayload {
  full_name: string;
  phone: string;
  email?: string;
  password: string;
}

const GRAPH_NODE_LABELS: Record<string, string> = {
  PhoneNumber: "Số điện thoại",
  BankAccount: "Tài khoản ngân hàng",
  Domain: "Tên miền",
  SocialProfile: "Mạng xã hội",
  ScamReport: "Báo cáo vi phạm",
  ImageHash: "Ảnh biên lai trùng",
  Entity: "Thực thể",
};

const GRAPH_EDGE_LABELS: Record<string, string> = {
  TARGETS_DOMAIN: "Liên kết tên miền",
  LINKED_DOMAIN: "Liên kết tên miền",
  TARGETS_PHONE: "Sử dụng SĐT",
  USES_PHONE: "Sử dụng SĐT",
  TARGETS_ACCOUNT: "Nhận tiền qua STK",
  USES_ACCOUNT: "Nhận tiền qua STK",
  TARGETS_SOCIAL: "Tài khoản MXH",
  TARGETS_PROFILE: "Tài khoản MXH",
  HAS_EVIDENCE_HASH: "Trùng ảnh bằng chứng",
  CONTAINS_IMAGE: "Có ảnh bằng chứng",
  LINKED: "Liên kết",
};

function cleanGraphValue(rawType: string, rawVal: string): string {
  const prefixes = [rawType, ...Object.keys(GRAPH_NODE_LABELS)];
  let v = (rawVal || "").trim();
  for (const p of prefixes) {
    if (p && v.startsWith(`${p}:`)) {
      v = v.slice(p.length + 1).trim();
      break;
    }
  }
  if (rawType === "PhoneNumber" || /^0\d{9,10}$/.test(v)) {
    return formatPhone(v);
  }
  return v;
}

export const authApi = {
  login: async (phone: string, password: string): Promise<Session> => {
    const res = await apiClient.post("/auth/login", { phone, password });
    return sessionFromLogin(res.data?.data);
  },

  register: async (p: RegisterPayload) => {
    const res = await apiClient.post("/auth/register", { ...p, role: "user" });
    return res.data.data as { user_id: string; full_name: string; phone: string; role: Role };
  },

  oauthConfig: async () => {
    const res = await apiClient.get("/auth/oauth-config");
    return (res.data?.data ?? { google_enabled: false, google_client_id: null }) as {
      google_enabled: boolean;
      google_client_id: string | null;
    };
  },

  loginWithGoogle: async (credential: string): Promise<Session> => {
    const res = await apiClient.post("/auth/google", { credential });
    return sessionFromLogin(res.data?.data);
  },
};

export const smartGuardApi = {
  fetchScoringConfig: async (): Promise<ScoringConfig> => {
    try {
      const res = await apiClient.get("/scoring/config");
      return parseScoringConfig(res.data?.data);
    } catch {
      return DEFAULT_SCORING_CONFIG;
    }
  },
  verifyPost: async (payload: {
    content: string;
    qr_payloads?: string[];
    image_hashes?: string[];
  }) => {
    const user_id = currentUserKey();
    const res = await apiClient.post("/verify/post", payload, user_id ? { params: { user_id } } : undefined);
    return res.data.data as VerificationResponseData;
  },
  verifyEntity: async (entity_type: string, value: string, content_text?: string) => {
    const res = await apiClient.post("/verify/entity", {
      entity_type,
      value,
      content_text,
      channel: "WEB",
      user_id: currentUserKey(),
    });
    return res.data.data as VerificationResponseData;
  },
  verifyVietQR: async (qr_payload: string) => {
    const res = await apiClient.post("/verify/vietqr", { qr_payload, channel: "WEB", user_id: currentUserKey() });
    return res.data.data as Record<string, unknown>;
  },
  decodeQrImage: async (file: File) => {
    const form = new FormData();
    form.append("image", file);
    const res = await apiClient.post("/verify/qr-image", form);
    return (res.data?.data?.raw_payload ?? null) as string | null;
  },
  verifyUrl: async (url: string) => {
    const res = await apiClient.post("/verify/url", { url });
    return res.data.data as unknown;
  },
  verifyReceipt: async (file: Blob, filename = "bien-lai.png") => {
    const form = new FormData();
    form.append("image", file, filename);
    const res = await apiClient.post("/verify/receipt", form);
    return res.data.data;
  },
  verifyImagePhash: async (file: File) => {
    const form = new FormData();
    form.append("image", file);
    const res = await apiClient.post("/verify/image-phash", form);
    return res.data.data;
  },
  verifyImage: async (file: File, content?: string) => {
    const form = new FormData();
    form.append("image", file);
    if (content && content.trim()) form.append("content", content.trim());
    const user_id = currentUserKey();
    if (user_id) form.append("user_id", user_id);
    form.append("channel", "WEB");
    const res = await apiClient.post("/verify/image", form, { timeout: SLOW_TIMEOUT });
    return res.data.data as ImageVerificationResponseData;
  },
  fetchEntityGraph: async (entityValue: string, maxDepth = 3) => {
    const res = await apiClient.get("/graph/entity-tree", {
      params: { entity_value: entityValue, max_depth: maxDepth },
    });
    const elements = res.data?.data?.elements || { nodes: [], edges: [] };
    const nodes: GraphNodeItem[] = (elements.nodes || []).map((n: any) => {
      const d = n.data || n;
      const rawType = String(d.type || "Entity");
      const rawVal = String(d.value || d.label || d.id || "");
      return {
        id: d.id,
        label: GRAPH_NODE_LABELS[rawType] ?? rawType,
        value: cleanGraphValue(rawType, rawVal),
        is_violation: Boolean(d.is_violation),
      };
    });
    const edges: GraphEdgeItem[] = (elements.edges || []).map((e: any) => {
      const d = e.data || e;
      const rawRel = String(d.label || d.relationship || "LINKED");
      return {
        source: d.source,
        target: d.target,
        relationship: GRAPH_EDGE_LABELS[rawRel] ?? rawRel,
      };
    });
    return { nodes, edges };
  },
  submitReport: async (r: { entity_type: string; entity_value: string; incident_type: string; description: string; evidence: File; place?: LatLng }) => {
    const form = new FormData();
    form.append("entity_type", r.entity_type);
    form.append("entity_value", r.entity_value);
    form.append("incident_type", r.incident_type);
    form.append("description", r.description);
    form.append("evidence_image", r.evidence);
    if (r.place) {
      form.append("lat", String(r.place.lat));
      form.append("lng", String(r.place.lng));
    }
    const res = await apiClient.post("/reports/submit", form);
    return res.data.data as { report_id: string; status: string };
  },
  submitDispute: async (d: {
    report_id: string;
    applicant_name: string;
    applicant_phone: string;
    citizen_id: string;
    reason: string;
    front: File;
    back: File;
    bank: File | null;
  }) => {
    const form = new FormData();
    form.append("report_id", d.report_id);
    form.append("applicant_name", d.applicant_name);
    form.append("applicant_phone", d.applicant_phone);
    form.append("citizen_id", d.citizen_id);
    form.append("reason", d.reason);
    form.append("citizen_id_front", d.front);
    form.append("citizen_id_back", d.back);
    if (d.bank) form.append("bank_confirmation", d.bank);
    const res = await apiClient.post("/disputes/submit", form, { timeout: SLOW_TIMEOUT });
    return res.data.data as { dispute_id: string; status: string; deadline_at: string };
  },
  myDisputes: async () => (await apiClient.get("/disputes/mine")).data.data as unknown,
  trackDispute: async (dispute_id: string, applicant_phone: string) =>
    (await apiClient.post("/disputes/track", { dispute_id, applicant_phone })).data.data as unknown,
  admin: {
    reports: async (limit = 100) => (await apiClient.get("/reports", { params: { limit } })).data.data as unknown,
    disputes: async (limit = 100) => (await apiClient.get("/disputes", { params: { limit } })).data.data as unknown,
    configs: async () => (await apiClient.get("/admin/configs")).data.data as Record<string, unknown>,
    auditLogs: async (limit = 50) => (await apiClient.get("/admin/audit-logs", { params: { limit } })).data.data as unknown,
    moderate: async (
      reportId: string,
      decision: "APPROVED" | "REJECTED",
      note: string,
      extra?: { entity_type: string; entity_value: string }[] | LatLng | { remove_location: true },
      place?: LatLng | { remove_location: true },
    ) => {
      const body: Record<string, unknown> = { decision, reviewer_note: note };
      if (Array.isArray(extra)) {
        body.confirmed_entities = extra;
        if (place) Object.assign(body, place);
      } else if (extra) {
        Object.assign(body, extra);
      }
      return (await apiClient.post(`/admin/reports/${encodeURIComponent(reportId)}/moderate`, body)).data.data as {
        status: string;
        sync_status: string;
        confirmed_entities?: { entity_type: string; entity_value: string }[];
      };
    },
    receiptCheck: async (reportId: string) =>
      (await apiClient.get(`/admin/reports/${encodeURIComponent(reportId)}/receipt-check`)).data.data as unknown,
    runReceiptCheck: async (reportId: string, again = false) =>
      (
        await apiClient.post(`/admin/reports/${encodeURIComponent(reportId)}/receipt-check`, null, {
          params: again ? { again: true } : undefined,
          timeout: SLOW_TIMEOUT,
        })
      ).data.data as unknown,
    disputeDocuments: async (disputeId: string) =>
      (await apiClient.get(`/admin/disputes/${encodeURIComponent(disputeId)}/documents`, { timeout: SLOW_TIMEOUT })).data.data as {
        documents: { kind: string; url: string }[];
        expires_in: number;
      },
    resolve: async (disputeId: string, decision: "ACCEPTED" | "REJECTED", note: string) =>
      (await apiClient.post(`/admin/disputes/${encodeURIComponent(disputeId)}/resolve`, { decision, resolution_note: note })).data.data as {
        status: string;
        sync_status: string;
      },
    saveConfigs: async (updates: Record<string, number>) => (await apiClient.put("/admin/configs", updates)).data.data as Record<string, unknown>,
    banks: async () => (await apiClient.get("/admin/banks", { params: { include_inactive: true } })).data.data as unknown,

    saveBank: async (bank: BankRow, editingBin?: string) =>
      (editingBin
        ? await apiClient.put(`/admin/banks/${encodeURIComponent(editingBin)}`, bank)
        : await apiClient.post("/admin/banks", bank)
      ).data.data as unknown,
    users: async (q: string, status: string, page: number, page_size: number) =>
      (await apiClient.get("/admin/users", { params: { q, status, page, page_size } })).data.data as unknown,
    userPhone: async (userId: string) =>
      (await apiClient.get(`/admin/users/${encodeURIComponent(userId)}/phone`)).data.data as { phone: string },
    setUserStatus: async (userId: string, body: { status: string; suspended_until: string | null; reason: string }) =>
      (await apiClient.post(`/admin/users/${encodeURIComponent(userId)}/status`, body)).data.data as {
        status: string;
        suspended_until: string | null;
      },
    retryOutbox: async () => (await apiClient.post("/admin/outbox/retry")).data.data as OutboxRetry,
  },
  fetchNearbyAlerts: async () => (await apiClient.get("/alerts/nearby")).data.data,
  fetchHistory: async (limit = 10) => {
    const safe = Math.min(HISTORY_MAX, Math.max(1, Math.floor(Number.isFinite(limit) ? limit : 10)));
    const user_id = currentUserKey();
    const res = await apiClient.get("/verify/history", { params: user_id ? { limit: safe, user_id } : { limit: safe } });
    return res.data.data;
  },
  family: {
    get: async (phone: string) => (await apiClient.get("/family", { params: { phone } })).data.data as unknown,
    invite: async (phone: string, member_phone: string) =>
      (await apiClient.post("/family/invite", { phone, member_phone })).data.data as unknown,
    respond: async (phone: string, family_id: string, accept: boolean) =>
      (await apiClient.post("/family/respond", { phone, family_id, accept })).data.data as unknown,
    leave: async (phone: string) => (await apiClient.post("/family/leave", { phone })).data.data as unknown,
    remove: async (phone: string, member_phone: string) =>
      (await apiClient.post("/family/remove", { phone, member_phone })).data.data as unknown,
    mute: async (phone: string, member_phone: string, muted: boolean) =>
      (await apiClient.post("/family/mute", { phone, member_phone, muted })).data.data as unknown,
    myCode: async (phone: string) =>
      (await apiClient.post("/family/my-code", { phone })).data.data as { code: string; qr: string[]; expires_in_sec: number },
    inviteByCode: async (phone: string, code: string) =>
      (await apiClient.post("/family/invite-by-code", { phone, code })).data.data as { member_phone: string },
    shareHistory: async (phone: string, member_phone: string, allowed: boolean) =>
      (await apiClient.post("/family/history-access", { phone, member_phone, allowed })).data.data as unknown,
    history: async (phone: string, member_phone: string) =>
      (await apiClient.get("/family/history", { params: { phone, member_phone } })).data.data as unknown,
    alerts: async (phone: string) => (await apiClient.get("/family/alerts", { params: { phone, limit: 10 } })).data.data as unknown,
  },

  push: {
    publicKey: async () => (await apiClient.get("/push/web/public-key")).data.data as { enabled: boolean; public_key: string | null },
    subscribe: async (phone: string, subscription: unknown, user_agent: string) =>
      (await apiClient.post("/push/web/subscribe", { phone, subscription, user_agent })).data.data as unknown,
    unsubscribe: async (phone: string, endpoint: string) =>
      (await apiClient.post("/push/web/unsubscribe", { phone, endpoint })).data.data as unknown,
    test: async (phone: string) => (await apiClient.post("/push/web/test", { phone })).data.data as { sent: number; total: number },
  },

  sos: {
    trigger: async (body: { user_id: string; suspicious_entity: string; credit_score: number | null; incident_type: string }) =>
      (await apiClient.post("/sos/trigger", body)).data as { deliveries?: { delivery_status?: string; guardian_phone?: string }[] },
  },
};
