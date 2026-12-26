import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getEmployee } from "@/lib/asset-logic";
import { updateEmployeeAction } from "@/lib/actions";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import PageHeader from "@/components/PageHeader";
import { fmtDateTime, statusClass, titleCase } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function EmployeeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  const employee = await getEmployee(user, id);
  if (!employee) notFound();
  const isAdmin = user.role === "ADMIN";
  const open = employee.assignments.filter((a) => a.returnedAt === null);
  const history = employee.assignments.filter((a) => a.returnedAt !== null);

  return (
    <>
      <PageHeader
        eyebrow={`DIRECTORY / ${employee.employeeCode}`}
        title={employee.fullName}
        subtitle={`${employee.department}${employee.location ? ` · ${employee.location}` : ""} · Registered ${fmtDateTime(employee.createdAt)}`}
        actions={
          <>
            <span className={`badge big ${employee.active ? "instock" : "retired"}`}>{employee.active ? "Active" : "Inactive"}</span>
            <Link className="btn" href="/employees">
              ← Directory
            </Link>
          </>
        }
      />

      {!employee.active && (
        <div className="notice warn">
          <b>This employee is inactive.</b> They cannot be assigned new assets. Existing open assignments are listed below and must be returned first.
        </div>
      )}

      <div className="detailgrid">
        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Employee information</h2>
              <p>Directory record and portal access</p>
            </div>
          </div>
          <dl className="kv">
            <dt>Employee code</dt>
            <dd>
              <code>{employee.employeeCode}</code>
            </dd>
            <dt>Department</dt>
            <dd>{employee.department}</dd>
            <dt>Email</dt>
            <dd>{employee.email || "—"}</dd>
            <dt>Location</dt>
            <dd>{employee.location || "—"}</dd>
            <dt>Status</dt>
            <dd>{employee.active ? "Active" : "Inactive"}</dd>
            <dt>Portal account</dt>
            <dd>
              {employee.user ? (
                <>
                  <code>{employee.user.username}</code> ({titleCase(employee.user.role)}) — can request returns from “My assets”
                </>
              ) : isAdmin ? (
                <>Not linked yet — open <b>Edit employee details</b> below to create a portal login.</>
              ) : (
                <>Not linked — ask an administrator to create a portal login.</>
              )}
            </dd>
          </dl>

          {isAdmin && (
            <details className="editbox">
              <summary>Edit employee details</summary>
              <ActionForm action={updateEmployeeAction} className="formgrid">
                <input type="hidden" name="employeeId" value={employee.id} />
                <div className="field">
                  <label htmlFor="ee-name">Full name *</label>
                  <input id="ee-name" name="fullName" required minLength={2} maxLength={120} defaultValue={employee.fullName} />
                </div>
                <div className="field">
                  <label htmlFor="ee-dept">Department *</label>
                  <input id="ee-dept" name="department" required minLength={2} maxLength={100} defaultValue={employee.department} />
                </div>
                <div className="field">
                  <label htmlFor="ee-email">Email</label>
                  <input id="ee-email" name="email" type="email" maxLength={160} defaultValue={employee.email ?? ""} />
                </div>
                <div className="field">
                  <label htmlFor="ee-location">Location</label>
                  <input id="ee-location" name="location" maxLength={120} defaultValue={employee.location ?? ""} />
                </div>
                <div className="field">
                  <label htmlFor="ee-active">Status *</label>
                  <select id="ee-active" name="active" defaultValue={employee.active ? "true" : "false"}>
                    <option value="true">Active — eligible to hold assets</option>
                    <option value="false">Inactive — no new assignments</option>
                  </select>
                </div>
                {!employee.user && (
                  <fieldset className="fset full">
                    <legend>
                      Employee portal login <span className="labelnote">(optional)</span>
                    </legend>
                    <div className="formgrid">
                      <div className="field">
                        <label htmlFor="ee-portal-username">Portal username</label>
                        <input
                          id="ee-portal-username"
                          name="portalUsername"
                          minLength={3}
                          maxLength={40}
                          pattern="[A-Za-z0-9._\-]+"
                          autoComplete="off"
                          placeholder="e.g. prasad"
                        />
                        <span className="fieldhelp">Creates a login so this employee can use the Employee portal.</span>
                      </div>
                      <div className="field">
                        <label htmlFor="ee-portal-password">Temporary password</label>
                        <input
                          id="ee-portal-password"
                          name="portalPassword"
                          type="password"
                          minLength={8}
                          maxLength={200}
                          autoComplete="new-password"
                          placeholder="At least 8 characters"
                        />
                        <span className="fieldhelp">Leave both portal fields blank to save without a portal login.</span>
                      </div>
                    </div>
                  </fieldset>
                )}
                <div className="formactions full">
                  <SubmitButton pendingText="Saving…">Save employee</SubmitButton>
                </div>
              </ActionForm>
            </details>
          )}
        </section>

        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Currently held assets</h2>
              <p>{open.length} open assignment{open.length === 1 ? "" : "s"}</p>
            </div>
          </div>
          {open.length ? (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Assigned</th>
                    <th>Condition</th>
                    <th>Return request</th>
                  </tr>
                </thead>
                <tbody>
                  {open.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <Link className="stronglink" href={`/assets/${a.asset.id}`}>
                          {a.asset.assetCode}
                        </Link>
                        <div className="sub">{a.asset.name}</div>
                      </td>
                      <td>{fmtDateTime(a.assignedAt)}</td>
                      <td>{a.issueCondition || "—"}</td>
                      <td>{a.returnRequestedAt ? `Requested ${fmtDateTime(a.returnRequestedAt)}` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">This employee holds no assets right now.</div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>Assignment history</h2>
            <p>All assets previously issued to this employee</p>
          </div>
        </div>
        {history.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Assigned</th>
                  <th>Returned</th>
                  <th>Return condition</th>
                  <th>Return note</th>
                </tr>
              </thead>
              <tbody>
                {history.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link className="stronglink" href={`/assets/${a.asset.id}`}>
                        {a.asset.assetCode}
                      </Link>
                      <div className="sub">{a.asset.name}</div>
                    </td>
                    <td>{fmtDateTime(a.assignedAt)}</td>
                    <td>{fmtDateTime(a.returnedAt)}</td>
                    <td>
                      <span className={`badge ${a.returnCondition === "Damaged" ? "repair" : "instock"}`}>{a.returnCondition || "—"}</span>
                    </td>
                    <td>{a.returnNote || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No returned assignments for this employee yet.</div>
        )}
      </section>
    </>
  );
}
