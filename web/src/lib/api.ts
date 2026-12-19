import axios from "axios";
import type { BankRow } from "./banks";
import { installAuth, loadSession, sessionFromLogin, type Role, type Session } from "./auth";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://smartguard-hcmus-api.onrender.com/api/v1";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

installAuth(apiClient);

/** Mã người dùng đang đăng nhập, để backend gắn lượt kiểm chứng vào lịch sử của họ. */
const currentUserId = () => loadSession()?.user.user_id;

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

export const authApi = {
  login: async (phone: string, password: string): Promise<Session> => {
    const res = await apiClient.post("/auth/login", { phone, password });
    return sessionFromLogin(res.data?.data);
  },
  /** Chỉ tạo tài khoản vai trò `user`; backend từ chối tự đăng ký quyền admin. */
  register: async (p: RegisterPayload) => {
    const res = await apiClient.post("/auth/register", { ...p, role: "user" });
    return res.data.data as { user_id: string; full_name: string; phone: string; role: Role };
  },
};

export const smartGuardApi = {
  verifyPost: async (payload: {
    content: string;
    qr_payloads?: string[];
    image_hashes?: string[];
  }) => {
    const user_id = currentUserId();
    const res = await apiClient.post("/verify/post", payload, user_id ? { params: { user_id } } : undefined);
    return res.data.data as VerificationResponseData;
  },
  verifyEntity: async (entity_type: string, value: string, content_text?: string) => {
    const res = await apiClient.post("/verify/entity", {
      entity_type,
      value,
      content_text,
      channel: "WEB",
      user_id: currentUserId(),
    });
    return res.data.data as VerificationResponseData;
  },
  verifyVietQR: async (qr_payload: string) => {
    const res = await apiClient.post("/verify/vietqr", { qr_payload });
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
      return {
        id: d.id,
        label: d.type || d.label || "Entity",
        value: d.label || d.value || d.id,
        is_violation: Boolean(d.is_violation),
      };
    });
    const edges: GraphEdgeItem[] = (elements.edges || []).map((e: any) => {
      const d = e.data || e;
      return {
        source: d.source,
        target: d.target,
        relationship: d.label || d.relationship || "LINKED",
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
    /** Thêm mới gọi POST; sửa gọi PUT theo BIN cũ. */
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
    retryOutbox: async () => (await apiClient.post("/admin/outbox/retry")).data.data as { retried_count: number },
  },
  fetchNearbyAlerts: async (lat = 10.762622, lng = 106.682333, radius_km = 3) => {
    const res = await apiClient.get("/alerts/nearby", {
      params: { lat, lng, radius_km },
    });
    return res.data.data;
  },
  fetchHistory: async (limit = 10) => {
    const safe = Math.min(HISTORY_MAX, Math.max(1, Math.floor(Number.isFinite(limit) ? limit : 10)));
    const res = await apiClient.get("/verify/history", { params: { limit: safe } });
    return res.data.data;
  },
};
