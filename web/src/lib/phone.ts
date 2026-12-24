import { normalizePhone } from "./verifyInput";

export interface PhoneMeta {
  formatted: string;
  kind: string;
  origin: string;
  advisory: string | null;
}

const LANDLINE_PROVINCES: Record<string, string> = {
  "024": "Hà Nội",
  "028": "TP. Hồ Chí Minh",
  "0203": "Quảng Ninh",
  "0204": "Bắc Giang",
  "0205": "Lạng Sơn",
  "0206": "Cao Bằng",
  "0207": "Tuyên Quang",
  "0208": "Thái Nguyên",
  "0209": "Bắc Kạn",
  "0210": "Phú Thọ",
  "0211": "Vĩnh Phúc",
  "0212": "Sơn La",
  "0213": "Lai Châu",
  "0214": "Lào Cai",
  "0215": "Điện Biên",
  "0216": "Yên Bái",
  "0218": "Hòa Bình",
  "0219": "Hà Giang",
  "0220": "Hải Dương",
  "0221": "Hưng Yên",
  "0222": "Bắc Ninh",
  "0225": "Hải Phòng",
  "0226": "Hà Nam",
  "0227": "Thái Bình",
  "0228": "Nam Định",
  "0229": "Ninh Bình",
  "0232": "Quảng Bình",
  "0233": "Quảng Trị",
  "0234": "Thừa Thiên Huế",
  "0235": "Quảng Nam",
  "0236": "Đà Nẵng",
  "0237": "Thanh Hóa",
  "0238": "Nghệ An",
  "0239": "Hà Tĩnh",
  "0251": "Đồng Nai",
  "0252": "Bình Thuận",
  "0254": "Bà Rịa – Vũng Tàu",
  "0255": "Quảng Ngãi",
  "0256": "Bình Định",
  "0257": "Phú Yên",
  "0258": "Khánh Hòa",
  "0259": "Ninh Thuận",
  "0260": "Kon Tum",
  "0261": "Đắk Nông",
  "0262": "Đắk Lắk",
  "0263": "Lâm Đồng",
  "0269": "Gia Lai",
  "0270": "Vĩnh Long",
  "0271": "Bình Phước",
  "0272": "Long An",
  "0273": "Tiền Giang",
  "0274": "Bình Dương",
  "0275": "Bến Tre",
  "0276": "Tây Ninh",
  "0277": "Đồng Tháp",
  "0290": "Cà Mau",
  "0291": "Bạc Liêu",
  "0292": "Cần Thơ",
  "0293": "Hậu Giang",
  "0294": "Trà Vinh",
  "0296": "An Giang",
  "0297": "Kiên Giang",
  "0299": "Sóc Trăng",
};

const MOBILE_CARRIERS: [RegExp, string][] = [
  [/^(086|096|097|098|03[2-9])/, "Viettel"],
  [/^(088|091|094|08[1-5])/, "VinaPhone"],
  [/^(089|090|093|070|07[6-9])/, "MobiFone"],
  [/^(092|052|056|058)/, "Vietnamobile"],
  [/^(099|059)/, "Gmobile"],
  [/^087/, "I-Telecom"],
  [/^055/, "Wintel"],
];

export function formatPhone(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed || trimmed.startsWith("gg_")) return trimmed;
  const n = normalizePhone(trimmed);
  if (/^(1800|1900)\d{4}$/.test(n)) return `${n.slice(0, 4)} ${n.slice(4)}`;
  if (/^(1800|1900)\d{6}$/.test(n)) return `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
  if (/^02[48]\d{8}$/.test(n)) return `${n.slice(0, 3)} ${n.slice(3, 7)} ${n.slice(7)}`;
  if (/^02\d{9}$/.test(n)) return `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
  if (/^069\d{6,8}$/.test(n)) return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
  if (/^0\d{9}$/.test(n)) return `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
  if (/^0\d{10}$/.test(n)) return `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
  return trimmed;
}

