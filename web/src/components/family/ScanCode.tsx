"use client";

import { useState } from "react";
import QrCamera from "@/components/verify/QrCamera";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";

interface Props {
  onCode: (code: string) => Promise<string | null>;
}

const UNREADABLE = "Không đọc được mã trong ảnh. Hãy chụp gần và rõ hơn.";

export default function ScanCode({ onCode }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (read: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const code = await read();
      setError(code ? await onCode(code) : UNREADABLE);
    } catch (err) {
      setError(apiErrorMessage(err, UNREADABLE));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fm-scan" role="group" aria-label="Quét mã của người thân" aria-busy={busy}>
      <p className="vf-muted">Hoặc quét mã trên máy của người thân. Người thân vào SmartGuard, mở mục Gia đình rồi chọn Mã của tôi.</p>
      <div className="fm-scan-acts">
        <QrCamera onScan={(code) => run(async () => code)} onFail={setError} />
        <label className="vf-file">
          <input
            type="file"
            accept="image/png,image/jpeg"
            aria-label="Chọn ảnh chụp mã"
            disabled={busy}
            onChange={(e) => {
              const picked = e.target.files?.[0];
              e.target.value = "";
              if (picked) void run(() => smartGuardApi.decodeQrImage(picked));
            }}
          />
          <span>{busy ? "Đang đọc mã…" : "Chọn ảnh chụp mã"}</span>
        </label>
      </div>
      {error && (
        <p className="vf-err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
