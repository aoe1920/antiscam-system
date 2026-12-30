import axios from "axios";
import type { OutboxRetry } from "./admin";
import type { BankRow } from "./banks";
import { installAuth, loadSession, sessionFromLogin, type Role, type Session } from "./auth";
import { formatPhone } from "./phone";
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
  HAS_EVIDENCE_HASH: "Trùng ảnh bằng chứng",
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
  submitReport: async (r: { entity_type: string; entity_value: string; incident_type: string; description: string; evidence: File }) => {
    const form = new FormData();
    form.append("entity_type", r.entity_type);
    form.append("entity_value", r.entity_value);
    form.append("incident_type", r.incident_type);
    form.append("description", r.description);
    form.append("evidence_image", r.evidence);
    const res = await apiClient.post("/reports/submit", form);
    return res.data.data as { report_id: string; status: string };
  },
  submitDispute: async (d: { report_id: string; applicant_name: string; applicant_phone: string; citizen_id: string; reason: string }) => {
    const res = await apiClient.post("/disputes/submit", d);
    return res.data.data as { dispute_id: string; status: string; deadline_at: string };
  },
  admin: {
    reports: async (limit = 100) => (await apiClient.get("/reports", { params: { limit } })).data.data as unknown,
    disputes: async (limit = 100) => (await apiClient.get("/disputes", { params: { limit } })).data.data as unknown,
    configs: async () => (await apiClient.get("/admin/configs")).data.data as Record<string, unknown>,
    auditLogs: async (limit = 50) => (await apiClient.get("/admin/audit-logs", { params: { limit } })).data.data as unknown,
    moderate: async (reportId: string, decision: "APPROVED" | "REJECTED", note: string) =>
      (await apiClient.post(`/admin/reports/${encodeURIComponent(reportId)}/moderate`, { decision, reviewer_note: note })).data.data as {
        status: string;
        sync_status: string;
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
    setUserStatus: async (phone: string, body: { status: string; suspended_until: string | null; reason: string }) =>
      (await apiClient.post(`/admin/users/${encodeURIComponent(phone)}/status`, body)).data.data as {
        phone: string;
        status: string;
        suspended_until: string | null;
      },
    retryOutbox: async () => (await apiClient.post("/admin/outbox/retry")).data.data as OutboxRetry,
  },
  fetchNearbyAlerts: async (lat = 10.762622, lng = 106.682333, radius_km = 3) => {
    const res = await apiClient.get("/alerts/nearby", {
      params: { lat, lng, radius_km },
    });
    return res.data.data;
  },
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
