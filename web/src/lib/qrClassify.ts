export type QrKind = "vietqr" | "group_invite" | "link" | "unsupported" | "text";

export type GroupInvitePlatform = "zalo" | "telegram" | "messenger";

export interface QrClassification {
  kind: QrKind;
  value: string;
  platform?: GroupInvitePlatform;
  warning?: string;
  reason?: string;
}

export const QR_MAX_LENGTH = 2000;

const VIETQR_IMAGE_URL = /^https?:\/\/(?:img\.)?vietqr\.io\/image\/\d{6}-[A-Za-z0-9]+/i;

const UNSUPPORTED_PREFIXES: { prefix: string; reason: string }[] = [
  { prefix: "WIFI:", reason: "Đây là mã kết nối Wi-Fi, không phải mã chuyển tiền hay đường dẫn nên SmartGuard không kiểm tra." },
  { prefix: "BEGIN:VCARD", reason: "Đây là danh thiếp điện tử, không phải mã chuyển tiền hay đường dẫn." },
  { prefix: "BEGIN:VEVENT", reason: "Đây là lịch hẹn sự kiện, không phải mã chuyển tiền hay đường dẫn." },
  { prefix: "SMSTO:", reason: "Đây là mã mở tin nhắn, không phải mã chuyển tiền hay đường dẫn. Hãy cẩn thận trước khi gửi tin nhắn lạ." },
  { prefix: "SMS:", reason: "Đây là mã mở tin nhắn, không phải mã chuyển tiền hay đường dẫn. Hãy cẩn thận trước khi gửi tin nhắn lạ." },
  { prefix: "MATMSG:", reason: "Đây là mã mở thư điện tử, không phải mã chuyển tiền hay đường dẫn." },
  { prefix: "MAILTO:", reason: "Đây là mã mở thư điện tử, không phải mã chuyển tiền hay đường dẫn." },
  { prefix: "TEL:", reason: "Đây là mã gọi điện, không phải mã chuyển tiền hay đường dẫn. Nếu cần kiểm tra số này, hãy chọn mục SĐT." },
  { prefix: "GEO:", reason: "Đây là mã tọa độ vị trí, không phải mã chuyển tiền hay đường dẫn." },
];

const GROUP_INVITE_RULES: { pattern: RegExp; platform: GroupInvitePlatform }[] = [
  { pattern: /^(?:https?:\/\/)?(?:www\.)?zalo\.me\/g\/\S*$/i, platform: "zalo" },
  { pattern: /^(?:https?:\/\/)?(?:www\.)?t\.me\/(?:\+|joinchat\/)\S*$/i, platform: "telegram" },
  { pattern: /^(?:https?:\/\/)?(?:www\.)?telegram\.me\/(?:\+|joinchat\/)\S*$/i, platform: "telegram" },
  { pattern: /^(?:https?:\/\/)?(?:www\.)?m\.me\/j\/\S*$/i, platform: "messenger" },
];

const PLATFORM_NAMES: Record<GroupInvitePlatform, string> = {
  zalo: "Zalo",
  telegram: "Telegram",
  messenger: "Messenger",
};

const HTTP_URL = /^https?:\/\/[^\s/]+\S*$/i;
const BARE_DOMAIN = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+\S*$/i;
const BARE_DOMAIN_STRICT = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/?#]\S*)?$/i;

export function groupInviteWarning(platform: GroupInvitePlatform): string {
  const name = PLATFORM_NAMES[platform];
  return `Đây là lời mời vào nhóm ${name}. Kẻ gian thường dụ vào nhóm lạ để mạo danh, rủ việc nhẹ lương cao hoặc đầu tư. Đừng bấm tham gia nếu bạn không biết rõ người mời.`;
}

function withScheme(value: string): string {
  if (/^https?:\/\//i.test(value)) {
    return value.replace(/^https?/i, (s) => s.toLowerCase());
  }
  return `https://${value}`;
}

export function classifyQr(raw: string): QrClassification {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      kind: "unsupported",
      value: "",
      reason: "Chưa có nội dung mã QR để kiểm tra.",
    };
  }

  if (trimmed.length > QR_MAX_LENGTH) {
    return {
      kind: "unsupported",
      value: trimmed,
      reason: "Nội dung mã QR quá dài (hơn 2.000 ký tự) nên SmartGuard chưa kiểm tra được. Đừng mở hoặc làm theo mã này.",
    };
  }

  const upper = trimmed.toUpperCase();
  for (const rule of UNSUPPORTED_PREFIXES) {
    if (upper.startsWith(rule.prefix)) {
      return {
        kind: "unsupported",
        value: trimmed,
        reason: rule.reason,
      };
    }
  }

  const compact = trimmed.replace(/\s+/g, "");
  if (compact.startsWith("000201")) {
    return { kind: "vietqr", value: compact };
  }
  if (VIETQR_IMAGE_URL.test(trimmed)) {
    return { kind: "vietqr", value: trimmed };
  }

  if (!/\s/.test(trimmed)) {
    for (const rule of GROUP_INVITE_RULES) {
      if (rule.pattern.test(trimmed)) {
        return {
          kind: "group_invite",
          value: withScheme(trimmed),
          platform: rule.platform,
          warning: groupInviteWarning(rule.platform),
        };
      }
    }

    if (HTTP_URL.test(trimmed)) {
      return { kind: "link", value: withScheme(trimmed) };
    }
    if (BARE_DOMAIN.test(trimmed) && BARE_DOMAIN_STRICT.test(trimmed)) {
      return { kind: "link", value: `https://${trimmed}` };
    }
  }

  return { kind: "text", value: trimmed };
}
