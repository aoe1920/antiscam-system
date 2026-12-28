"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import OrbNews from "@/components/overview/OrbNews";
import StatCircles from "@/components/overview/StatCircles";
import QuickDock from "@/components/overview/QuickDock";
import DetailSheet from "@/components/overview/DetailSheet";
import AreaPanel from "@/components/area/AreaPanel";
import { Map as MapIcon } from "lucide-react";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { AREA_RADIUS_KM } from "@/lib/area";
import { HISTORY_MAX, smartGuardApi } from "@/lib/api";
import { SCAM_TIPS, formatDayLabel } from "@/lib/tips";
import { RISK, RISK_ORDER } from "@/lib/risk";
import { summarizeHistory, type DaySummary } from "@/lib/stats";
import { readLocalHistory } from "@/lib/localHistory";
import { useSession } from "@/lib/useSession";

type Load = { state: "loading" } | { state: "ready"; summary: DaySummary } | { state: "error" };

export default function OverviewPage() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [sheet, setSheet] = useState(false);
  const [areaAlert, setAreaAlert] = useState(true);
  const [now, setNow] = useState<Date | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const narrow = useMediaQuery("(max-width: 640px)");
  const owner = useSession()?.user.user_id ?? null;
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++request.current;
    setNow(new Date());
    try {
      const data: unknown = owner ? await smartGuardApi.fetchHistory(HISTORY_MAX) : readLocalHistory();
      if (id === request.current) setLoad({ state: "ready", summary: summarizeHistory(data, new Date()) });
    } catch {
      if (id === request.current) setLoad((shown) => (shown.state === "ready" ? shown : { state: "error" }));
    }
  }, [owner]);

  useEffect(() => {
    setLoad({ state: "loading" });
    refresh();
  }, [refresh]);
  useAutoRefresh(refresh);

  const openSheet = useCallback(() => setSheet(true), []);
  const closeSheet = useCallback(() => setSheet(false), []);
  const closeMap = useCallback(() => setMapOpen(false), []);
  const summary = load.state === "ready" ? load.summary : null;

  return (
    <div className="ov-stage">
      <h1 className="sr-only">Tổng quan</h1>
      <div className="ov-main">
        <OrbNews total={summary?.total ?? null} dayLabel={now ? formatDayLabel(now) : "hôm nay"} tips={SCAM_TIPS} onOpenDetail={openSheet} />
        <StatCircles
          dangerous={summary?.dangerous ?? null}
          safePercent={summary?.safePercent ?? null}
          areaAlert={areaAlert}
          onToggleArea={setAreaAlert}
          onOpenDetail={openSheet}
        />
        <QuickDock />
        {areaAlert && narrow && (
          <button type="button" className="ov-mapbtn" onClick={() => setMapOpen(true)} aria-haspopup="dialog" data-drop>
            <MapIcon size={16} aria-hidden="true" />
            Xem bản đồ cảnh báo {AREA_RADIUS_KM} km
          </button>
        )}
      </div>
      {areaAlert && narrow === false && <AreaPanel autoLocate />}
      {narrow && (
        <DetailSheet open={mapOpen} onClose={closeMap} title={`Bản đồ cảnh báo ${AREA_RADIUS_KM} km`} className="ov-sheet-map">
          <AreaPanel autoLocate embedded />
        </DetailSheet>
      )}
      {load.state === "error" && (
        <p className="ov-note" role="status">
          Chưa tải được số liệu hôm nay. Kiểm tra kết nối tới máy chủ rồi tải lại trang.
        </p>
      )}

      <DetailSheet open={sheet} onClose={closeSheet} title="Kiểm chứng hôm nay" subtitle={now ? formatDayLabel(now) : "Hôm nay"}>
        {summary && summary.total > 0 ? (
          <ul className="grid gap-3" aria-label="Số lượt theo mức rủi ro">
            {RISK_ORDER.map((lv) => {
              const n = summary.counts[lv];
              const pct = Math.round((n / summary.total) * 100);
              return (
                <li key={lv} className="grid gap-1.5">
                  <div className="flex justify-between text-sm">
                    <span>{RISK[lv].label}</span>
                    <span>
                      <b>{n}</b> <span className="text-[var(--ink3)]">· {pct}%</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: RISK[lv].color }} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[var(--ink2)]">
            {load.state === "error" ? "Chưa tải được số liệu." : load.state === "loading" ? "Đang tải…" : "Hôm nay chưa có lượt kiểm chứng nào."}
          </p>
        )}
      </DetailSheet>
    </div>
  );
}
