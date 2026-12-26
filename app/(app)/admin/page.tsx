import { requireAdminPage } from "@/lib/auth";
import { getPolicy, listUnlinkedEmployees, listUsers } from "@/lib/asset-logic";
import { createUserAction, updatePolicyAction, updateUserAction } from "@/lib/actions";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import PageHeader from "@/components/PageHeader";
import { fmtDateTime, titleCase } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireAdminPage();
  const [users, employees, policy] = await Promise.all([
    listUsers(user),
    listUnlinkedEmployees(user),
    getPolicy(),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="ADMINISTRATION"
        title="Users, roles & policies"
        subtitle="Manage login accounts, delegated Assistant permissions and server-enforced access."
      />

      <div className="contentgrid">
        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Delegated permissions</h2>
              <p>Assistants are read-only by default. Grant only what is needed.</p>
            </div>
          </div>
          <ActionForm action={updatePolicyAction} className="policyform">
            <label className="checkbox">
              <input type="checkbox" name="assistantCanAssign" defaultChecked={policy.assistantCanAssign} /> Assistants may issue and return assets
            </label>
            <label className="checkbox">
              <input type="checkbox" name="assistantCanRecordMaintenance" defaultChecked={policy.assistantCanRecordMaintenance} /> Assistants may open and close maintenance records
            </label>
            <p className="sub">
              Administrators always have full access. Asset/employee editing, status changes, user management and policy settings remain Administrator-only. Last updated {fmtDateTime(policy.updatedAt)}.
            </p>
            <div className="formactions">
              <SubmitButton pendingText="Saving…">Save permissions</SubmitButton>
            </div>
          </ActionForm>
        </section>

        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Create a user account</h2>
              <p>Passwords are stored only as strong scrypt hashes.</p>
            </div>
          </div>
          <ActionForm action={createUserAction} className="formgrid">
            <div className="field">
              <label htmlFor="u-username">Username *</label>
              <input id="u-username" name="username" required minLength={3} maxLength={40} pattern="[A-Za-z0-9._\-]+" placeholder="e.g. priya" />
            </div>
            <div className="field">
              <label htmlFor="u-fullname">Full name</label>
              <input id="u-fullname" name="fullName" maxLength={120} placeholder="Display name" />
            </div>
            <div className="field">
              <label htmlFor="u-password">Temporary password *</label>
              <input id="u-password" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" placeholder="At least 8 characters" />
            </div>
            <div className="field">
              <label htmlFor="u-role">Role *</label>
              <select id="u-role" name="role" defaultValue="ASSISTANT" required>
                <option value="ADMIN">Administrator — full control</option>
                <option value="ASSISTANT">Assistant — view + delegated actions</option>
                <option value="EMPLOYEE">Employee — own assets &amp; return requests</option>
              </select>
            </div>
            <div className="field full">
              <label htmlFor="u-employee">Link to employee record (for Employee portal)</label>
              <select id="u-employee" name="employeeId" defaultValue="">
                <option value="">— No linked employee —</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} · {e.employeeCode} · {e.department}
                  </option>
                ))}
              </select>
            </div>
            <div className="formactions full">
              <SubmitButton pendingText="Creating…">Create user</SubmitButton>
            </div>
          </ActionForm>
        </section>
      </div>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2>User accounts</h2>
            <p>{users.length} account{users.length === 1 ? "" : "s"} · role, active status and password resets</p>
          </div>
          <span className="tag">ADMIN ONLY</span>
        </div>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Linked employee</th>
                <th>Created</th>
                <th>Role, status &amp; password reset</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const self = u.id === user.id;
                return (
                  <tr key={u.id}>
                    <td>
                      <b>{u.username}</b>
                      {self && <span className="badge assigned ms">You</span>}
                      <div className="sub">{u.fullName || "—"}</div>
                    </td>
                    <td>
                      {u.employee ? (
                        <>
                          {u.employee.fullName}
                          <div className="sub">{u.employee.employeeCode}</div>
                        </>
                      ) : (
                        <span className="sub">—</span>
                      )}
                    </td>
                    <td className="nowrap">{fmtDateTime(u.createdAt)}</td>
                    <td>
                      <ActionForm action={updateUserAction} className="userform">
                        <input type="hidden" name="userId" value={u.id} />
                        {self ? (
                          <>
                            <input type="hidden" name="role" value={u.role} />
                            <input type="hidden" name="active" value="true" />
                            <span className="badge assigned">{titleCase(u.role)}</span>
                          </>
                        ) : (
                          <>
                            <select name="role" defaultValue={u.role} aria-label="Role">
                              <option value="ADMIN">Administrator</option>
                              <option value="ASSISTANT">Assistant</option>
                              <option value="EMPLOYEE">Employee</option>
                            </select>
                            <select name="active" defaultValue={u.active ? "true" : "false"} aria-label="Status">
                              <option value="true">Active</option>
                              <option value="false">Inactive</option>
                            </select>
                          </>
                        )}
                        <input name="password" type="password" minLength={8} maxLength={200} autoComplete="new-password" placeholder="New password (optional)" aria-label="New password" />
                        <SubmitButton className="btn small" pendingText="Saving…">
                          Save
                        </SubmitButton>
                      </ActionForm>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="tablefoot">
          Deactivating a user or resetting their password revokes all of their active sessions immediately. Self-deactivation and self-role-change are blocked.
        </p>
      </section>
    </>
  );
}
