"use client";

import { AlertTriangle, MapPin } from "lucide-react";
import TickRing from "./TickRing";

interface Props {
  dangerous: number | null;
  safePercent: number | null;
  areaAlert: boolean;
  onToggleArea: (on: boolean) => void;
  onOpenDetail: () => void;
}

/** Ba nút tròn xám: nguy hiểm, tỉ lệ an toàn, cảnh báo khu vực. */
export default function StatCircles({ dangerous, safePercent, areaAlert, onToggleArea, onOpenDetail }: Props) {
  const dText = dangerous === null ? "–" : String(dangerous);
  const sText = safePercent === null ? "–" : `${safePercent}%`;
  return (
    <section className="ov-widgets" aria-label="Chỉ số hôm nay">
      <button type="button" className="ov-circle" data-drop data-trail onClick={onOpenDetail}>
        <span className="ov-wlabel">Nguy hiểm</span>{" "}
        <span className="ov-wicon" aria-hidden="true">
          <AlertTriangle size={28} strokeWidth={1.5} />
        </span>
        <span className="ov-wnum">{dText}</span>
        <span className="sr-only"> hôm nay, mở chi tiết</span>
      </button>

      <button type="button" className="ov-circle" data-drop data-trail onClick={onOpenDetail}>
        <TickRing percent={safePercent ?? 0} />
        <span className="ov-wlabel ov-wlabel-gap">An toàn</span>{" "}
        <span className="ov-wnum">{sText}</span>
        <span className="sr-only"> hôm nay, mở chi tiết</span>
      </button>

      <div className={areaAlert ? "ov-circle ov-static" : "ov-circle ov-static ov-off"} role="group" aria-label="Cảnh báo khu vực" data-trail>
        <span className="ov-wlabel">Cảnh báo 3 km</span>
        <span className="ov-wicon ov-pin" aria-hidden="true">
          <MapPin size={26} strokeWidth={1.5} />
        </span>
        <button
          type="button"
          className="switch"
          role="switch"
          aria-checked={areaAlert}
          aria-label="Cảnh báo 3 km"
          onClick={() => onToggleArea(!areaAlert)}
        >
          <i />
        </button>
      </div>
    </section>
  );
}
