import { apiClient } from "./api";

export interface OfficialDomainRow {
  domain: string;
  note: string;
  is_active: boolean;
  built_in: boolean;
  updated_at: string | null;
}

export type LiveStatus = "ALIVE" | "DEAD" | "UNKNOWN";
export type LiveFilter = "ALL" | LiveStatus;

export interface MaliciousDomainRow {
  domain: string;
  threat_type: string | null;
  target_brand: string | null;
  live_status: LiveStatus;
  last_checked_at: string | null;
  created_at: string | null;
}

export interface DomainCheckResult {
  domain: string;
  live_status: LiveStatus;
}

export interface MaliciousPage {
  items: MaliciousDomainRow[];
  total: number;
}

export const OFFICIAL_NOTE_MAX = 200;
export const MALICIOUS_PAGE_SIZE = 50;
export const DOMAIN_CHECK_LIMIT = 20;

export const LIVE_FILTERS: { id: LiveFilter; label: string }[] = [
  { id: "ALL", label: "Tất cả" },
  { id: "ALIVE", label: "Còn hoạt động" },
  { id: "DEAD", label: "Ngừng hoạt động" },
  { id: "UNKNOWN", label: "Chưa kiểm" },
];

export const LIVE_STATUS_INFO: Record<LiveStatus, { label: string; tone: "no" | "wait" | "info" }> = {
  ALIVE: { label: "Còn hoạt động", tone: "no" },
  DEAD: { label: "Ngừng hoạt động", tone: "wait" },
  UNKNOWN: { label: "Chưa kiểm", tone: "info" },
};

const THREAT_LABEL: Record<string, string> = {
  PHISHING: "Giả mạo đánh cắp thông tin",
  IMPERSONATION: "Mạo danh tổ chức",
  BRAND_IMPERSONATION: "Giả mạo thương hiệu",
  TYPOSQUATTING: "Tên gần giống trang thật",
  HOMOGRAPH: "Ký tự giả giống trang thật",
  IDN_HOMOGRAPH: "Ký tự giả giống trang thật",
  SCAM: "Lừa đảo",
  MALWARE: "Phát tán mã độc",
  MALWARE_APK_DROP: "Dụ cài ứng dụng lạ",
  SUSPICIOUS_TLD: "Đuôi tên miền đáng ngờ",
  REPORTED_SCAM: "Bị người dùng báo cáo",
};

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

export function threatDetail(row: MaliciousDomainRow): string {
  const kind = row.threat_type ? THREAT_LABEL[row.threat_type] ?? "Tên miền bị cảnh báo" : "";
  const brand = row.target_brand?.trim() ?? "";
  if (kind && brand) return `${kind} · ${brand}`;
  return kind || brand;
}

export function sortOfficialDomains(rows: OfficialDomainRow[]): OfficialDomainRow[] {
  return [...rows].sort((a, b) => a.domain.localeCompare(b.domain));
}

export function filterOfficialDomains(rows: OfficialDomainRow[], query: string): OfficialDomainRow[] {
  const q = fold(query.trim());
  if (!q) return rows;
  return rows.filter((row) => fold(`${row.domain} ${row.note}`).includes(q));
}

export function toOfficialRows(data: unknown): OfficialDomainRow[] {
  if (!Array.isArray(data)) return [];
  return sortOfficialDomains(
    data.filter((item): item is OfficialDomainRow => {
      if (!item || typeof item !== "object") return false;
      const r = item as Partial<OfficialDomainRow>;
      return typeof r.domain === "string" && typeof r.is_active === "boolean";
    }).map((r) => ({
      domain: r.domain,
      note: typeof r.note === "string" ? r.note : "",
      is_active: r.is_active,
      built_in: Boolean(r.built_in),
      updated_at: typeof r.updated_at === "string" ? r.updated_at : null,
    })),
  );
}

function normalizeLive(value: unknown): LiveStatus {
  return value === "ALIVE" || value === "DEAD" ? value : "UNKNOWN";
}

export function toMaliciousPage(data: unknown): MaliciousPage {
  if (!data || typeof data !== "object") return { items: [], total: 0 };
  const raw = data as { items?: unknown; total?: unknown };
  const items = Array.isArray(raw.items)
    ? raw.items
        .filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && typeof (item as { domain?: unknown }).domain === "string")
        .map((r) => ({
          domain: String(r.domain),
          threat_type: typeof r.threat_type === "string" ? r.threat_type : null,
          target_brand: typeof r.target_brand === "string" ? r.target_brand : null,
          live_status: normalizeLive(r.live_status),
          last_checked_at: typeof r.last_checked_at === "string" ? r.last_checked_at : null,
          created_at: typeof r.created_at === "string" ? r.created_at : null,
        }))
    : [];
  const total = typeof raw.total === "number" && Number.isFinite(raw.total) ? raw.total : items.length;
  return { items, total };
}

export function checkDomainNotice(results: DomainCheckResult[]): string {
  if (results.length === 0) return "Hiện chưa có tên miền lừa đảo nào để kiểm tra.";
  let alive = 0;
  let dead = 0;
  let unknown = 0;
  for (const r of results) {
    if (r.live_status === "ALIVE") alive += 1;
    else if (r.live_status === "DEAD") dead += 1;
    else unknown += 1;
  }
  const parts = [`${alive} còn hoạt động`, `${dead} ngừng hoạt động`];
  if (unknown > 0) parts.push(`${unknown} chưa rõ`);
  return `Đã kiểm tra ${results.length} tên miền (${parts.join(", ")}). Tên miền ngừng hoạt động vẫn tiếp tục bị cảnh báo.`;
}

export async function listOfficialDomains(): Promise<OfficialDomainRow[]> {
  const res = await apiClient.get("/admin/official-domains");
  return toOfficialRows(res.data?.data);
}

export async function addOfficialDomain(domain: string, note: string): Promise<OfficialDomainRow> {
  const res = await apiClient.post("/admin/official-domains", { domain: domain.trim(), note: note.trim() });
  const row = toOfficialRows([res.data?.data])[0];
  if (!row) throw new Error("Phản hồi tên miền không hợp lệ.");
  return row;
}

export async function updateOfficialDomain(domain: string, body: { is_active: boolean; note?: string }): Promise<OfficialDomainRow> {
  const res = await apiClient.put(`/admin/official-domains/${encodeURIComponent(domain)}`, body);
  const row = toOfficialRows([res.data?.data])[0];
  if (!row) throw new Error("Phản hồi tên miền không hợp lệ.");
  return row;
}

export async function listMaliciousDomains(params: {
  keyword?: string;
  liveStatus?: LiveFilter;
  limit?: number;
  offset?: number;
}): Promise<MaliciousPage> {
  const query: Record<string, string | number> = {
    limit: params.limit ?? MALICIOUS_PAGE_SIZE,
    offset: params.offset ?? 0,
  };
  const kw = params.keyword?.trim();
  if (kw) query.keyword = kw;
  if (params.liveStatus && params.liveStatus !== "ALL") query.live_status = params.liveStatus;
  const res = await apiClient.get("/admin/malicious-domains", { params: query });
  return toMaliciousPage(res.data?.data);
}

export async function checkMaliciousDomains(limit = DOMAIN_CHECK_LIMIT): Promise<DomainCheckResult[]> {
  const res = await apiClient.post("/admin/malicious-domains/check", { limit });
  const raw = res.data?.data;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is { domain: string; live_status?: unknown } => !!r && typeof r === "object" && typeof (r as { domain?: unknown }).domain === "string")
    .map((r) => ({ domain: r.domain, live_status: normalizeLive(r.live_status) }));
}
