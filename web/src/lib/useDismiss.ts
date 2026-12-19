"use client";

import { useEffect, type RefObject } from "react";

/**
 * Đóng bảng nổi khi nhấn Esc (trả tiêu điểm về nút mở) hoặc bấm ra ngoài vùng `wrap`.
 * Chỉ gắn sự kiện khi bảng đang mở.
 */
export function useDismiss(
  open: boolean,
  close: () => void,
  wrap: RefObject<HTMLElement>,
  trigger: RefObject<HTMLElement>,
): void {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        trigger.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, close, wrap, trigger]);
}
