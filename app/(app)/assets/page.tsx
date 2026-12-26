import Link from "next/link";
import { AssetStatus } from "@prisma/client";
import { requireStaff } from "@/lib/auth";
import { listAssets } from "@/lib/asset-logic";
import PageHeader from "@/components/PageHeader";
import { fmtDate, money, statusClass, titleCase } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AssetsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; category?: string; location?: string }>;
}) {
  const user = await requireStaff();
  const sp = await searchParams;
  const filters = {
    q: typeof sp.q === "string" ? sp.q : "",
    status: typeof sp.status === "string" ? sp.status : "",
    category: typeof sp.category === "string" ? sp.category : "",
    location: typeof sp.location === "string" ? sp.location : "",
  };
  const { assets, categories, locations } = await listAssets(user, filters);
  const statuses = Object.values(AssetStatus);

  return (
    <>
      <PageHeader
        eyebrow="INVENTORY"
        title="Asset inventory"
        subtitle="Search, filter and open any registered asset record."
        actions={
          <>
            <a className="btn" href="/api/export/assets">
              Export CSV
            </a>
            {user.role === "ADMIN" && (
              <Link className="btn primary" href="/assets/new">
                + Add asset
              </Link>
            )}
          </>
        }
      />

      <section className="panel">
        <form className="filters" method="get">
          <input type="search" name="q" defaultValue={filters.q} placeholder="Search name, code, serial, brand…" aria-label="Search assets" />
          <select name="status" defaultValue={filters.status} aria-label="Filter by status">
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {titleCase(s)}
              </option>
            ))}
          </select>
          <select name="category" defaultValue={filters.category} aria-label="Filter by category">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select name="location" defaultValue={filters.location} aria-label="Filter by location">
            <option value="">All locations</option>
            {locations.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <button className="btn primary" type="submit">
            Apply
          </button>
          <Link className="btn ghost" href="/assets">
            Reset
          </Link>
        </form>

        {assets.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Category</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Current holder</th>
                  <th>Purchase</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {assets.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link href={`/assets/${a.id}`} className="stronglink">
                        {a.assetCode}
                      </Link>
                      <div className="sub">{a.name}</div>
                    </td>
                    <td>
                      {a.category}
                      <div className="sub">
                        {[a.brand, a.model].filter(Boolean).join(" · ") || "—"}
                      </div>
                    </td>
                    <td>{a.location}</td>
                    <td>
                      <span className={`badge ${statusClass(a.status)}`}>{titleCase(a.status)}</span>
                    </td>
                    <td>
                      {a.assignments[0] ? (
                        <>
                          {a.assignments[0].employee.fullName}
                          <div className="sub">{a.assignments[0].employee.employeeCode}</div>
                        </>
                      ) : (
                        <span className="sub">—</span>
                      )}
                    </td>
                    <td>
                      {money(a.purchaseCost?.toString())}
                      <div className="sub">{a.purchaseDate ? fmtDate(a.purchaseDate) : "—"}</div>
                    </td>
                    <td className="right">
                      <Link className="btn small" href={`/assets/${a.id}`}>
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            No assets match these filters.{" "}
            {user.role === "ADMIN" && (
              <Link href="/assets/new" className="stronglink">
                Register an asset
              </Link>
            )}
          </div>
        )}
        <p className="tablefoot">
          Showing {assets.length} asset{assets.length === 1 ? "" : "s"}
        </p>
      </section>
    </>
  );
}
