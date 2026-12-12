import type { ReactNode } from "react";

interface Props {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** Nhận các thuộc tính a11y để gắn vào ô nhập */
  children: (a11y: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}

/** Nhãn, gợi ý và lỗi gắn với một ô nhập. */
export default function Field({ id, label, hint, error, children }: Props) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [errId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="fld">
      <label htmlFor={id} className="vf-label">
        {label}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {hint && !error && (
        <p id={hintId} className="vf-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} className="vf-err">
          {error}
        </p>
      )}
    </div>
  );
}
