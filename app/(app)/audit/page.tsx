import { requireStaff } from "@/lib/auth";
import { listAuditLogs } from "@/lib/asset-logic";
import PageHeader from "@/components/PageHeader";
import { fmtDateTime, titleCase } from "@/lib/format";

export const dynamic = "force-dynamic";

function formatDetails(details: unknown): string {
  if (details === null || details === undefined) return "—";
  if (typeof details !== "object") return String(details);
  return Object.entries(details as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ");
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  const user = await requireStaff();
  const sp = await searchParams;
  const logs = await listAuditLogs(user, 300);
  const actions = [...new Set(logs.map((l) => l.action))].sort();
  const filter = typeof sp.action === "string" ? sp.action : "";
  const shown = filter ? logs.filter((l) => l.action === filter) : logs;

  return (
    <>
      <PageHeader
        eyebrow="GOVERNANCE"
        title="Audit trail"
        subtitle="Who performed which action, on what record, and when. Secrets and passwords are never written to audit details."
      />

      <section className="panel">
        <form className="filters" method="get">
          <select name="action" defaultValue={filter} aria-label="Filter by action">
            <option value="">All actions</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {titleCase(a)}
              </option>
            ))}
          </select>
          <button className="btn primary" type="submit">
            Filter
          </button>
          {filter && (
            <a className="btn ghost" href="/audit">
              Clear
            </a>
          )}
          <span className="hint">
            Showing {shown.length} of the latest {logs.length} events
          </span>
        </form>

        {shown.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l.id}>
                    <td className="nowrap">{fmtDateTime(l.createdAt)}</td>
                    <td>
                      {l.user?.username ?? "System"}
                      {l.user?.role && <div className="sub">{titleCase(l.user.role)}</div>}
                    </td>
                    <td>
                      <span className="tag">{titleCase(l.action)}</span>
                    </td>
                    <td>
                      {l.entityType}
                      {l.entityId && <div className="sub mono">{l.entityId.slice(0, 10)}…</div>}
                    </td>
                    <td className="details">{formatDetails(l.details)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No audit events match this filter.</div>
        )}
      </section>
    </>
  );
}
