"use client";

import { useEffect, useState } from "react";
import { ClipboardPaste } from "lucide-react";

export const PASTE_DENIED = "Trình duyệt chưa cho đọc bộ nhớ tạm. Hãy nhấn giữ vào ô nhập rồi chọn Dán.";
export const PASTE_EMPTY = "Bộ nhớ tạm đang trống. Hãy sao chép tin nhắn hoặc số cần kiểm tra trước.";

interface Props {
  onPaste: (text: string) => void;
  onFail: (message: string) => void;
}

/** Nút "Dán" đọc bộ nhớ tạm (FR-2.1). Chỉ hiện khi trình duyệt có Clipboard API, tức là sau khi gắn vào trang. */
export default function PasteButton({ onPaste, onFail }: Props) {
  const [supported, setSupported] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSupported(typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function");
  }, []);

  if (!supported) return null;

  const paste = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) onPaste(text);
      else onFail(PASTE_EMPTY);
    } catch {
      onFail(PASTE_DENIED);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className="vf-paste" onClick={() => void paste()} disabled={busy} data-drop>
      <ClipboardPaste size={15} aria-hidden="true" />
      Dán
      <span className="sr-only"> từ bộ nhớ tạm</span>
    </button>
  );
}