export function formatPhoneAsTyped(raw: string): string {
  const hasPlus84 = raw.trimStart().startsWith("+84");
  const digits = raw.replace(/\D/g, "");
  if (!digits) return raw.trimStart().startsWith("+") ? "+" : "";
  const local = hasPlus84 && digits.startsWith("84") ? "0" + digits.slice(2) : digits;
  if (/^(1800|1900)/.test(local)) {
    const d = local.slice(0, 10);
    if (d.length <= 4) return d;
    if (d.length <= 8) return `${d.slice(0, 4)} ${d.slice(4)}`;
    return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  }
  if (/^02[48]/.test(local)) {
    const d = local.slice(0, 11);
    if (d.length <= 3) return d;
    if (d.length <= 7) return `${d.slice(0, 3)} ${d.slice(3)}`;
    return `${d.slice(0, 3)} ${d.slice(3, 7)} ${d.slice(7)}`;
  }
  if (/^02/.test(local)) {
    const d = local.slice(0, 11);
    if (d.length <= 4) return d;
    if (d.length <= 7) return `${d.slice(0, 4)} ${d.slice(4)}`;
    return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  }
  if (local.startsWith("0")) {
    const d = local.slice(0, 11);
    if (d.length <= 4) return d;
    if (d.length <= 7) return `${d.slice(0, 4)} ${d.slice(4)}`;
    return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  }
  return raw;
}

export function formatAccountIdentifier(phone: string, email?: string | null): string {
  if (!phone) return email || "";
  if (phone.startsWith("gg_")) return email || "Tài khoản Google";
  return formatPhone(phone);
}

export function describePhone(raw: string): PhoneMeta | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  if (/^\+(?!84)\d{7,15}$/.test(trimmed.replace(/[\s.\-()]/g, ""))) {
    return {
      formatted: trimmed,
      kind: "Đầu số quốc tế",
      origin: "Ngoài lãnh thổ Việt Nam",
      advisory: "Cảnh giác cao nếu cuộc gọi quốc tế tự xưng Công an, Tòa án hoặc ngân hàng trong nước.",
    };
  }
  const n = normalizePhone(trimmed);
  const formatted = formatPhone(n);
  if (/^(111|113|114|115)$/.test(n)) {
    return { formatted: n, kind: "Số khẩn cấp quốc gia", origin: "Toàn quốc", advisory: null };
  }
  if (/^069\d{6,8}$/.test(n)) {
    return { formatted, kind: "Cố định chuyên dùng (069)", origin: "Khối cơ quan Công an / Quốc phòng", advisory: null };
  }
  if (/^1800\d{4,6}$/.test(n)) {
    return { formatted, kind: "Tổng đài miễn cước (1800)", origin: "Doanh nghiệp / Tổ chức", advisory: "Tổng đài 1800 thường chỉ tiếp nhận cuộc gọi đến, hiếm khi chủ động gọi ra đòi OTP." };
  }
  if (/^1900\d{4,6}$/.test(n)) {
    return { formatted, kind: "Tổng đài dịch vụ tính cước (1900)", origin: "Doanh nghiệp / Tổ chức", advisory: null };
  }
  if (/^02[48]\d{8}$/.test(n)) {
    const area = LANDLINE_PROVINCES[n.slice(0, 3)];
    if (area) return { formatted, kind: `Điện thoại cố định (${n.slice(0, 3)})`, origin: area, advisory: null };
  }
  if (/^02\d{9}$/.test(n)) {
    const area = LANDLINE_PROVINCES[n.slice(0, 4)];
    if (area) return { formatted, kind: `Điện thoại cố định (${n.slice(0, 4)})`, origin: `Tỉnh ${area}`, advisory: null };
  }
  for (const [re, carrier] of MOBILE_CARRIERS) {
    if (re.test(n) && /^0\d{9}$/.test(n)) {
      return {
        formatted,
        kind: `Thuê bao di động ${carrier}`,
        origin: `Đầu số ${n.slice(0, 3)} · Không cố định theo tỉnh/thành`,
        advisory: "SIM di động cá nhân không gắn với địa bàn hành chính; cảnh giác nếu tự xưng trụ sở Công an, Viện kiểm sát hay Tòa án địa phương.",
      };
    }
  }
  return null;
}
