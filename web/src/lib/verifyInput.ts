export type VerifyMode = "post" | "phone" | "bank" | "qr";

export const MODES: { id: VerifyMode; label: string; hint: string }[] = [
  { id: "post", label: "Nội dung", hint: "Dán tin nhắn, bài đăng thuê trọ, tuyển dụng hoặc đường dẫn" },
  { id: "phone", label: "SĐT", hint: "Số điện thoại cần kiểm tra, ví dụ 0987 654 321" },
  { id: "bank", label: "STK", hint: "Số tài khoản ngân hàng người kia đưa cho bạn" },
  { id: "qr", label: "QR", hint: "Dán chuỗi VietQR hoặc tải ảnh mã QR lên" },
];

export const POST_MAX = 5000;

/** Đọc `?type=` từ QuickDock. Giá trị lạ thì về chế độ nội dung. */
export function parseMode(type: string | null | undefined): VerifyMode {
  return MODES.some((m) => m.id === type) ? (type as VerifyMode) : "post";
}

export type Checked = { ok: true; value: string } | { ok: false; error: string };

/** Bỏ khoảng trắng, dấu chấm, gạch và ngoặc; đổi +84/84 về 0. */
export function normalizePhone(raw: string): string {
  let s = raw.replace(/[\s.\-()]/g, "");
  if (s.startsWith("+84")) s = "0" + s.slice(3);
  else if (/^84\d{9,10}$/.test(s)) s = "0" + s.slice(2);
  return s;
}

export function checkInput(mode: VerifyMode, raw: string): Checked {
  const text = raw.trim();
  if (!text) {
    const empty: Record<VerifyMode, string> = {
      post: "Hãy dán nội dung cần kiểm tra.",
      phone: "Hãy nhập số điện thoại.",
      bank: "Hãy nhập số tài khoản.",
      qr: "Hãy dán chuỗi VietQR hoặc chọn ảnh mã QR.",
    };
    return { ok: false, error: empty[mode] };
  }
  switch (mode) {
    case "post":
      if (text.length > POST_MAX) return { ok: false, error: `Nội dung dài quá ${POST_MAX.toLocaleString("vi-VN")} ký tự.` };
      return { ok: true, value: text };
    case "phone": {
      const v = normalizePhone(text);
      if (!/^0\d{9,10}$/.test(v)) return { ok: false, error: "Số điện thoại phải có 10 hoặc 11 chữ số, bắt đầu bằng 0 hoặc +84." };
      return { ok: true, value: v };
    }
    case "bank": {
      const v = text.replace(/[\s.\-]/g, "");
      if (!/^\d{6,19}$/.test(v)) return { ok: false, error: "Số tài khoản chỉ gồm chữ số, dài từ 6 đến 19 số." };
      return { ok: true, value: v };
    }
    case "qr": {
      const v = text.replace(/\s+/g, "");
      if (!v.startsWith("000201")) return { ok: false, error: "Chuỗi này không phải mã VietQR (phải bắt đầu bằng 000201)." };
      return { ok: true, value: v };
    }
  }
}
