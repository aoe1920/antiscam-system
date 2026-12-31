"use client";

import { useEffect, useState, type ReactNode } from "react";
import DetailSheet from "@/components/overview/DetailSheet";
import { apiErrorMessage } from "@/lib/apiError";

export const NOTE_MAX = 500;

interface Choice<D extends string> {
  decision: D;
  label: string;
  tone: "ok" | "no";
}

interface Props<D extends string> {
  open: boolean;
  title: string;
  subtitle?: string;

  readOnly: boolean;
  warning?: string;
  noteLabel?: string;
  noteMissing?: string;
  choices: [Choice<D>, Choice<D>];
  onDecide: (decision: D, note: string) => Promise<void>;
  onClose: () => void;
  children: ReactNode;
}

export default function DecisionSheet<D extends string>({ open, title, subtitle, readOnly, warning, noteLabel, noteMissing, choices, onDecide, onClose, children }: Props<D>) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<D | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNote("");
      setError(null);
      setBusy(null);
    }
  }, [open, title]);

  const decide = async (d: D) => {
    if (noteMissing && !note.trim()) {
      setError(noteMissing);
      document.getElementById("ad-note")?.focus();
      return;
    }
    setBusy(d);
    setError(null);
    try {
      await onDecide(d, note.trim());
    } catch (err) {
      setError(apiErrorMessage(err, "Chưa lưu được quyết định. Thử lại sau ít phút."));
      setBusy(null);
    }
  };

  return (
    <DetailSheet open={open} onClose={busy ? () => {} : onClose} title={title} subtitle={subtitle}>
      <div className="grid gap-5">
        {children}
        {!readOnly && (
          <>
            <div className="grid gap-2">
              <label htmlFor="ad-note" className="text-sm text-[var(--ink3)]">
                {noteLabel ?? "Ghi chú cho quyết định (không bắt buộc)"}
              </label>
              <textarea
                id="ad-note"
                className="ad-note"
                rows={3}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <p className="text-xs text-[var(--ink3)]">
                {note.length}/{NOTE_MAX}
              </p>
            </div>
            {warning && <p className="text-sm text-[var(--ink2)]">{warning}</p>}
            {error && (
              <p className="ad-err" role="alert">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              {choices.map((c) => (
                <button
                  key={c.decision}
                  type="button"
                  className="ad-act"
                  data-tone={c.tone}
                  disabled={busy !== null}
                  onClick={() => decide(c.decision)}
                >
                  {busy === c.decision ? "Đang lưu…" : c.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </DetailSheet>
  );
}
