"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Field from "@/components/ui/Field";

interface Props {
  id: string;
  label: string;
  file: File | null;
  error?: string;
  hint?: string;
  onChange: (file: File | null) => void;
}

export default function PhotoField({ id, label, file, error, hint, onChange }: Props) {
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file || error || typeof URL.createObjectURL !== "function") {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, error]);

  return (
    <Field id={id} label={label} error={error} hint={hint}>
      {(a) => (
        <>
          <label className="vf-file rp-file">
            <input {...a} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
            <span>{file ? file.name : "Chụp hoặc chọn ảnh"}</span>
          </label>
          {preview && <Image src={preview} alt={`Xem trước: ${label.toLowerCase()}`} width={480} height={300} unoptimized className="rp-preview" />}
        </>
      )}
    </Field>
  );
}
