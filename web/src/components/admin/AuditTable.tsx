import { ACTION_LABEL, shortTime, type AuditRow } from "@/lib/admin";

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
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">Thời gian</th>
                <th scope="col">Người làm</th>
                <th scope="col">Thao tác</th>
                <th scope="col">Đối tượng</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td className="ad-num">{shortTime(l.created_at)}</td>
                  <td>{l.actor_id || "—"}</td>
                  <td>{ACTION_LABEL[l.action] ?? l.action}</td>
                  <td className="ad-num">{l.target_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
