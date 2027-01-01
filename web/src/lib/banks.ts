import type { Errors } from "./reportForm";

export interface BankRow {
  bin: string;
  code: string;
  short_name: string;
  name: string;
  account_no_regex: string;
  logo_url: string | null;
  is_napas_supported: boolean;
  is_active: boolean;
}

export const DEFAULT_ACCOUNT_REGEX = "^[0-9]{6,19}$";
export const MAX_LOGO_LENGTH = 500;

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function safeLogoUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value || value.length > MAX_LOGO_LENGTH || /[\s"'<>\\]/.test(value)) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || !parsed.hostname.includes(".") || parsed.username || parsed.password) return null;
    return value;
  } catch {
    return null;
  }
}

export function toBanks(data: unknown): BankRow[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter((b) => b && typeof b === "object" && typeof b.bin === "string" && b.bin.trim() !== "")
    .map((b) => ({
      bin: b.bin.trim(),
      code: str(b.code),
      short_name: str(b.short_name),
      name: str(b.name),
      account_no_regex: str(b.account_no_regex) || DEFAULT_ACCOUNT_REGEX,
      logo_url: safeLogoUrl(b.logo_url),
      is_napas_supported: b.is_napas_supported !== false,
      is_active: b.is_active !== false,
    }))
    .sort((a, b) => a.short_name.localeCompare(b.short_name, "vi") || a.bin.localeCompare(b.bin));
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

export function filterBanks(rows: BankRow[], query: string): BankRow[] {
  const q = fold(query.trim());
  if (!q) return rows;
  return rows.filter((b) => [b.bin, b.code, b.short_name, b.name].some((f) => fold(f).includes(q)));
}

export interface BankDraft {
  bin: string;
  code: string;
  shortName: string;
  name: string;
  logoUrl: string;
  regex: string;
  napas: boolean;
  active: boolean;
}

export type BankField = "bin" | "code" | "shortName" | "name" | "logoUrl" | "regex";
export const BANK_FIELDS: BankField[] = ["bin", "code", "shortName", "name", "logoUrl", "regex"];

export const draftOf = (b?: BankRow): BankDraft =>
  b
    ? {
        bin: b.bin,
        code: b.code,
        shortName: b.short_name,
        name: b.name,
        logoUrl: b.logo_url ?? "",
        regex: b.account_no_regex,
        napas: b.is_napas_supported,
        active: b.is_active,
      }
    : { bin: "", code: "", shortName: "", name: "", logoUrl: "", regex: DEFAULT_ACCOUNT_REGEX, napas: true, active: true };

export function validateBank(d: BankDraft, existingBins: Set<string> | null): Errors<BankField> {
  const e: Errors<BankField> = {};
  const bin = d.bin.trim();
  if (!/^\d{6}$/.test(bin)) e.bin = "Mã BIN Napas gồm đúng 6 chữ số.";
  else if (existingBins?.has(bin)) e.bin = "Mã BIN này đã có trong danh mục. Hãy sửa ngân hàng đó.";
  if (!/^[A-Za-z0-9]{2,20}$/.test(d.code.trim())) e.code = "Mã ngân hàng từ 2 đến 20 chữ cái hoặc số, không dấu.";
  const short = d.shortName.trim();
  if (short.length < 2 || short.length > 50) e.shortName = "Tên ngắn từ 2 đến 50 ký tự.";
  const name = d.name.trim();
  if (name.length < 3 || name.length > 200) e.name = "Tên đầy đủ từ 3 đến 200 ký tự.";
  const logo = d.logoUrl.trim();
  if (logo && !safeLogoUrl(logo)) e.logoUrl = "Đường dẫn logo phải bắt đầu bằng https:// và không có dấu cách.";
  const rx = d.regex.trim();
  if (!rx.startsWith("^") || !rx.endsWith("$")) e.regex = "Biểu thức phải bắt đầu bằng ^ và kết thúc bằng $ để khớp trọn số tài khoản.";
  else {
    try {
      new RegExp(rx);
    } catch {
      e.regex = "Biểu thức không hợp lệ.";
    }
  }
  return e;
}

export function toBankPayload(d: BankDraft): BankRow {
  return {
    bin: d.bin.trim(),
    code: d.code.trim().toUpperCase(),
    short_name: d.shortName.trim(),
    name: d.name.trim(),
    account_no_regex: d.regex.trim(),
    logo_url: d.logoUrl.trim(),
    is_napas_supported: d.napas,
    is_active: d.active,
  };
}

export function testAccount(regex: string, sample: string): boolean | null {
  try {
    return new RegExp(regex.trim()).test(sample.replace(/\s/g, ""));
  } catch {
    return null;
  }
}
