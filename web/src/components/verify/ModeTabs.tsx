"use client";

import Segmented from "@/components/ui/Segmented";
import { MODES, type VerifyMode } from "@/lib/verifyInput";

export default function ModeTabs({ mode, onChange }: { mode: VerifyMode; onChange: (m: VerifyMode) => void }) {
  return <Segmented options={MODES} value={mode} onChange={onChange} label="Loại kiểm tra" />;
}
