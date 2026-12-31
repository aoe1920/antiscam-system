"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RefreshCw } from "lucide-react";
import Segmented from "@/components/ui/Segmented";
import ReportsTable from "@/components/admin/ReportsTable";
import DisputesTable from "@/components/admin/DisputesTable";
import ScoringForm from "@/components/admin/ScoringForm";
import AuditTable from "@/components/admin/AuditTable";
import BanksPanel from "@/components/admin/BanksPanel";
import DomainsPanel from "@/components/admin/DomainsPanel";
import UsersPanel from "@/components/admin/UsersPanel";
import { smartGuardApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/apiError";
import { isAdmin, type Session } from "@/lib/auth";
import { toBanks, type BankRow } from "@/lib/banks";
import { useSession } from "@/lib/useSession";
import { isPendingDispute, isPendingReport, outboxNotice, rowsOf, type AuditRow, type DisputeRow, type ReportRow } from "@/lib/admin";

type Tab = "reports" | "disputes" | "scoring" | "banks" | "domains" | "users" | "audit";
const TAB_IDS: Tab[] = ["reports", "disputes", "scoring", "banks", "domains", "users", "audit"];

type Load<T> = { state: "loading" } | { state: "error" } | { state: "ready"; data: T };

function AdminScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = params.get("tab");
  const tab: Tab = TAB_IDS.includes(raw as Tab) ? (raw as Tab) : "reports";

  const [reports, setReports] = useState<Load<ReportRow[]>>({ state: "loading" });
  const [disputes, setDisputes] = useState<Load<DisputeRow[]>>({ state: "loading" });
  const [config, setConfig] = useState<Load<Record<string, unknown>>>({ state: "loading" });
  const [audit, setAudit] = useState<Load<AuditRow[]>>({ state: "loading" });
  const [banks, setBanks] = useState<Load<BankRow[]>>({ state: "loading" });
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const loadAudit = useCallback(() => {
    smartGuardApi.admin
      .auditLogs(50)
      .then((d) => setAudit({ state: "ready", data: rowsOf<AuditRow>(d, "id") }))
      .catch(() => setAudit({ state: "error" }));
  }, []);

  const loadAll = useCallback(() => {
    setNow(new Date());
    smartGuardApi.admin
      .reports()
      .then((d) => setReports({ state: "ready", data: rowsOf<ReportRow>(d, "report_id") }))
      .catch(() => setReports({ state: "error" }));
    smartGuardApi.admin
      .disputes()
      .then((d) => setDisputes({ state: "ready", data: rowsOf<DisputeRow>(d, "dispute_id") }))
      .catch(() => setDisputes({ state: "error" }));
    smartGuardApi.admin
      .configs()
      .then((d) => setConfig(d && typeof d === "object" ? { state: "ready", data: d } : { state: "error" }))
      .catch(() => setConfig({ state: "error" }));
    smartGuardApi.admin
      .banks()
      .then((d) => setBanks({ state: "ready", data: toBanks(d) }))
      .catch(() => setBanks({ state: "error" }));
    loadAudit();
  }, [loadAudit]);

  useEffect(loadAll, [loadAll]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const patchReport = (id: string, status: string, message: string) => {
    setReports((r) => (r.state === "ready" ? { state: "ready", data: r.data.map((x) => (x.report_id === id ? { ...x, status } : x)) } : r));
    setNotice({ text: message });
    loadAudit();
  };
  const patchDispute = (id: string, status: string, message: string, note: string) => {
    setDisputes((r) => (r.state === "ready" ? { state: "ready", data: r.data.map((x) => (x.dispute_id === id ? { ...x, status, resolution_note: note } : x)) } : r));
    setNotice({ text: message });

    smartGuardApi.admin
      .reports()
      .then((d) => setReports({ state: "ready", data: rowsOf<ReportRow>(d, "report_id") }))
      .catch(() => {});
    loadAudit();
  };

  const patchBank = (bank: BankRow, message: string) => {
    setBanks((b) => {
      if (b.state !== "ready") return b;
      const others = b.data.filter((x) => x.bin !== bank.bin);
      return { state: "ready", data: toBanks([...others, bank]) };
    });
    setNotice({ text: message });
    loadAudit();
  };

  const retrySync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      setNotice(outboxNotice(await smartGuardApi.admin.retryOutbox()));
      loadAudit();
    } catch (err) {
      setNotice({ text: apiErrorMessage(err, "Chưa đồng bộ lại được."), bad: true });
    } finally {
      setSyncing(false);
    }
  };

  const pendingReports = reports.state === "ready" ? reports.data.filter(isPendingReport).length : null;
  const pendingDisputes = disputes.state === "ready" ? disputes.data.filter(isPendingDispute).length : null;
  const count = (n: number | null) => (n === null ? "" : ` (${n})`);

  const tabs: { id: Tab; label: string }[] = [
    { id: "reports", label: `Báo cáo${count(pendingReports)}` },
    { id: "disputes", label: `Khiếu nại${count(pendingDisputes)}` },
    { id: "scoring", label: "Trọng số" },
    { id: "banks", label: "Ngân hàng" },
    { id: "domains", label: "Tên miền" },
    { id: "users", label: "Tài khoản" },
    { id: "audit", label: "Nhật ký" },
  ];

  const failed = (what: string) => (
    <section className="ad-panel">
      <p className="ad-empty">
        Chưa tải được {what}.{" "}
        <button type="button" className="vf-link" onClick={loadAll}>
          Thử lại
        </button>
      </p>
    </section>
  );
  const loading = (
    <section className="ad-panel">
      <p className="ad-empty">Đang tải…</p>
    </section>
  );

  return (
    <div className="ad-stage">
      <div className="ad-head">
        <h1 className="ad-h1">Quản trị</h1>
        <button type="button" className="ad-sync" onClick={retrySync} disabled={syncing} data-drop>
          <RefreshCw size={16} aria-hidden="true" className={syncing ? "animate-spin" : undefined} />
          {syncing ? "Đang đồng bộ…" : "Đồng bộ lại đồ thị"}
        </button>
      </div>

      <Segmented
        options={tabs}
        value={tab}
        onChange={(v) => router.replace(v === "reports" ? pathname : `${pathname}?tab=${v}`, { scroll: false })}
        label="Mục quản trị"
      />

      {notice && (
        <p className="ad-notice" role={notice.bad ? "alert" : "status"} data-bad={notice.bad || undefined}>
          {notice.text}
        </p>
      )}

      {tab === "reports" &&
        (reports.state === "ready" ? <ReportsTable rows={reports.data} onChanged={patchReport} /> : reports.state === "error" ? failed("báo cáo") : loading)}
      {tab === "disputes" &&
        (disputes.state === "ready" ? (
          <DisputesTable rows={disputes.data} reports={reports.state === "ready" ? reports.data : []} now={now} onChanged={patchDispute} />
        ) : disputes.state === "error" ? (
          failed("khiếu nại")
        ) : (
          loading
        ))}
      {tab === "scoring" &&
        (config.state === "ready" ? (
          <ScoringForm
            config={config.data}
            onSaved={(c) => {
              setConfig({ state: "ready", data: c });
              loadAudit();
            }}
          />
        ) : config.state === "error" ? (
          failed("cấu hình")
        ) : (
          loading
        ))}
      {tab === "banks" &&
        (banks.state === "ready" ? <BanksPanel rows={banks.data} onSaved={patchBank} /> : banks.state === "error" ? failed("danh mục ngân hàng") : loading)}
      {tab === "domains" && (
        <DomainsPanel
          onDone={(message, bad) => {
            setNotice({ text: message, bad });
            if (!bad) loadAudit();
          }}
        />
      )}
      {tab === "users" && (
        <UsersPanel
          onDone={(message) => {
            setNotice({ text: message });
            loadAudit();
          }}
        />
      )}
      {tab === "audit" && (audit.state === "ready" ? <AuditTable rows={audit.data} /> : audit.state === "error" ? failed("nhật ký") : loading)}
    </div>
  );
}

function AdminGate({ session }: { session: Session | null }) {
  return (
    <section className="rp-card frost au-card" role="status">
      <h1 className="rp-head">Trang dành cho quản trị viên</h1>
      <p className="vf-muted">
        {session
          ? `Tài khoản ${session.user.full_name || session.user.phone} không có quyền quản trị.`
          : "Đăng nhập bằng tài khoản quản trị để duyệt báo cáo, khiếu nại và chỉnh trọng số."}
      </p>
      <div className="vf-actions">
        <Link href="/login?next=%2Fadmin" className="vf-go" data-drop>
          {session ? "Đổi tài khoản" : "Đăng nhập"}
        </Link>
      </div>
    </section>
  );
}

export default function AdminPage() {
  const session = useSession();
  if (!isAdmin(session)) {
    return (
      <div className="vf-stage">
        <AdminGate session={session} />
      </div>
    );
  }
  return (
    <Suspense fallback={null}>
      <AdminScreen />
    </Suspense>
  );
}
