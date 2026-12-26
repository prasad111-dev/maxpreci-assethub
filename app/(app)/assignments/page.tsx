import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { ASSET_CONDITIONS, getPolicy, listActiveAssignments, listActiveEmployees, listAssignmentHistory, listInStockAssets } from "@/lib/asset-logic";
import { assignAssetAction, returnAssetAction } from "@/lib/actions";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import PageHeader from "@/components/PageHeader";
import { daysOpen, fmtDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AssignmentsPage() {
  const user = await requireStaff();
  const policy = await getPolicy();
  const canAssign = user.role === "ADMIN" || (user.role === "ASSISTANT" && policy.assistantCanAssign);
  const [active, history, inStock, employees] = await Promise.all([
    listActiveAssignments(user),
    listAssignmentHistory(user),
    canAssign ? listInStockAssets(user) : Promise.resolve([]),
    canAssign ? listActiveEmployees(user) : Promise.resolve([]),
  ]);
  const returnRequests = active.filter((a) => a.returnRequestedAt);

  return (
    <>
      <PageHeader
        eyebrow="OPERATIONS"
        title="Assignment desk"
        subtitle="Issue available assets, confirm returns and keep every handover on record."
        actions={
          <a className="btn" href="/api/export/assignments">
            Export register CSV
          </a>
        }
      />

      {returnRequests.length > 0 && (
        <div className="notice warn">
          <b>
            {returnRequests.length} employee return request{returnRequests.length > 1 ? "s" : ""} pending:
          </b>{" "}
          {returnRequests.map((a) => `${a.asset.assetCode} (${a.employee.fullName})`).join(", ")}.
        </div>
      )}

      {canAssign ? (
        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Issue an asset</h2>
              <p>Only in-stock assets can be issued, and only to active employees.</p>
            </div>
          </div>
          {inStock.length && employees.length ? (
            <ActionForm action={assignAssetAction} className="formgrid four">
              <div className="field">
                <label htmlFor="i-asset">Available asset *</label>
                <select id="i-asset" name="assetId" required defaultValue="">
                  <option value="" disabled>
                    Choose in-stock asset…
                  </option>
                  {inStock.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} · {a.name} · {a.location}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="i-emp">Active employee *</label>
                <select id="i-emp" name="employeeId" required defaultValue="">
                  <option value="" disabled>
                    Choose employee…
                  </option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} · {e.employeeCode} · {e.department}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="i-cond">Condition on issue *</label>
                <select id="i-cond" name="issueCondition" defaultValue="Good" required>
                  {ASSET_CONDITIONS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="i-note">Issue note</label>
                <input id="i-note" name="issueNote" maxLength={1000} placeholder="Optional handover note" />
              </div>
              <div className="formactions full">
                <SubmitButton pendingText="Assigning…">Issue asset</SubmitButton>
                <span className="hint">Creates the assignment and flips status to Assigned in one transaction.</span>
              </div>
            </ActionForm>
          ) : (
            <div className="empty">
              {inStock.length === 0
                ? "No assets are currently In Stock. Return an asset or complete a repair first."
                : "No active employees are available. Register or reactivate an employee first."}
            </div>
          )}
        </section>
      ) : (
        <div className="notice">
          <b>Read-only assignment access.</b> Your role does not currently have delegated permission to issue or return assets. An administrator can enable it in Administration → Delegated permissions.
        </div>
      )}

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>Active assignments</h2>
            <p>{active.length} asset{active.length === 1 ? "" : "s"} currently with employees</p>
          </div>
          <span className="tag">LIVE</span>
        </div>
        {active.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Held by</th>
                  <th>Issued</th>
                  <th>Issue condition</th>
                  <th>Return request</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {active.map((a) => {
                  const days = daysOpen(a.assignedAt);
                  return (
                    <tr key={a.id}>
                      <td>
                        <Link className="stronglink" href={`/assets/${a.asset.id}`}>
                          {a.asset.assetCode}
                        </Link>
                        <div className="sub">
                          {a.asset.name} · {a.asset.location}
                        </div>
                      </td>
                      <td>
                        <Link className="stronglink" href={`/employees/${a.employee.id}`}>
                          {a.employee.fullName}
                        </Link>
                        <div className="sub">
                          {a.employee.employeeCode} · {a.employee.department}
                        </div>
                      </td>
                      <td>
                        {fmtDateTime(a.assignedAt)}
                        <div className="sub">
                          {days}d ago {days > 30 && <span className="badge repair">Overdue</span>}
                        </div>
                      </td>
                      <td>
                        {a.issueCondition || "—"}
                        {a.issueNote && <div className="sub">{a.issueNote}</div>}
                        <div className="sub">by {a.issuedBy.username}</div>
                      </td>
                      <td>
                        {a.returnRequestedAt ? (
                          <>
                            <span className="badge repair">Requested</span>
                            <div className="sub">{fmtDateTime(a.returnRequestedAt)}</div>
                            {a.returnRequestNote && <div className="sub">“{a.returnRequestNote}”</div>}
                          </>
                        ) : (
                          <span className="sub">—</span>
                        )}
                      </td>
                      <td>
                        {canAssign ? (
                          <details className="returnbox">
                            <summary className="btn small">Process return</summary>
                            <ActionForm action={returnAssetAction} className="returnform">
                              <input type="hidden" name="assignmentId" value={a.id} />
                              <div className="field">
                                <label>Condition on return *</label>
                                <select name="returnCondition" defaultValue="Good" required>
                                  {ASSET_CONDITIONS.map((c) => (
                                    <option key={c}>{c}</option>
                                  ))}
                                </select>
                              </div>
                              <div className="field">
                                <label>Return note</label>
                                <input name="returnNote" maxLength={1000} placeholder="Optional note" />
                              </div>
                              <label className="checkbox">
                                <input type="checkbox" name="sendToRepair" /> Damaged — send for repair after return
                              </label>
                              <div className="field">
                                <label>Fault description (if repairing)</label>
                                <input name="faultDescription" maxLength={1000} placeholder="Describe the fault" />
                              </div>
                              <SubmitButton className="btn primary small" pendingText="Returning…">
                                Confirm return
                              </SubmitButton>
                            </ActionForm>
                          </details>
                        ) : (
                          <span className="sub">No permission</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No active assignments. Issue an in-stock asset above to get started.</div>
        )}
      </section>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>Assignment history</h2>
            <p>Most recent 100 returned assignments — records are never deleted</p>
          </div>
        </div>
        {history.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Employee</th>
                  <th>Assigned</th>
                  <th>Returned</th>
                  <th>Return condition / note</th>
                  <th>Issued by</th>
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
                    <td>{a.employee.fullName}</td>
                    <td>{fmtDateTime(a.assignedAt)}</td>
                    <td>{fmtDateTime(a.returnedAt)}</td>
                    <td>
                      {a.returnCondition || "—"}
                      {a.returnNote && <div className="sub">{a.returnNote}</div>}
                    </td>
                    <td>{a.issuedBy.username}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No returned assignments yet.</div>
        )}
      </section>
    </>
  );
}
