import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { getPolicy, listUnlinkedEmployees, listUsers } from "@/lib/asset-logic";
import { createUserAction, updatePolicyAction, updateUserAction } from "@/lib/actions";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import PageHeader from "@/components/PageHeader";
import Icon from "@/components/Icon";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const ROLE_NAME: Record<string, string> = {
  ADMIN: "Administrator",
  ASSISTANT: "Assistant",
  EMPLOYEE: "Employee",
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireAdminPage();
  const { tab: tabParam } = await searchParams;
  const tab = tabParam === "permissions" ? "permissions" : "users";
  const [users, employees, policy] = await Promise.all([
    listUsers(user),
    listUnlinkedEmployees(user),
    getPolicy(),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="ADMINISTRATION"
        title="Administration"
        subtitle="Manage who can sign in to AssetHub and decide what assistants are allowed to do."
      />

      <nav className="tabs" aria-label="Administration sections">
        <Link href="/admin" className={`tab${tab === "users" ? " active" : ""}`} aria-current={tab === "users" ? "page" : undefined}>
          <Icon name="employees" size={15} />
          <span>User accounts</span>
          <span className="tab-count">{users.length}</span>
        </Link>
        <Link
          href="/admin?tab=permissions"
          className={`tab${tab === "permissions" ? " active" : ""}`}
          aria-current={tab === "permissions" ? "page" : undefined}
        >
          <Icon name="admin" size={15} />
          <span>Roles &amp; permissions</span>
        </Link>
      </nav>

      {tab === "users" ? (
        <div className="admin-stack">
          <section className="panel">
            <div className="panelhead">
              <div>
                <h2>User accounts</h2>
                <p>
                  {users.length} {users.length === 1 ? "person can" : "people can"} sign in to AssetHub. Select a person to change
                  their role, activate or deactivate them, or reset their password.
                </p>
              </div>
            </div>

            <details className="adduser">
              <summary className="adduser-toggle">
                <span className="btn primary">
                  <Icon name="plus" size={14} /> Add user
                </span>
              </summary>
              <div className="adduser-body">
                <div className="adduser-head">
                  <h3>Create a new user account</h3>
                  <p>
                    The person can sign in straight away with the temporary password you set here. Link an employee record if they
                    should also use the Employee portal.
                  </p>
                </div>
                <ActionForm action={createUserAction} className="formgrid adminform">
                  <div className="field">
                    <label htmlFor="u-username">Username <em>*</em></label>
                    <input id="u-username" name="username" required minLength={3} maxLength={40} pattern="[A-Za-z0-9._\-]+" placeholder="e.g. priya" autoComplete="off" />
                    <span className="fieldhelp">Used to sign in. Letters, numbers, dots, dashes.</span>
                  </div>
                  <div className="field">
                    <label htmlFor="u-fullname">Full name</label>
                    <input id="u-fullname" name="fullName" maxLength={120} placeholder="e.g. Priya Nair" autoComplete="off" />
                  </div>
                  <div className="field">
                    <label htmlFor="u-password">Temporary password <em>*</em></label>
                    <input id="u-password" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" placeholder="At least 8 characters" />
                    <span className="fieldhelp">Share it with the person securely; they can change it later.</span>
                  </div>
                  <div className="field">
                    <label htmlFor="u-role">Role <em>*</em></label>
                    <select id="u-role" name="role" defaultValue="ASSISTANT" required>
                      <option value="ASSISTANT">Assistant — view records and help with day-to-day tasks</option>
                      <option value="ADMIN">Administrator — full access, including administration</option>
                      <option value="EMPLOYEE">Employee — self-service portal for their own assets</option>
                    </select>
                  </div>
                  <div className="field full">
                    <label htmlFor="u-employee">Link to an employee record <span className="labelnote">(only needed for Employee role)</span></label>
                    <select id="u-employee" name="employeeId" defaultValue="">
                      <option value="">No linked employee</option>
                      {employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.fullName} · {e.employeeCode} · {e.department}
                        </option>
                      ))}
                    </select>
                    <span className="fieldhelp">Linking lets the person see their own issued assets in the Employee portal.</span>
                  </div>
                  <div className="formactions full">
                    <SubmitButton pendingText="Creating…">Create user</SubmitButton>
                  </div>
                </ActionForm>
              </div>
            </details>

            <div className="userlist">
              {users.map((u) => {
                const self = u.id === user.id;
                const roleKey = u.role.toLowerCase();
                const displayName = u.fullName || u.username;
                return (
                  <details className="userrow" key={u.id}>
                    <summary className="userrow-summary">
                      <span className={`uavatar role-${roleKey}`} aria-hidden="true">
                        {initials(displayName)}
                      </span>
                      <span className="userrow-id">
                        <span className="userrow-name">
                          <span className="userrow-fullname">{displayName}</span>
                          {self && <span className="badge assigned">You</span>}
                          {!u.active && <span className="badge disposed">Inactive</span>}
                        </span>
                        <span className="userrow-sub">
                          <span>@{u.username}</span>
                          {u.employee && (
                            <span>
                              Linked to {u.employee.fullName} ({u.employee.employeeCode})
                            </span>
                          )}
                          <span>Added {fmtDate(u.createdAt)}</span>
                        </span>
                      </span>
                      <span className={`badge rolebadge role-${roleKey}`}>{ROLE_NAME[u.role] ?? u.role}</span>
                      <span className="userrow-action">
                        {self ? "Password" : "Manage"}
                        <Icon name="chevron" size={13} />
                      </span>
                    </summary>
                    <div className="userrow-body">
                      <p className="hint userrow-help">
                        {self
                          ? "This is your own account. You can change your password here — your role and active status can’t be changed."
                          : "Leave the password blank to keep the current one. Deactivating the account or resetting the password signs the user out everywhere immediately."}
                      </p>
                      <ActionForm action={updateUserAction} className={`manageform${self ? " self" : ""}`}>
                        <input type="hidden" name="userId" value={u.id} />
                        {self ? (
                          <>
                            <input type="hidden" name="role" value={u.role} />
                            <input type="hidden" name="active" value="true" />
                            <div className="field">
                              <label htmlFor={`pw-${u.id}`}>New password</label>
                              <input
                                id={`pw-${u.id}`}
                                name="password"
                                type="password"
                                minLength={8}
                                maxLength={200}
                                autoComplete="new-password"
                                placeholder="At least 8 characters"
                              />
                            </div>
                            <SubmitButton className="btn" pendingText="Saving…">
                              Update password
                            </SubmitButton>
                          </>
                        ) : (
                          <>
                            <div className="field">
                              <label htmlFor={`role-${u.id}`}>Role</label>
                              <select id={`role-${u.id}`} name="role" defaultValue={u.role}>
                                <option value="ADMIN">Administrator</option>
                                <option value="ASSISTANT">Assistant</option>
                                <option value="EMPLOYEE">Employee</option>
                              </select>
                            </div>
                            <div className="field">
                              <label htmlFor={`active-${u.id}`}>Account status</label>
                              <select id={`active-${u.id}`} name="active" defaultValue={u.active ? "true" : "false"}>
                                <option value="true">Active</option>
                                <option value="false">Inactive</option>
                              </select>
                            </div>
                            <div className="field">
                              <label htmlFor={`pw-${u.id}`}>New password (optional)</label>
                              <input
                                id={`pw-${u.id}`}
                                name="password"
                                type="password"
                                minLength={8}
                                maxLength={200}
                                autoComplete="new-password"
                                placeholder="Leave blank to keep current"
                              />
                            </div>
                            <SubmitButton className="btn primary" pendingText="Saving…">
                              Save changes
                            </SubmitButton>
                          </>
                        )}
                      </ActionForm>
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <div className="admin-stack">
          <section className="panel admin-perm-panel">
            <div className="panelhead">
              <div>
                <h2>Assistant permissions</h2>
                <p>
                  Assistants can always view inventory, employees, reports and the audit trail. Choose whether they can also do
                  these tasks:
                </p>
              </div>
            </div>

            <ActionForm action={updatePolicyAction} className="policyform">
              <div className="permlist">
                <label className="permcard">
                  <input type="checkbox" name="assistantCanAssign" defaultChecked={policy.assistantCanAssign} />
                  <span className="permcard-text">
                    <b>Issue and return assets</b>
                    <small>Hand out in-stock assets to employees and process returns, including damaged items sent for repair.</small>
                  </span>
                </label>
                <label className="permcard">
                  <input type="checkbox" name="assistantCanRecordMaintenance" defaultChecked={policy.assistantCanRecordMaintenance} />
                  <span className="permcard-text">
                    <b>Record maintenance and repairs</b>
                    <small>Send assets for repair and record repair outcomes, vendors and costs.</small>
                  </span>
                </label>
              </div>

              <div className="callout">
                <Icon name="admin" size={16} />
                <div>
                  <b>Administrators always have full access.</b>
                  <span>
                    Editing assets and employees, changing asset statuses, managing user accounts and these permissions stay
                    administrator-only. Last updated {fmtDateTime(policy.updatedAt)}.
                  </span>
                </div>
              </div>

              <div className="formactions">
                <SubmitButton pendingText="Saving…">Save permissions</SubmitButton>
              </div>
            </ActionForm>
          </section>

          <section className="panel">
            <div className="panelhead">
              <div>
                <h2>What each role can do</h2>
                <p>A quick guide to the three access levels</p>
              </div>
            </div>
            <div className="roleguide">
              <div className="rolecard">
                <div className="rolecard-head">
                  <span className="uavatar role-admin" aria-hidden="true">A</span>
                  <div>
                    <b>Administrator</b>
                    <small>Full access</small>
                  </div>
                </div>
                <p>Manages user accounts and permissions, edits assets and employees, changes asset statuses and can issue assets or record repairs.</p>
              </div>
              <div className="rolecard">
                <div className="rolecard-head">
                  <span className="uavatar role-assistant" aria-hidden="true">S</span>
                  <div>
                    <b>Assistant</b>
                    <small>Day-to-day operations</small>
                  </div>
                </div>
                <p>Views inventory, employees, reports and audit trail. Can also issue assets and record repairs when enabled above.</p>
              </div>
              <div className="rolecard">
                <div className="rolecard-head">
                  <span className="uavatar role-employee" aria-hidden="true">E</span>
                  <div>
                    <b>Employee</b>
                    <small>Self-service portal</small>
                  </div>
                </div>
                <p>Signs in to see the assets currently issued to them and can ask to return an asset. No access to staff pages.</p>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
