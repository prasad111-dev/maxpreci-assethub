import Link from "next/link";
import { redirect } from "next/navigation";
import { AssetStatus } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { getDashboardSummary, getPolicy } from "@/lib/asset-logic";
import PageHeader from "@/components/PageHeader";
import Icon from "@/components/Icon";
import { fmtDateTime, statusClass, titleCase } from "@/lib/format";

export const dynamic = "force-dynamic";

const ACTION_LABEL: Record<string, string> = {
  ASSET_CREATED: "Asset registered",
  ASSET_UPDATED: "Asset details updated",
  ASSET_STATUS_CHANGED: "Status changed",
  ASSET_ASSIGNED: "Asset issued",
  ASSET_RETURNED: "Asset returned",
  ASSET_RETURN_REQUESTED: "Return requested",
  ASSET_SENT_FOR_REPAIR: "Sent for repair",
  MAINTENANCE_COMPLETED: "Repair completed",
  EMPLOYEE_CREATED: "Employee registered",
  EMPLOYEE_UPDATED: "Employee updated",
  USER_CREATED: "User account created",
  USER_UPDATED: "User account updated",
  POLICY_UPDATED: "Permissions updated",
};

export default async function DashboardPage() {
  const user = await requireUser();
  if (user.role === "EMPLOYEE") redirect("/my");
  const [data, policy] = await Promise.all([getDashboardSummary(user), getPolicy()]);
  const total = data.totalAssets;
  const canAssign = user.role === "ADMIN" || (user.role === "ASSISTANT" && policy.assistantCanAssign);
  const canMaintain = user.role === "ADMIN" || (user.role === "ASSISTANT" && policy.assistantCanRecordMaintenance);

  const statuses: AssetStatus[] = [
    AssetStatus.IN_STOCK,
    AssetStatus.ASSIGNED,
    AssetStatus.UNDER_REPAIR,
    AssetStatus.RETIRED,
    AssetStatus.DISPOSED,
  ];

  const attention = [
    {
      show: data.returnRequests > 0,
      label: "Return requests awaiting confirmation",
      count: data.returnRequests,
      href: "/assignments",
      tone: "warn",
    },
    {
      show: data.openMaintenance > 0,
      label: "Assets currently under repair",
      count: data.openMaintenance,
      href: "/maintenance",
      tone: "warn",
    },
    {
      show: data.overdueAssignments > 0,
      label: "Assignments open for more than 30 days",
      count: data.overdueAssignments,
      href: "/reports",
      tone: "warn",
    },
  ].filter((a) => a.show);

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        subtitle="Live summary of company asset inventory, holdings and maintenance."
        actions={
          <>
            {canAssign && (
              <Link className="btn" href="/assignments">
                Issue asset
              </Link>
            )}
            {canMaintain && (
              <Link className="btn" href="/maintenance">
                Record repair
              </Link>
            )}
            {user.role === "ADMIN" && (
              <Link className="btn primary" href="/assets/new">
                <Icon name="plus" size={14} /> New asset
              </Link>
            )}
          </>
        }
      />

      <section className="kpi-strip" aria-label="Key figures">
        <div className="kpi">
          <span className="kpi-label">Total assets</span>
          <strong>{data.totalAssets}</strong>
          <span className="kpi-note">Registered records</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Available in stock</span>
          <strong>{data.inStock}</strong>
          <span className="kpi-note">Ready for issue</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Currently assigned</span>
          <strong>{data.openAssignments}</strong>
          <span className="kpi-note">Open assignments</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Under repair</span>
          <strong>{data.openMaintenance}</strong>
          <span className="kpi-note">Open maintenance records</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Active employees</span>
          <strong>{data.activeEmployees}</strong>
          <span className="kpi-note">Eligible asset holders</span>
        </div>
      </section>

      <div className="dash-grid">
        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Inventory by status</h2>
              <p>Current lifecycle distribution across all registered assets</p>
            </div>
            <span className="tag">Live</span>
          </div>
          {total === 0 ? (
            <div className="empty">No assets have been registered yet.</div>
          ) : (
            <div className="statuslist">
              {statuses.map((s) => {
                const n = data.byStatus.find((x) => x.status === s)?._count._all ?? 0;
                const pct = total ? Math.round((n / total) * 100) : 0;
                return (
                  <div className="statusrow" key={s}>
                    <span className="statusrow-label">
                      <span className={"dot " + statusClass(s)} />
                      {titleCase(s)}
                    </span>
                    <div className="bar">
                      <i className={statusClass(s)} style={{ width: `${pct}%` }} />
                    </div>
                    <b className="num">{n}</b>
                    <span className="pct">{pct}%</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Attention required</h2>
              <p>Items that need action from the IT team</p>
            </div>
          </div>
          {attention.length ? (
            <ul className="attention-list">
              {attention.map((item) => (
                <li key={item.label}>
                  <span className="attention-icon">
                    <Icon name="alert" size={15} />
                  </span>
                  <span className="attention-label">{item.label}</span>
                  <span className="count-badge">{item.count}</span>
                  <Link className="attention-link" href={item.href}>
                    Review
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">No items require attention. All assignments and repairs are up to date.</div>
          )}
          <div className="panel-meta">
            <span>Active employees: {data.activeEmployees}</span>
            <span>Open assignments: {data.openAssignments}</span>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>Recent activity</h2>
            <p>Latest recorded actions from the audit trail</p>
          </div>
          <Link className="linkmore" href="/audit">
            View audit trail
          </Link>
        </div>
        {data.recentAudit.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 170 }}>Time</th>
                  <th style={{ width: 140 }}>User</th>
                  <th>Action</th>
                  <th>Record</th>
                </tr>
              </thead>
              <tbody>
                {data.recentAudit.map((row) => (
                  <tr key={row.id}>
                    <td className="nowrap">{fmtDateTime(row.createdAt)}</td>
                    <td>{row.user?.username ?? "System"}</td>
                    <td>{ACTION_LABEL[row.action] ?? titleCase(row.action)}</td>
                    <td>{row.entityType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No activity has been recorded yet.</div>
        )}
      </section>
    </>
  );
}
