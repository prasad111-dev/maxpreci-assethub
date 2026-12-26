import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { createEmployeeAction } from "@/lib/actions";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import PageHeader from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function NewEmployeePage() {
  const user = await requireAdminPage();
  if (user.role !== "ADMIN") redirect("/employees");

  return (
    <>
      <PageHeader
        eyebrow="Employees / New employee"
        title="Register employee"
        subtitle="Enter directory details and set up their Employee portal login. An employee code (EMP-####) is generated automatically."
        actions={
          <Link className="btn" href="/employees">
            Back to employees
          </Link>
        }
      />
      <section className="panel form-panel">
        <ActionForm action={createEmployeeAction} className="formstack">
          <fieldset className="fset">
            <legend>Employee details</legend>
            <div className="formgrid">
              <div className="field">
                <label htmlFor="fullName">Full name <em>*</em></label>
                <input id="fullName" name="fullName" required minLength={2} maxLength={120} placeholder="e.g. Aarav Sharma" />
              </div>
              <div className="field">
                <label htmlFor="department">Department <em>*</em></label>
                <input id="department" name="department" required minLength={2} maxLength={100} placeholder="e.g. IT / Finance / Production" />
              </div>
              <div className="field">
                <label htmlFor="email">Email</label>
                <input id="email" name="email" type="email" maxLength={160} placeholder="name@company.com" />
              </div>
              <div className="field">
                <label htmlFor="location">Location</label>
                <input id="location" name="location" maxLength={120} placeholder="e.g. Pune HQ" />
              </div>
            </div>
          </fieldset>
          <fieldset className="fset">
            <legend>Employee portal login</legend>
            <div className="formgrid">
              <div className="field">
                <label htmlFor="portalUsername">Username <em>*</em></label>
                <input
                  id="portalUsername"
                  name="portalUsername"
                  required
                  minLength={3}
                  maxLength={40}
                  pattern="[A-Za-z0-9._\-]+"
                  autoComplete="off"
                  placeholder="e.g. prasad"
                  aria-describedby="portalUsernameHelp"
                />
                <span className="fieldhelp" id="portalUsernameHelp">Required. The employee signs in with this username — letters, numbers, dots, dashes, no spaces.</span>
              </div>
              <div className="field">
                <label htmlFor="portalPassword">Temporary password <em>*</em></label>
                <input
                  id="portalPassword"
                  name="portalPassword"
                  type="password"
                  required
                  minLength={8}
                  maxLength={200}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  aria-describedby="portalPasswordHelp"
                />
                <span className="fieldhelp" id="portalPasswordHelp">Required. At least 8 characters. Share it securely — the employee can change it later.</span>
              </div>
            </div>
          </fieldset>
          <div className="formactions">
            <SubmitButton pendingText="Saving…">Register employee</SubmitButton>
            <Link className="btn" href="/employees">
              Cancel
            </Link>
            <span className="hint">New employee records are created as Active with a portal login.</span>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
