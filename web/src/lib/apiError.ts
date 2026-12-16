/** Đổi lỗi axios thành một câu tiếng Việt cho người dùng. Ưu tiên câu backend trả về. */
export function apiErrorMessage(err: unknown, fallback = "Kiểm tra không thành công, thử lại sau ít phút."): string {
  const e = err as {
    code?: string;
    message?: string;
    response?: { status?: number; data?: { detail?: unknown; message?: unknown } };
  } | null;
  if (!e || typeof e !== "object") return fallback;

  if (e.code === "ECONNABORTED" || e.code === "ETIMEDOUT") return "Máy chủ phản hồi quá lâu. Thử lại sau ít phút.";
  if (!e.response) {
    if (e.code === "ERR_CANCELED") return fallback;
    return "Không kết nối được máy chủ kiểm chứng. Kiểm tra mạng rồi thử lại.";
  }

  const { status, data } = e.response;
  const detail = data?.detail;
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    const msg = (detail as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  if (typeof detail === "string" && detail.trim()) return detail;
  if (status === 422) return "Dữ liệu gửi đi chưa đúng định dạng.";
  if (status === 429) return "Bạn kiểm tra quá nhanh. Đợi một lát rồi thử lại.";
  if (status && status >= 500) return "Máy chủ đang gặp sự cố. Thử lại sau ít phút.";
  return fallback;
}
