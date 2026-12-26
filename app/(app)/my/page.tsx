import { requireUser } from "@/lib/auth";
import { listMyAssignments } from "@/lib/asset-logic";
import { requestReturnAction } from "@/lib/actions";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import PageHeader from "@/components/PageHeader";
import { fmtDateTime, statusClass, titleCase } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MyAssetsPage() {
  const user = await requireUser();
  const employee = await listMyAssignments(user);
  const open = employee?.assignments.filter((a) => a.returnedAt === null) ?? [];
  const history = employee?.assignments.filter((a) => a.returnedAt !== null) ?? [];

  return (
    <>
      <PageHeader
        eyebrow="EMPLOYEE PORTAL"
        title={employee ? `Assets held by ${employee.fullName}` : "My assets"}
        subtitle={
          employee
            ? `${employee.employeeCode} · ${employee.department}${employee.location ? ` · ${employee.location}` : ""}`
            : "Your login is not linked to an employee record yet."
        }
      />

      {!employee && (
        <div className="notice">
          <b>No employee record linked.</b> Ask an administrator to link your user account to your employee record in Administration. Until then you cannot view or request returns for assets.
        </div>
      )}

      {employee && (
        <>
          <section className="panel">
            <div className="panelhead">
              <div>
                <h2>Currently held assets</h2>
                <p>{open.length} asset{open.length === 1 ? "" : "s"} issued to you</p>
              </div>
              <span className="tag">LIVE</span>
            </div>
            {open.length ? (
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>Asset</th>
                      <th>Category</th>
                      <th>Issued</th>
                      <th>Condition</th>
                      <th>Return</th>
                    </tr>
                  </thead>
                  <tbody>
                    {open.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <b>{a.asset.assetCode}</b>
                          <div className="sub">
                            {a.asset.name} {[a.asset.brand, a.asset.model].filter(Boolean).length ? `· ${[a.asset.brand, a.asset.model].filter(Boolean).join(" ")}` : ""}
                          </div>
                        </td>
                        <td>
                          {a.asset.category}
                          <div className="sub">{a.asset.location}</div>
                        </td>
                        <td>
                          {fmtDateTime(a.assignedAt)}
                          <div className="sub">Issued by {a.issuedBy.username}</div>
                        </td>
                        <td>
                          {a.issueCondition || "—"}
                          {a.issueNote && <div className="sub">{a.issueNote}</div>}
                        </td>
                        <td>
                          {a.returnRequestedAt ? (
                            <>
                              <span className="badge repair">Return requested</span>
                              <div className="sub">{fmtDateTime(a.returnRequestedAt)}</div>
                              {a.returnRequestNote && <div className="sub">“{a.returnRequestNote}”</div>}
                            </>
                          ) : (
                            <ActionForm action={requestReturnAction} className="returnrequest">
                              <input type="hidden" name="assignmentId" value={a.id} />
                              <input name="note" maxLength={1000} placeholder="Optional note to IT" aria-label="Return note" />
                              <SubmitButton className="btn small" pendingText="Sending…">
                                Request return
                              </SubmitButton>
                            </ActionForm>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">You do not currently hold any company assets.</div>
            )}
          </section>

          <section className="panel">
            <div className="panelhead">
              <div>
                <h2>My asset history</h2>
                <p>Assets you previously held and returned</p>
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
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <b>{a.asset.assetCode}</b>
                          <div className="sub">{a.asset.name}</div>
                        </td>
                        <td>{fmtDateTime(a.assignedAt)}</td>
                        <td>{fmtDateTime(a.returnedAt)}</td>
                        <td>{a.returnCondition || "—"}</td>
                        <td>
                          <span className={`badge ${statusClass(a.asset.status)}`}>{titleCase(a.asset.status)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">No previous assignments.</div>
            )}
          </section>
        </>
      )}
    </>
  );
}
