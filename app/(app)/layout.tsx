import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/lib/actions";
import NavLinks from "@/components/Nav";
import RealtimeRefresh from "@/components/RealtimeRefresh";
import Icon from "@/components/Icon";

export const dynamic = "force-dynamic";

const ROLE_LABEL: Record<string, string> = {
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

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const displayName = user.fullName || user.username;
  const isStaff = user.role !== "EMPLOYEE";

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-brand">
          {/* Official Maxpreci wordmark from maxprecimachines.com */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/maxpreci-logo.png" alt="Maxpreci" className="brand-logo" />
          <span className="brand-product">AssetHub</span>
        </div>
        <div className="sidebar-section">Asset Management System</div>

        <NavLinks role={user.role} />

        <div className="sidebar-foot">
          <div className="sidebar-user">
            <div className="avatar">{initials(displayName)}</div>
            <div className="sidebar-user-meta">
              <b>{displayName}</b>
              <small>{ROLE_LABEL[user.role] ?? user.role}</small>
            </div>
          </div>
          <form action={logoutAction}>
            <button type="submit" className="logoutbtn" title="Sign out" aria-label="Sign out">
              <Icon name="logout" size={15} />
              <span>Sign out</span>
            </button>
          </form>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          {isStaff ? (
            <form className="topbar-search" action="/assets" method="get">
              <Icon name="search" size={15} />
              <input type="search" name="q" placeholder="Search assets by code, name or serial number…" aria-label="Search assets" />
            </form>
          ) : (
            <div className="topbar-title">Employee Self-Service</div>
          )}
          <div className="topbar-right">
            <span className="live-indicator" title="Data updates automatically">
              <i /> Live
            </span>
            <div className="topbar-user">
              <span className="topbar-user-name">{displayName}</span>
              <span className="topbar-user-role">{ROLE_LABEL[user.role] ?? user.role}</span>
            </div>
          </div>
        </header>

        <main className="content">
          {children}
          <footer>
            <span>© 2026 Maxpreci Machines Pvt. Ltd. · Internal Asset Management</span>
            <span>Maxpreci AssetHub</span>
          </footer>
        </main>
      </div>
      <RealtimeRefresh />
    </div>
  );
}
