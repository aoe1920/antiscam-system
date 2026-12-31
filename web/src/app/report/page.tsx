"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Segmented from "@/components/ui/Segmented";
import ReportWizard from "@/components/report/ReportWizard";
import DisputeForm from "@/components/report/DisputeForm";
import DisputeTracker from "@/components/report/DisputeTracker";
import { TARGETS, type TargetType } from "@/lib/reportForm";

type Tab = "report" | "dispute" | "track";
const TABS: { id: Tab; label: string }[] = [
  { id: "report", label: "Tố cáo" },
  { id: "dispute", label: "Khiếu nại gỡ nhãn" },
  { id: "track", label: "Xem kết quả" },
];

function ReportScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab: Tab = TABS.find((x) => x.id === params.get("tab"))?.id ?? "report";
  const t = params.get("type");
  const initialType = TARGETS.some((x) => x.id === t) ? (t as TargetType) : undefined;
  const initialValue = params.get("value") ?? undefined;

  return (
    <div className="vf-stage">
      <h1 className="sr-only">Tố cáo và khiếu nại</h1>
      <Segmented
        options={TABS}
        value={tab}
        onChange={(v) => router.replace(v === "report" ? pathname : `${pathname}?tab=${v}`, { scroll: false })}
        label="Loại hồ sơ"
      />
      {tab === "report" && <ReportWizard initialType={initialType} initialValue={initialValue} />}
      {tab === "dispute" && <DisputeForm />}
      {tab === "track" && <DisputeTracker />}
    </div>
  );
}

export default function ReportPage() {
  return (
    <Suspense fallback={null}>
      <ReportScreen />
    </Suspense>
  );
}
