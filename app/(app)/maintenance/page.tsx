import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getPolicy, listInStockAssets, listMaintenance } from "@/lib/asset-logic";
import { completeMaintenanceAction, sendForRepairAction } from "@/lib/actions";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import PageHeader from "@/components/PageHeader";
import { daysOpen, fmtDateTime, money } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MaintenancePage() {
  const user = await requireStaff();
  const policy = await getPolicy();
  const canMaintain = user.role === "ADMIN" || (user.role === "ASSISTANT" && policy.assistantCanRecordMaintenance);
  const [{ open, history }, inStock] = await Promise.all([
    listMaintenance(user),
    canMaintain ? listInStockAssets(user) : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="OPERATIONS"
        title="Maintenance"
        subtitle="Track assets under repair from fault report to return to service or retirement."
      />

      {canMaintain ? (
        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Send an in-stock asset for repair</h2>
              <p>Assigned assets must first be returned through the assignment workflow (choose “send for repair”).</p>
            </div>
          </div>
          {inStock.length ? (
            <ActionForm action={sendForRepairAction} className="formgrid four">
              <div className="field">
                <label htmlFor="m-asset">In-stock asset *</label>
                <select id="m-asset" name="assetId" required defaultValue="">
                  <option value="" disabled>
                    Choose asset…
                  </option>
                  {inStock.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} · {a.name} · {a.location}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="m-desc">Fault description *</label>
                <input id="m-desc" name="description" required minLength={2} maxLength={1000} placeholder="What is wrong?" />
              </div>
              <div className="field">
                <label htmlFor="m-vendor">Vendor</label>
                <input id="m-vendor" name="vendor" maxLength={120} placeholder="Optional" />
              </div>
              <div className="field">
                <label htmlFor="m-cost">Estimated cost (₹)</label>
                <input id="m-cost" name="cost" type="number" min="0" step="0.01" placeholder="Optional" />
              </div>
              <div className="formactions full">
                <SubmitButton pendingText="Opening record…">Send for repair</SubmitButton>
              </div>
            </ActionForm>
          ) : (
            <div className="empty">No in-stock assets are available to send for repair.</div>
          )}
        </section>
      ) : (
        <div className="notice">
          <b>Read-only maintenance access.</b> An administrator can delegate maintenance recording to Assistants in Administration → Delegated permissions.
        </div>
      )}

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>Open repair records</h2>
            <p>{open.length} asset{open.length === 1 ? "" : "s"} currently under repair</p>
          </div>
          <span className="tag">LIVE</span>
        </div>
        {open.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Fault</th>
                  <th>Opened</th>
                  <th>Complete repair</th>
                </tr>
              </thead>
              <tbody>
                {open.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <Link className="stronglink" href={`/assets/${m.asset.id}`}>
                        {m.asset.assetCode}
                      </Link>
                      <div className="sub">
                        {m.asset.name} · {m.asset.category}
                      </div>
                      <div className="sub">{m.asset.location}</div>
                    </td>
                    <td>
                      {m.description}
                      {m.vendor && <div className="sub">Vendor: {m.vendor}</div>}
                      {m.cost && <div className="sub">Est. cost: {money(m.cost.toString())}</div>}
                    </td>
                    <td>
                      {fmtDateTime(m.openedAt)}
                      <div className="sub">
                        by {m.openedBy.username} · {daysOpen(m.openedAt)}d open
                      </div>
                    </td>
                    <td>
                      {canMaintain ? (
                        <details className="returnbox">
                          <summary className="btn small">Record result</summary>
                          <ActionForm action={completeMaintenanceAction} className="returnform">
                            <input type="hidden" name="maintenanceId" value={m.id} />
                            <div className="field">
                              <label>Outcome *</label>
                              <select name="outcome" defaultValue="IN_STOCK" required>
                                <option value="IN_STOCK">Repaired — back to In Stock</option>
                                <option value="RETIRED">Beyond repair — mark Retired</option>
                              </select>
                            </div>
                            <div className="field">
                              <label>Final cost (₹)</label>
                              <input name="cost" type="number" min="0" step="0.01" defaultValue={m.cost?.toString() ?? ""} />
                            </div>
                            <div className="field">
                              <label>Resolution note *</label>
                              <input name="resolutionNote" required minLength={2} maxLength={1000} placeholder="What was repaired or why it is beyond repair" />
                            </div>
                            <SubmitButton className="btn primary small" pendingText="Closing…">
                              Close record
                            </SubmitButton>
                          </ActionForm>
                        </details>
                      ) : (
                        <span className="sub">No permission</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No assets are under repair right now.</div>
        )}
      </section>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>Maintenance history</h2>
            <p>Closed repair records with outcomes and costs</p>
          </div>
        </div>
        {history.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Fault / vendor</th>
                  <th>Opened</th>
                  <th>Closed</th>
                  <th>Resolution</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {history.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <Link className="stronglink" href={`/assets/${m.asset.id}`}>
                        {m.asset.assetCode}
                      </Link>
                      <div className="sub">{m.asset.name}</div>
                    </td>
                    <td>
                      {m.description}
                      {m.vendor && <div className="sub">{m.vendor}</div>}
                    </td>
                    <td>
                      {fmtDateTime(m.openedAt)}
                      <div className="sub">by {m.openedBy.username}</div>
                    </td>
                    <td>
                      {fmtDateTime(m.closedAt)}
                      <div className="sub">by {m.closedBy?.username ?? "—"}</div>
                    </td>
                    <td>{m.resolutionNote || "—"}</td>
                    <td>{money(m.cost?.toString())}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No completed maintenance records yet.</div>
        )}
      </section>
    </>
  );
}
