import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { listEmployees } from "@/lib/asset-logic";
import PageHeader from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
  const user = await requireStaff();
  const employees = await listEmployees(user);

  return (
    <>
      <PageHeader
        eyebrow="DIRECTORY"
        title="Employee directory"
        subtitle="People who can hold company assets, with their active holdings."
        actions={
          user.role === "ADMIN" ? (
            <Link className="btn primary" href="/employees/new">
              + Register employee
            </Link>
          ) : undefined
        }
      />
      <section className="panel">
        {employees.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Contact</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Currently holding</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <Link className="stronglink" href={`/employees/${e.id}`}>
                        {e.fullName}
                      </Link>
                      <div className="sub">
                        {e.employeeCode}
                        {e.user ? ` · login: ${e.user.username}` : ""}
                      </div>
                    </td>
                    <td>{e.department}</td>
                    <td>{e.email || "—"}</td>
                    <td>{e.location || "—"}</td>
                    <td>
                      <span className={`badge ${e.active ? "instock" : "retired"}`}>{e.active ? "Active" : "Inactive"}</span>
                    </td>
                    <td>
                      {e.assignments.length ? (
                        <ul className="plainlist">
                          {e.assignments.map((a) => (
                            <li key={a.id}>
                              <Link href={`/assets/${a.assetId}`} className="stronglink">
                                {a.asset.assetCode}
                              </Link>{" "}
                              {a.asset.name}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="sub">—</span>
                      )}
                    </td>
                    <td className="right">
                      <Link className="btn small" href={`/employees/${e.id}`}>
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No employees registered yet.</div>
        )}
        <p className="tablefoot">
          {employees.length} employee{employees.length === 1 ? "" : "s"} · {employees.filter((e) => e.active).length} active
        </p>
      </section>
    </>
  );
}
