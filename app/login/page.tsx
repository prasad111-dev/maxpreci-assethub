import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loginAction } from "@/lib/actions";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import Icon from "@/components/Icon";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "EMPLOYEE" ? "/my" : "/");

  return (
    <main className="login-page">
      <section className="login-aside">
        <div className="login-aside-inner">
          <div className="login-brand">
            {/* Official Maxpreci wordmark from maxprecimachines.com */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/maxpreci-logo.png" alt="Maxpreci" className="login-logo" />
            <span className="login-product">AssetHub</span>
          </div>

          <div className="login-aside-copy">
            <div className="login-kicker">Asset Management System</div>
            <h1>Company asset register and lifecycle control</h1>
            <p>
              Record company equipment, track who holds it, manage returns and repairs, and keep an auditable history of every change.
            </p>
          </div>

          <ul className="login-modules">
            <li><Icon name="asset" size={15} /> Asset inventory &amp; registration</li>
            <li><Icon name="assign" size={15} /> Issue, return &amp; transfer workflow</li>
            <li><Icon name="maintenance" size={15} /> Maintenance &amp; repair tracking</li>
            <li><Icon name="reports" size={15} /> Reports, exports &amp; audit trail</li>
          </ul>
        </div>
        <div className="login-aside-foot">Internal use only · Maxpreci Machines Pvt. Ltd.</div>
      </section>

      <section className="login-main">
        <div className="login-box">
          <h2>Sign in</h2>
          <p className="login-sub">Use your company account to access Maxpreci AssetHub.</p>

          <ActionForm action={loginAction} className="loginform">
            <div className="field">
              <label htmlFor="username">Username</label>
              <input id="username" name="username" type="text" autoComplete="username" required autoFocus placeholder="Enter username" />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input id="password" name="password" type="password" autoComplete="current-password" required placeholder="Enter password" />
            </div>
            <SubmitButton className="btn primary block" pendingText="Signing in…">
              Sign in
            </SubmitButton>
          </ActionForm>

          <p className="login-security">
            <Icon name="alert" size={13} /> Authorized personnel only. All activity in this system is recorded in the audit trail.
          </p>
        </div>
        <div className="login-foot">
          Need access? Contact the IT Department. · © 2026 Maxpreci Machines Pvt. Ltd.
        </div>
      </section>
    </main>
  );
}
