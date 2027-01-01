"use client";

import { TARGET_LABEL, type ReportEntity } from "@/lib/admin";

interface Props {
  main: ReportEntity;
  suggested?: ReportEntity[];
  related?: ReportEntity[];
  selected: ReportEntity[];
  readOnly: boolean;
  onChange: (next: ReportEntity[]) => void;
}

export const entityKey = (e: ReportEntity) => `${e.entity_type}::${e.entity_value}`;

function uniqueEntities(items: ReportEntity[]): ReportEntity[] {
  const seen = new Set<string>();
  const out: ReportEntity[] = [];
  for (const item of items) {
    const k = entityKey(item);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(item);
    }
  }
  return out;
}

export default function ReportEntitiesPicker({ main, suggested = [], related = [], selected, readOnly, onChange }: Props) {
  const mainKey = entityKey(main);
  const extras = uniqueEntities(
    (readOnly ? related : [...related, ...suggested]).filter((e) => entityKey(e) !== mainKey),
  );
  const selectedKeys = new Set(selected.map(entityKey));

  const toggle = (entity: ReportEntity) => {
    const k = entityKey(entity);
    if (k === mainKey) return;
    if (selectedKeys.has(k)) {
      onChange(selected.filter((e) => entityKey(e) !== k));
    } else {
      onChange([...selected, entity]);
    }
  };

  if (extras.length === 0) return null;

  const format = (e: ReportEntity) => `${TARGET_LABEL[e.entity_type] ?? e.entity_type} ${e.entity_value}`;

  if (readOnly) {
    return (
      <section className="grid gap-2 border-t border-white/15 pt-3" aria-label="Đối tượng đã xác nhận">
        <p className="text-sm font-medium text-[var(--ink)]">Đối tượng khác đã xác nhận</p>
        <ul className="grid gap-1 text-sm text-[var(--ink2)]">
          {extras.map((e) => (
            <li key={entityKey(e)} className="break-all">
              {format(e)}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <fieldset className="grid gap-2.5 border-t border-white/15 pt-3">
      <legend className="text-sm font-medium text-[var(--ink)]">Đối tượng ghi nhận vào đồ thị</legend>
      <p className="text-xs leading-relaxed text-[var(--ink3)]">
        Chỉ những đối tượng bạn đánh dấu mới bị gắn nhãn khi duyệt. Số và trang chính thức không xuất hiện ở đây.
      </p>
      <ul className="grid gap-2">
        <li>
          <label className="flex min-h-[44px] cursor-not-allowed items-center gap-3 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-[var(--ink)] opacity-90">
            <input type="checkbox" checked disabled className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-all">
              <b>{format(main)}</b> <span className="text-xs text-[var(--ink3)]">(đối tượng chính, luôn giữ)</span>
            </span>
          </label>
        </li>
        {extras.map((e) => {
          const k = entityKey(e);
          const checked = selectedKeys.has(k);
          const isRelated = related.some((r) => entityKey(r) === k);
          return (
            <li key={k}>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-sm text-[var(--ink)] transition-colors hover:bg-white/10">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(e)}
                  className="h-4 w-4 shrink-0 accent-[var(--acc)]"
                />
                <span className="min-w-0 break-all">
                  {format(e)}{" "}
                  <span className="text-xs text-[var(--ink3)]">
                    {isRelated ? "(đã xác nhận trước)" : "(gợi ý từ mô tả)"}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
