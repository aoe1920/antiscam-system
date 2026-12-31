import { ACTION_LABEL, shortTime, type AuditRow } from "@/lib/admin";
import { auditActor, auditChanges, auditTarget } from "@/lib/audit";

export default function AuditTable({ rows }: { rows: AuditRow[] }) {
  return (
    <section className="ad-panel" aria-labelledby="ad-audit-title">
      <h2 id="ad-audit-title" className="ad-title">
        Nhật ký kiểm toán
      </h2>
      {rows.length === 0 ? (
        <p className="ad-empty">Chưa có thao tác quản trị nào.</p>
      ) : (
        <div className="ad-scroll" role="region" aria-label="Bảng nhật ký, cuộn ngang được" tabIndex={0}>
          <table className="ad-table ad-table-wide">
            <thead>
              <tr>
                <th scope="col">Thời gian</th>
                <th scope="col">Người làm</th>
                <th scope="col">Thao tác</th>
                <th scope="col">Đối tượng</th>
                <th scope="col">Thay đổi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => {
                const changes = auditChanges(l);
                return (
                  <tr key={l.id}>
                    <td className="ad-num">{shortTime(l.created_at)}</td>
                    <td>
                      {auditActor(l)}
                      {l.actor_phone_masked && <span className="ad-sub">{l.actor_phone_masked}</span>}
                    </td>
                    <td>{ACTION_LABEL[l.action] ?? l.action}</td>
                    <td>{auditTarget(l)}</td>
                    <td>
                      {changes.length === 0 ? (
                        "Không có"
                      ) : (
                        <ul className="ad-changes">
                          {changes.map((c) => (
                            <li key={c.label}>
                              <span>{c.label}:</span> {c.before === null ? c.after : `${c.before} → ${c.after}`}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
