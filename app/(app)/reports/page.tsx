import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getReports } from "@/lib/asset-logic";
import PageHeader from "@/components/PageHeader";
import { daysOpen, fmtDateTime, titleCase } from "@/lib/format";

export const dynamic = "force-dynamic";

type Bucket = {
  key: string;
  total: number;
  inStock: number;
  assigned: number;
  repair: number;
  retired: number;
  disposed: number;
};

function BucketTable({ title, subtitle, rows }: { title: string; subtitle: string; rows: Bucket[] }) {
  const totals = rows.reduce(
    (acc, r) => ({
      total: acc.total + r.total,
      inStock: acc.inStock + r.inStock,
      assigned: acc.assigned + r.assigned,
      repair: acc.repair + r.repair,
      retired: acc.retired + r.retired,
      disposed: acc.disposed + r.disposed,
    }),
    { total: 0, inStock: 0, assigned: 0, repair: 0, retired: 0, disposed: 0 },
  );
  return (
    <section className="panel">
      <div className="panelhead">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
      </div>
      {rows.length ? (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>{title}</th>
                <th className="num">Total</th>
                <th className="num">In stock</th>
                <th className="num">Assigned</th>
                <th className="num">Repair</th>
                <th className="num">Retired</th>
                <th className="num">Disposed</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>{titleCase(r.key)}</td>
                  <td className="num">
                    <b>{r.total}</b>
                  </td>
                  <td className="num">{r.inStock}</td>
                  <td className="num">{r.assigned}</td>
                  <td className="num">{r.repair}</td>
                  <td className="num">{r.retired}</td>
                  <td className="num">{r.disposed}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>All</td>
                <td className="num">{totals.total}</td>
                <td className="num">{totals.inStock}</td>
                <td className="num">{totals.assigned}</td>
                <td className="num">{totals.repair}</td>
                <td className="num">{totals.retired}</td>
                <td className="num">{totals.disposed}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div className="empty">No asset data yet.</div>
      )}
    </section>
  );
}

export default async function ReportsPage() {
  const user = await requireStaff();
  const report = await getReports(user);

  return (
    <>
      <PageHeader
        eyebrow="INSIGHTS"
        title="Reports"
        subtitle="Inventory distribution, assignment register and overdue returns — calculated live from PostgreSQL."
        actions={
          <>
            <a className="btn" href="/api/export/assets">
              Assets CSV
            </a>
            <a className="btn" href="/api/export/assignments">
              Assignments CSV
            </a>
          </>
        }
      />

      <div className="reportgrid">
        <BucketTable title="By status" subtitle="Lifecycle distribution" rows={report.byStatus} />
        <BucketTable title="By category" subtitle="Inventory mix by asset type" rows={report.byCategory} />
        <BucketTable title="By location" subtitle="Where company assets are kept or used" rows={report.byLocation} />
        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>By department</h2>
              <p>Open assignments held by each department</p>
            </div>
          </div>
          {report.byDepartment.length ? (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Department</th>
                    <th className="num">Assets held</th>
                  </tr>
                </thead>
                <tbody>
                  {report.byDepartment.map((d) => (
                    <tr key={d.key}>
                      <td>{d.key}</td>
                      <td className="num">
                        <b>{d.total}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">No assets are currently assigned.</div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>Overdue assignments</h2>
            <p>Open for more than 30 days — {report.overdue.length} record{report.overdue.length === 1 ? "" : "s"}</p>
          </div>
        </div>
        {report.overdue.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Held by</th>
                  <th>Department</th>
                  <th>Assigned</th>
                  <th className="num">Days open</th>
                </tr>
              </thead>
              <tbody>
                {report.overdue.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link className="stronglink" href={`/assets/${a.asset.id}`}>
                        {a.asset.assetCode}
                      </Link>{" "}
                      {a.asset.name}
                    </td>
                    <td>{a.employee.fullName}</td>
                    <td>{a.employee.department}</td>
                    <td>{fmtDateTime(a.assignedAt)}</td>
                    <td className="num">
                      <span className="badge repair">{daysOpen(a.assignedAt)}d</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No assignments are overdue.</div>
        )}
      </section>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>Active assignment register</h2>
            <p>Every asset currently issued to an employee</p>
          </div>
        </div>
        {report.assignments.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Assigned</th>
                  <th>Issued by</th>
                </tr>
              </thead>
              <tbody>
                {report.assignments.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link className="stronglink" href={`/assets/${a.asset.id}`}>
                        {a.asset.assetCode}
                      </Link>{" "}
                      {a.asset.name}
                    </td>
                    <td>
                      {a.employee.fullName} <span className="sub">({a.employee.employeeCode})</span>
                    </td>
                    <td>{a.employee.department}</td>
                    <td>{fmtDateTime(a.assignedAt)}</td>
                    <td>{a.issuedBy.username}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No active assignments.</div>
        )}
      </section>
    </>
  );
}
