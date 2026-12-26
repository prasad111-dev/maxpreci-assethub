import Link from "next/link";
import { notFound } from "next/navigation";
import { AssetStatus, MaintenanceStatus } from "@prisma/client";
import { requireStaff } from "@/lib/auth";
import { ASSET_CONDITIONS, allowedNextStatuses, getAsset, getPolicy, listActiveEmployees } from "@/lib/asset-logic";
import {
  assignAssetAction,
  changeStatusAction,
  completeMaintenanceAction,
  returnAssetAction,
  sendForRepairAction,
  updateAssetAction,
} from "@/lib/actions";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import PageHeader from "@/components/PageHeader";
import { dateInputValue, daysOpen, fmtDateTime, money, statusClass, titleCase } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  const result = await getAsset(user, id);
  if (!result) notFound();
  const { asset, auditLogs } = result;
  const policy = await getPolicy();
  const isAdmin = user.role === "ADMIN";
  const canAssign = isAdmin || (user.role === "ASSISTANT" && policy.assistantCanAssign);
  const canMaintain = isAdmin || (user.role === "ASSISTANT" && policy.assistantCanRecordMaintenance);

  const currentAssignment = asset.assignments.find((a) => a.returnedAt === null) ?? null;
  const openMaintenance = asset.maintenanceRecords.find((m) => m.status === MaintenanceStatus.OPEN) ?? null;
  const nextStatuses = isAdmin ? allowedNextStatuses(asset.status) : [];
  const employees = canAssign && asset.status === AssetStatus.IN_STOCK ? await listActiveEmployees(user) : [];

  return (
    <>
      <PageHeader
        eyebrow={`INVENTORY / ${asset.assetCode}`}
        title={asset.name}
        subtitle={`${asset.category} · Tagged ${asset.assetCode} · Recorded ${fmtDateTime(asset.createdAt)}`}
        actions={
          <>
            <span className={`badge big ${statusClass(asset.status)}`}>{titleCase(asset.status)}</span>
            <Link className="btn" href="/assets">
              ← Inventory
            </Link>
          </>
        }
      />

      {currentAssignment && (
        <div className="notice">
          <b>Currently held by {currentAssignment.employee.fullName}</b> ({currentAssignment.employee.employeeCode}) since {fmtDateTime(currentAssignment.assignedAt)}.
          {currentAssignment.returnRequestedAt && (
            <>
              {" "}
              <b>Return requested</b> by employee on {fmtDateTime(currentAssignment.returnRequestedAt)}
              {currentAssignment.returnRequestNote ? ` — “${currentAssignment.returnRequestNote}”` : ""}.
            </>
          )}
        </div>
      )}
      {openMaintenance && (
        <div className="notice warn">
          <b>Under repair since {fmtDateTime(openMaintenance.openedAt)}.</b> {openMaintenance.description}
          {openMaintenance.vendor ? ` · Vendor: ${openMaintenance.vendor}` : ""}
        </div>
      )}

      <div className="detailgrid">
        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Asset information</h2>
              <p>Identity, purchase and storage details</p>
            </div>
          </div>
          <dl className="kv">
            <dt>Asset code</dt>
            <dd>
              <code>{asset.assetCode}</code>
            </dd>
            <dt>Category</dt>
            <dd>{asset.category}</dd>
            <dt>Brand / model</dt>
            <dd>{[asset.brand, asset.model].filter(Boolean).join(" · ") || "—"}</dd>
            <dt>Serial number</dt>
            <dd>{asset.serialNumber || "—"}</dd>
            <dt>Location</dt>
            <dd>{asset.location}</dd>
            <dt>Purchase date</dt>
            <dd>{asset.purchaseDate ? fmtDateTime(asset.purchaseDate) : "—"}</dd>
            <dt>Purchase cost</dt>
            <dd>{money(asset.purchaseCost?.toString())}</dd>
            <dt>Notes</dt>
            <dd>{asset.notes || "—"}</dd>
            <dt>Last updated</dt>
            <dd>{fmtDateTime(asset.updatedAt)}</dd>
          </dl>

          {isAdmin && (
            <details className="editbox">
              <summary>Edit asset details</summary>
              <ActionForm action={updateAssetAction} className="formgrid">
                <input type="hidden" name="assetId" value={asset.id} />
                <div className="field">
                  <label htmlFor="e-name">Asset name *</label>
                  <input id="e-name" name="name" required minLength={2} maxLength={120} defaultValue={asset.name} />
                </div>
                <div className="field">
                  <label htmlFor="e-category">Category *</label>
                  <input id="e-category" name="category" required minLength={2} maxLength={80} defaultValue={asset.category} />
                </div>
                <div className="field">
                  <label htmlFor="e-brand">Brand</label>
                  <input id="e-brand" name="brand" maxLength={80} defaultValue={asset.brand ?? ""} />
                </div>
                <div className="field">
                  <label htmlFor="e-model">Model</label>
                  <input id="e-model" name="model" maxLength={80} defaultValue={asset.model ?? ""} />
                </div>
                <div className="field">
                  <label htmlFor="e-serial">Serial number</label>
                  <input id="e-serial" name="serialNumber" maxLength={100} defaultValue={asset.serialNumber ?? ""} />
                </div>
                <div className="field">
                  <label htmlFor="e-location">Location *</label>
                  <input id="e-location" name="location" required minLength={2} maxLength={120} defaultValue={asset.location} />
                </div>
                <div className="field">
                  <label htmlFor="e-pdate">Purchase date</label>
                  <input id="e-pdate" name="purchaseDate" type="date" defaultValue={dateInputValue(asset.purchaseDate)} />
                </div>
                <div className="field">
                  <label htmlFor="e-cost">Purchase cost (₹)</label>
                  <input id="e-cost" name="purchaseCost" type="number" min="0" step="0.01" defaultValue={asset.purchaseCost?.toString() ?? ""} />
                </div>
                <div className="field full">
                  <label htmlFor="e-notes">Notes</label>
                  <textarea id="e-notes" name="notes" rows={3} maxLength={2000} defaultValue={asset.notes ?? ""} />
                </div>
                <div className="formactions full">
                  <SubmitButton pendingText="Saving…">Save changes</SubmitButton>
                </div>
              </ActionForm>
            </details>
          )}
        </section>

        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Workflows</h2>
              <p>Actions valid for the current lifecycle state</p>
            </div>
          </div>

          {asset.status === AssetStatus.IN_STOCK && canAssign && (
            <div className="workflow">
              <h3>Issue this asset</h3>
              {employees.length ? (
                <ActionForm action={assignAssetAction} className="formgrid">
                  <input type="hidden" name="assetId" value={asset.id} />
                  <div className="field">
                    <label htmlFor="a-employee">Active employee *</label>
                    <select id="a-employee" name="employeeId" required defaultValue="">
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
                    <label htmlFor="a-cond">Condition on issue *</label>
                    <select id="a-cond" name="issueCondition" defaultValue="Good" required>
                      {ASSET_CONDITIONS.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field full">
                    <label htmlFor="a-note">Issue note</label>
                    <input id="a-note" name="issueNote" maxLength={1000} placeholder="Optional handover note" />
                  </div>
                  <div className="formactions full">
                    <SubmitButton pendingText="Assigning…">Assign to employee</SubmitButton>
                  </div>
                </ActionForm>
              ) : (
                <p className="sub">No active employees available. Register or reactivate an employee first.</p>
              )}
            </div>
          )}

          {asset.status === AssetStatus.ASSIGNED && currentAssignment && canAssign && (
            <div className="workflow">
              <h3>Return this asset</h3>
              <p className="sub">
                Held by {currentAssignment.employee.fullName} ({currentAssignment.employee.employeeCode}). Closing the assignment preserves history.
              </p>
              <ActionForm action={returnAssetAction} className="formgrid">
                <input type="hidden" name="assignmentId" value={currentAssignment.id} />
                <div className="field">
                  <label htmlFor="r-cond">Condition on return *</label>
                  <select id="r-cond" name="returnCondition" defaultValue="Good" required>
                    {ASSET_CONDITIONS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="r-note">Return note</label>
                  <input id="r-note" name="returnNote" maxLength={1000} placeholder="Optional handover note" />
                </div>
                <div className="field full">
                  <label className="checkbox">
                    <input type="checkbox" name="sendToRepair" /> Asset is damaged / faulty — send directly for repair after return
                  </label>
                </div>
                <div className="field">
                  <label htmlFor="r-fault">Fault description (required if repairing)</label>
                  <input id="r-fault" name="faultDescription" maxLength={1000} placeholder="Describe the fault" />
                </div>
                <div className="field">
                  <label htmlFor="r-vendor">Repair vendor (optional)</label>
                  <input id="r-vendor" name="vendor" maxLength={120} placeholder="e.g. Authorised service centre" />
                </div>
                <div className="field">
                  <label htmlFor="r-cost">Estimated repair cost (₹)</label>
                  <input id="r-cost" name="cost" type="number" min="0" step="0.01" />
                </div>
                <div className="formactions full">
                  <SubmitButton pendingText="Processing return…">Confirm return</SubmitButton>
                </div>
              </ActionForm>
            </div>
          )}

          {asset.status === AssetStatus.ASSIGNED && !canAssign && (
            <div className="empty">You do not have delegated permission to process returns. Ask an administrator.</div>
          )}

          {asset.status === AssetStatus.UNDER_REPAIR && openMaintenance && canMaintain && (
            <div className="workflow">
              <h3>Complete repair</h3>
              <ActionForm action={completeMaintenanceAction} className="formgrid">
                <input type="hidden" name="maintenanceId" value={openMaintenance.id} />
                <div className="field">
                  <label htmlFor="m-outcome">Outcome *</label>
                  <select id="m-outcome" name="outcome" defaultValue="IN_STOCK" required>
                    <option value="IN_STOCK">Repaired — return to In Stock</option>
                    <option value="RETIRED">Beyond repair — mark Retired</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="m-cost">Final cost (₹)</label>
                  <input id="m-cost" name="cost" type="number" min="0" step="0.01" defaultValue={openMaintenance.cost?.toString() ?? ""} />
                </div>
                <div className="field full">
                  <label htmlFor="m-note">Resolution note *</label>
                  <input id="m-note" name="resolutionNote" required minLength={2} maxLength={1000} placeholder="What was repaired or why it is beyond repair" />
                </div>
                <div className="formactions full">
                  <SubmitButton pendingText="Closing record…">Close maintenance record</SubmitButton>
                </div>
              </ActionForm>
            </div>
          )}

          {asset.status === AssetStatus.IN_STOCK && canMaintain && (
            <div className="workflow">
              <h3>Send for repair</h3>
              <ActionForm action={sendForRepairAction} className="formgrid">
                <input type="hidden" name="assetId" value={asset.id} />
                <div className="field full">
                  <label htmlFor="s-desc">Fault description *</label>
                  <input id="s-desc" name="description" required minLength={2} maxLength={1000} placeholder="Describe the fault" />
                </div>
                <div className="field">
                  <label htmlFor="s-vendor">Vendor</label>
                  <input id="s-vendor" name="vendor" maxLength={120} placeholder="Optional" />
                </div>
                <div className="field">
                  <label htmlFor="s-cost">Estimated cost (₹)</label>
                  <input id="s-cost" name="cost" type="number" min="0" step="0.01" placeholder="Optional" />
                </div>
                <div className="formactions full">
                  <SubmitButton className="btn" pendingText="Opening record…">
                    Send for repair
                  </SubmitButton>
                </div>
              </ActionForm>
            </div>
          )}

          {isAdmin && nextStatuses.length > 0 && (
            <div className="workflow">
              <h3>Change lifecycle status</h3>
              <p className="sub">Only valid next states are offered. Dispose only applies to retired assets.</p>
              <ActionForm action={changeStatusAction} className="formgrid">
                <input type="hidden" name="assetId" value={asset.id} />
                <div className="field">
                  <label htmlFor="st-status">New status *</label>
                  <select id="st-status" name="status" required defaultValue={nextStatuses[0]}>
                    {nextStatuses.map((s) => (
                      <option key={s} value={s}>
                        {titleCase(s)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="st-note">Reason / note</label>
                  <input id="st-note" name="note" maxLength={500} placeholder="e.g. End of useful life / disposed via approved vendor" />
                </div>
                <div className="formactions full">
                  <SubmitButton className="btn" pendingText="Updating…">
                    Update status
                  </SubmitButton>
                </div>
              </ActionForm>
            </div>
          )}

          {!canAssign && !canMaintain && !isAdmin && (
            <div className="empty">Your role has read-only access to asset records.</div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>Assignment history</h2>
            <p>Historical assignments are never deleted</p>
          </div>
        </div>
        {asset.assignments.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Assigned</th>
                  <th>Condition / note</th>
                  <th>Returned</th>
                  <th>Return condition / note</th>
                  <th>Issued by</th>
                </tr>
              </thead>
              <tbody>
                {asset.assignments.map((a) => (
                  <tr key={a.id}>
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
                      {a.returnedAt === null && <span className="badge assigned ms">Active</span>}
                    </td>
                    <td>
                      {a.issueCondition || "—"}
                      {a.issueNote && <div className="sub">{a.issueNote}</div>}
                    </td>
                    <td>
                      {a.returnedAt ? fmtDateTime(a.returnedAt) : "—"}
                      {a.returnRequestedAt && a.returnedAt === null && (
                        <div className="sub">Return requested {fmtDateTime(a.returnRequestedAt)}</div>
                      )}
                    </td>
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
          <div className="empty">This asset has not been assigned yet.</div>
        )}
      </section>

      <div className="detailgrid">
        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Maintenance history</h2>
              <p>Faults, vendors, costs and resolutions</p>
            </div>
          </div>
          {asset.maintenanceRecords.length ? (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Opened</th>
                    <th>Fault</th>
                    <th>Status</th>
                    <th>Resolution</th>
                  </tr>
                </thead>
                <tbody>
                  {asset.maintenanceRecords.map((m) => (
                    <tr key={m.id}>
                      <td>
                        {fmtDateTime(m.openedAt)}
                        <div className="sub">by {m.openedBy.username}</div>
                      </td>
                      <td>
                        {m.description}
                        {m.vendor && <div className="sub">Vendor: {m.vendor}</div>}
                        {m.cost && <div className="sub">Cost: {money(m.cost.toString())}</div>}
                      </td>
                      <td>
                        <span className={`badge ${statusClass(m.status)}`}>{titleCase(m.status)}</span>
                      </td>
                      <td>
                        {m.closedAt ? (
                          <>
                            {fmtDateTime(m.closedAt)}
                            <div className="sub">
                              {m.resolutionNote} {m.closedBy ? `· ${m.closedBy.username}` : ""}
                            </div>
                          </>
                        ) : (
                          <span className="sub">In progress ({daysOpen(m.openedAt)}d)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">No maintenance records for this asset.</div>
          )}
        </section>

        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Asset audit trail</h2>
              <p>Recorded changes for this asset</p>
            </div>
          </div>
          {auditLogs.length ? (
            <ul className="timeline">
              {auditLogs.map((log) => (
                <li key={log.id}>
                  <span className="tag">{titleCase(log.action)}</span>
                  <span className="sub"> · {log.user?.username ?? "System"} · {fmtDateTime(log.createdAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">No audit events recorded for this asset yet.</div>
          )}
        </section>
      </div>
    </>
  );
}
